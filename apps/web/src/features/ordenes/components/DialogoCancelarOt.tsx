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
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { mensajeDeError } from '@/lib/formularios';
import { useCancelarOt } from '../api';

interface DialogoCancelarOtProps {
  /** `null` con el diálogo cerrado. */
  otId: number | null;
  onCerrar: () => void;
}

/** Cancela la OT (ADMIN, sólo desde `PENDIENTE`): el motivo es obligatorio. Sin imagen propia. */
export function DialogoCancelarOt({ otId, onCerrar }: DialogoCancelarOtProps) {
  return (
    <Dialog open={otId !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[460px] rounded-modal p-7 shadow-modal">
        {otId !== null && <Formulario otId={otId} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({ otId, onCerrar }: { otId: number; onCerrar: () => void }) {
  const cancelar = useCancelarOt();
  const [motivo, setMotivo] = useState('');

  const confirmar = () => {
    if (!motivo.trim()) return;
    cancelar.mutate(
      { id: otId, datos: { motivo: motivo.trim() } },
      {
        onSuccess: () => {
          toast.success('Orden cancelada.');
          onCerrar();
        },
      },
    );
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">¿Cancelar la orden?</DialogTitle>
        <DialogDescription className="text-[13.5px] leading-relaxed text-ink-2">
          El vehículo queda sin orden abierta. El motivo se guarda en el historial de la OT.
        </DialogDescription>
      </DialogHeader>
      {cancelar.error && <AvisoSistema>{mensajeDeError(cancelar.error)}</AvisoSistema>}
      <div className="flex flex-col gap-2">
        <Label htmlFor="motivo-cancelacion-ot">Motivo</Label>
        <Textarea
          id="motivo-cancelacion-ot"
          value={motivo}
          maxLength={500}
          placeholder="Por qué se cancela"
          onChange={(evento) => setMotivo(evento.target.value)}
        />
      </div>
      <DialogFooter className="mt-1 gap-2.5">
        <Button type="button" variant="outline" onClick={onCerrar} disabled={cancelar.isPending}>
          Volver
        </Button>
        <Button
          type="button"
          variant="destructive"
          onClick={confirmar}
          disabled={cancelar.isPending || !motivo.trim()}
        >
          Cancelar orden
        </Button>
      </DialogFooter>
    </>
  );
}
