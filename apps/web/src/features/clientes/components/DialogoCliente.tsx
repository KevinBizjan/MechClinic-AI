import { zodResolver } from '@hookform/resolvers/zod';
import {
  type ClienteAltaInput,
  type ClienteDTO,
  clienteAltaSchema,
  type TipoDocumento,
} from '@taller/shared';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { useForm } from 'react-hook-form';
import { AvisoSistema } from '@/components/AvisoSistema';
import { CampoTexto } from '@/components/formularios/CampoTexto';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { RadioGroup } from '@/components/ui/radio-group';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { cn } from '@/lib/utils';
import { useCrearCliente, useEditarCliente } from '../api';

const TIPOS_DOCUMENTO: { valor: TipoDocumento; titulo: string; placeholder: string }[] = [
  { valor: 'DNI', titulo: 'DNI', placeholder: 'Sólo números' },
  { valor: 'CUIT', titulo: 'CUIT', placeholder: 'XX-XXXXXXXX-X' },
  { valor: 'PASAPORTE', titulo: 'Pasaporte', placeholder: 'Letras y números' },
];

export const nombreCompleto = (cliente: Pick<ClienteDTO, 'nombre' | 'apellido'>) =>
  cliente.apellido ? `${cliente.nombre} ${cliente.apellido}` : cliente.nombre;

interface DialogoClienteProps {
  /** `null`: alta. Con un cliente: edición. */
  cliente: ClienteDTO | null;
  abierto: boolean;
  onCerrar: () => void;
  onCreado?: (cliente: ClienteDTO) => void;
}

/** Alta y edición de cliente (V-4, V-7). Sin imagen propia: docs/wireframes "Sin dibujar", modelo app/usuarios-nuevo.png. */
export function DialogoCliente({ cliente, abierto, onCerrar, onCreado }: DialogoClienteProps) {
  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[560px] rounded-modal p-7 shadow-modal">
        {abierto && <FormularioCliente cliente={cliente} onCerrar={onCerrar} onCreado={onCreado} />}
      </DialogContent>
    </Dialog>
  );
}

function FormularioCliente({ cliente, onCerrar, onCreado }: Omit<DialogoClienteProps, 'abierto'>) {
  const crear = useCrearCliente();
  const editar = useEditarCliente();
  const esAlta = cliente === null;
  const guardado = esAlta ? crear : editar;

  const form = useForm<ClienteAltaInput>({
    resolver: zodResolver(clienteAltaSchema),
    mode: 'onTouched',
    defaultValues: {
      nombre: cliente?.nombre ?? '',
      apellido: cliente?.apellido ?? '',
      tipoDocumento: cliente?.tipoDocumento ?? 'DNI',
      nroDocumento: cliente?.nroDocumento ?? '',
      telefono: cliente?.telefono ?? '',
      email: cliente?.email ?? '',
    },
  });

  const tipoDocumento = form.watch('tipoDocumento');
  const placeholderDocumento = TIPOS_DOCUMENTO.find(({ valor }) => valor === tipoDocumento)?.placeholder;

  const alFallar = (error: unknown) => {
    if (error instanceof ErrorApi && error.code === 'DOCUMENTO_EN_USO') {
      form.setError('nroDocumento', { type: 'server', message: error.message }, { shouldFocus: true });
      return;
    }
    aplicarErroresDeCampo(form, error);
  };

  const guardar = form.handleSubmit((datos) => {
    if (esAlta) {
      crear.mutate(datos, {
        onSuccess: (creado) => {
          onCerrar();
          onCreado?.(creado);
          crear.reset();
        },
        onError: alFallar,
      });
    } else {
      editar.mutate({ id: cliente.id, cambios: datos }, { onSuccess: onCerrar, onError: alFallar });
    }
  });

  const error = guardado.error;
  const vaALosCampos =
    error instanceof ErrorApi && (error.code === 'DOCUMENTO_EN_USO' || error.erroresDeCampo.length > 0);

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">
          {esAlta ? 'Nuevo cliente' : 'Editar datos'}
        </DialogTitle>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {error && !vaALosCampos && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}
          <FormField
            control={form.control}
            name="tipoDocumento"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tipo de documento</FormLabel>
                <FormControl>
                  <RadioGroup
                    value={field.value}
                    onValueChange={field.onChange}
                    className="grid grid-cols-3 gap-2.5"
                  >
                    {TIPOS_DOCUMENTO.map(({ valor, titulo }) => (
                      <RadioGroupPrimitive.Item
                        key={valor}
                        value={valor}
                        className={cn(
                          'flex min-h-11 items-center justify-center rounded-control border px-3 py-2 text-[14px] font-semibold transition-colors',
                          field.value === valor
                            ? 'border-brand bg-brand-soft text-brand-ink'
                            : 'border-line-input bg-surface text-ink hover:bg-canvas',
                        )}
                      >
                        {titulo}
                      </RadioGroupPrimitive.Item>
                    ))}
                  </RadioGroup>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <CampoTexto
            control={form.control}
            name="nroDocumento"
            etiqueta="Documento"
            placeholder={placeholderDocumento}
            autoComplete="off"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoTexto
              control={form.control}
              name="nombre"
              etiqueta="Nombre o razón social"
              autoComplete="off"
            />
            <div>
              <CampoTexto control={form.control} name="apellido" etiqueta="Apellido" autoComplete="off" />
              <p className="mt-1 text-[12.5px] text-ink-2">Dejalo vacío si es una empresa.</p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoTexto
              control={form.control}
              name="telefono"
              etiqueta="Teléfono"
              type="tel"
              autoComplete="off"
            />
            <CampoTexto
              control={form.control}
              name="email"
              etiqueta="Email"
              type="email"
              autoComplete="off"
            />
          </div>
          <DialogFooter className="mt-1 gap-2.5">
            <Button type="button" variant="outline" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardado.isPending}>
              {esAlta ? 'Crear cliente' : 'Guardar cambios'}
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
}
