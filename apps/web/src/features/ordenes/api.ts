import {
  adjuntoSchema,
  type CancelarOtInput,
  type EstadoMotorAltaInput,
  estadoMotorSchema,
  type OrdenTrabajoDTO,
  type OtAltaInput,
  ordenTrabajoDetalleSchema,
  otItemSchema,
  otItemsSchema,
  type PausarEsperaRepuestosInput,
  paginaOrdenesTrabajoSchema,
  paginaTurnosSchema,
  presupuestoSchema,
  type TipoAdjunto,
  turnoSchema,
} from '@taller/shared';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { descargarBlobComoArchivo } from '@/lib/descargas';
import { hoyEnElTaller } from '@/lib/fechas';
import { descargarArchivo, http, subirArchivo } from '@/lib/http';

const adjuntosSchema = z.array(adjuntoSchema);

// Hooks de órdenes de trabajo (M5-P6, docs/02 §12): tablero, recepción, detalle, comandos y estado del motor.

/** Todo lo que todavía no se entregó ni se canceló: las 5 columnas del tablero (docs/requisitos/02 §2). */
const ESTADOS_ABIERTOS = 'PENDIENTE,EN_REPARACION,ESPERA_REPUESTOS,FINALIZADO';

const claves = {
  tablero: (mecanicoId: number | null) => ['ordenes', 'tablero', mecanicoId] as const,
  tableroTodos: ['ordenes', 'tablero'] as const,
  misOrdenes: ['ordenes', 'mis-ordenes'] as const,
  turno: (id: number) => ['ordenes', 'turno-de-ot', id] as const,
  turnosConfirmadosHoy: ['ordenes', 'turnos-confirmados-hoy'] as const,
  detalle: (id: number) => ['ordenes', 'detalle', id] as const,
};

/** Las OTs abiertas del tablero; las columnas las agrupa la página por `estadoVisible` (ADR-017). */
export const useTableroDeOrdenes = (mecanicoId: number | null) =>
  useQuery({
    queryKey: claves.tablero(mecanicoId),
    queryFn: () =>
      http(
        `/ordenes-trabajo?estado=${ESTADOS_ABIERTOS}&pageSize=100${mecanicoId ? `&mecanicoId=${mecanicoId}` : ''}`,
        { schema: paginaOrdenesTrabajoSchema },
      ),
    select: (pagina) => pagina.data,
    refetchInterval: 60_000,
  });

/** "Mis órdenes" del cliente (M5-P8, `/cliente/ordenes`, movil/m-ordenes.png): el servicio ya filtra por dueño. */
export const useMisOrdenes = () =>
  useQuery({
    queryKey: claves.misOrdenes,
    queryFn: () => http('/ordenes-trabajo?pageSize=50', { schema: paginaOrdenesTrabajoSchema }),
    select: (pagina) => pagina.data,
  });

/** Los turnos CONFIRMADO de hoy, para la recepción "Desde un turno" (dialogos/recepcion.png). */
export const useTurnosConfirmadosHoy = () =>
  useQuery({
    queryKey: claves.turnosConfirmadosHoy,
    queryFn: () => {
      const hoy = hoyEnElTaller();
      return http(`/turnos?desde=${hoy}&hasta=${hoy}&estado=CONFIRMADO&pageSize=100&orden=asc`, {
        schema: paginaTurnosSchema,
      });
    },
    select: (pagina) => pagina.data,
    refetchInterval: 60_000,
  });

/** Recepción del vehículo (ADMIN, dialogos/recepcion.png): si `turnoId` viene, el turno pasa a INGRESADO. */
export function useRecibirVehiculo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: OtAltaInput) =>
      http('/ordenes-trabajo', { method: 'POST', body: datos, schema: ordenTrabajoDetalleSchema }),
    onSuccess: () => {
      // El turno pasa a INGRESADO: la agenda tiene que mostrarlo así sin esperar al refresco.
      queryClient.invalidateQueries({ queryKey: ['agenda', 'turnos'] });
      return queryClient.invalidateQueries({ queryKey: claves.tableroTodos });
    },
  });
}

