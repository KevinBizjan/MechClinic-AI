import type { TurnoDTO } from '@taller/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { AvisoSistema } from '@/components/AvisoSistema';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { mensajeDeError } from '@/lib/formularios';
import { useCancelarTurno } from '../api';

interface DialogoCancelarTurnoProps {
  turno: TurnoDTO | null;
  onCerrar: () => void;
}

/** Cancela un turno, o rechaza una pre-reserva: libera el horario y le avisa al cliente, con un motivo opcional. */
export function DialogoCancelarTurno({ turno, onCerrar }: DialogoCancelarTurnoProps) {
  return (
    <Dialog open={turno !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[460px] rounded-modal p-7 shadow-modal">
        {turno && <FormularioCancelacion turno={turno} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function FormularioCancelacion({ turno, onCerrar }: { turno: TurnoDTO; onCerrar: () => void }) {
  const cancelar = useCancelarTurno();
  const [motivo, setMotivo] = useState('');
  const esPreReserva = turno.estado === 'PRE_RESERVADO';
  const accion = esPreReserva ? 'Rechazar pre-reserva' : 'Cancelar turno';

  const confirmar = () =>
    cancelar.mutate(
      { id: turno.id, datos: motivo.trim() ? { motivo: motivo.trim() } : {} },
      {
        onSuccess: () => {
          toast.success(esPreReserva ? 'Pre-reserva rechazada.' : 'Turno cancelado.');
          onCerrar();
        },
      },
    );

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">
          {esPreReserva ? '¿Rechazar la pre-reserva?' : '¿Cancelar el turno?'}
        </DialogTitle>
        <DialogDescription className="text-[13.5px] leading-relaxed text-ink-2">
          {turno.vehiculo.marca} {turno.vehiculo.modelo} · {turno.vehiculo.patente}. El horario queda libre y
          se le avisa al cliente.
        </DialogDescription>
      </DialogHeader>
      {cancelar.error && <AvisoSistema>{mensajeDeError(cancelar.error)}</AvisoSistema>}
      <div className="flex flex-col gap-2">
        <Label htmlFor="motivo-de-cancelacion">Motivo (opcional)</Label>
        <Input
          id="motivo-de-cancelacion"
          value={motivo}
          maxLength={300}
          placeholder="Lo ve el cliente en el aviso"
          onChange={(evento) => setMotivo(evento.target.value)}
        />
      </div>
      <DialogFooter className="mt-1 gap-2.5">
        <Button type="button" variant="outline" onClick={onCerrar} disabled={cancelar.isPending}>
          Volver
        </Button>
        <Button type="button" variant="destructive" onClick={confirmar} disabled={cancelar.isPending}>
          {accion}
        </Button>
      </DialogFooter>
    </>
  );
}
