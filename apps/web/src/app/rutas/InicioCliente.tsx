import { Car } from 'lucide-react';
import { Link, Navigate } from 'react-router';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Button } from '@/components/ui/button';
import { CONSULTA_MOVIL, useMediaQuery } from '@/lib/use-media-query';

/**
 * /cliente es "Mi panel" en escritorio. En el celular el inicio es "Mis vehículos", la primera pestaña
 * de la barra inferior (decisión registrada en docs/wireframes/README.md).
 * M3-P6 deja el panel de escritorio con lo que hay hoy (nada que mostrar); M5-P8 suma presupuestos y turnos
 * (app/panel-cliente.png), que es cuando va a tener algo que mostrar de verdad.
 */
export function InicioCliente() {
  const esMovil = useMediaQuery(CONSULTA_MOVIL);
  if (esMovil) return <Navigate to="/cliente/vehiculos" replace />;
  return (
    <EstadoVacio
      icono={Car}
      titulo="Todavía no hay novedades"
      texto="Cuando tengas un presupuesto para revisar o un turno próximo, lo vas a ver acá."
      acciones={
        <Button asChild>
          <Link to="/cliente/vehiculos">Ver mis vehículos</Link>
        </Button>
      }
    />
  );
}
