import type {
  CancelarOt,
  EstadoMotorAlta,
  EstadoOT,
  EstadoVisibleOT,
  ListarOrdenesTrabajoQuery,
  OtAlta,
  PausarEsperaRepuestos,
  RespuestaPresupuesto,
} from '@taller/shared';
import {
  BusinessRuleError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import type { EventBus } from '../../shared/events';
import type { Actor, Db, DbExecutor } from '../../shared/types';
import type { AgendaService } from '../agenda/agenda.service';
import type {
  ClientesVehiculosService,
  ResumenCliente,
  ResumenVehiculo,
} from '../clientes-vehiculos/clientes-vehiculos.service';
import type { PresupuestoConDetalle, PresupuestosService } from '../presupuestos/presupuestos.service';
import { estadoVisibleOT } from './domain/estado-visible';
import { type AccionOT, siguienteEstadoOT } from './domain/ot-estados';
import type {
  FilaHistorialOT,
  FilaOT,
  NuevaOT,
  OrdenesTrabajoRepository,
} from './ordenes-trabajo.repository';
import type { FilaInspeccion, OtInspeccionesRepository } from './ot-inspecciones.repository';
import type { FilaOtItem, OtItemsRepository } from './ot-items.repository';

export interface OrdenTrabajoDetallada {
  ot: FilaOT;
  vehiculo: ResumenVehiculo;
  cliente: ResumenCliente;
  estadoVisible: EstadoVisibleOT;
  /** El presupuesto en curso de la OT (BORRADOR o EMITIDO, ADR-017); `null` si no hay uno. */
  presupuestoVigenteId: number | null;
}

export interface OrdenTrabajoConHistorial extends OrdenTrabajoDetallada {
  historial: FilaHistorialOT[];
  /** `undefined` para un CLIENTE (el mapper la omite); `null` si ADMIN/MECANICO todavía no la cargaron. */
  estadoMotor: FilaInspeccion | null | undefined;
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
const itemsAprobadosSinEjecutar = (ids: number[]) =>
  new BusinessRuleError(
    'Hay ítems aprobados sin ejecutar: cargalos como consumo real o anulalos antes de finalizar.',
    { code: 'ITEMS_APROBADOS_SIN_EJECUTAR', details: { presupuestoItemIds: ids } },
  );
const otNoModificable = () =>
  new BusinessRuleError('No se puede cargar el estado del motor de una OT entregada o cancelada.', {
    code: 'REGLA_VIOLADA',
  });
const otNoAdmitePresupuesto = (estado: EstadoOT) =>
  new BusinessRuleError(`No se puede presupuestar una OT ${ETIQUETAS_OT[estado]}.`, {
    code: 'REGLA_VIOLADA',
  });
const presupuestoInexistente = () => new NotFoundError('No existe ese presupuesto.');
const notaTelefonicaObligatoria = () =>
  new ValidationError('La nota es obligatoria para registrar una respuesta telefónica.');

const ETIQUETAS_OT: Record<EstadoOT, string> = {
  PENDIENTE: 'pendiente',
  EN_REPARACION: 'en reparación',
  ESPERA_REPUESTOS: 'en espera de repuestos',
  FINALIZADO: 'finalizada',
  ENTREGADO: 'entregada',
  CANCELADA: 'cancelada',
};
const VERBOS_OT: Record<AccionOT, string> = {
  APROBAR_PRESUPUESTO: 'aprobar el presupuesto de',
  PAUSAR_ESPERA_REPUESTOS: 'pasar a espera de repuestos',
  REANUDAR: 'reanudar',
  FINALIZAR: 'finalizar',
  ENTREGAR: 'entregar',
  CANCELAR: 'cancelar',
};
const comandoInvalido = (accion: AccionOT, estado: EstadoOT) =>
  new BusinessRuleError(`No se puede ${VERBOS_OT[accion]} una OT ${ETIQUETAS_OT[estado]}.`, {
    code: 'REGLA_VIOLADA',
  });

interface OpcionesComando {
  nota?: string | null;
  fechas?: Partial<NuevaOT>;
  completarTurno?: boolean;
  cancelarTurno?: boolean;
  /** Corre dentro de la misma transacción, después del lock y antes de escribir el nuevo estado. */
  validar?: (ot: FilaOT, tx: DbExecutor) => Promise<void>;
}

/** API pública del módulo ordenes-trabajo (docs/02 §4). M5-P3 suma los comandos y el estado del motor. */
export class OrdenesTrabajoService {
  constructor(
    private readonly db: Db,
    private readonly ordenes: OrdenesTrabajoRepository,
    private readonly inspecciones: OtInspeccionesRepository,
    private readonly otItems: OtItemsRepository,
    private readonly clientesVehiculos: ClientesVehiculosService,
    private readonly agenda: AgendaService,
    private readonly presupuestos: PresupuestosService,
    private readonly eventos: EventBus,
    // El reloj entra por constructor para fijarlo en los tests (mismo patrón que AgendaService/PresupuestosService).
    private readonly reloj: () => Date = () => new Date(),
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
            // Mismo reloj que finalizar()/entregar(): el default now() de la BD es del motor de Postgres, no
            // de la app, y un desfasaje de reloj entre ambos puede violar ck_ot_cronologia (finalizado_en >=
            // ingresado_en) si la OT se finaliza enseguida de creada.
            ingresadoEn: this.reloj(),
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

    return this.detalleDeOt(actor, otId);
  }

  /**
   * Crea el borrador de un presupuesto para esta OT (MECANICO, PR-1 de docs/requisitos/02): sólo si está
   * PENDIENTE o EN_REPARACION; 409 si ya hay uno en curso (lo traduce `PresupuestosService.crearBorrador`).
   */
  async crearPresupuesto(actor: Actor, otId: number) {
    if (actor.rol === 'CLIENTE') throw new Error('Integridad: esta acción requiere un actor de personal.');
    return this.db.transaction(async (tx) => {
      const ot = await this.otBloqueada(otId, tx);
      if (ot.estado !== 'PENDIENTE' && ot.estado !== 'EN_REPARACION') throw otNoAdmitePresupuesto(ot.estado);
      const borrador = await this.presupuestos.crearBorrador({ otId, mecanicoId: actor.empleadoId }, tx);
      // La recepción no asigna mecánico: quien arma el presupuesto queda como el de la OT ("Mis órdenes").
      if (ot.mecanicoId === null) await this.ordenes.actualizar(otId, { mecanicoId: actor.empleadoId }, tx);
      return borrador;
    });
  }

  /**
   * `GET /presupuestos/:id` (CLIENTE dueño, docs/requisitos/02 §3): 404 si la OT del presupuesto es de otro
   * cliente, igual que un presupuesto inexistente (CLAUDE.md §6). No-op para ADMIN y MECANICO. Vive acá, no en
   * `PresupuestosService`, para que las dependencias entre los dos módulos sigan siendo acíclicas (docs/02 §4)
   * — el mismo motivo por el que `responderPresupuesto` vive en este servicio y no en el otro; `presupuestos`
   * ya depende de nada de `ordenes-trabajo`, así que este chequeo entra por `GestorRespuestaPresupuesto`.
   */
  async propietarioDePresupuesto(actor: Actor, otId: number): Promise<void> {
    if (actor.rol !== 'CLIENTE') return;
    const ot = await this.ordenes.buscarPorId(otId);
    if (!ot || ot.clienteId !== actor.clienteId) throw presupuestoInexistente();
  }

  /**
   * `POST /presupuestos/:id/respuesta` (CLIENTE dueño, o ADMIN con nota telefónica obligatoria; PR-2): exige
   * una decisión por cada renglón pendiente y deriva el estado del presupuesto (lo hace `PresupuestosService`,
   * acá sólo se orquesta). En la MISMA transacción (OT-2): si queda algún renglón `APROBADO`, copia sus ítems a
   * `ot_items` y, si la OT está `PENDIENTE`, la pasa a `EN_REPARACION`; si el rechazo es total y la OT sigue
   * `PENDIENTE`, la cancela (OT-6). Una OT que ya está `EN_REPARACION` por un presupuesto previo sólo suma
   * ítems: `siguienteEstadoOT` no tiene a `APROBAR_PRESUPUESTO` ni a `CANCELAR` saliendo de ese estado, así que
   * no hace nada ahí.
   *
   * Vive acá, y no en `PresupuestosService`, para que las dependencias entre los dos módulos sigan siendo
   * acíclicas (docs/02 §4): esta OT ya depende de Presupuestos, nunca al revés.
   */
  async responderPresupuesto(
    actor: Actor,
    presupuestoId: number,
    datos: RespuestaPresupuesto,
  ): Promise<PresupuestoConDetalle> {
    const { otId, estadoAnterior, estadoNuevo } = await this.db.transaction(async (tx) => {
      const presupuesto = await this.presupuestos.presupuestoBloqueado(presupuestoId, tx);
      const ot = await this.otBloqueada(presupuesto.otId, tx);
      if (actor.rol === 'CLIENTE' && ot.clienteId !== actor.clienteId) throw presupuestoInexistente();
      if (actor.rol !== 'CLIENTE' && !datos.nota) throw notaTelefonicaObligatoria();

      const { renglonesAprobadosConItems, totalmenteRechazado } = await this.presupuestos.aplicarRespuesta(
        presupuesto,
        datos,
        actor,
        tx,
      );

      let siguiente: EstadoOT | null = null;
      if (renglonesAprobadosConItems.length > 0) {
        siguiente = siguienteEstadoOT(ot.estado, 'APROBAR_PRESUPUESTO');
        for (const { renglon, item } of renglonesAprobadosConItems) {
          await this.otItems.crear(
            {
              otId: ot.id,
              presupuestoItemId: item.id,
              subsistemaId: renglon.subsistemaId,
              tipo: item.tipo,
              repuestoId: item.repuestoId,
              descripcion: item.descripcion,
              cantidad: item.cantidad,
              precioUnitario: item.precioUnitario,
              registradoPor: actor.usuarioId,
            },
            tx,
          );
        }
      } else if (totalmenteRechazado) {
        siguiente = siguienteEstadoOT(ot.estado, 'CANCELAR');
      }

      if (siguiente) {
        await this.ordenes.actualizar(ot.id, { estado: siguiente }, tx);
        await this.ordenes.agregarHistorial(
          {
            otId: ot.id,
            estadoAnterior: ot.estado,
            estadoNuevo: siguiente,
            usuarioId: actor.usuarioId,
            nota: totalmenteRechazado ? 'Rechazo total del presupuesto.' : null,
          },
          tx,
        );
        // El rechazo total cancela la OT: su turno no puede quedar INGRESADO.
        if (siguiente === 'CANCELADA' && ot.turnoId !== null) {
          await this.agenda.cancelarIngresoDeTurno(ot.turnoId, tx);
        }
      }

      return { otId: ot.id, estadoAnterior: ot.estado, estadoNuevo: siguiente ?? ot.estado };
    });

    const detalle = await this.presupuestos.obtenerDetalle(presupuestoId);
    this.eventos.publicar({
      tipo: 'presupuesto.respondido',
      presupuestoId,
      estado: detalle.presupuesto.estado,
    });
    if (estadoAnterior !== estadoNuevo) {
      this.eventos.publicar({ tipo: 'ot.estado_cambiado', otId, desde: estadoAnterior, hacia: estadoNuevo });
    }
    return detalle;
  }

  // --- Comandos de estado (MECANICO: pausar/reanudar/finalizar; ADMIN: entregar/cancelar) ---

  /** OT-3: sub-fase de EN_REPARACION. El motivo es obligatorio y queda como nota del historial. */
  pausarEsperaRepuestos(
    actor: Actor,
    id: number,
    datos: PausarEsperaRepuestos,
  ): Promise<OrdenTrabajoConHistorial> {
    const nota = datos.fechaEstimada
      ? `${datos.motivo} (repuesto estimado para ${datos.fechaEstimada})`
      : datos.motivo;
    return this.ejecutarComando(id, 'PAUSAR_ESPERA_REPUESTOS', actor, { nota });
  }

  /** OT-3: sólo vuelve a EN_REPARACION, nunca directo a FINALIZADO. */
  reanudar(actor: Actor, id: number): Promise<OrdenTrabajoConHistorial> {
    return this.ejecutarComando(id, 'REANUDAR', actor);
  }

  /**
   * OT-4: ningún renglón `APROBADO` de cualquier presupuesto de la OT puede quedar sin su `ot_item`. El turno,
   * si hay uno, pasa a COMPLETADO en la misma transacción.
   */
  finalizar(actor: Actor, id: number): Promise<OrdenTrabajoConHistorial> {
    return this.ejecutarComando(id, 'FINALIZAR', actor, {
      fechas: { finalizadoEn: this.reloj() },
      completarTurno: true,
      validar: async (ot, tx) => {
        const aprobados = await this.presupuestos.itemsAprobadosDeOt(ot.id, tx);
        if (aprobados.length === 0) return;
        const ejecutados = await this.otItems.presupuestoItemIdsEjecutados(aprobados, tx);
        const sinEjecutar = aprobados.filter((itemId) => !ejecutados.has(itemId));
        if (sinEjecutar.length > 0) throw itemsAprobadosSinEjecutar(sinEjecutar);
      },
    });
  }

  /** OT-5: el mostrador entrega y cobra; exige haber finalizado antes (lo refuerza también `ck_ot_entregada`). */
  entregar(actor: Actor, id: number): Promise<OrdenTrabajoConHistorial> {
    return this.ejecutarComando(id, 'ENTREGAR', actor, { fechas: { entregadoEn: this.reloj() } });
  }

  /** Sólo desde PENDIENTE, con motivo obligatorio (OT-6 la dispara también automáticamente desde M5-P5). */
  cancelar(actor: Actor, id: number, datos: CancelarOt): Promise<OrdenTrabajoConHistorial> {
    return this.ejecutarComando(id, 'CANCELAR', actor, { nota: datos.motivo, cancelarTurno: true });
  }

  /** `SELECT … FOR UPDATE`, valida la transición con `domain/ot-estados.ts`, historial y evento post-commit. */
  private async ejecutarComando(
    id: number,
    accion: AccionOT,
    actor: Actor,
    opciones: OpcionesComando = {},
  ): Promise<OrdenTrabajoConHistorial> {
    const { desde, hacia } = await this.db.transaction(async (tx) => {
      const ot = await this.otBloqueada(id, tx);
      const siguiente = siguienteEstadoOT(ot.estado, accion);
      if (!siguiente) throw comandoInvalido(accion, ot.estado);
      if (opciones.validar) await opciones.validar(ot, tx);

      await this.ordenes.actualizar(id, { estado: siguiente, ...opciones.fechas }, tx);
      await this.ordenes.agregarHistorial(
        {
          otId: id,
          estadoAnterior: ot.estado,
          estadoNuevo: siguiente,
          usuarioId: actor.usuarioId,
          nota: opciones.nota ?? null,
        },
        tx,
      );
      if (opciones.completarTurno && ot.turnoId !== null) await this.agenda.completarTurno(ot.turnoId, tx);
      if (opciones.cancelarTurno && ot.turnoId !== null) {
        await this.agenda.cancelarIngresoDeTurno(ot.turnoId, tx);
      }

      return { desde: ot.estado, hacia: siguiente };
    });

    this.eventos.publicar({ tipo: 'ot.estado_cambiado', otId: id, desde, hacia });
    return this.detalleDeOt(actor, id);
  }

  // --- Estado del motor (OT-7, ADR-020): informativo, no toca la máquina de estados ni el historial ---

  /**
   * Crea o reemplaza la inspección de ingreso (MECANICO, ADMIN) mientras la OT no esté ENTREGADO ni CANCELADA.
   * `SELECT … FOR UPDATE` sobre la OT evita una carrera con `entregar`/`cancelar`.
   */
  async actualizarEstadoMotor(actor: Actor, id: number, datos: EstadoMotorAlta): Promise<FilaInspeccion> {
    return this.db.transaction(async (tx) => {
      const ot = await this.otBloqueada(id, tx);
      if (ot.estado === 'ENTREGADO' || ot.estado === 'CANCELADA') throw otNoModificable();
      return this.inspecciones.guardar(
        {
          otId: id,
          temperaturaRefrigeranteC: datos.temperaturaRefrigeranteC,
          presionAceiteBar: datos.presionAceiteBar.toFixed(1),
          voltajeBateriaV: datos.voltajeBateriaV.toFixed(1),
          codigosObd: datos.codigosObd,
          registradoPor: actor.usuarioId,
        },
        tx,
      );
    });
  }

  // --- Consulta ---

  /**
   * Tablero del taller (ADMIN, MECANICO) o "mis órdenes" de un CLIENTE (docs/plan/M5-ordenes-presupuestos.md
   * M5-P8, `/cliente/ordenes`): filtra por estado y mecánico para el taller; un CLIENTE sólo ve las suyas, sin
   * importar qué pida (CLAUDE.md §6), así que `estado`/`mecanicoId` se ignoran para ese rol.
   */
  async listar(
    actor: Actor,
    filtros: ListarOrdenesTrabajoQuery,
  ): Promise<{ ordenes: OrdenTrabajoDetallada[]; total: number }> {
    const { filas, total } = await this.ordenes.buscar({
      estados: actor.rol === 'CLIENTE' ? undefined : filtros.estado,
      mecanicoId: actor.rol === 'CLIENTE' ? undefined : filtros.mecanicoId,
      clienteId: actor.rol === 'CLIENTE' ? actor.clienteId : undefined,
      page: filtros.page,
      pageSize: filtros.pageSize,
    });
    return { ordenes: await this.detallar(filas), total };
  }

  /** Una OT ajena es un 404 para un CLIENTE, igual que una inexistente (CLAUDE.md §6). */
  async obtener(actor: Actor, id: number): Promise<OrdenTrabajoConHistorial> {
    const fila = await this.ordenes.buscarPorId(id);
    if (!fila || (actor.rol === 'CLIENTE' && fila.clienteId !== actor.clienteId)) throw otInexistente();
    return this.armarConHistorial(actor, fila);
  }

  /** Los consumos reales de la OT, para `OrdenTrabajoPdf` (M5-P9). Sin chequeo de dueño: lo hace `obtener`. */
  itemsDeOt(otId: number): Promise<FilaOtItem[]> {
    return this.otItems.listarDeOt(otId);
  }

  /** OT con vehículo y cliente, sin historial ni chequeo de dueño: lo usan los suscriptores de eventos. */
  async detalleBasico(otId: number, ex: DbExecutor = this.db): Promise<OrdenTrabajoDetallada> {
    const fila = await this.ordenes.buscarPorId(otId, ex);
    if (!fila) throw new Error(`Integridad: la OT ${otId} no se encontró.`);
    const [detallada] = await this.detallar([fila], ex);
    if (!detallada) throw new Error(`Integridad: no se pudo armar la OT ${otId}.`);
    return detallada;
  }

  /** Suma de `ot_items.subtotal` calculada en SQL (nunca en JS), para el total del PDF. */
  totalDeItemsDeOt(otId: number): Promise<string> {
    return this.otItems.totalDe(otId);
  }

  /** Una OT recién creada o recién transicionada, armada con todos sus datos; sin chequeo de dueño. */
  private async detalleDeOt(
    actor: Actor,
    id: number,
    ex: DbExecutor = this.db,
  ): Promise<OrdenTrabajoConHistorial> {
    const fila = await this.ordenes.buscarPorId(id, ex);
    if (!fila) throw new Error(`Integridad: la OT ${id} no se encontró después de escribirla.`);
    return this.armarConHistorial(actor, fila, ex);
  }

  private async otBloqueada(id: number, tx: DbExecutor): Promise<FilaOT> {
    const ot = await this.ordenes.buscarPorId(id, tx, { bloquear: true });
    if (!ot) throw otInexistente();
    return ot;
  }

  private async armarConHistorial(
    actor: Actor,
    fila: FilaOT,
    ex: DbExecutor = this.db,
  ): Promise<OrdenTrabajoConHistorial> {
    const [detallada] = await this.detallar([fila], ex);
    if (!detallada) throw new Error(`Integridad: no se pudo armar la OT ${fila.id}.`);
    const [historial, estadoMotor] = await Promise.all([
      this.ordenes.historialDe(fila.id, ex),
      this.estadoMotorPara(actor, fila.id, ex),
    ]);
    return { ...detallada, historial, estadoMotor };
  }

  /** `undefined` para un CLIENTE (el mapper la omite); el resto ve la inspección cargada, o `null`. */
  private async estadoMotorPara(
    actor: Actor,
    otId: number,
    ex: DbExecutor,
  ): Promise<FilaInspeccion | null | undefined> {
    if (actor.rol === 'CLIENTE') return undefined;
    return this.inspecciones.buscarPorOt(otId, ex);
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
      const vigente = enCurso.get(ot.id) ?? null;
      return {
        ot,
        vehiculo,
        cliente,
        estadoVisible: estadoVisibleOT(ot, vigente),
        presupuestoVigenteId: vigente?.id ?? null,
      };
    });
  }
}
