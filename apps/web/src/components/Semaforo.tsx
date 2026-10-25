import type { Criticidad } from '@taller/shared';
import { cn } from '@/lib/utils';

/**
 * Semáforo de criticidad (design-tokens §1 "Semáforo de criticidad", uso exclusivo): rojo, amarillo y verde
 * sólo identifican la criticidad de un renglón de presupuesto, nunca un estado ni un aviso (CLAUDE.md §7).
 */
export const CRITICIDAD_INFO: Record<
  Criticidad,
  {
    etiqueta: string;
    explicacion: string;
    punto: string;
    fondoSuave: string;
    textoSuave: string;
    fondoSolido: string;
    textoSolido: string;
  }
> = {
  ROJO: {
    etiqueta: 'Crítico',
    explicacion: 'Riesgo de seguridad vial. Conviene hacerlo ya.',
    punto: 'bg-semaforo-rojo',
    fondoSuave: 'bg-semaforo-rojo-suave',
    textoSuave: 'text-semaforo-rojo-tinta',
    fondoSolido: 'bg-semaforo-rojo',
    textoSolido: 'text-semaforo-rojo-texto',
  },
  AMARILLO: {
    etiqueta: 'Preventivo',
    explicacion: 'Desgaste intermedio. Resolver a corto o mediano plazo.',
    punto: 'bg-semaforo-amarillo',
    fondoSuave: 'bg-semaforo-amarillo-suave',
    textoSuave: 'text-semaforo-amarillo-tinta',
    fondoSolido: 'bg-semaforo-amarillo',
    textoSolido: 'text-semaforo-amarillo-texto',
  },
  VERDE: {
    etiqueta: 'Recomendado',
    explicacion: 'Mantenimiento o confort. Se puede postergar.',
    punto: 'bg-semaforo-verde',
    fondoSuave: 'bg-semaforo-verde-suave',
    textoSuave: 'text-semaforo-verde-tinta',
    fondoSolido: 'bg-semaforo-verde',
    textoSolido: 'text-semaforo-verde-texto',
  },
};

/**
 * Punto sólido + etiqueta en mayúsculas (docs/02 §6, `Semaforo`): nunca sólo color, siempre con el texto al
 * lado, para que sea apto para daltonismo.
 */
export function Semaforo({ criticidad, className }: { criticidad: Criticidad; className?: string }) {
  const info = CRITICIDAD_INFO[criticidad];
  return (
    <span className={cn('inline-flex items-center gap-1.5', info.textoSuave, className)}>
      <span className={cn('size-2.5 shrink-0 rounded-full', info.punto)} aria-hidden="true" />
      <span className="text-[11.5px] font-bold tracking-[.06em] uppercase">{info.etiqueta}</span>
    </span>
  );
}
