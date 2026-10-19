import {
  type BloqueoAltaInput,
  bloqueoCreadoSchema,
  bloqueosSchema,
  type ConfiguracionEdicionInput,
  configuracionSchema,
  type HorarioHabilAltaInput,
  horarioHabilSchema,
  horariosHabilesSchema,
  type PuestoAltaInput,
  type PuestoEdicionInput,
  puestoSchema,
  puestosSchema,
  vistaPreviaBloqueoSchema,
} from '@taller/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/lib/http';

// Hooks de la configuración de la agenda (M4-P6, docs/02 §12). Cada mutación invalida lo que cambia: la fuente
// de verdad es la API.

const claves = {
  puestos: ['agenda', 'puestos'] as const,
  horarios: ['agenda', 'horarios'] as const,
  bloqueos: ['agenda', 'bloqueos'] as const,
  vistaPrevia: (cuerpo: BloqueoAltaInput) => ['agenda', 'vista-previa', cuerpo] as const,
  configuracion: ['configuracion'] as const,
};

export const usePuestos = () =>
  useQuery({ queryKey: claves.puestos, queryFn: () => http('/puestos', { schema: puestosSchema }) });

export const useHorarios = () =>
  useQuery({
    queryKey: claves.horarios,
    queryFn: () => http('/horarios-habiles', { schema: horariosHabilesSchema }),
  });

/** Los bloqueos vigentes y los futuros (sin `desde`, la API arranca en hoy). */
export const useBloqueos = () =>
  useQuery({ queryKey: claves.bloqueos, queryFn: () => http('/bloqueos', { schema: bloqueosSchema }) });

export const useConfiguracion = () =>
  useQuery({
    queryKey: claves.configuracion,
    queryFn: () => http('/configuracion', { schema: configuracionSchema }),
  });

export function useCrearPuesto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: PuestoAltaInput) =>
      http('/puestos', { method: 'POST', body: datos, schema: puestoSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: claves.puestos }),
  });
}

export function useEditarPuesto() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, cambios }: { id: number; cambios: PuestoEdicionInput }) =>
      http(`/puestos/${id}`, { method: 'PATCH', body: cambios, schema: puestoSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: claves.puestos }),
  });
}

export function useAgregarFranja() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (franja: HorarioHabilAltaInput) =>
      http('/horarios-habiles', { method: 'POST', body: franja, schema: horarioHabilSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: claves.horarios }),
  });
}

/** Quita una o varias franjas (cerrar un día es quitar todas las suyas). */
export function useQuitarFranjas() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: number[]) =>
      Promise.all(ids.map((id) => http(`/horarios-habiles/${id}`, { method: 'DELETE' }))),
    // Aunque alguna falle, otras pudieron quitarse: se vuelve a pedir la lista en cualquier caso.
    onSettled: () => queryClient.invalidateQueries({ queryKey: claves.horarios }),
  });
}

/** Lo que pasaría al crear el bloqueo, sin guardar nada (app/config-bloqueo.png). Se pide mientras se completa el formulario. */
export function useVistaPreviaBloqueo(cuerpo: BloqueoAltaInput | null) {
  return useQuery({
    queryKey: cuerpo ? claves.vistaPrevia(cuerpo) : ['agenda', 'vista-previa', 'sin-datos'],
    queryFn: () =>
      http('/bloqueos/vista-previa', { method: 'POST', body: cuerpo, schema: vistaPreviaBloqueoSchema }),
    enabled: cuerpo !== null,
    placeholderData: keepPreviousData,
  });
}

export function useCrearBloqueo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (datos: BloqueoAltaInput) =>
      http('/bloqueos', { method: 'POST', body: datos, schema: bloqueoCreadoSchema }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: claves.bloqueos }),
  });
}

export function useQuitarBloqueo() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => http(`/bloqueos/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: claves.bloqueos }),
  });
}

export function useActualizarConfiguracion() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cambios: ConfiguracionEdicionInput) =>
      http('/configuracion', { method: 'PATCH', body: cambios, schema: configuracionSchema }),
    onSuccess: (configuracion) => queryClient.setQueryData(claves.configuracion, configuracion),
  });
}
