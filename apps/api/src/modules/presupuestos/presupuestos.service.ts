import type { ItemAlta, ItemEdicion, RenglonAlta, RenglonEdicion } from '@taller/shared';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import { fechaLocalDe } from '../../shared/time';
import type { Db, DbExecutor } from '../../shared/types';
import type { CatalogoService } from '../catalogo/catalogo.service';
import type { FilaItemPresupuesto, ItemsPresupuestoRepository } from './items.repository';
import type { FilaPresupuesto, NuevoPresupuesto, PresupuestosRepository } from './presupuestos.repository';
import type { FilaRenglon, RenglonesRepository } from './renglones.repository';

export interface RenglonConItems {
  renglon: FilaRenglon;
  items: FilaItemPresupuesto[];
}

export interface PresupuestoConDetalle {
  presupuesto: FilaPresupuesto;
  renglones: RenglonConItems[];
  totales: {
    totalGeneral: string;
    totalRojo: string;
    totalAmarillo: string;
    totalVerde: string;
    totalRepuestos: string;
    totalManoObra: string;
    totalAprobado: string;
  };
}

const TOTALES_EN_CERO = {
  totalGeneral: '0.00',
  totalRojo: '0.00',
  totalAmarillo: '0.00',
  totalVerde: '0.00',
  totalRepuestos: '0.00',
  totalManoObra: '0.00',
  totalAprobado: '0.00',
};

const presupuestoInexistente = () => new NotFoundError('No existe ese presupuesto.');
const presupuestoNoEditable = () =>
  new BusinessRuleError('No se puede modificar un presupuesto que no está en borrador.', {
    code: 'REGLA_VIOLADA',
  });
const presupuestoEnCurso = () =>
  new ConflictError('Esa OT ya tiene un presupuesto en curso.', { code: 'PRESUPUESTO_EN_CURSO' });
const renglonInexistente = () => new NotFoundError('No existe ese renglón.');
const itemInexistente = () => new NotFoundError('No existe ese ítem.');
const subsistemaInexistente = () => new NotFoundError('No existe ese subsistema.');
const repuestoInexistente = () => new NotFoundError('No existe ese repuesto.');
const ordenEnUso = () => new ConflictError('Ya hay un renglón con ese orden.', { code: 'ORDEN_EN_USO' });

/**
 * API pública del módulo presupuestos (docs/02 §4). M5-P4 suma el borrador: renglones, ítems (con el precio
 * siempre como snapshot, PR-4) y la lectura con los totales de `v_presupuesto_totales`.
 */
