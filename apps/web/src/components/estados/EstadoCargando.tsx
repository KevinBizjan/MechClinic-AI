import type { ReactNode } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

interface EstadoCargandoProps {
  /** Qué se está cargando, para lectores de pantalla. */
  etiqueta: string;
  /** Bloques `Skeleton` con la forma del contenido real (design-tokens §4). */
  children: ReactNode;
}

export function EstadoCargando({ etiqueta, children }: EstadoCargandoProps) {
  return (
    <div role="status" aria-busy="true" aria-label={etiqueta}>
      {children}
    </div>
  );
}

/** Esqueleto del panel del taller (estados/panel-cargando.png): 4 KPIs, dos paneles y una franja. */
export function CargandoPanel() {
  return (
    <EstadoCargando etiqueta="Cargando el panel">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {['kpi-1', 'kpi-2', 'kpi-3', 'kpi-4'].map((clave) => (
          <Skeleton key={clave} className="h-[140px]" />
        ))}
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.55fr_1fr]">
        <Skeleton className="h-[320px] lg:h-[516px]" />
        <Skeleton className="h-[320px] lg:h-[516px]" />
      </div>
      <Skeleton className="mt-4 h-[92px]" />
    </EstadoCargando>
  );
}
