import { zodResolver } from '@hookform/resolvers/zod';
import { type ItemHistorialDTO, type NotaCorreccionAlta, notaCorreccionAltaSchema } from '@taller/shared';
import { useForm } from 'react-hook-form';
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
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Textarea } from '@/components/ui/textarea';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useAgregarNotaCorreccion } from '../api';

interface DialogoNotaCorreccionProps {
  /** El ítem y la orden a los que se agrega la nota; `null` con el diálogo cerrado. */
  destino: { otId: number; item: ItemHistorialDTO } | null;
  onCerrar: () => void;
}

/**
 * Nota de corrección posterior a la entrega (ADMIN, H-3). Sin imagen de referencia: sigue el diálogo de
 * app/intervalos-dialogo.png. Lo original no se toca: la nota se muestra al lado.
 */
export function DialogoNotaCorreccion({ destino, onCerrar }: DialogoNotaCorreccionProps) {
  return (
    <Dialog open={destino !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[520px] rounded-modal p-7 shadow-modal">
        {destino && <Formulario key={destino.item.id} destino={destino} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({
  destino,
  onCerrar,
}: {
  destino: NonNullable<DialogoNotaCorreccionProps['destino']>;
  onCerrar: () => void;
}) {
  const agregar = useAgregarNotaCorreccion();
  const form = useForm<NotaCorreccionAlta>({
    resolver: zodResolver(notaCorreccionAltaSchema),
    mode: 'onTouched',
    defaultValues: { texto: '' },
  });

  const guardar = form.handleSubmit((datos) =>
    agregar.mutate(
      { otId: destino.otId, itemId: destino.item.id, datos },
      {
        onSuccess: () => {
          toast.success('Nota de corrección agregada.');
          onCerrar();
        },
        onError: (error) => aplicarErroresDeCampo(form, error),
      },
    ),
  );

  const error = agregar.error;
  const vaALosCampos = error instanceof ErrorApi && error.erroresDeCampo.length > 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">Nota de corrección</DialogTitle>
        <DialogDescription className="text-[13.5px] leading-relaxed text-ink-2">
          Sobre «{destino.item.descripcion}». La orden ya está entregada: el registro original no se modifica,
          la nota se agrega a su lado.
        </DialogDescription>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {error && !vaALosCampos && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}
          <FormField
            control={form.control}
            name="texto"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Qué hay que corregir o aclarar</FormLabel>
                <FormControl>
                  <Textarea
                    {...field}
                    rows={4}
                    maxLength={2000}
                    placeholder="Ej.: El kit incluía también el rodamiento."
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <DialogFooter className="gap-2.5">
            <Button type="button" variant="outline" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={agregar.isPending}>
              Agregar nota
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
}
