import { zodResolver } from '@hookform/resolvers/zod';
import { type PuestoDTO, TIPOS_PUESTO } from '@taller/shared';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { AvisoSistema } from '@/components/AvisoSistema';
import { CampoTexto } from '@/components/formularios/CampoTexto';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useCrearPuesto, useEditarPuesto } from '../api';
import { aPuestoDeLaApi, type PuestoForm, puestoFormSchema } from '../esquemas';
import { ETIQUETA_TIPO_PUESTO } from './TarjetaPuestos';

interface DialogoPuestoProps {
  /** `null`: alta. Con un puesto: edición. */
  puesto: PuestoDTO | null;
  abierto: boolean;
  onCerrar: () => void;
}

/** Alta y edición de un puesto de trabajo. */
export function DialogoPuesto({ puesto, abierto, onCerrar }: DialogoPuestoProps) {
  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[520px] rounded-modal p-7 shadow-modal">
        {abierto && <FormularioPuesto puesto={puesto} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function FormularioPuesto({ puesto, onCerrar }: Omit<DialogoPuestoProps, 'abierto'>) {
  const crear = useCrearPuesto();
  const editar = useEditarPuesto();
  const esAlta = puesto === null;
  const guardado = esAlta ? crear : editar;

  const form = useForm<PuestoForm, unknown, z.output<typeof puestoFormSchema>>({
    resolver: zodResolver(puestoFormSchema),
    mode: 'onTouched',
    defaultValues: {
      codigo: puesto?.codigo ?? '',
      nombre: puesto?.nombre ?? '',
      tipo: puesto?.tipo ?? 'ELEVADOR',
      orden: puesto ? String(puesto.orden) : '',
    },
  });

  const alFallar = (error: unknown) => {
    if (error instanceof ErrorApi && error.code === 'CODIGO_EN_USO') {
      form.setError('codigo', { type: 'server', message: error.message }, { shouldFocus: true });
      return;
    }
    aplicarErroresDeCampo(form, error);
  };

  const guardar = form.handleSubmit((valores) => {
    const datos = aPuestoDeLaApi(valores);
    if (esAlta) crear.mutate(datos, { onSuccess: onCerrar, onError: alFallar });
    else editar.mutate({ id: puesto.id, cambios: datos }, { onSuccess: onCerrar, onError: alFallar });
  });

  const error = guardado.error;
  const vaALosCampos =
    error instanceof ErrorApi && (error.code === 'CODIGO_EN_USO' || error.erroresDeCampo.length > 0);

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">
          {esAlta ? 'Nuevo puesto' : 'Editar puesto'}
        </DialogTitle>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {error && !vaALosCampos && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}
          <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
            <CampoTexto
              control={form.control}
              name="codigo"
              etiqueta="Código"
              autoComplete="off"
              placeholder="E1"
            />
            <CampoTexto
              control={form.control}
              name="nombre"
              etiqueta="Nombre"
              autoComplete="off"
              placeholder="Elevador 1"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="tipo"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tipo</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {TIPOS_PUESTO.map((tipo) => (
                        <SelectItem key={tipo} value={tipo}>
                          {ETIQUETA_TIPO_PUESTO[tipo]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <CampoTexto
              control={form.control}
              name="orden"
              etiqueta="Orden"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Al final"
            />
          </div>
          <p className="text-[13px] leading-relaxed text-ink-2">
            El orden define a qué puesto se asigna primero un turno nuevo: el de número menor. Sin orden,
            queda al final.
          </p>
          <DialogFooter className="mt-1 gap-2.5">
            <Button type="button" variant="outline" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardado.isPending}>
              {esAlta ? 'Crear puesto' : 'Guardar cambios'}
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
}