/** El detalle completo de una OT, para el modal de detalle (M5-P6); `null` lo deja deshabilitado. */
export const useOrdenTrabajo = (id: number | null) =>
  useQuery({
    queryKey: claves.detalle(id ?? -1),
    queryFn: () => http(`/ordenes-trabajo/${id}`, { schema: ordenTrabajoDetalleSchema }),
    enabled: id !== null,
  });

/** Una OT que cambia mueve el tablero y, si ya se pidió, su propio detalle. */
function useInvalidarOt() {
  const queryClient = useQueryClient();
  return (id: number) => {
    queryClient.invalidateQueries({ queryKey: claves.tableroTodos });
    queryClient.invalidateQueries({ queryKey: claves.detalle(id) });
  };
}

/** Crea el borrador de presupuesto de la OT (MECANICO, PR-1): 409 si ya hay uno en curso. */
export function useCrearPresupuesto() {
  const invalidar = useInvalidarOt();
  return useMutation({
    mutationFn: (otId: number) =>
      http(`/ordenes-trabajo/${otId}/presupuestos`, { method: 'POST', schema: presupuestoSchema }),
    onSuccess: (_presupuesto, otId) => invalidar(otId),
  });
}

/** OT-3: pasa a espera de repuestos (MECANICO), con motivo obligatorio. */
export function usePausarEsperaRepuestos() {
  const invalidar = useInvalidarOt();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: PausarEsperaRepuestosInput }) =>
      http(`/ordenes-trabajo/${id}/pausar-espera-repuestos`, {
        method: 'POST',
        body: datos,
        schema: ordenTrabajoDetalleSchema,
      }),
    onSuccess: (ot) => invalidar(ot.id),
  });
}

/** OT-3: vuelve a EN_REPARACION (MECANICO). */
export function useReanudarOt() {
  const invalidar = useInvalidarOt();
  return useMutation({
    mutationFn: (id: number) =>
      http(`/ordenes-trabajo/${id}/reanudar`, { method: 'POST', schema: ordenTrabajoDetalleSchema }),
    onSuccess: (ot) => invalidar(ot.id),
  });
}

/** OT-4: finaliza el trabajo técnico (MECANICO). */
export function useFinalizarOt() {
  const invalidar = useInvalidarOt();
  return useMutation({
    mutationFn: (id: number) =>
      http(`/ordenes-trabajo/${id}/finalizar`, { method: 'POST', schema: ordenTrabajoDetalleSchema }),
    onSuccess: (ot) => invalidar(ot.id),
  });
}

/** OT-5: entrega y cobra (ADMIN). */
export function useEntregarOt() {
  const invalidar = useInvalidarOt();
  return useMutation({
    mutationFn: (id: number) =>
      http(`/ordenes-trabajo/${id}/entregar`, { method: 'POST', schema: ordenTrabajoDetalleSchema }),
    onSuccess: (ot) => invalidar(ot.id),
  });
}

/** Sólo desde PENDIENTE (ADMIN), con motivo obligatorio. */
export function useCancelarOt() {
  const invalidar = useInvalidarOt();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: CancelarOtInput }) =>
      http(`/ordenes-trabajo/${id}/cancelar`, {
        method: 'POST',
        body: datos,
        schema: ordenTrabajoDetalleSchema,
      }),
    onSuccess: (ot) => invalidar(ot.id),
  });
}

/** OT-7 (ADMIN, MECANICO): crea o reemplaza la inspección de ingreso de la OT. */
export function useActualizarEstadoMotor() {
  const invalidar = useInvalidarOt();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: EstadoMotorAltaInput }) =>
      http(`/ordenes-trabajo/${id}/estado-motor`, { method: 'PUT', body: datos, schema: estadoMotorSchema }),
    onSuccess: (_estadoMotor, { id }) => invalidar(id),
  });
}

