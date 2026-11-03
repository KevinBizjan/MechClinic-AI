import type { AdjuntoDTO, NotaCorreccionDTO, OtItemDTO, OtItemsDTO } from '@taller/shared';
import type { AdjuntoConUrl, ItemDeOt, ItemsDeOt } from './ot-items.service';
import type { FilaNotaCorreccion } from './ot-notas-correccion.repository';

// Campos elegidos uno por uno: nunca una fila cruda (ni `storageKey` ni `subidoPor` salen de la API).

export const aAdjuntoDTO = (fila: AdjuntoConUrl): AdjuntoDTO => ({
  id: fila.id,
  otItemId: fila.otItemId,
  tipo: fila.tipo as AdjuntoDTO['tipo'],
  contentType: fila.contentType,
  tamanioBytes: fila.tamanioBytes,
  descripcion: fila.descripcion,
  url: fila.url,
  urlVenceEn: fila.urlVenceEn.toISOString(),
  creadoEn: fila.creadoEn.toISOString(),
});

export const aNotaCorreccionDTO = (fila: FilaNotaCorreccion): NotaCorreccionDTO => ({
  id: fila.id,
  otItemId: fila.otItemId,
  texto: fila.texto,
  creadoEn: fila.creadoEn.toISOString(),
});

export const aOtItemDTO = ({ item, subsistema, adjuntosCount }: ItemDeOt): OtItemDTO => ({
  id: item.id,
  otId: item.otId,
  subsistema,
  tipo: item.tipo,
  descripcion: item.descripcion,
  cantidad: item.cantidad,
  garantiaMeses: item.garantiaMeses,
  garantiaKm: item.garantiaKm,
  adjuntosCount,
});

export const aOtItemsDTO = ({ ot, editable, items }: ItemsDeOt): OtItemsDTO => ({
  otEstado: ot.estado,
  editable,
  items: items.map(aOtItemDTO),
});
