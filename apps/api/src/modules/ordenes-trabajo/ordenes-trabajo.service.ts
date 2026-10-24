import type { EstadoVisibleOT, ListarOrdenesTrabajoQuery, OtAlta } from '@taller/shared';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import type { Actor, Db, DbExecutor } from '../../shared/types';
import type { AgendaService } from '../agenda/agenda.service';
import type {
  ClientesVehiculosService,
  ResumenCliente,
  ResumenVehiculo,
} from '../clientes-vehiculos/clientes-vehiculos.service';
import type { PresupuestosService } from '../presupuestos/presupuestos.service';
import { estadoVisibleOT } from './domain/estado-visible';
import type { FilaHistorialOT, FilaOT, OrdenesTrabajoRepository } from './ordenes-trabajo.repository';

export interface OrdenTrabajoDetallada {
  ot: FilaOT;
  vehiculo: ResumenVehiculo;
  cliente: ResumenCliente;
  estadoVisible: EstadoVisibleOT;
}

export interface OrdenTrabajoConHistorial extends OrdenTrabajoDetallada {
  historial: FilaHistorialOT[];
}

const otInexistente = () => new NotFoundError('No existe esa orden de trabajo.');
const vehiculoInexistente = () => new NotFoundError('No existe ese vehículo.');
const otAbierta = () =>
  new ConflictError('Ese vehículo ya tiene una orden de trabajo abierta.', { code: 'OT_ABIERTA' });
const kmMenor = (kmIngreso: number, ultimoKm: number) =>
  new BusinessRuleError(
    `El kilometraje ingresado (${kmIngreso}) es menor al último registrado (${ultimoKm}). Un ADMIN puede confirmarlo con una nota.`,
    { code: 'KM_MENOR', details: { ultimoKm } },
  );

/** API pública del módulo ordenes-trabajo (docs/02 §4). M5-P2 suma la recepción y la consulta. */
export class OrdenesTrabajoService {
  constructor(
    private readonly db: Db,
    private readonly ordenes: OrdenesTrabajoRepository,
    private readonly clientesVehiculos: ClientesVehiculosService,
    private readonly agenda: AgendaService,
    private readonly presupuestos: PresupuestosService,
  ) {}

  /**
   * Recepción del vehículo (ADMIN, docs/requisitos/02 §3): si viene de un turno, éste pasa a INGRESADO en la
   * misma transacción (OT-1). `cliente_id` queda como snapshot del titular vigente al momento (S3). El
   * kilometraje exige ser ≥ al último registrado, salvo `overrideKm` con nota (S5). 409 si el vehículo ya
   * tiene una OT abierta (I4, `ux_ot_vehiculo_abierta`).
   */
  async crear(actor: Actor, datos: OtAlta): Promise<OrdenTrabajoConHistorial> {
    let otId: number;
    try {
      otId = await this.db.transaction(async (tx) => {
        const vehiculo = await this.clientesVehiculos.vehiculoConTitularVigente(datos.vehiculoId, tx);
        if (!vehiculo) throw vehiculoInexistente();
        if (!vehiculo.titular) {
          throw new Error(`Integridad: el vehículo ${datos.vehiculoId} no tiene titular vigente.`);
        }

        const ultimoKm = await this.ordenes.ultimoKmDe(datos.vehiculoId, tx);
        let notaOverride: string | null = null;
        if (ultimoKm !== null && datos.kmIngreso < ultimoKm) {
          if (!datos.overrideKm) throw kmMenor(datos.kmIngreso, ultimoKm);
          notaOverride = datos.overrideKm.nota;
        }

        const turnoId = datos.turnoId ?? null;
        if (turnoId !== null) await this.agenda.ingresarTurno(turnoId, datos.vehiculoId, tx);

        const ot = await this.ordenes.crear(
          {
            vehiculoId: datos.vehiculoId,
            clienteId: vehiculo.titular.id,
            turnoId,
            kmIngreso: datos.kmIngreso,
            motivoIngreso: datos.motivoIngreso,
            creadoPor: actor.usuarioId,
          },
          tx,
        );

        await this.ordenes.agregarHistorial(
          {
            otId: ot.id,
            estadoAnterior: null,
            estadoNuevo: 'PENDIENTE',
            usuarioId: actor.usuarioId,
            nota: notaOverride,
          },
          tx,
        );
        return ot.id;
      });
    } catch (error) {
      // Dos recepciones simultáneas del mismo vehículo: la segunda choca con `ux_ot_vehiculo_abierta`.
      if (datosErrorPostgres(error).code === '23505') throw otAbierta();
      throw error;
    }

    return this.detalleDeOt(otId);
  }

