import type {
  BloqueoAlta,
  HorarioHabilAlta,
  ListarBloqueosQuery,
  ListarPuestosQuery,
  PuestoAlta,
  PuestoEdicion,
} from '@taller/shared';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import { fechaLocalDe, finDelDia, inicioDelDia, type Rango } from '../../shared/time';
import type { Actor, Db, DbExecutor } from '../../shared/types';
import type { CatalogoService } from '../catalogo/catalogo.service';
import type {
  ClientesVehiculosService,
  ResumenCliente,
  ResumenVehiculo,
} from '../clientes-vehiculos/clientes-vehiculos.service';
import type { BloqueosRepository, FilaBloqueo } from './bloqueos.repository';
import { buscarFranjaSolapada } from './domain/horarios';
import type { FilaHorarioHabil, HorariosHabilesRepository } from './horarios-habiles.repository';
import type { FilaPuesto, PuestosRepository } from './puestos.repository';
import type { TurnoConPuesto, TurnosRepository } from './turnos.repository';

/** Un turno activo que cae dentro de un bloqueo, con lo que hace falta para avisar al cliente y reprogramarlo. */
export interface TurnoAfectado extends TurnoConPuesto {
  vehiculo: ResumenVehiculo;
  cliente: ResumenCliente;
}

export interface VistaPreviaBloqueo {
  rango: Rango;
  turnosAfectados: TurnoAfectado[];
}

const puestoInexistente = () => new NotFoundError('No existe ese puesto.');
const codigoEnUso = () => new ConflictError('Ya hay un puesto con ese código.', { code: 'CODIGO_EN_USO' });
const franjaSolapada = () =>
  new BusinessRuleError('Esa franja se superpone con otra del mismo día.', { code: 'FRANJA_SOLAPADA' });
const franjaInexistente = () => new NotFoundError('No existe esa franja horaria.');
const bloqueoInexistente = () => new NotFoundError('No existe ese bloqueo.');

/** Convierte el alta de un bloqueo en el intervalo que se guarda: días enteros (`hasta` incluido) o un tramo. */
function rangoDeBloqueo(datos: BloqueoAlta, zona: string): Rango {
  return datos.tipo === 'HORAS'
    ? { inicio: new Date(datos.inicio), fin: new Date(datos.fin) }
    : { inicio: inicioDelDia(datos.desde, zona), fin: finDelDia(datos.hasta, zona) };
}

/**
 * API pública del módulo agenda (docs/02 §4). M4-P3 suma la configuración (puestos, horarios hábiles y
 * bloqueos); P4 suma disponibilidad y turnos.
 */
