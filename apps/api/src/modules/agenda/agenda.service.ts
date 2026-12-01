import type {
  BloqueoAlta,
  CancelarTurno,
  DisponibilidadQuery,
  HorarioHabilAlta,
  ListarBloqueosQuery,
  ListarPuestosQuery,
  ListarTurnosQuery,
  OrigenTurno,
  PuestoAlta,
  PuestoEdicion,
  ReprogramarTurno,
  TurnoAlta,
} from '@taller/shared';
import {
  BusinessRuleError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import type { EventBus } from '../../shared/events';
import { type FechaLocal, fechaLocalDe, finDelDia, inicioDelDia, type Rango } from '../../shared/time';
import type { Actor, Db, DbExecutor } from '../../shared/types';
import type { CatalogoService, ResumenSubsistema } from '../catalogo/catalogo.service';
import type { FilaConfiguracion } from '../catalogo/configuracion.repository';
import type { FilaSubsistema } from '../catalogo/subsistemas.repository';
import type {
  ClientesVehiculosService,
  ResumenCliente,
  ResumenVehiculo,
} from '../clientes-vehiculos/clientes-vehiculos.service';
import type { BloqueosRepository, FilaBloqueo } from './bloqueos.repository';
import { calcularFranjasDisponibles, type FranjaDisponible } from './domain/disponibilidad';
import { buscarFranjaSolapada } from './domain/horarios';
import { clientePuedeCancelar, turnoYaComenzo, vencimientoDePreReserva } from './domain/plazos';
import { type AccionTurno, puedeReprogramarse, siguienteEstado } from './domain/turno-estados';
import type { FilaHorarioHabil, HorariosHabilesRepository } from './horarios-habiles.repository';
import type { FilaPuesto, PuestosRepository } from './puestos.repository';
import type { FilaTurno, NuevoTurno, TurnoConPuesto, TurnosRepository } from './turnos.repository';

/** Un turno con lo que hace falta para mostrarlo: su puesto, subsistema, vehículo y cliente. */
export interface TurnoDetallado extends TurnoConPuesto {
  subsistema: ResumenSubsistema | null;
  vehiculo: ResumenVehiculo;
  cliente: ResumenCliente;
}

export interface VistaPreviaBloqueo {
  rango: Rango;
  turnosAfectados: TurnoDetallado[];
}

/** Lo que hace falta para reservar un horario: lo usan el mostrador, la web del cliente y el asistente IA. */
export interface DatosReserva {
  clienteId: number;
  vehiculoId: number;
  subsistemaId: number;
  /** Uno de los inicios que ofrece `consultarDisponibilidad`. */
  inicio: Date;
  motivo: string | null;
  /** El mostrador confirma el turno en el acto; la web y el asistente lo dejan pre-reservado hasta que el taller lo confirme. */
  origen: OrigenTurno;
  creadoPor: number;
  /** Obligatorio si `origen` es AGENTE_IA (`ck_turno_origen_ia`). */
  triajeId?: number | null;
  /** Puesto que se prueba primero (el hueco que el mostrador tocó en la grilla); si no está libre, entra otro. */
  puestoPreferidoId?: number | undefined;
}

/** Los puestos libres con `preferido` al frente, si está entre ellos; el resto conserva su orden. */
const preferidoPrimero = (puestos: number[], preferido: number | undefined): number[] =>
  [...puestos].sort((a, b) => Number(b === preferido) - Number(a === preferido));

const puestoInexistente = () => new NotFoundError('No existe ese puesto.');
const codigoEnUso = () => new ConflictError('Ya hay un puesto con ese código.', { code: 'CODIGO_EN_USO' });
const franjaSolapada = () =>
  new BusinessRuleError('Esa franja se superpone con otra del mismo día.', { code: 'FRANJA_SOLAPADA' });
const franjaInexistente = () => new NotFoundError('No existe esa franja horaria.');
const bloqueoInexistente = () => new NotFoundError('No existe ese bloqueo.');
const turnoInexistente = () => new NotFoundError('No existe ese turno.');
const vehiculoInexistente = () => new NotFoundError('No existe ese vehículo.');
const subsistemaInexistente = () => new NotFoundError('No existe ese subsistema.');
// Mismo código y mensaje que la traducción del 23P01 (docs/02 §7.3): la UI vuelve a pedir la disponibilidad.
const turnoSuperpuesto = () =>
  new ConflictError('El horario elegido ya no está disponible.', { code: 'TURNO_SUPERPUESTO' });
const vehiculoNoEsDelCliente = () =>
  new BusinessRuleError('Ese vehículo no pertenece a ese cliente.', { code: 'VEHICULO_NO_ES_DEL_CLIENTE' });
const turnoVehiculoDistinto = () =>
  new BusinessRuleError('Ese turno no corresponde al vehículo que se está recibiendo.', {
    code: 'TURNO_VEHICULO_DISTINTO',
  });

const VERBOS: Partial<Record<AccionTurno, string>> = {
  CONFIRMAR: 'confirmar',
  CANCELAR: 'cancelar',
  MARCAR_AUSENTE: 'marcar como ausente',
  INGRESAR: 'recibir',
  COMPLETAR: 'completar',
};

/** Convierte el alta de un bloqueo en el intervalo que se guarda: días enteros (`hasta` incluido) o un tramo. */
function rangoDeBloqueo(datos: BloqueoAlta, zona: string): Rango {
  return datos.tipo === 'HORAS'
    ? { inicio: new Date(datos.inicio), fin: new Date(datos.fin) }
    : { inicio: inicioDelDia(datos.desde, zona), fin: finDelDia(datos.hasta, zona) };
}

const minutosEntre = ({ inicio, fin }: Rango): number => (fin.getTime() - inicio.getTime()) / 60_000;

/**
 * API pública del módulo agenda (docs/02 §4): la configuración (puestos, horarios hábiles y bloqueos), el
 * cálculo de disponibilidad y los turnos. La capacidad no se guarda: sale de restar bloqueos y turnos a las
 * franjas hábiles, y el `EXCLUDE` de la base es la garantía final contra los sobreturnos (ADR-006).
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
    // Los avisos (Observer) salen después del commit y nunca rompen la operación (ADR-010).
    private readonly eventos: EventBus,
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
    return { rango, turnosAfectados: await this.detallar(afectados) };
  }

  /**
   * Crea el bloqueo y lista los turnos activos que quedaron adentro. No los cancela ni los mueve: el taller
   * decide cómo reprogramarlos.
   */
  async crearBloqueo(
    actor: Actor,
    datos: BloqueoAlta,
  ): Promise<{ bloqueo: FilaBloqueo; turnosAfectados: TurnoDetallado[] }> {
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
    return { bloqueo, turnosAfectados: await this.detallar(afectados) };
  }

  async quitarBloqueo(id: number): Promise<void> {
    if (!(await this.bloqueos.eliminar(id))) throw bloqueoInexistente();
  }

  // --- Disponibilidad ---

  /**
   * Horarios en los que entra un turno del subsistema pedido (docs/03 §6). La duración sale del subsistema y
   * el cliente nunca ve qué puesto le toca: `puestosLibres` es para quien reserva.
   */
  async consultarDisponibilidad(consulta: DisponibilidadQuery): Promise<FranjaDisponible[]> {
    const config = await this.catalogo.obtenerConfiguracion();
    const subsistema = await this.subsistemaActivo(consulta.subsistemaId);
    const ahora = this.reloj();
    await this.turnos.expirarPreReservasVencidas(ahora);
    return this.calcularFranjas(
      {
        desde: consulta.desde,
        hasta: consulta.hasta ?? consulta.desde,
        duracionMin: subsistema.duracionEstimadaMin,
      },
      config,
      ahora,
      this.db,
    );
  }

  /** `excluirTurnoId`: el turno que se está reprogramando no puede bloquearse a sí mismo. */
  private async calcularFranjas(
    consulta: {
      desde: FechaLocal;
      hasta: FechaLocal;
      duracionMin: number;
      excluirTurnoId?: number | undefined;
    },
    config: FilaConfiguracion,
    ahora: Date,
    ex: DbExecutor,
  ): Promise<FranjaDisponible[]> {
    const { zonaHoraria: zona } = config;
    const ventana = { inicio: inicioDelDia(consulta.desde, zona), fin: finDelDia(consulta.hasta, zona) };
    // En serie, no con Promise.all: `ex` puede ser una transacción, y pg no admite consultas en paralelo en un cliente.
    const puestos = await this.puestos.listar({ activo: true }, ex);
    const horarios = await this.horarios.listar(ex);
    const bloqueos = await this.bloqueos.listar({ desde: ventana.inicio, hasta: ventana.fin }, ex);
    const ocupados = await this.turnos.activosQueSePisan({ rango: ventana, puestoId: null, ahora }, ex);

    return calcularFranjasDisponibles({
      desde: consulta.desde,
      hasta: consulta.hasta,
      duracionMin: consulta.duracionMin,
      granularidadMin: config.granularidadTurnoMin,
      zona,
      anticipacionMinimaMin: config.anticipacionMinimaMin,
      horizonteDias: config.horizonteAgendaDias,
      ahora,
      horarios,
      bloqueos,
      turnos: ocupados
        .filter(({ turno }) => turno.id !== consulta.excluirTurnoId)
        .map(({ turno }) => ({ puestoId: turno.puestoId, rango: turno.rango })),
      puestos,
    });
  }

  /** La franja que se ofrece para ese `inicio` exacto: si el horario no existe o se ocupó, `null`. */
  private async franjaOfrecida(
    inicio: Date,
    duracionMin: number,
    config: FilaConfiguracion,
    ahora: Date,
    ex: DbExecutor,
    excluirTurnoId?: number,
  ): Promise<FranjaDisponible | null> {
    const dia = fechaLocalDe(inicio, config.zonaHoraria);
    const franjas = await this.calcularFranjas(
      { desde: dia, hasta: dia, duracionMin, excluirTurnoId },
      config,
      ahora,
      ex,
    );
    return franjas.find((franja) => franja.inicio.getTime() === inicio.getTime()) ?? null;
  }

  private async subsistemaActivo(id: number, ex: DbExecutor = this.db): Promise<FilaSubsistema> {
    const subsistema = await this.catalogo.obtenerSubsistemaActivo(id, ex);
    if (!subsistema) throw subsistemaInexistente();
    return subsistema;
  }

  // --- Reserva ---

  /**
   * Alta de un turno (`POST /turnos`). Un ADMIN lo carga en el mostrador, ya confirmado, a nombre del cliente
   * que elige; un CLIENTE pide el suyo por la web ("sin asistente") y queda pre-reservado hasta que el taller
   * lo confirme (decisión #2 de docs/plan/README.md §5).
   */
  async crearTurno(actor: Actor, datos: TurnoAlta): Promise<TurnoDetallado> {
    if (actor.rol === 'MECANICO') throw new ForbiddenError();
    const comoCliente = actor.rol === 'CLIENTE';
    const clienteId = comoCliente ? actor.clienteId : datos.clienteId;
    if (clienteId === undefined) {
      throw new ValidationError('Elegí el cliente del turno.', {
        details: [{ campo: 'body.clienteId', mensaje: 'Elegí el cliente del turno.' }],
      });
    }
    // Un vehículo ajeno es un 404 para el cliente, nunca un 422 que confirme que existe (CLAUDE.md §6).
    if (comoCliente && !(await this.clientesVehiculos.verificarTitularVigente(datos.vehiculoId, clienteId))) {
      throw vehiculoInexistente();
    }

    const turno = await this.reservarTurno({
      clienteId,
      vehiculoId: datos.vehiculoId,
      subsistemaId: datos.subsistemaId,
      inicio: new Date(datos.inicio),
      motivo: datos.motivo ?? null,
      origen: comoCliente ? 'WEB_CLIENTE' : 'MOSTRADOR',
      creadoPor: actor.usuarioId,
      // Un cliente no elige puesto: se le asigna el primero libre.
      puestoPreferidoId: comoCliente ? undefined : datos.puestoId,
    });
    // `reservarTurno` no publica (puede correr dentro de una transacción ajena): acá ya se hizo el commit.
    this.eventos.publicar(
      turno.turno.estado === 'PRE_RESERVADO'
        ? { tipo: 'turno.prereservado', turnoId: turno.turno.id, severidad: null }
        : { tipo: 'turno.confirmado', turnoId: turno.turno.id },
    );
    return turno;
  }

  /**
   * Reserva `inicio` en el puesto preferido si está libre y, si no, en el primero libre por orden de asignación.
   * El horario tiene que ser uno de los que ofrece la disponibilidad (S4). Si otro se lo lleva entre el cálculo y
   * el INSERT, el `EXCLUDE` responde 23P01 y se prueba el puesto siguiente; sin ninguno libre, 409 `TURNO_SUPERPUESTO`.
   *
   * `ex` permite reservar dentro de una transacción ajena (el asistente crea triaje y turno juntos): cada
   * intento va en un savepoint para que el 23P01 no aborte la transacción de quien llama.
   */
  async reservarTurno(datos: DatosReserva, ex: DbExecutor = this.db): Promise<TurnoDetallado> {
    const config = await this.catalogo.obtenerConfiguracion(ex);
    const subsistema = await this.subsistemaActivo(datos.subsistemaId, ex);
    if (!(await this.clientesVehiculos.verificarTitularVigente(datos.vehiculoId, datos.clienteId))) {
      throw vehiculoNoEsDelCliente();
    }

    const ahora = this.reloj();
    await this.turnos.expirarPreReservasVencidas(ahora, ex);
    const ofrecida = await this.franjaOfrecida(
      datos.inicio,
      subsistema.duracionEstimadaMin,
      config,
      ahora,
      ex,
    );
    if (!ofrecida) throw turnoSuperpuesto();

    const preReserva = datos.origen !== 'MOSTRADOR';
    const nuevo = (puestoId: number): NuevoTurno => ({
      clienteId: datos.clienteId,
      vehiculoId: datos.vehiculoId,
      puestoId,
      subsistemaId: datos.subsistemaId,
      triajeId: datos.triajeId ?? null,
      rango: { inicio: ofrecida.inicio, fin: ofrecida.fin },
      estado: preReserva ? 'PRE_RESERVADO' : 'CONFIRMADO',
      origen: datos.origen,
      motivo: datos.motivo,
      expiraEn: preReserva ? vencimientoDePreReserva(ahora, config.horasExpiracionPrereserva) : null,
      creadoPor: datos.creadoPor,
    });

    const turno = await this.asignarPuesto(
      preferidoPrimero(ofrecida.puestosLibres, datos.puestoPreferidoId),
      (puestoId, intento) => this.turnos.crear(nuevo(puestoId), intento),
      ex,
    );
    return this.detalleDeTurno(turno.id, ex);
  }

  /** Prueba los puestos en orden hasta que uno acepta; si el `EXCLUDE` los rechaza a todos, 409. */
  private async asignarPuesto<T>(
    puestosLibres: number[],
    aplicar: (puestoId: number, intento: DbExecutor) => Promise<T>,
    ex: DbExecutor,
  ): Promise<T> {
    for (const puestoId of puestosLibres) {
      try {
        // Savepoint: un 23P01 deja abortada la transacción en curso y el intento siguiente tiene que poder correr.
        return await ex.transaction(async (intento) => {
          await this.turnos.bloquearPuesto(puestoId, intento);
          return aplicar(puestoId, intento);
        });
      } catch (error) {
        if (datosErrorPostgres(error).code !== '23P01') throw error;
      }
    }
    throw turnoSuperpuesto();
  }

  // --- Consulta de turnos ---

  async listarTurnos(
    actor: Actor,
    filtros: ListarTurnosQuery,
  ): Promise<{ turnos: TurnoDetallado[]; total: number }> {
    const { zonaHoraria } = await this.catalogo.obtenerConfiguracion();
    await this.turnos.expirarPreReservasVencidas(this.reloj());

    const { filas, total } = await this.turnos.buscar({
      desde: filtros.desde ? inicioDelDia(filtros.desde, zonaHoraria) : undefined,
      hasta: filtros.hasta ? finDelDia(filtros.hasta, zonaHoraria) : undefined,
      estados: filtros.estado,
      puestoId: filtros.puestoId,
      // Un CLIENTE sólo ve los suyos, sin importar qué pida (CLAUDE.md §6).
      clienteId: actor.rol === 'CLIENTE' ? actor.clienteId : filtros.clienteId,
      vehiculoId: filtros.vehiculoId,
      orden: filtros.orden,
      page: filtros.page,
      pageSize: filtros.pageSize,
    });
    return { turnos: await this.detallar(filas), total };
  }

  /** Un turno ajeno es un 404 para un CLIENTE, igual que uno inexistente (CLAUDE.md §6). */
  async obtenerTurno(actor: Actor, id: number): Promise<TurnoDetallado> {
    await this.turnos.expirarPreReservasVencidas(this.reloj());
    const fila = await this.turnos.buscarConPuesto(id);
    if (!fila || (actor.rol === 'CLIENTE' && fila.turno.clienteId !== actor.clienteId))
      throw turnoInexistente();
    return this.detallarUno(fila);
  }

  // --- Comandos de estado ---

  /** El taller acepta una pre-reserva: deja de vencer. */
  async confirmarTurno(id: number): Promise<TurnoDetallado> {
    await this.expirarPreReservasVencidas();
    await this.db.transaction(async (tx) => {
      const actual = await this.turnoBloqueado(id, tx);
      const estado = this.transicion(actual.estado, 'CONFIRMAR');
      await this.turnos.actualizar(id, { estado, expiraEn: null }, tx);
    });
    this.eventos.publicar({ tipo: 'turno.confirmado', turnoId: id });
    return this.detalleDeTurno(id);
  }

  /**
   * Un ADMIN cancela cuando quiere; un CLIENTE sólo sus turnos y hasta `anticipacion_minima_min` antes del
   * inicio, sin penalización (decisión #6 de docs/plan/README.md §5).
   */
  async cancelarTurno(actor: Actor, id: number, datos: CancelarTurno): Promise<TurnoDetallado> {
    const { anticipacionMinimaMin } = await this.catalogo.obtenerConfiguracion();
    await this.expirarPreReservasVencidas();
    await this.db.transaction(async (tx) => {
      const actual = await this.turnoBloqueado(id, tx);
      const comoCliente = actor.rol === 'CLIENTE';
      if (comoCliente && actor.clienteId !== actual.clienteId) throw turnoInexistente();

      const estado = this.transicion(actual.estado, 'CANCELAR');
      if (comoCliente && !clientePuedeCancelar(actual.rango.inicio, this.reloj(), anticipacionMinimaMin)) {
        throw new BusinessRuleError(
          `Ya no podés cancelar este turno: el plazo es hasta ${anticipacionMinimaMin} minutos antes del inicio. Comunicate con el taller.`,
          { code: 'CANCELACION_FUERA_DE_PLAZO' },
        );
      }
      await this.turnos.actualizar(id, { estado }, tx);
    });
    this.eventos.publicar({
      tipo: 'turno.cancelado',
      turnoId: id,
      motivo: datos.motivo ?? null,
      canceladoPor: actor.rol === 'CLIENTE' ? 'CLIENTE' : 'TALLER',
    });
    return this.detalleDeTurno(id);
  }

  /** "No se presentó": sólo desde que llegó la hora del turno. Sin penalización: se registra y nada más. */
  async marcarAusente(id: number): Promise<TurnoDetallado> {
    await this.expirarPreReservasVencidas();
    await this.db.transaction(async (tx) => {
      const actual = await this.turnoBloqueado(id, tx);
      const estado = this.transicion(actual.estado, 'MARCAR_AUSENTE');
      if (!turnoYaComenzo(actual.rango.inicio, this.reloj())) {
        throw new BusinessRuleError('El turno todavía no empezó: no se puede marcar como ausente.', {
          code: 'TURNO_NO_COMENZO',
        });
      }
      await this.turnos.actualizar(id, { estado }, tx);
    });
    return this.detalleDeTurno(id);
  }

  /**
   * El taller recibe el vehículo (M5): el turno pasa a INGRESADO en la misma transacción que crea la OT. Lo
   * llama `OrdenesTrabajoService.crear` con su propia transacción en curso, nunca fuera de una.
   */
  async ingresarTurno(id: number, vehiculoId: number, ex: DbExecutor): Promise<void> {
    const actual = await this.turnoBloqueado(id, ex);
    if (actual.vehiculoId !== vehiculoId) throw turnoVehiculoDistinto();
    const estado = this.transicion(actual.estado, 'INGRESAR');
    await this.turnos.actualizar(id, { estado }, ex);
  }

  /**
   * El taller termina los trabajos (M5): el turno pasa a COMPLETADO en la misma transacción que finaliza la OT.
   */
  async completarTurno(id: number, ex: DbExecutor): Promise<void> {
    const actual = await this.turnoBloqueado(id, ex);
    const estado = this.transicion(actual.estado, 'COMPLETAR');
    await this.turnos.actualizar(id, { estado }, ex);
  }

  /** La OT del ingreso se cancela (M5): el turno pasa a CANCELADO en la misma transacción y libera el puesto. */
  async cancelarIngresoDeTurno(id: number, ex: DbExecutor): Promise<void> {
    const actual = await this.turnoBloqueado(id, ex);
    const estado = this.transicion(actual.estado, 'CANCELAR_INGRESO');
    await this.turnos.actualizar(id, { estado }, ex);
  }

  /**
   * Mueve un turno pre-reservado o confirmado a otro horario, con su misma duración. Conserva el puesto si
   * sigue libre y, si no, pasa a otro. El horario nuevo cumple las mismas reglas que una reserva (S4).
   */
  async reprogramarTurno(id: number, datos: ReprogramarTurno): Promise<TurnoDetallado> {
    const config = await this.catalogo.obtenerConfiguracion();
    const inicio = new Date(datos.inicio);

    await this.expirarPreReservasVencidas();
    await this.db.transaction(async (tx) => {
      const actual = await this.turnoBloqueado(id, tx);
      if (!puedeReprogramarse(actual.estado)) {
        throw new BusinessRuleError(`No se puede reprogramar un turno que está ${etiqueta(actual.estado)}.`, {
          code: 'REGLA_VIOLADA',
        });
      }

      const ofrecida = await this.franjaOfrecida(
        inicio,
        minutosEntre(actual.rango),
        config,
        this.reloj(),
        tx,
        id,
      );
      if (!ofrecida) throw turnoSuperpuesto();

      await this.asignarPuesto(
        preferidoPrimero(ofrecida.puestosLibres, actual.puestoId),
        (puestoId, intento) =>
          this.turnos.actualizar(
            id,
            { puestoId, rango: { inicio: ofrecida.inicio, fin: ofrecida.fin } },
            intento,
          ),
        tx,
      );
    });
    this.eventos.publicar({ tipo: 'turno.reprogramado', turnoId: id });
    return this.detalleDeTurno(id);
  }

  /** Pasa las pre-reservas vencidas a EXPIRADO; lo corre el job (docs/02 §7.8) y cada operación que lee la agenda. */
  expirarPreReservasVencidas(): Promise<number> {
    return this.turnos.expirarPreReservasVencidas(this.reloj());
  }

  /**
   * Lee el turno con `FOR UPDATE`, así dos comandos sobre el mismo turno se serializan. Los comandos expiran
   * las vencidas antes de abrir la transacción: dentro, un rechazo revertiría también la expiración.
   */
  private async turnoBloqueado(id: number, tx: DbExecutor): Promise<FilaTurno> {
    const turno = await this.turnos.buscarPorId(id, tx, { bloquear: true });
    if (!turno) throw turnoInexistente();
    return turno;
  }

  private transicion(estado: FilaTurno['estado'], accion: AccionTurno): FilaTurno['estado'] {
    const siguiente = siguienteEstado(estado, accion);
    if (siguiente) return siguiente;
    throw new BusinessRuleError(
      `No se puede ${VERBOS[accion] ?? 'hacer eso con'} un turno que está ${etiqueta(estado)}.`,
      {
        code: 'REGLA_VIOLADA',
      },
    );
  }

  // --- Armado de los turnos para mostrar ---

  /** Un turno armado para mostrar, sin chequeo de dueño: lo usan los suscriptores de eventos, no los endpoints. */
  async detalleDeTurno(id: number, ex: DbExecutor = this.db): Promise<TurnoDetallado> {
    const fila = await this.turnos.buscarConPuesto(id, ex);
    if (!fila) throw new Error(`Integridad: el turno ${id} no se encontró después de escribirlo.`);
    return this.detallarUno(fila, ex);
  }

  private async detallarUno(fila: TurnoConPuesto, ex: DbExecutor = this.db): Promise<TurnoDetallado> {
    const [detallado] = await this.detallar([fila], ex);
    if (!detallado) throw new Error(`Integridad: no se pudo armar el turno ${fila.turno.id}.`);
    return detallado;
  }

  /** Suma al turno el vehículo, el cliente y el subsistema, que viven en otros módulos. */
  private async detallar(filas: TurnoConPuesto[], ex: DbExecutor = this.db): Promise<TurnoDetallado[]> {
    const unicos = (ids: number[]) => [...new Set(ids)];
    const subsistemaIds = filas.flatMap(({ turno }) =>
      turno.subsistemaId === null ? [] : [turno.subsistemaId],
    );
    const clientes = await this.clientesVehiculos.resumenesDeClientes(
      unicos(filas.map(({ turno }) => turno.clienteId)),
      ex,
    );
    const vehiculos = await this.clientesVehiculos.resumenesDeVehiculos(
      unicos(filas.map(({ turno }) => turno.vehiculoId)),
      ex,
    );
    const subsistemas = await this.catalogo.resumenesDeSubsistemas(unicos(subsistemaIds), ex);

    return filas.map((fila) => {
      const cliente = clientes.get(fila.turno.clienteId);
      const vehiculo = vehiculos.get(fila.turno.vehiculoId);
      // Las FK son RESTRICT: un turno sin cliente o vehículo es una base corrupta, no un caso de negocio.
      if (!cliente || !vehiculo) {
        throw new Error(`Integridad: el turno ${fila.turno.id} referencia datos que no existen.`);
      }
      const subsistema =
        fila.turno.subsistemaId === null ? null : (subsistemas.get(fila.turno.subsistemaId) ?? null);
      return { ...fila, cliente, vehiculo, subsistema };
    });
  }
}

/** Estado en minúsculas y con guion, para los mensajes: "pre-reservado", "confirmado". */
const etiqueta = (estado: FilaTurno['estado']): string => estado.toLowerCase().replace('_', '-');
