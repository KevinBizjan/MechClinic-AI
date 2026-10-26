import { zodResolver } from '@hookform/resolvers/zod';
import { type EstadoMotorAltaInput, type EstadoMotorDTO, estadoMotorAltaSchema } from '@taller/shared';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { AvisoSistema } from '@/components/AvisoSistema';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { mensajeDeError } from '@/lib/formularios';
import { useActualizarEstadoMotor } from '../api';

interface DialogoEstadoMotorProps {
  otId: number;
  estadoMotor: EstadoMotorDTO | null;
  abierto: boolean;
  onCerrar: () => void;
}

const CODIGO_OBD = /^[PCBU][0-3][0-9A-F]{3}$/;

/** Carga o corrección del estado del motor (OT-7): sin imagen propia, docs/wireframes "Sin dibujar". */
export function DialogoEstadoMotor({ otId, estadoMotor, abierto, onCerrar }: DialogoEstadoMotorProps) {
  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[480px] rounded-modal p-7 shadow-modal">
        {abierto && <FormularioEstadoMotor otId={otId} estadoMotor={estadoMotor} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function FormularioEstadoMotor({ otId, estadoMotor, onCerrar }: Omit<DialogoEstadoMotorProps, 'abierto'>) {
  const guardar = useActualizarEstadoMotor();
  const [codigoNuevo, setCodigoNuevo] = useState('');
  const [errorCodigo, setErrorCodigo] = useState<string | null>(null);

  const form = useForm<EstadoMotorAltaInput>({
    resolver: zodResolver(estadoMotorAltaSchema),
    defaultValues: {
      temperaturaRefrigeranteC: estadoMotor?.temperaturaRefrigerante.valor,
      presionAceiteBar: estadoMotor?.presionAceite.valor,
      voltajeBateriaV: estadoMotor?.voltajeBateria.valor,
      codigosObd: estadoMotor?.codigosObd ?? [],
    },
  });

  const codigos = form.watch('codigosObd') ?? [];

  const agregarCodigo = () => {
    const normalizado = codigoNuevo.trim().toUpperCase();
    if (!normalizado) return;
    if (!CODIGO_OBD.test(normalizado)) {
      setErrorCodigo('Ingresá un código OBD-II válido (p. ej. P0810).');
      return;
    }
    if (codigos.includes(normalizado)) {
      setErrorCodigo('Ese código ya está cargado.');
      return;
    }
    if (codigos.length >= 20) {
      setErrorCodigo('Podés cargar hasta 20 códigos.');
      return;
    }
    form.setValue('codigosObd', [...codigos, normalizado], { shouldValidate: true });
    setCodigoNuevo('');
    setErrorCodigo(null);
  };

  const quitarCodigo = (codigo: string) =>
    form.setValue(
      'codigosObd',
      codigos.filter((c) => c !== codigo),
      { shouldValidate: true },
    );

  const enviar = form.handleSubmit((datos) => {
    guardar.mutate({ id: otId, datos }, { onSuccess: onCerrar });
  });

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">
          {estadoMotor ? 'Editar estado del motor' : 'Cargar estado del motor'}
        </DialogTitle>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
          {guardar.error && <AvisoSistema>{mensajeDeError(guardar.error)}</AvisoSistema>}

          <div className="grid grid-cols-3 gap-3">
            <FormField
              control={form.control}
              name="temperaturaRefrigeranteC"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Refrigerante (°C)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      inputMode="numeric"
                      value={field.value ?? ''}
                      onBlur={field.onBlur}
                      onChange={(evento) =>
                        field.onChange(evento.target.value === '' ? undefined : Number(evento.target.value))
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="presionAceiteBar"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Presión (bar)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={field.value ?? ''}
                      onBlur={field.onBlur}
                      onChange={(evento) =>
                        field.onChange(evento.target.value === '' ? undefined : Number(evento.target.value))
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="voltajeBateriaV"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Batería (V)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.1"
                      inputMode="decimal"
                      value={field.value ?? ''}
                      onBlur={field.onBlur}
                      onChange={(evento) =>
                        field.onChange(evento.target.value === '' ? undefined : Number(evento.target.value))
                      }
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          <FormField
            control={form.control}
            name="codigosObd"
            render={() => (
              <FormItem>
                <FormLabel>Códigos OBD-II (opcional)</FormLabel>
                {codigos.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {codigos.map((codigo) => (
                      <span
                        key={codigo}
                        className="inline-flex items-center gap-1.5 rounded-[7px] bg-ink py-[3px] pr-1.5 pl-2 font-mono text-[12px] font-semibold text-white"
                      >
                        {codigo}
                        <button
                          type="button"
                          aria-label={`Quitar el código ${codigo}`}
                          onClick={() => quitarCodigo(codigo)}
                        >
                          <X className="size-3" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <FormControl>
                    <Input
                      value={codigoNuevo}
                      placeholder="P0810"
                      className="font-mono uppercase"
                      onChange={(evento) => {
                        setCodigoNuevo(evento.target.value);
                        setErrorCodigo(null);
                      }}
                      onKeyDown={(evento) => {
                        if (evento.key === 'Enter') {
                          evento.preventDefault();
                          agregarCodigo();
                        }
                      }}
                    />
                  </FormControl>
                  <Button type="button" variant="outline" onClick={agregarCodigo}>
                    Agregar
                  </Button>
                </div>
                {errorCodigo && <p className="text-[12.5px] text-ink">{errorCodigo}</p>}
                <FormMessage />
              </FormItem>
            )}
          />

          <DialogFooter className="mt-1 gap-2.5">
            <Button type="button" variant="outline" onClick={onCerrar} disabled={guardar.isPending}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardar.isPending}>
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
}
