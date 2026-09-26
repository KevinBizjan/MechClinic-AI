import { Calendar, FileText, History, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { Logo } from '@/components/Logo';

const VENTAJAS = [
  {
    icono: Calendar,
    titulo: 'Turnos con capacidad real',
    texto: 'Cada turno reserva un puesto: sin sobreturnos.',
  },
  {
    icono: FileText,
    titulo: 'Presupuestos con semáforo',
    texto: 'Qué es urgente, qué es preventivo y qué puede esperar.',
  },
  {
    icono: History,
    titulo: 'Historial clínico por patente',
    texto: 'Servicios, repuestos, kilometraje y garantías.',
  },
];

/** Ingreso y registro (acceso/*.png): panel de marca oscuro de 520 px y el formulario a la derecha. */
export function LayoutAcceso({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas lg:grid lg:grid-cols-[520px_1fr]">
      <aside className="hidden flex-col bg-lateral px-[52px] py-12 lg:flex">
        <Logo />
        <div className="my-auto pt-10">
          <p className="font-display text-[38px] leading-[1.12] font-bold text-white">
            El historial de cada vehículo, en un solo lugar.
          </p>
          <ul className="mt-9 flex flex-col gap-6">
            {VENTAJAS.map(({ icono: Icono, titulo, texto }) => (
              <li key={titulo} className="flex gap-4">
                <span className="grid size-10 shrink-0 place-items-center rounded-control border border-lateral-borde bg-lateral-tarjeta">
                  <Icono className="size-[18px] text-lateral-icono" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-[15px] font-semibold text-white">{titulo}</span>
                  <span className="block text-[13.5px] text-lateral-texto">{texto}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-10 flex gap-3 rounded-card border border-lateral-borde bg-lateral-tarjeta p-4">
          <span className="grid size-[34px] shrink-0 place-items-center rounded-compacto bg-ai">
            <Sparkles className="size-[18px] text-white" aria-hidden="true" />
          </span>
          <p className="text-[13.5px] leading-relaxed text-lateral-texto">
            Un asistente de triaje ordena la falla y deja una pre-reserva. El diagnóstico final siempre lo
            hace el mecánico.
          </p>
        </div>
      </aside>
      <main className="flex min-h-dvh flex-col px-4 py-8 lg:items-center lg:justify-center lg:px-10">
        <Logo variante="claro" className="mb-8 lg:hidden" />
        {children}
      </main>
    </div>
  );
}
