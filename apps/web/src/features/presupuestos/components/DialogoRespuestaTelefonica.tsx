import type { RenglonPresupuestoDTO } from '@taller/shared';
import { useState } from 'react';
import { toast } from 'sonner';
import { AvisoSistema } from '@/components/AvisoSistema';
import { Money } from '@/components/Money';
import { Semaforo } from '@/components/Semaforo';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { mensajeDeError } from '@/lib/formularios';
import { useResponderPresupuesto } from '../api';
import { calcularSubtotalRenglon } from '../calculos';

interface DialogoRespuestaTelefonicaProps {
  presupuestoId: number;
  renglones: RenglonPresupuestoDTO[];
  abierto: boolean;
  onCerrar: () => void;
}

/**
 * Respuesta telefónica del ADMIN (M5-P8, decisión #8 de docs/plan/README §5): sin imagen propia, docs/wireframes
 * "Sin dibujar". El ADMIN registra la decisión del cliente por cada renglón, con una nota obligatoria que deja
 * la justificación de la llamada en `presupuestos.observaciones`.
 */
export function DialogoRespuestaTelefonica({
  presupuestoId,
  renglones,
  abierto,
  onCerrar,
}: DialogoRespuestaTelefonicaProps) {
  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="flex max-h-[85dvh] max-w-[560px] flex-col rounded-modal p-7 shadow-modal">
        {abierto && (
          <FormularioRespuestaTelefonica
            presupuestoId={presupuestoId}
            renglones={renglones}
            onCerrar={onCerrar}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FormularioRespuestaTelefonica({
  presupuestoId,
  renglones,
  onCerrar,
}: Omit<DialogoRespuestaTelefonicaProps, 'abierto'>) {
  const [decisiones, setDecisiones] = useState<Map<number, 'APROBADO' | 'RECHAZADO'>>(new Map());
  const [nota, setNota] = useState('');
  const responder = useResponderPresupuesto(presupuestoId);

  const decidir = (renglonId: number, decision: 'APROBADO' | 'RECHAZADO') =>
    setDecisiones((previas) => new Map(previas).set(renglonId, decision));

  const faltan = renglones.filter((r) => !decisiones.has(r.id)).length;
  const notaValida = nota.trim().length > 0;
  const puedeEnviar = faltan === 0 && notaValida;

  const motivoBloqueo = !notaValida
    ? 'La nota de la llamada es obligatoria.'
    : faltan > 0
      ? `Faltan ${faltan} ${faltan === 1 ? 'renglón' : 'renglones'} por decidir.`
      : undefined;

  const enviar = () => {
    if (!puedeEnviar) return;
    responder.mutate(
      {
        decisiones: Array.from(decisiones, ([renglonId, decision]) => ({ renglonId, decision })),
        nota: nota.trim(),
      },
      {
        onSuccess: () => {
          toast.success('Respuesta telefónica registrada.');
          onCerrar();
        },
        onError: (error) => toast.error(mensajeDeError(error)),
      },
    );
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">Registrar respuesta telefónica</DialogTitle>
      </DialogHeader>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto py-1">
        {responder.error && <AvisoSistema>{mensajeDeError(responder.error)}</AvisoSistema>}
        <p className="text-[13px] text-ink-2">
          Marcá la decisión que te comunicó el cliente en cada renglón y dejá una nota de la llamada.
        </p>

        <div className="flex flex-col gap-2.5">
          {renglones.map((renglon) => {
            const decision = decisiones.get(renglon.id);
            return (
              <div key={renglon.id} className="rounded-control border border-line-input p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <Semaforo criticidad={renglon.criticidad} />
                    <p className="mt-1 truncate text-[13.5px] font-medium text-ink">{renglon.descripcion}</p>
                  </div>
                  <Money
                    value={calcularSubtotalRenglon(renglon)}
                    className="shrink-0 text-[13px] text-ink-2"
                  />
                </div>
                <div className="mt-2.5 flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant={decision === 'APROBADO' ? 'default' : 'outline'}
                    aria-pressed={decision === 'APROBADO'}
                    className="flex-1"
                    onClick={() => decidir(renglon.id, 'APROBADO')}
                  >
                    Aprobar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={decision === 'RECHAZADO' ? 'destructive' : 'outline'}
                    aria-pressed={decision === 'RECHAZADO'}
                    className="flex-1"
                    onClick={() => decidir(renglon.id, 'RECHAZADO')}
                  >
                    Rechazar
                  </Button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="nota-respuesta-telefonica">Nota de la llamada (obligatoria)</Label>
          <Textarea
            id="nota-respuesta-telefonica"
            value={nota}
            onChange={(evento) => setNota(evento.target.value)}
            placeholder="Ej.: Llamé al cliente a las 10:15; aprueba frenos y fuelle, rechaza la purga de líquido por ahora."
            maxLength={500}
          />
        </div>
      </div>
      <DialogFooter className="mt-1 gap-2.5">
        <Button type="button" variant="outline" onClick={onCerrar} disabled={responder.isPending}>
          Cancelar
        </Button>
        <Button
          type="button"
          disabled={!puedeEnviar || responder.isPending}
          title={motivoBloqueo}
          onClick={enviar}
        >
          Registrar respuesta
        </Button>
      </DialogFooter>
    </>
  );
}
