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
import { Textarea } from '@/components/ui/textarea';
import { mensajeDeError } from '@/lib/formularios';
import { usePausarEsperaRepuestos } from '../api';

interface DialogoPausarEsperaRepuestosProps {
  /** `null` con el diálogo cerrado. */
  otId: number | null;
  onCerrar: () => void;
}

/** OT-3: pasa la OT a espera de repuestos, con motivo obligatorio (app/ordenes-detalle-espera.png). */
export function DialogoPausarEsperaRepuestos({ otId, onCerrar }: DialogoPausarEsperaRepuestosProps) {
  return (
    <Dialog open={otId !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[460px] rounded-modal p-7 shadow-modal">
        {otId !== null && <Formulario otId={otId} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({ otId, onCerrar }: { otId: number; onCerrar: () => void }) {
  const pausar = usePausarEsperaRepuestos();
  const [motivo, setMotivo] = useState('');
  const [fechaEstimada, setFechaEstimada] = useState('');

  const confirmar = () => {
    if (!motivo.trim()) return;
    pausar.mutate(
      { id: otId, datos: { motivo: motivo.trim(), ...(fechaEstimada && { fechaEstimada }) } },
      {
        onSuccess: () => {
          toast.success('Orden en espera de repuestos.');
          onCerrar();
        },
      },
    );
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">Pasar a espera de repuestos</DialogTitle>
        <DialogDescription className="text-[13.5px] leading-relaxed text-ink-2">
          El vehículo puede salir de piso mientras se espera el repuesto (OT-3).
        </DialogDescription>
      </DialogHeader>
      {pausar.error && <AvisoSistema>{mensajeDeError(pausar.error)}</AvisoSistema>}
      <div className="flex flex-col gap-2">
        <Label htmlFor="motivo-espera-repuestos">Motivo</Label>
        <Textarea
          id="motivo-espera-repuestos"
          value={motivo}
          maxLength={500}
          placeholder="Qué repuesto falta y de dónde llega"
          onChange={(evento) => setMotivo(evento.target.value)}
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="fecha-estimada-espera">Fecha estimada (opcional)</Label>
        <Input
          id="fecha-estimada-espera"
          type="date"
          value={fechaEstimada}
          onChange={(evento) => setFechaEstimada(evento.target.value)}
        />
      </div>
      <DialogFooter className="mt-1 gap-2.5">
        <Button type="button" variant="outline" onClick={onCerrar} disabled={pausar.isPending}>
          Volver
        </Button>
        <Button type="button" onClick={confirmar} disabled={pausar.isPending || !motivo.trim()}>
          Pasar a espera
        </Button>
      </DialogFooter>
    </>
  );
}
