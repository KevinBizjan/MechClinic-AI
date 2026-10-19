import {
  type BloqueoAltaInput,
  bloqueoCreadoSchema,
  bloqueosSchema,
  type CancelarTurnoInput,
  type ConfiguracionEdicionInput,
  configuracionPublicaSchema,
  configuracionSchema,
  franjasDisponiblesSchema,
  type HorarioHabilAltaInput,
  horarioHabilSchema,
  horariosHabilesSchema,
  type PuestoAltaInput,
  type PuestoEdicionInput,
  paginaTurnosSchema,
  puestoSchema,
  puestosSchema,
  type ReprogramarTurnoInput,
  subsistemasSchema,
  type TurnoAltaInput,
  type TurnoDTO,
  turnoSchema,
  vistaPreviaBloqueoSchema,
} from '@taller/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { http } from '@/lib/http';

// Hooks de la agenda (M4-P6 y P7, docs/02 §12). Cada mutación invalida lo que cambia: la fuente de verdad es la API.

/** Cada cuánto se vuelven a pedir los turnos: una pre-reserva puede vencer o llegar sin que nadie toque la pantalla. */
const REFRESCO_DE_TURNOS_MS = 60_000;

const claves = {
  puestos: ['agenda', 'puestos'] as const,
  horarios: ['agenda', 'horarios'] as const,
  bloqueos: ['agenda', 'bloqueos'] as const,
  bloqueosDelDia: (dia: string) => ['agenda', 'bloqueos', 'dia', dia] as const,
  turnos: ['agenda', 'turnos'] as const,
  turnosDelDia: (dia: string) => ['agenda', 'turnos', 'dia', dia] as const,
  preReservas: ['agenda', 'turnos', 'pre-reservas'] as const,
  turno: (id: number) => ['agenda', 'turnos', 'detalle', id] as const,
  disponibilidad: (dia: string, subsistemaId: number | null, hasta: string | undefined) =>
    ['agenda', 'disponibilidad', dia, subsistemaId, hasta ?? dia] as const,
  subsistemas: ['catalogo', 'subsistemas'] as const,
  vistaPrevia: (cuerpo: BloqueoAltaInput) => ['agenda', 'vista-previa', cuerpo] as const,
  configuracion: ['configuracion'] as const,
  configuracionPublica: ['configuracion', 'publica'] as const,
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

// --- Turnos y disponibilidad (grilla del taller) ---

/** Los turnos que arrancan ese día (AAAA-MM-DD, hora del taller), de cualquier estado: la grilla elige cuáles dibuja. */
export const useTurnosDelDia = (dia: string) =>
  useQuery({
    queryKey: claves.turnosDelDia(dia),
    queryFn: () =>
      http(`/turnos?desde=${dia}&hasta=${dia}&pageSize=200&orden=asc`, { schema: paginaTurnosSchema }),
    select: (pagina) => pagina.data,
    refetchInterval: REFRESCO_DE_TURNOS_MS,
  });

/** Las pre-reservas por confirmar, de cualquier día y de cualquier origen, la más próxima primero. */
export const usePreReservasPendientes = () =>
  useQuery({
    queryKey: claves.preReservas,
    queryFn: () => http('/turnos?estado=PRE_RESERVADO&pageSize=50&orden=asc', { schema: paginaTurnosSchema }),
    select: (pagina) => pagina.data,
    refetchInterval: REFRESCO_DE_TURNOS_MS,
  });

/** Los bloqueos que tocan ese día. Cuelga de `claves.bloqueos`: crear o quitar uno también lo refresca. */
export const useBloqueosDelDia = (dia: string) =>
  useQuery({
    queryKey: claves.bloqueosDelDia(dia),
    queryFn: () => http(`/bloqueos?desde=${dia}&hasta=${dia}`, { schema: bloqueosSchema }),
  });

/** El turno pedido por id; `inicial` es lo que ya se sabe de él, para mostrar algo mientras llega. */
export const useTurno = (id: number | null, inicial?: TurnoDTO) =>
  useQuery({
    queryKey: claves.turno(id ?? -1),
    queryFn: () => http(`/turnos/${id}`, { schema: turnoSchema }),
    enabled: id !== null,
    placeholderData: inicial,
  });

export const useSubsistemas = () =>
  useQuery({
    queryKey: claves.subsistemas,
    queryFn: () => http('/subsistemas', { schema: subsistemasSchema }),
    staleTime: 5 * 60_000,
  });

/**
 * Horarios en los que entra un turno del subsistema desde `dia` hasta `hasta` (por defecto, sólo ese día). Sin
 * subsistema no hay duración, y no se pide.
 */
export const useDisponibilidad = (dia: string | null, subsistemaId: number | null, hasta?: string) =>
  useQuery({
    queryKey: claves.disponibilidad(dia ?? '', subsistemaId, hasta),
    queryFn: () =>
      http(`/disponibilidad?desde=${dia}${hasta ? `&hasta=${hasta}` : ''}&subsistemaId=${subsistemaId}`, {
        schema: franjasDisponiblesSchema,
      }),
    enabled: dia !== null && subsistemaId !== null,
  });

/** Lo que ve cualquier rol de la configuración: contacto y reglas de la agenda (un cliente no recibe tarifas). */
export const useConfiguracionPublica = () =>
  useQuery({
    queryKey: claves.configuracionPublica,
    queryFn: () => http('/configuracion', { schema: configuracionPublicaSchema }),
    staleTime: 5 * 60_000,
  });

/** Un turno que cambia mueve la grilla, las pre-reservas, el detalle y los horarios que quedan libres. */
function useInvalidarTurnos() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: claves.turnos }),
      queryClient.invalidateQueries({ queryKey: ['agenda', 'disponibilidad'] }),
    ]);
}

/** Alta de mostrador: el servicio elige el puesto, con preferencia por `puestoId` si viene. */
export function useCrearTurno() {
  const invalidar = useInvalidarTurnos();
  return useMutation({
    mutationFn: (datos: TurnoAltaInput) =>
      http('/turnos', { method: 'POST', body: datos, schema: turnoSchema }),
    onSettled: invalidar,
  });
}

export function useConfirmarTurno() {
  const invalidar = useInvalidarTurnos();
  return useMutation({
    mutationFn: (id: number) => http(`/turnos/${id}/confirmar`, { method: 'POST', schema: turnoSchema }),
    onSettled: invalidar,
  });
}

export function useCancelarTurno() {
  const invalidar = useInvalidarTurnos();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: CancelarTurnoInput }) =>
      http(`/turnos/${id}/cancelar`, { method: 'POST', body: datos, schema: turnoSchema }),
    onSettled: invalidar,
  });
}

export function useMarcarAusente() {
  const invalidar = useInvalidarTurnos();
  return useMutation({
    mutationFn: (id: number) => http(`/turnos/${id}/marcar-ausente`, { method: 'POST', schema: turnoSchema }),
    onSettled: invalidar,
  });
}

export function useReprogramarTurno() {
  const invalidar = useInvalidarTurnos();
  return useMutation({
    mutationFn: ({ id, datos }: { id: number; datos: ReprogramarTurnoInput }) =>
      http(`/turnos/${id}/reprogramar`, { method: 'POST', body: datos, schema: turnoSchema }),
    onSettled: invalidar,
  });
}