  /** Tablero del taller (ADMIN, MECANICO): filtra por estado y mecánico, con el estado visible de cada OT. */
  async listar(
    filtros: ListarOrdenesTrabajoQuery,
  ): Promise<{ ordenes: OrdenTrabajoDetallada[]; total: number }> {
    const { filas, total } = await this.ordenes.buscar({
      estados: filtros.estado,
      mecanicoId: filtros.mecanicoId,
      page: filtros.page,
      pageSize: filtros.pageSize,
    });
    return { ordenes: await this.detallar(filas), total };
  }

  /** Una OT ajena es un 404 para un CLIENTE, igual que una inexistente (CLAUDE.md §6). */
  async obtener(actor: Actor, id: number): Promise<OrdenTrabajoConHistorial> {
    const fila = await this.ordenes.buscarPorId(id);
    if (!fila || (actor.rol === 'CLIENTE' && fila.clienteId !== actor.clienteId)) throw otInexistente();
    return this.armarConHistorial(fila);
  }

  /** Una OT recién creada, armada con todos sus datos; sin chequeo de dueño (la pide el propio `crear`). */
  private async detalleDeOt(id: number, ex: DbExecutor = this.db): Promise<OrdenTrabajoConHistorial> {
    const fila = await this.ordenes.buscarPorId(id, ex);
    if (!fila) throw new Error(`Integridad: la OT ${id} no se encontró después de crearla.`);
    return this.armarConHistorial(fila, ex);
  }

  private async armarConHistorial(fila: FilaOT, ex: DbExecutor = this.db): Promise<OrdenTrabajoConHistorial> {
    const [detallada] = await this.detallar([fila], ex);
    if (!detallada) throw new Error(`Integridad: no se pudo armar la OT ${fila.id}.`);
    const historial = await this.ordenes.historialDe(fila.id, ex);
    return { ...detallada, historial };
  }

  /** Suma al vehículo y al cliente, que viven en otro módulo, y calcula el estado visible (ADR-017). */
  private async detallar(filas: FilaOT[], ex: DbExecutor = this.db): Promise<OrdenTrabajoDetallada[]> {
    if (filas.length === 0) return [];
    const vehiculoIds = [...new Set(filas.map((ot) => ot.vehiculoId))];
    const clienteIds = [...new Set(filas.map((ot) => ot.clienteId))];
    const otIds = filas.map((ot) => ot.id);
    const [vehiculos, clientes, enCurso] = await Promise.all([
      this.clientesVehiculos.resumenesDeVehiculos(vehiculoIds, ex),
      this.clientesVehiculos.resumenesDeClientes(clienteIds, ex),
      this.presupuestos.enCursoDeOts(otIds, ex),
    ]);

    return filas.map((ot) => {
      const vehiculo = vehiculos.get(ot.vehiculoId);
      const cliente = clientes.get(ot.clienteId);
      if (!vehiculo || !cliente) {
        throw new Error(`Integridad: la OT ${ot.id} referencia un vehículo o cliente inexistente.`);
      }
      return { ot, vehiculo, cliente, estadoVisible: estadoVisibleOT(ot, enCurso.get(ot.id) ?? null) };
    });
  }
}
