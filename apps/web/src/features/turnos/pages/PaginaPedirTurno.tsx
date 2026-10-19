import { Navigate } from 'react-router';
import { CONSULTA_MOVIL, useMediaQuery } from '@/lib/use-media-query';
import { PedirTurno } from '../components/PedirTurno';

/**
 * /cliente/turnos/nuevo (movil/m-nuevo-turno-*.png): el pedido en su propia pantalla, para el celular. En escritorio
 * el pedido es la columna de /cliente/turnos y esta ruta lleva allá.
 */
export function PaginaPedirTurno() {
  const movil = useMediaQuery(CONSULTA_MOVIL);
  if (!movil) return <Navigate to="/cliente/turnos" replace />;
  return <PedirTurno variante="pagina" />;
}
