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
import { formatearDiaDeLaSemana, hoyEnElTaller, partesEnElTaller } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/formularios';
import { useReprogramarTurno } from '../api';
import { SelectorDeHorario } from './SelectorDeHorario';

interface DialogoReprogramarProps {
  turno: TurnoDTO | null;
  onCerrar: () => void;
}

/** Mueve un turno a otro horario con la misma duración; si el puesto sigue libre se queda en él. */
export function DialogoReprogramar({ turno, onCerrar }: DialogoReprogramarProps) {
  return (
    <Dialog open={turno !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[520px] rounded-modal p-7 shadow-modal">
        {turno && <FormularioReprogramacion turno={turno} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function FormularioReprogramacion({ turno, onCerrar }: { turno: TurnoDTO; onCerrar: () => void }) {
  const reprogramar = useReprogramarTurno();
  const actual = partesEnElTaller(turno.inicio);
  const [dia, setDia] = useState(actual.dia);
  const [inicio, setInicio] = useState<string | null>(null);

  const confirmar = () => {
    if (!inicio) return;
    reprogramar.mutate(
      { id: turno.id, datos: { inicio } },
      {
        onSuccess: () => {
          toast.success('Turno reprogramado. Se le avisó al cliente.');
          onCerrar();
        },
      },
    );
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">Reprogramar el turno</DialogTitle>
        <DialogDescription className="text-[13.5px] leading-relaxed text-ink-2">
          {turno.vehiculo.marca} {turno.vehiculo.modelo} · {turno.vehiculo.patente}. Hoy está el{' '}
          {formatearDiaDeLaSemana(actual.dia)} a las {actual.hora}.
        </DialogDescription>
      </DialogHeader>
      {reprogramar.error && <AvisoSistema>{mensajeDeError(reprogramar.error)}</AvisoSistema>}
      <SelectorDeHorario
        subsistemaId={turno.subsistema?.id ?? null}
        dia={dia}
        desde={hoyEnElTaller()}
        onDia={(nuevo) => {
          setDia(nuevo);
          setInicio(null);
        }}
        inicio={inicio}
        onInicio={setInicio}
      />
      <DialogFooter className="mt-1 gap-2.5">
        <Button type="button" variant="outline" onClick={onCerrar} disabled={reprogramar.isPending}>
          Cancelar
        </Button>
        <Button type="button" onClick={confirmar} disabled={!inicio || reprogramar.isPending}>
          Reprogramar
        </Button>
      </DialogFooter>
    </>
  );
}
