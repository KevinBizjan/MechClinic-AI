import type { TurnoDTO } from '@taller/shared';
import { Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatearDiaConFecha, partesEnElTaller } from '@/lib/fechas';
import { describirHoras } from '../reglas';

interface TurnoSolicitadoProps {
  turno: TurnoDTO;
  horasExpiracion: number;
  /** En el celular lleva a la lista; en escritorio la lista ya está al lado. */
  onVerMisTurnos?: () => void;
  onPedirOtro: () => void;
}

/** Confirmación del pedido (movil/m-nuevo-turno-exito.png): el turno quedó pre-reservado hasta que el taller lo confirme. */
export function TurnoSolicitado({
  turno,
  horasExpiracion,
  onVerMisTurnos,
  onPedirOtro,
}: TurnoSolicitadoProps) {
  const { dia, hora } = partesEnElTaller(turno.inicio);
  return (
    <div role="status" className="flex flex-col items-center px-4 py-10 text-center">
      <span className="grid size-[76px] place-items-center rounded-full bg-brand text-white">
        <Check className="size-9" aria-hidden="true" />
      </span>
      <h2 className="mt-5 font-display text-[22px] font-semibold text-ink">Turno solicitado</h2>
      <p className="mt-2 max-w-[360px] text-[14px] leading-relaxed text-ink-2">
        Quedó <strong className="font-semibold text-ink">pre-reservado</strong> para{' '}
        {formatearDiaConFecha(dia)} a las {hora} ({turno.puesto.codigo}). El taller lo confirma y te avisa; si
        nadie lo confirma en {describirHoras(horasExpiracion)}, se libera solo.
      </p>
      <div className="mt-6 flex w-full max-w-[360px] flex-col gap-3">
        {onVerMisTurnos && (
          <Button size="lg" onClick={onVerMisTurnos}>
            Ver mis turnos
          </Button>
        )}
        <Button size="lg" variant={onVerMisTurnos ? 'outline' : 'default'} onClick={onPedirOtro}>
          Pedir otro turno
        </Button>
      </div>
    </div>
  );
}
