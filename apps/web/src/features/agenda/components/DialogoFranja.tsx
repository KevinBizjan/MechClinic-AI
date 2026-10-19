import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { AvisoSistema } from '@/components/AvisoSistema';
import { CampoTexto } from '@/components/formularios/CampoTexto';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form } from '@/components/ui/form';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useAgregarFranja } from '../api';
import { FRANJA_POR_DEFECTO, nombreDelDia } from '../constantes';
import { type FranjaForm, franjaFormSchema } from '../esquemas';

interface DialogoFranjaProps {
  /** Día (1 a 7) al que se agrega la franja; `null` con el diálogo cerrado. */
  dia: number | null;
  onCerrar: () => void;
}

/** Agrega una franja a un día. Las franjas de un mismo día no se pueden solapar (docs/03 S8). */
export function DialogoFranja({ dia, onCerrar }: DialogoFranjaProps) {
  return (
    <Dialog open={dia !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[460px] rounded-modal p-7 shadow-modal">
        {dia !== null && <FormularioFranja dia={dia} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function FormularioFranja({ dia, onCerrar }: { dia: number; onCerrar: () => void }) {
  const agregar = useAgregarFranja();
  const form = useForm<FranjaForm>({
    resolver: zodResolver(franjaFormSchema),
    mode: 'onTouched',
    defaultValues: { horaDesde: FRANJA_POR_DEFECTO.horaDesde, horaHasta: '18:00' },
  });

  const guardar = form.handleSubmit((franja) => {
    agregar.mutate(
      { diaSemana: dia, ...franja },
      { onSuccess: onCerrar, onError: (error) => aplicarErroresDeCampo(form, error) },
    );
  });

  const error = agregar.error;
  const vaALosCampos = error instanceof ErrorApi && error.erroresDeCampo.length > 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">
          Nueva franja del {nombreDelDia(dia).toLowerCase()}
        </DialogTitle>
        <DialogDescription className="text-[13.5px] text-ink-2">
          Hora local del taller. No puede superponerse con otra franja del mismo día.
        </DialogDescription>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {error && !vaALosCampos && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}
          <div className="grid grid-cols-2 gap-3">
            <CampoTexto control={form.control} name="horaDesde" etiqueta="Abre" type="time" />
            <CampoTexto control={form.control} name="horaHasta" etiqueta="Cierra" type="time" />
          </div>
          <DialogFooter className="mt-1 gap-2.5">
            <Button type="button" variant="outline" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={agregar.isPending}>
              Agregar franja
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
}