export class AgendaService {
  constructor(
    private readonly db: Db,
    private readonly puestos: PuestosRepository,
    private readonly horarios: HorariosHabilesRepository,
    private readonly bloqueos: BloqueosRepository,
    private readonly turnos: TurnosRepository,
    // Otros módulos: sólo por su servicio público (docs/02 §4).
    private readonly catalogo: CatalogoService,
    private readonly clientesVehiculos: ClientesVehiculosService,
    // El reloj entra por constructor para fijarlo en los tests.
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  // --- Puestos ---

  listarPuestos(filtros: ListarPuestosQuery): Promise<FilaPuesto[]> {
    return this.puestos.listar(filtros);
  }

  async crearPuesto(datos: PuestoAlta): Promise<FilaPuesto> {
    try {
      return await this.db.transaction(async (tx) =>
        this.puestos.crear({ ...datos, orden: datos.orden ?? (await this.puestos.siguienteOrden(tx)) }, tx),
      );
    } catch (error) {
      if (datosErrorPostgres(error).code === '23505') throw codigoEnUso();
      throw error;
    }
  }

  /**
   * Los puestos no se borran: se desactivan. Uno con turnos activos por delante no se desactiva (se
   * esfumarían de la grilla del taller): primero hay que reprogramarlos o cancelarlos.
   */
  async editarPuesto(id: number, cambios: PuestoEdicion): Promise<FilaPuesto> {
    try {
      return await this.db.transaction(async (tx) => {
        const actual = await this.puestos.buscarPorId(id, tx, { bloquear: true });
        if (!actual) throw puestoInexistente();
        if (cambios.activo === false && actual.activo) await this.exigirSinTurnosPorDelante(id, tx);

        await this.puestos.actualizar(id, cambios, tx);
        const editado = await this.puestos.buscarPorId(id, tx);
        if (!editado) throw new Error(`Integridad: el puesto ${id} desapareció dentro de su transacción.`);
        return editado;
      });
    } catch (error) {
      if (datosErrorPostgres(error).code === '23505') throw codigoEnUso();
      throw error;
    }
  }

  private async exigirSinTurnosPorDelante(puestoId: number, tx: DbExecutor): Promise<void> {
    const pendientes = await this.turnos.activosDelPuestoDesde(puestoId, this.reloj(), tx);
    if (pendientes.length === 0) return;
    const cantidad = pendientes.length === 1 ? '1 turno activo' : `${pendientes.length} turnos activos`;
    throw new BusinessRuleError(
      `El puesto tiene ${cantidad} por delante. Reprogramalos o cancelalos antes de desactivarlo.`,
      { code: 'PUESTO_CON_TURNOS', details: { turnoIds: pendientes.map(({ turno }) => turno.id) } },
    );
  }

  // --- Horarios hábiles ---

  listarHorarios(): Promise<FilaHorarioHabil[]> {
    return this.horarios.listar();
  }

  /** S8 (docs/03 §5.2): las franjas de un mismo día no se solapan; el UNIQUE sólo cubre una apertura idéntica. */
  async agregarFranja(datos: HorarioHabilAlta): Promise<FilaHorarioHabil> {
    try {
      return await this.db.transaction(async (tx) => {
        const delDia = await this.horarios.delDia(datos.diaSemana, tx);
        if (buscarFranjaSolapada(datos, delDia)) throw franjaSolapada();
        return this.horarios.crear(datos, tx);
      });
    } catch (error) {
      // Dos altas simultáneas de la misma franja: la segunda choca con `uq_horario`.
      if (datosErrorPostgres(error).code === '23505') throw franjaSolapada();
      throw error;
    }
  }

  async quitarFranja(id: number): Promise<void> {
    if (!(await this.horarios.eliminar(id))) throw franjaInexistente();
  }

  // --- Bloqueos ---

  async listarBloqueos(filtros: ListarBloqueosQuery): Promise<FilaBloqueo[]> {
    const { zonaHoraria } = await this.catalogo.obtenerConfiguracion();
    const desde = filtros.desde ?? fechaLocalDe(this.reloj(), zonaHoraria);
    return this.bloqueos.listar({
      desde: inicioDelDia(desde, zonaHoraria),
      hasta: filtros.hasta ? finDelDia(filtros.hasta, zonaHoraria) : undefined,
      puestoId: filtros.puestoId,
    });
  }

  /** Lo que pasaría si se creara el bloqueo, sin guardar nada (app/config-bloqueo.png). */
  async previsualizarBloqueo(datos: BloqueoAlta): Promise<VistaPreviaBloqueo> {
    const { zonaHoraria } = await this.catalogo.obtenerConfiguracion();
    const rango = rangoDeBloqueo(datos, zonaHoraria);
    const afectados = await this.turnos.activosQueSePisan({
      rango,
      puestoId: datos.puestoId,
      ahora: this.reloj(),
    });
    return { rango, turnosAfectados: await this.conDatosDelTurno(afectados) };
  }

  /**
   * Crea el bloqueo y lista los turnos activos que quedaron adentro. No los cancela ni los mueve: el taller
   * decide cómo reprogramarlos.
   */
  async crearBloqueo(
    actor: Actor,
    datos: BloqueoAlta,
  ): Promise<{ bloqueo: FilaBloqueo; turnosAfectados: TurnoAfectado[] }> {
    const { zonaHoraria } = await this.catalogo.obtenerConfiguracion();
    const rango = rangoDeBloqueo(datos, zonaHoraria);

    const { bloqueo, afectados } = await this.db.transaction(async (tx) => {
      const bloqueo = await this.bloqueos.crear(
        { puestoId: datos.puestoId, rango, motivo: datos.motivo, creadoPor: actor.usuarioId },
        tx,
      );
      const afectados = await this.turnos.activosQueSePisan(
        { rango, puestoId: datos.puestoId, ahora: this.reloj() },
        tx,
      );
      return { bloqueo, afectados };
    });
    return { bloqueo, turnosAfectados: await this.conDatosDelTurno(afectados) };
  }

  async quitarBloqueo(id: number): Promise<void> {
    if (!(await this.bloqueos.eliminar(id))) throw bloqueoInexistente();
  }

  /** Suma al turno el vehículo y el cliente, que viven en otro módulo. */
  private async conDatosDelTurno(filas: TurnoConPuesto[]): Promise<TurnoAfectado[]> {
    const unicos = (ids: number[]) => [...new Set(ids)];
    const [clientes, vehiculos] = await Promise.all([
      this.clientesVehiculos.resumenesDeClientes(unicos(filas.map(({ turno }) => turno.clienteId))),
      this.clientesVehiculos.resumenesDeVehiculos(unicos(filas.map(({ turno }) => turno.vehiculoId))),
    ]);

    return filas.map((fila) => {
      const cliente = clientes.get(fila.turno.clienteId);
      const vehiculo = vehiculos.get(fila.turno.vehiculoId);
      // Las FK son RESTRICT: un turno sin cliente o vehículo es una base corrupta, no un caso de negocio.
      if (!cliente || !vehiculo)
        throw new Error(`Integridad: el turno ${fila.turno.id} referencia datos que no existen.`);
      return { ...fila, cliente, vehiculo };
    });
  }
}
