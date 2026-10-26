import type { LecturaMotor } from '@taller/shared';
import { cn } from '@/lib/utils';

// Escala orientativa del relleno de cada lectura (design-tokens §4 "Medidor de lectura"): no es el rango de
// referencia de `evaluarLectura` (ese decide "dentro/fuera de rango"), es sólo cuánto se llena el anillo.
const ESCALA: Record<LecturaMotor, { min: number; max: number }> = {
  temperaturaRefrigeranteC: { min: 0, max: 150 },
  presionAceiteBar: { min: 0, max: 6 },
  voltajeBateriaV: { min: 9, max: 15 },
};

const UNIDAD: Record<LecturaMotor, string> = {
  temperaturaRefrigeranteC: '°C',
  presionAceiteBar: 'bar',
  voltajeBateriaV: 'V',
};

const DECIMALES: Record<LecturaMotor, number> = {
  temperaturaRefrigeranteC: 0,
  presionAceiteBar: 1,
  voltajeBateriaV: 1,
};

export const ETIQUETA_LECTURA_MOTOR: Record<LecturaMotor, string> = {
  temperaturaRefrigeranteC: 'Refrigerante',
  presionAceiteBar: 'Presión de aceite',
  voltajeBateriaV: 'Batería',
};

const RADIO = 24;
const CIRCUNFERENCIA = 2 * Math.PI * RADIO;

interface MedidorLecturaProps {
  lectura: LecturaMotor;
  valor: number;
  enRango: boolean;
  className?: string;
}

/**
 * Medidor de una lectura del motor (design-tokens §4, OT-7): anillo SVG de 64 px que arranca a las 12 h. Dentro
 * de rango el trazo es `brand`; fuera de rango es `ink` — nunca rojo, amarillo ni verde (CLAUDE.md §7).
 */
export function MedidorLectura({ lectura, valor, enRango, className }: MedidorLecturaProps) {
  const { min, max } = ESCALA[lectura];
  const fraccion = Math.min(1, Math.max(0, (valor - min) / (max - min)));
  const valorFormateado = new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: DECIMALES[lectura],
    maximumFractionDigits: DECIMALES[lectura],
  }).format(valor);

  return (
    <div
      className={cn(
        'flex flex-col items-center gap-2.5 rounded-[14px] border border-line bg-surface px-2.5 py-4 text-center',
        className,
      )}
    >
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <g transform="rotate(-90 32 32)">
          <circle cx="32" cy="32" r={RADIO} fill="none" stroke="var(--color-segmentado)" strokeWidth="6" />
          <circle
            cx="32"
            cy="32"
            r={RADIO}
            fill="none"
            strokeWidth="6"
            strokeLinecap="round"
            className={enRango ? 'stroke-brand' : 'stroke-ink'}
            strokeDasharray={CIRCUNFERENCIA}
            strokeDashoffset={CIRCUNFERENCIA * (1 - fraccion)}
          />
        </g>
        <text x="32" y="30" textAnchor="middle" className="fill-ink font-mono text-[13px] font-semibold">
          {valorFormateado}
        </text>
        <text x="32" y="41" textAnchor="middle" className="fill-ink-2 text-[9.5px]">
          {UNIDAD[lectura]}
        </text>
      </svg>
      <div>
        <p className="text-[11px] font-semibold text-ink">{ETIQUETA_LECTURA_MOTOR[lectura]}</p>
        <p className="text-[10.5px] text-ink-2">{enRango ? 'Dentro de rango' : 'Fuera de rango'}</p>
      </div>
    </div>
  );
}
