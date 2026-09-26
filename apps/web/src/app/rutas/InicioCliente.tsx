import { Navigate } from 'react-router';
import { CONSULTA_MOVIL, useMediaQuery } from '@/lib/use-media-query';
import { PaginaEnConstruccion } from './PaginaEnConstruccion';

/**
 * /cliente es "Mi panel" en escritorio. En el celular el inicio es "Mis vehículos", la primera pestaña
 * de la barra inferior (decisión registrada en docs/wireframes/README.md).
 */
export function InicioCliente() {
  const esMovil = useMediaQuery(CONSULTA_MOVIL);
  if (esMovil) return <Navigate to="/cliente/vehiculos" replace />;
  return <PaginaEnConstruccion hito="M3-P6 y M5-P8" />;
}
