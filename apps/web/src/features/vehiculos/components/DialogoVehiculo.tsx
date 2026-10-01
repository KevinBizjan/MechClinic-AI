import { zodResolver } from '@hookform/resolvers/zod';
import { type VehiculoAltaInput, type VehiculoDTO, vehiculoAltaSchema } from '@taller/shared';
import { useForm } from 'react-hook-form';
import { AvisoSistema } from '@/components/AvisoSistema';
import { CampoTexto } from '@/components/formularios/CampoTexto';
import { PatenteInput } from '@/components/PatenteInput';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useCrearVehiculo, useEditarVehiculo } from '../api';

interface DialogoVehiculoProps {
  abierto: boolean;
  /** `null`: alta. Con un vehículo: edición. */
  vehiculo: VehiculoDTO | null;
  /** Titular del alta en mostrador, fijo por venir de la ficha de ese cliente (V-4/V-6: nunca editable acá). */
  clienteId?: number;
  onCerrar: () => void;
  onCreado?: (vehiculo: VehiculoDTO) => void;
}

/** Alta y edición de vehículo (V-1, V-7). Sin imagen propia: docs/wireframes "Sin dibujar". */
export function DialogoVehiculo({ abierto, vehiculo, clienteId, onCerrar, onCreado }: DialogoVehiculoProps) {
  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[520px] rounded-modal p-7 shadow-modal">
        {abierto && (
          <FormularioVehiculo
            vehiculo={vehiculo}
            clienteId={clienteId}
            onCerrar={onCerrar}
            onCreado={onCreado}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function FormularioVehiculo({
  vehiculo,
  clienteId,
  onCerrar,
  onCreado,
}: Omit<DialogoVehiculoProps, 'abierto'>) {
  const crear = useCrearVehiculo();
  const editar = useEditarVehiculo();
  const esAlta = vehiculo === null;
  const guardado = esAlta ? crear : editar;

  const form = useForm<VehiculoAltaInput>({
    resolver: zodResolver(vehiculoAltaSchema),
    mode: 'onTouched',
    defaultValues: {
      patente: vehiculo?.patente ?? '',
      vin: vehiculo?.vin ?? '',
      nroMotor: vehiculo?.nroMotor ?? '',
      marca: vehiculo?.marca ?? '',
      modelo: vehiculo?.modelo ?? '',
      anio: vehiculo?.anio,
    },
  });

  const alFallar = (error: unknown) => {
    if (
      error instanceof ErrorApi &&
      (error.code === 'PATENTE_EN_USO' || error.code === 'PATENTE_RECHAZADA')
    ) {
      form.setError('patente', { type: 'server', message: error.message }, { shouldFocus: true });
      return;
    }
    if (error instanceof ErrorApi && error.code === 'VIN_EN_USO') {
      form.setError('vin', { type: 'server', message: error.message }, { shouldFocus: true });
      return;
    }
    aplicarErroresDeCampo(form, error);
  };

  const guardar = form.handleSubmit((datos) => {
    if (esAlta) {
      crear.mutate(
        { ...datos, clienteId },
        {
          onSuccess: (creado) => {
            onCerrar();
            onCreado?.(creado);
            crear.reset();
          },
          onError: alFallar,
        },
      );
    } else {
      editar.mutate({ id: vehiculo.id, cambios: datos }, { onSuccess: onCerrar, onError: alFallar });
    }
  });

  const error = guardado.error;
  const codigosDeCampo = ['PATENTE_EN_USO', 'PATENTE_RECHAZADA', 'VIN_EN_USO'];
  const vaALosCampos =
    error instanceof ErrorApi && (codigosDeCampo.includes(error.code) || error.erroresDeCampo.length > 0);

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">
          {esAlta ? 'Nuevo vehículo' : 'Editar ficha técnica'}
        </DialogTitle>
      </DialogHeader>
      <Form {...form}>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {error && !vaALosCampos && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}
          <FormField
            control={form.control}
            name="patente"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Patente</FormLabel>
                <FormControl>
                  <PatenteInput
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    autoComplete="off"
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoTexto control={form.control} name="marca" etiqueta="Marca" autoComplete="off" />
            <CampoTexto control={form.control} name="modelo" etiqueta="Modelo" autoComplete="off" />
          </div>
          <CampoTexto
            control={form.control}
            name="anio"
            etiqueta="Año"
            type="number"
            inputMode="numeric"
            autoComplete="off"
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <CampoTexto
              control={form.control}
              name="vin"
              etiqueta="Chasis (VIN)"
              placeholder="Opcional"
              autoComplete="off"
            />
            <CampoTexto
              control={form.control}
              name="nroMotor"
              etiqueta="Motor"
              placeholder="Opcional"
              autoComplete="off"
            />
          </div>
          <DialogFooter className="mt-1 gap-2.5">
            <Button type="button" variant="outline" onClick={onCerrar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={guardado.isPending}>
              {esAlta ? 'Agregar vehículo' : 'Guardar cambios'}
            </Button>
          </DialogFooter>
        </form>
      </Form>
    </>
  );
}