/** `GET /ordenes-trabajo/:id/pdf` (docs/02 §9.4): descarga el PDF y lo guarda en el navegador. */
export function useDescargarOtPdf() {
  return useMutation({
    mutationFn: async (otId: number) => {
      const blob = await descargarArchivo(`/ordenes-trabajo/${otId}/pdf`);
      descargarBlobComoArchivo(blob, `ot-${otId}.pdf`);
    },
  });
}

/**
 * Qué OTs vinieron de un turno pre-reservado por el asistente (filtro "Con triaje IA"): no hay todavía un dato
 * propio en la OT, así que se mira el turno de origen (`turnoId`) y su `triajeId`. Una request por turno
 * distinto — el tablero de un taller tiene pocas decenas de OTs abiertas a la vez, nunca cientos.
 */
export function useTriajeDeOrdenes(ordenes: readonly OrdenTrabajoDTO[]): Set<number> {
  const turnoIds = [...new Set(ordenes.flatMap((ot) => (ot.turnoId !== null ? [ot.turnoId] : [])))];
  const resultados = useQueries({
    queries: turnoIds.map((id) => ({
      queryKey: claves.turno(id),
      queryFn: () => http(`/turnos/${id}`, { schema: turnoSchema }),
      staleTime: 5 * 60_000,
    })),
  });
  const conTriajePorTurno = new Map(turnoIds.map((id, i) => [id, resultados[i]?.data?.triajeId != null]));
  return new Set(
    ordenes.filter((ot) => ot.turnoId !== null && conTriajePorTurno.get(ot.turnoId)).map((ot) => ot.id),
  );
}

// --- Ítems, observaciones y fotos (M6-P7, docs/requisitos/03 H-2 y H-6) ---

const clavesItems = {
  items: (otId: number) => ['ordenes', 'items', otId] as const,
  adjuntos: (otId: number, itemId: number) => ['ordenes', 'items', otId, 'adjuntos', itemId] as const,
};

/** Los consumos reales de una OT con su subsistema y cuántas fotos tiene cada uno; `editable` sigue a H-2. */
export const useItemsDeOt = (otId: number) =>
  useQuery({
    queryKey: clavesItems.items(otId),
    queryFn: () => http(`/ordenes-trabajo/${otId}/items`, { schema: otItemsSchema }),
  });

/** Las fotos de un ítem, con URL firmada de 5 minutos. */
export const useAdjuntosDeItem = (otId: number, itemId: number) =>
  useQuery({
    queryKey: clavesItems.adjuntos(otId, itemId),
    queryFn: () => http(`/ordenes-trabajo/${otId}/items/${itemId}/adjuntos`, { schema: adjuntosSchema }),
    staleTime: 4 * 60_000,
  });

/** Observación del mecánico sobre un ítem (`PATCH`), mientras la OT está abierta. */
export function useEditarObservaciones() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ otId, itemId, descripcion }: { otId: number; itemId: number; descripcion: string }) =>
      http(`/ordenes-trabajo/${otId}/items/${itemId}`, {
        method: 'PATCH',
        body: { descripcion },
        schema: otItemSchema,
      }),
    onSuccess: (_item, { otId }) => queryClient.invalidateQueries({ queryKey: clavesItems.items(otId) }),
  });
}

export interface SubidaDeFoto {
  otId: number;
  itemId: number;
  archivo: Blob;
  nombre: string;
  tipo: TipoAdjunto;
  onProgreso: (fraccion: number) => void;
}

/** Sube una foto (`multipart`) informando el progreso: la barra de dialogos/fotos-tablet.png. */
export function useSubirFoto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ otId, itemId, archivo, nombre, tipo, onProgreso }: SubidaDeFoto) => {
      const datos = new FormData();
      datos.append('tipo', tipo);
      datos.append('archivo', archivo, nombre);
      return subirArchivo(`/ordenes-trabajo/${otId}/items/${itemId}/adjuntos`, datos, {
        schema: adjuntoSchema,
        onProgreso,
      });
    },
    onSuccess: (_adjunto, { otId, itemId }) => {
      queryClient.invalidateQueries({ queryKey: clavesItems.items(otId) });
      queryClient.invalidateQueries({ queryKey: clavesItems.adjuntos(otId, itemId) });
    },
  });
}
