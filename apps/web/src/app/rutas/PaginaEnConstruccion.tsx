import { Construction, LayoutDashboard } from 'lucide-react';
import { EstadoVacio } from '@/components/estados/EstadoVacio';

/** Placeholder de una sección que se completa en un hito posterior (docs/02 §12 lista cuál). */
export function PaginaEnConstruccion({ hito }: { hito: string | null }) {
  return (
    <EstadoVacio
      icono={Construction}
      titulo="Esta sección todavía no está disponible"
      texto={
        hito
          ? `Se habilita en el hito ${hito} del plan de implementación.`
          : 'Todavía no tiene un hito asignado en el plan de implementación.'
      }
    />
  );
}

/** Panel del taller sin datos todavía: el vacío de estados/panel-vacio.png, sin la acción de Recepción (M5). */
export function PanelTaller() {
  return (
    <EstadoVacio
      icono={LayoutDashboard}
      titulo="Todavía no hay actividad hoy"
      texto="Cuando ingrese un vehículo o el asistente cree una pre-reserva, lo vas a ver acá."
    />
  );
}
