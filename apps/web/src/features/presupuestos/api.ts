import {
  type ItemAltaInput,
  type PresupuestoDetalleDTO,
  presupuestoDetalleSchema,
  type RenglonAltaInput,
  type RenglonEdicionInput,
  type RespuestaPresupuestoInput,
} from '@taller/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { descargarBlobComoArchivo } from '@/lib/descargas';
import { descargarArchivo, http } from '@/lib/http';

// Hooks del editor de presupuesto (M5-P7, docs/requisitos/02 §3): borrador y emisión. Cada mutación deja en
// caché el `PresupuestoDetalleDTO` que devuelve la API, siempre la fuente de verdad de los totales (PR-5).

const claves = {
  detalle: (id: number) => ['presupuestos', 'detalle', id] as const,
};

export const usePresupuesto = (id: number) =>
  useQuery({
    queryKey: claves.detalle(id),
    queryFn: () => http(`/presupuestos/${id}`, { schema: presupuestoDetalleSchema }),
  });

/** Deja en caché la respuesta de una mutación: evita un refetch y mantiene los totales del servidor al día. */
function useActualizarPresupuesto() {
  const queryClient = useQueryClient();
  return (detalle: PresupuestoDetalleDTO) => queryClient.setQueryData(claves.detalle(detalle.id), detalle);
}

export function useCrearRenglon(presupuestoId: number) {
  const actualizar = useActualizarPresupuesto();
  return useMutation({
    mutationFn: (datos: RenglonAltaInput) =>
      http(`/presupuestos/${presupuestoId}/renglones`, {
        method: 'POST',
        body: datos,
        schema: presupuestoDetalleSchema,
      }),
    onSuccess: actualizar,
  });
}

/** Se usa tanto para cambiar la criticidad de un renglón como, a futuro, su descripción o subsistema. */
export function useEditarRenglon(presupuestoId: number) {
  const actualizar = useActualizarPresupuesto();
  return useMutation({
    mutationFn: ({ renglonId, datos }: { renglonId: number; datos: RenglonEdicionInput }) =>
      http(`/presupuestos/${presupuestoId}/renglones/${renglonId}`, {
        method: 'PATCH',
        body: datos,
        schema: presupuestoDetalleSchema,
      }),
    onSuccess: actualizar,
  });
}

export function useEliminarRenglon(presupuestoId: number) {
  const actualizar = useActualizarPresupuesto();
  return useMutation({
    mutationFn: (renglonId: number) =>
      http(`/presupuestos/${presupuestoId}/renglones/${renglonId}`, {
        method: 'DELETE',
        schema: presupuestoDetalleSchema,
      }),
    onSuccess: actualizar,
  });
}

export function useCrearItem(presupuestoId: number) {
  const actualizar = useActualizarPresupuesto();
  return useMutation({
    mutationFn: ({ renglonId, datos }: { renglonId: number; datos: ItemAltaInput }) =>
      http(`/presupuestos/${presupuestoId}/renglones/${renglonId}/items`, {
        method: 'POST',
        body: datos,
        schema: presupuestoDetalleSchema,
      }),
    onSuccess: actualizar,
  });
}

export function useEliminarItem(presupuestoId: number) {
  const actualizar = useActualizarPresupuesto();
  return useMutation({
    mutationFn: ({ renglonId, itemId }: { renglonId: number; itemId: number }) =>
      http(`/presupuestos/${presupuestoId}/renglones/${renglonId}/items/${itemId}`, {
        method: 'DELETE',
        schema: presupuestoDetalleSchema,
      }),
    onSuccess: actualizar,
  });
}

/** PR-3: 422 si algún renglón quedó sin ítems (la criticidad ya es obligatoria desde que se crea el renglón). */
export function useEmitirPresupuesto(presupuestoId: number) {
  const actualizar = useActualizarPresupuesto();
  return useMutation({
    mutationFn: () =>
      http(`/presupuestos/${presupuestoId}/emitir`, { method: 'POST', schema: presupuestoDetalleSchema }),
    onSuccess: actualizar,
  });
}

/**
 * `POST /presupuestos/:id/anular` (MECANICO, ADMIN; sólo BORRADOR o EMITIDO, PR-1): la corrección de un
 * presupuesto emitido. La OT queda sin presupuesto vigente, así que el tablero y su detalle se vuelven a pedir.
 */
export function useAnularPresupuesto(presupuestoId: number) {
  const actualizar = useActualizarPresupuesto();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      http(`/presupuestos/${presupuestoId}/anular`, { method: 'POST', schema: presupuestoDetalleSchema }),
    onSuccess: (detalle) => {
      actualizar(detalle);
      queryClient.invalidateQueries({ queryKey: ['ordenes'] });
    },
  });
}

/**
 * `POST /presupuestos/:id/respuesta` (M5-P8, CLIENTE dueño o ADMIN con nota telefónica): una decisión por cada
 * renglón pendiente, en un único envío atómico (PR-2) — no hay forma de reenviar ni de corregir una decisión
 * ya enviada.
 */
export function useResponderPresupuesto(presupuestoId: number) {
  const actualizar = useActualizarPresupuesto();
  return useMutation({
    mutationFn: (datos: RespuestaPresupuestoInput) =>
      http(`/presupuestos/${presupuestoId}/respuesta`, {
        method: 'POST',
        body: datos,
        schema: presupuestoDetalleSchema,
      }),
    onSuccess: actualizar,
  });
}

/** `GET /presupuestos/:id/pdf` (docs/02 §9.4): descarga el PDF y lo guarda en el navegador. */
export function useDescargarPresupuestoPdf() {
  return useMutation({
    mutationFn: async (presupuestoId: number) => {
      const blob = await descargarArchivo(`/presupuestos/${presupuestoId}/pdf`);
      descargarBlobComoArchivo(blob, `presupuesto-${presupuestoId}.pdf`);
    },
  });
}