export class PresupuestosService {
  constructor(
    private readonly db: Db,
    private readonly presupuestos: PresupuestosRepository,
    private readonly renglones: RenglonesRepository,
    private readonly items: ItemsPresupuestoRepository,
    private readonly catalogo: CatalogoService,
    // El reloj entra por constructor para fijarlo en los tests.
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  /**
   * Un presupuesto vale hasta el final de su `valido_hasta`. "Hoy" es el día del taller, no el de la base: entre
   * las 21:00 y la medianoche locales en UTC ya es mañana, y se vencería con horas de anticipación.
   */
  async vencerPresupuestosVencidos(): Promise<number> {
    const { zonaHoraria } = await this.catalogo.obtenerConfiguracion();
    return this.presupuestos.vencerEmitidosVencidos(fechaLocalDe(this.reloj(), zonaHoraria));
  }

  /** El presupuesto en curso de una OT, para `estadoVisibleOT` (ADR-017); `null` si no hay uno. */
  enCursoDeOt(otId: number, ex?: DbExecutor): Promise<FilaPresupuesto | null> {
    return this.presupuestos.enCursoDeOt(otId, ex);
  }

  /** Igual que `enCursoDeOt`, para varias OT a la vez (tablero del taller). */
  enCursoDeOts(otIds: number[], ex?: DbExecutor): Promise<Map<number, FilaPresupuesto>> {
    return this.presupuestos.enCursoDeOts(otIds, ex);
  }

  /** Ids de ítems aprobados de la OT, para que `OrdenesTrabajoService.finalizar` exija su ejecución (OT-4). */
  itemsAprobadosDeOt(otId: number, ex?: DbExecutor): Promise<number[]> {
    return this.presupuestos.itemsAprobadosDeOt(otId, ex);
  }

  /**
   * Crea el borrador de una OT (docs/requisitos/02 PR-1): 409 si ya hay uno en curso (`ux_presupuesto_en_curso`).
   * La llama `OrdenesTrabajoService.crearPresupuesto`, que ya validó el estado de la OT con su propio lock.
   */
  async crearBorrador(datos: NuevoPresupuesto, ex: DbExecutor = this.db): Promise<FilaPresupuesto> {
    try {
      return await this.presupuestos.crear(datos, ex);
    } catch (error) {
      if (datosErrorPostgres(error).code === '23505') throw presupuestoEnCurso();
      throw error;
    }
  }

  /** `GET /presupuestos/:id`: renglones con sus ítems y los totales de `v_presupuesto_totales` (PR-5). */
  async obtenerDetalle(id: number): Promise<PresupuestoConDetalle> {
    const presupuesto = await this.presupuestos.buscarPorId(id);
    if (!presupuesto) throw presupuestoInexistente();
    return this.armarDetalle(presupuesto);
  }

  // --- Renglones (sólo mientras el presupuesto esté BORRADOR, PR-1) ---

  async crearRenglon(presupuestoId: number, datos: RenglonAlta): Promise<PresupuestoConDetalle> {
    try {
      return await this.db.transaction(async (tx) => {
        const presupuesto = await this.presupuestoBorradorBloqueado(presupuestoId, tx);
        await this.subsistemaActivo(datos.subsistemaId, tx);
        const orden = datos.orden ?? (await this.renglones.siguienteOrden(presupuestoId, tx));
        await this.renglones.crear(
          {
            presupuestoId,
            orden,
            descripcion: datos.descripcion,
            subsistemaId: datos.subsistemaId,
            criticidad: datos.criticidad,
          },
          tx,
        );
        return this.armarDetalle(presupuesto, tx);
      });
    } catch (error) {
      if (datosErrorPostgres(error).code === '23505') throw ordenEnUso();
      throw error;
    }
  }

  async editarRenglon(
    presupuestoId: number,
    renglonId: number,
    cambios: RenglonEdicion,
  ): Promise<PresupuestoConDetalle> {
    try {
      return await this.db.transaction(async (tx) => {
        const presupuesto = await this.presupuestoBorradorBloqueado(presupuestoId, tx);
        await this.renglonDePresupuesto(presupuestoId, renglonId, tx);
        if (cambios.subsistemaId !== undefined) await this.subsistemaActivo(cambios.subsistemaId, tx);
        await this.renglones.actualizar(renglonId, cambios, tx);
        return this.armarDetalle(presupuesto, tx);
      });
    } catch (error) {
      if (datosErrorPostgres(error).code === '23505') throw ordenEnUso();
      throw error;
    }
  }

  /** Sus ítems se van con él (`ON DELETE CASCADE`). */
  async eliminarRenglon(presupuestoId: number, renglonId: number): Promise<PresupuestoConDetalle> {
    return this.db.transaction(async (tx) => {
      const presupuesto = await this.presupuestoBorradorBloqueado(presupuestoId, tx);
      await this.renglonDePresupuesto(presupuestoId, renglonId, tx);
      await this.renglones.eliminar(renglonId, tx);
      return this.armarDetalle(presupuesto, tx);
    });
  }

  // --- Ítems (sólo mientras el presupuesto esté BORRADOR, PR-1) ---

  /**
   * `precio_unitario` siempre es un snapshot (PR-4): para MANO_OBRA sale de `tarifa_hora_mano_obra` vigente
   * en este instante, y para un REPUESTO del catálogo, de su `precio_referencia`. Un cambio posterior de la
   * tarifa o del catálogo nunca altera lo ya cargado.
   */
  async crearItem(presupuestoId: number, renglonId: number, datos: ItemAlta): Promise<PresupuestoConDetalle> {
    return this.db.transaction(async (tx) => {
      const presupuesto = await this.presupuestoBorradorBloqueado(presupuestoId, tx);
      await this.renglonDePresupuesto(presupuestoId, renglonId, tx);
      const { descripcion, precioUnitario, repuestoId } = await this.snapshotDeItem(datos, tx);
      await this.items.crear(
        {
          renglonId,
          tipo: datos.tipo,
          repuestoId,
          descripcion,
          cantidad: datos.cantidad.toFixed(2),
          precioUnitario,
        },
        tx,
      );
      return this.armarDetalle(presupuesto, tx);
    });
  }

  async editarItem(
    presupuestoId: number,
    renglonId: number,
    itemId: number,
    cambios: ItemEdicion,
  ): Promise<PresupuestoConDetalle> {
    return this.db.transaction(async (tx) => {
      const presupuesto = await this.presupuestoBorradorBloqueado(presupuestoId, tx);
      await this.renglonDePresupuesto(presupuestoId, renglonId, tx);
      await this.itemDeRenglon(renglonId, itemId, tx);
      await this.items.actualizar(
        itemId,
        {
          ...(cambios.cantidad === undefined ? {} : { cantidad: cambios.cantidad.toFixed(2) }),
          ...(cambios.descripcion === undefined ? {} : { descripcion: cambios.descripcion }),
        },
        tx,
      );
      return this.armarDetalle(presupuesto, tx);
    });
  }

  async eliminarItem(
    presupuestoId: number,
    renglonId: number,
    itemId: number,
  ): Promise<PresupuestoConDetalle> {
    return this.db.transaction(async (tx) => {
      const presupuesto = await this.presupuestoBorradorBloqueado(presupuestoId, tx);
      await this.renglonDePresupuesto(presupuestoId, renglonId, tx);
      await this.itemDeRenglon(renglonId, itemId, tx);
      await this.items.eliminar(itemId, tx);
      return this.armarDetalle(presupuesto, tx);
    });
  }

  // --- Helpers privados ---

  /** El presupuesto con `FOR UPDATE`; serializa cualquier otra escritura (renglones, ítems, futura emisión). */
  private async presupuestoBorradorBloqueado(id: number, tx: DbExecutor): Promise<FilaPresupuesto> {
    const presupuesto = await this.presupuestos.buscarPorId(id, tx, { bloquear: true });
    if (!presupuesto) throw presupuestoInexistente();
    if (presupuesto.estado !== 'BORRADOR') throw presupuestoNoEditable();
    return presupuesto;
  }

  /** Un renglón ajeno a `presupuestoId` es un 404, igual que uno inexistente. */
  private async renglonDePresupuesto(
    presupuestoId: number,
    renglonId: number,
    tx: DbExecutor,
  ): Promise<FilaRenglon> {
    const renglon = await this.renglones.buscarPorId(renglonId, tx);
    if (!renglon || renglon.presupuestoId !== presupuestoId) throw renglonInexistente();
    return renglon;
  }

  /** Un ítem ajeno a `renglonId` es un 404, igual que uno inexistente. */
  private async itemDeRenglon(
    renglonId: number,
    itemId: number,
    tx: DbExecutor,
  ): Promise<FilaItemPresupuesto> {
    const item = await this.items.buscarPorId(itemId, tx);
    if (!item || item.renglonId !== renglonId) throw itemInexistente();
    return item;
  }

  private async subsistemaActivo(id: number, ex: DbExecutor) {
    const subsistema = await this.catalogo.obtenerSubsistemaActivo(id, ex);
    if (!subsistema) throw subsistemaInexistente();
    return subsistema;
  }

  private async snapshotDeItem(
    datos: ItemAlta,
    tx: DbExecutor,
  ): Promise<{ descripcion: string; precioUnitario: string; repuestoId: number | null }> {
    if (datos.tipo === 'MANO_OBRA') {
      const { tarifaHoraManoObra } = await this.catalogo.obtenerConfiguracion(tx);
      return {
        descripcion: datos.descripcion ?? 'Mano de obra',
        precioUnitario: tarifaHoraManoObra,
        repuestoId: null,
      };
    }
    if (datos.repuestoId !== undefined) {
      const repuesto = await this.catalogo.obtenerRepuestoActivo(datos.repuestoId, tx);
      if (!repuesto) throw repuestoInexistente();
      return {
        descripcion: repuesto.descripcion,
        precioUnitario: repuesto.precioReferencia,
        repuestoId: repuesto.id,
      };
    }
    // El superRefine de itemAltaSchema ya garantizó descripcion y precioUnitario juntos para un repuesto libre.
    return {
      descripcion: datos.descripcion as string,
      precioUnitario: datos.precioUnitario as string,
      repuestoId: null,
    };
  }

  private async armarDetalle(
    presupuesto: FilaPresupuesto,
    ex: DbExecutor = this.db,
  ): Promise<PresupuestoConDetalle> {
    const renglonesFilas = await this.renglones.listarDePresupuesto(presupuesto.id, ex);
    const items = await this.items.listarDeRenglones(
      renglonesFilas.map((renglon) => renglon.id),
      ex,
    );
    const itemsPorRenglon = new Map<number, FilaItemPresupuesto[]>();
    for (const item of items) {
      const lista = itemsPorRenglon.get(item.renglonId) ?? [];
      lista.push(item);
      itemsPorRenglon.set(item.renglonId, lista);
    }
    const totales = await this.presupuestos.totalesDe(presupuesto.id, ex);
    return {
      presupuesto,
      renglones: renglonesFilas.map((renglon) => ({ renglon, items: itemsPorRenglon.get(renglon.id) ?? [] })),
      totales: totales ?? TOTALES_EN_CERO,
    };
  }
}
