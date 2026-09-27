import { LayoutDashboard } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { CargandoPanel } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';

/**
 * Sólo en desarrollo (/dev/estados?estado=cargando|vacio|error): muestra los estados del panel en el lienzo de
 * las imágenes de estados/ (1192 × 836) para compararlos. No entra en el build de producción.
 */
export function EstadosDemo() {
  const [parametros] = useSearchParams();
  const estado = parametros.get('estado') ?? 'cargando';
  return (
    <div className="min-h-dvh bg-canvas px-7 py-6">
      {estado === 'cargando' && <CargandoPanel />}
      {estado === 'vacio' && (
        <div className="grid min-h-[780px] place-items-center">
          <EstadoVacio
            icono={LayoutDashboard}
            titulo="Todavía no hay actividad hoy"
            texto="Cuando ingrese un vehículo o el asistente cree una pre-reserva, lo vas a ver acá."
          />
        </div>
      )}
      {estado === 'error' && (
        <div className="grid min-h-[780px] place-items-center">
          <EstadoError
            titulo="No pudimos cargar el panel"
            code="ERROR_INTERNO"
            requestId="8f2c1a94"
            onReintentar={() => undefined}
          />
        </div>
      )}
    </div>
  );
}
