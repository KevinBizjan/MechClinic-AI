import { randomUUID } from 'node:crypto';
import type { AdjuntoAlta, EstadoOT, ItemObservaciones, NotaCorreccionAlta } from '@taller/shared';
import {
  AppError,
  BusinessRuleError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error';
import type { StorageClient } from '../../shared/storage';
import { TTL_URL_FIRMADA_SEGUNDOS } from '../../shared/storage';
import type { Actor, Db, DbExecutor } from '../../shared/types';
import type { CatalogoService, ResumenSubsistema } from '../catalogo/catalogo.service';
import type { ClientesVehiculosService } from '../clientes-vehiculos/clientes-vehiculos.service';
import {
  detectarTipoImagen,
  EXTENSION_POR_TIPO,
  MAXIMO_ADJUNTOS_POR_ITEM,
  TAMANIO_MAXIMO_ADJUNTO_BYTES,
} from './domain/imagenes';
import type { FilaOT, OrdenesTrabajoRepository } from './ordenes-trabajo.repository';
import type { FilaAdjunto, OtAdjuntosRepository } from './ot-adjuntos.repository';
import type { FilaOtItem, OtItemsRepository } from './ot-items.repository';
import type { FilaNotaCorreccion, OtNotasCorreccionRepository } from './ot-notas-correccion.repository';

/** El archivo que dejó multer en memoria. */
export interface ArchivoSubido {
  buffer: Buffer;
  /** Lo que declaró el cliente; no se usa para decidir (H-6): manda lo que dicen los bytes. */
  mimetype: string;
}

export type AdjuntoConUrl = FilaAdjunto & { url: string; urlVenceEn: Date };

export interface ItemDeOt {
  item: FilaOtItem;
  subsistema: ResumenSubsistema;
  adjuntosCount: number;
}

export interface ItemsDeOt {
  ot: FilaOT;
  /** `false` con la OT entregada o cancelada: ni observaciones ni fotos (H-2, H-3). */
  editable: boolean;
  items: ItemDeOt[];
}

export interface ItemDeServicio {
  item: FilaOtItem;
  subsistema: ResumenSubsistema;
  adjuntos: AdjuntoConUrl[];
  notasCorreccion: FilaNotaCorreccion[];
}

export interface ServicioEntregado {
  ot: FilaOT;
  items: ItemDeServicio[];
}

export interface HistorialDeVehiculo {
  /** `max(km_ingreso)` de todas las OTs del vehículo, abiertas o no (docs/03 §4). */
  kmActual: number | null;
  /** De la entrega más reciente a la más antigua. */
  servicios: ServicioEntregado[];
}

const otInexistente = () => new NotFoundError('No existe esa orden de trabajo.');
const itemInexistente = () => new NotFoundError('No existe ese ítem en la orden de trabajo.');
// H-3: una vez entregada, el registro clínico no se toca; se corrige por adición.
const otCerrada = (estado: EstadoOT) =>
  new ConflictError(
    estado === 'ENTREGADO'
      ? 'La orden ya fue entregada: no se editan observaciones ni fotos. Agregá una nota de corrección.'
      : 'La orden está cancelada: no admite cambios.',
    { code: estado === 'ENTREGADO' ? 'OT_ENTREGADA' : 'OT_CANCELADA' },
  );
const otNoEntregada = () =>
  new ConflictError(
    'Sólo se agregan notas de corrección a una orden entregada; antes, editá la observación.',
    {
      code: 'OT_NO_ENTREGADA',
    },
  );
const limiteDeAdjuntos = () =>
  new BusinessRuleError(`Un ítem admite hasta ${MAXIMO_ADJUNTOS_POR_ITEM} fotos.`, {
    code: 'LIMITE_ADJUNTOS',
  });
const archivoInvalido = () =>
  new AppError(415, 'TIPO_ARCHIVO_NO_PERMITIDO', 'Sólo se aceptan imágenes JPG, PNG o WebP.');
const archivoGrande = () => new AppError(413, 'ARCHIVO_DEMASIADO_GRANDE', 'La imagen supera los 5 MB.');
const sinArchivo = () => new ValidationError('Falta el archivo en el campo "archivo".');

const estaAbierta = (estado: EstadoOT) => estado !== 'ENTREGADO' && estado !== 'CANCELADA';

/**
 * Ítems de una OT con sus observaciones, fotos y notas de corrección (M6-P2, docs/requisitos/03 H-2, H-3 y H-6).
 * Forma parte del módulo ordenes-trabajo: las tablas `ot_item_adjuntos` y `ot_notas_correccion` cuelgan de
 * `ot_items`. El historial clínico lee de acá, por la API pública, y nunca de los repositorios.
 */
export class OtItemsService {
  constructor(
    private readonly db: Db,
    private readonly ordenes: OrdenesTrabajoRepository,
    private readonly items: OtItemsRepository,
    private readonly adjuntos: OtAdjuntosRepository,
    private readonly notas: OtNotasCorreccionRepository,
    private readonly storage: StorageClient,
    private readonly clientesVehiculos: ClientesVehiculosService,
    private readonly catalogo: CatalogoService,
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  /** `GET /ordenes-trabajo/:id/items`. */
  async listarItems(actor: Actor, otId: number): Promise<ItemsDeOt> {
    const ot = await this.otVisible(actor, otId);
    const filas = await this.items.listarDeOts([otId]);
    const [subsistemas, conteos] = await Promise.all([
      this.catalogo.resumenesDeSubsistemas([...new Set(filas.map((fila) => fila.subsistemaId))]),
      this.adjuntos.contarPorItems(filas.map((fila) => fila.id)),
    ]);
    return {
      ot,
      editable: estaAbierta(ot.estado),
      items: filas.map((item) => ({
        item,
        subsistema: this.subsistemaDe(subsistemas, item),
        adjuntosCount: conteos.get(item.id) ?? 0,
      })),
    };
  }

  /** `PATCH /ordenes-trabajo/:id/items/:itemId` (H-2): sólo con la OT abierta. */
  async editarObservaciones(otId: number, itemId: number, datos: ItemObservaciones): Promise<FilaOtItem> {
    return this.db.transaction(async (tx) => {
      const ot = await this.otBloqueada(otId, tx);
      if (!estaAbierta(ot.estado)) throw otCerrada(ot.estado);
      await this.itemDeOt(otId, itemId, tx);
      return this.items.actualizarDescripcion(itemId, datos.descripcion, tx);
    });
  }

  /**
   * `POST /ordenes-trabajo/:id/items/:itemId/adjuntos` (H-2, H-6). Todas las validaciones corren antes de la
   * llamada al bucket, así que un archivo rechazado no gasta cuota; y si la base falla después de subirlo, se
   * borra el objeto para no dejar basura sin referencia.
   */
  async subirAdjunto(
    actor: Actor,
    otId: number,
    itemId: number,
    archivo: ArchivoSubido | undefined,
    datos: AdjuntoAlta,
  ): Promise<AdjuntoConUrl> {
    if (!archivo) throw sinArchivo();
    // Multer ya cortó por tamaño; se repite acá porque el servicio no debe depender de cómo llegó el buffer.
    if (archivo.buffer.length > TAMANIO_MAXIMO_ADJUNTO_BYTES) throw archivoGrande();
    const tipo = detectarTipoImagen(archivo.buffer);
    if (!tipo) throw archivoInvalido();

    const key = `ot/${otId}/items/${itemId}/${randomUUID()}.${EXTENSION_POR_TIPO[tipo]}`;
    const fila = await this.db.transaction(async (tx) => {
      // El lock sobre la OT serializa las subidas de una misma orden: dos fotos simultáneas no pasan el tope juntas.
      const ot = await this.otBloqueada(otId, tx);
      if (!estaAbierta(ot.estado)) throw otCerrada(ot.estado);
      await this.itemDeOt(otId, itemId, tx);
      if ((await this.adjuntos.contarDeItem(itemId, tx)) >= MAXIMO_ADJUNTOS_POR_ITEM)
        throw limiteDeAdjuntos();

      await this.storage.subir(archivo.buffer, key, tipo);
      try {
        return await this.adjuntos.crear(
          {
            otItemId: itemId,
            tipo: datos.tipo,
            storageKey: key,
            contentType: tipo,
            tamanioBytes: archivo.buffer.length,
            descripcion: datos.descripcion ?? null,
            subidoPor: actor.usuarioId,
          },
          tx,
        );
      } catch (error) {
        await this.storage.eliminar(key);
        throw error;
      }
    });
    return this.conUrl(fila);
  }

  /** `GET /ordenes-trabajo/:id/items/:itemId/adjuntos`: URLs firmadas, con autorización por propiedad. */
  async listarAdjuntos(actor: Actor, otId: number, itemId: number): Promise<AdjuntoConUrl[]> {
    await this.otVisible(actor, otId);
    await this.itemDeOt(otId, itemId);
    const filas = await this.adjuntos.listarDeItems([itemId]);
    return Promise.all(filas.map((fila) => this.conUrl(fila)));
  }

  /** `POST /ordenes-trabajo/:id/items/:itemId/notas-correccion` (ADMIN, H-3): sólo con la OT entregada. */
  async agregarNotaCorreccion(
    actor: Actor,
    otId: number,
    itemId: number,
    datos: NotaCorreccionAlta,
  ): Promise<FilaNotaCorreccion> {
    return this.db.transaction(async (tx) => {
      const ot = await this.otBloqueada(otId, tx);
      if (ot.estado !== 'ENTREGADO') throw otNoEntregada();
      await this.itemDeOt(otId, itemId, tx);
      return this.notas.crear({ otItemId: itemId, texto: datos.texto, creadoPor: actor.usuarioId }, tx);
    });
  }

  /**
   * Los servicios entregados de un vehículo con sus ítems, fotos y notas, más el km actual (H-1: sólo OTs
   * `ENTREGADO`). Sin chequeo de propiedad: lo hace `HistorialService` antes de llamar.
   */
  async historialDeVehiculo(vehiculoId: number): Promise<HistorialDeVehiculo> {
    const [ordenes, kmActual] = await Promise.all([
      this.ordenes.entregadasDeVehiculo(vehiculoId),
      this.ordenes.ultimoKmDe(vehiculoId),
    ]);
    const filas = await this.items.listarDeOts(ordenes.map((ot) => ot.id));
    const itemIds = filas.map((fila) => fila.id);
    const [subsistemas, adjuntos, notas] = await Promise.all([
      this.catalogo.resumenesDeSubsistemas([...new Set(filas.map((fila) => fila.subsistemaId))]),
      this.adjuntos.listarDeItems(itemIds),
      this.notas.listarDeItems(itemIds),
    ]);
    const adjuntosConUrl = await Promise.all(adjuntos.map((fila) => this.conUrl(fila)));

    const porItem = <T extends { otItemId: number }>(filasDeItems: T[]) => {
      const mapa = new Map<number, T[]>();
      for (const fila of filasDeItems) mapa.set(fila.otItemId, [...(mapa.get(fila.otItemId) ?? []), fila]);
      return mapa;
    };
    const adjuntosPorItem = porItem(adjuntosConUrl);
    const notasPorItem = porItem(notas);

    const servicios = ordenes.map((ot) => ({
      ot,
      items: filas
        .filter((fila) => fila.otId === ot.id)
        .map((item) => ({
          item,
          subsistema: this.subsistemaDe(subsistemas, item),
          adjuntos: adjuntosPorItem.get(item.id) ?? [],
          notasCorreccion: notasPorItem.get(item.id) ?? [],
        })),
    }));
    return { kmActual, servicios };
  }

  private subsistemaDe(subsistemas: Map<number, ResumenSubsistema>, item: FilaOtItem): ResumenSubsistema {
    const subsistema = subsistemas.get(item.subsistemaId);
    if (!subsistema) throw new Error(`Integridad: el ítem ${item.id} referencia un subsistema inexistente.`);
    return subsistema;
  }

  private async conUrl(fila: FilaAdjunto): Promise<AdjuntoConUrl> {
    const url = await this.storage.urlFirmada(fila.storageKey, TTL_URL_FIRMADA_SEGUNDOS);
    return { ...fila, url, urlVenceEn: new Date(this.reloj().getTime() + TTL_URL_FIRMADA_SEGUNDOS * 1000) };
  }

  private async otBloqueada(id: number, tx: DbExecutor): Promise<FilaOT> {
    const ot = await this.ordenes.buscarPorId(id, tx, { bloquear: true });
    if (!ot) throw otInexistente();
    return ot;
  }

  /**
   * La OT si el actor puede verla; si no, 404 (CLIENTE ajeno = inexistente, CLAUDE.md §6). Un CLIENTE ve las suyas, y
   * las ENTREGADAS del vehículo que hoy es suyo: el nuevo titular hereda el historial técnico (H-4).
   */
  private async otVisible(actor: Actor, otId: number): Promise<FilaOT> {
    const ot = await this.ordenes.buscarPorId(otId);
    if (!ot) throw otInexistente();
    if (actor.rol !== 'CLIENTE' || ot.clienteId === actor.clienteId) return ot;
    const hereda =
      ot.estado === 'ENTREGADO' &&
      (await this.clientesVehiculos.verificarTitularVigente(ot.vehiculoId, actor.clienteId));
    if (!hereda) throw otInexistente();
    return ot;
  }

  private async itemDeOt(otId: number, itemId: number, ex?: DbExecutor): Promise<FilaOtItem> {
    const item = await this.items.buscarPorId(itemId, ex);
    if (!item || item.otId !== otId) throw itemInexistente();
    return item;
  }
}
