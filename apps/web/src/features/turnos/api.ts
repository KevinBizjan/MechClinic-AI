import { paginaTurnosSchema } from '@taller/shared';
import { useQuery } from '@tanstack/react-query';
import { http } from '@/lib/http';

// Los turnos del cliente autenticado (M4-P8): la API ya devuelve sólo los suyos. Las claves cuelgan de
// ['agenda', 'turnos'] para que alta, cancelación y confirmación de `features/agenda` las refresquen.

/** Cada cuánto se vuelve a pedir la lista: una pre-reserva se confirma o vence sin que el cliente toque nada. */
const REFRESCO_MS = 60_000;

/** Los que siguen abiertos: pre-reservados, confirmados y ya ingresados, el más próximo primero. */
export const useTurnosProximos = () =>
  useQuery({
    queryKey: ['agenda', 'turnos', 'mios', 'proximos'],
    queryFn: () =>
      http('/turnos?estado=PRE_RESERVADO,CONFIRMADO,INGRESADO&orden=asc&pageSize=50', {
        schema: paginaTurnosSchema,
      }),
    select: (pagina) => pagina.data,
    refetchInterval: REFRESCO_MS,
  });

/** Los que ya cerraron (completados, cancelados, ausentes o vencidos), el más reciente primero. */
export const useTurnosAnteriores = () =>
  useQuery({
    queryKey: ['agenda', 'turnos', 'mios', 'anteriores'],
    queryFn: () =>
      http('/turnos?estado=COMPLETADO,CANCELADO,AUSENTE,EXPIRADO&orden=desc&pageSize=20', {
        schema: paginaTurnosSchema,
      }),
    select: (pagina) => pagina.data,
    refetchInterval: REFRESCO_MS,
  });
