import { zodResolver } from '@hookform/resolvers/zod';
import { type ConfiguracionDTO, GRANULARIDADES_TURNO_MIN } from '@taller/shared';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { AvisoSistema } from '@/components/AvisoSistema';
import { CampoTexto } from '@/components/formularios/CampoTexto';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useActualizarConfiguracion } from '../api';
import {
  aParametrosDeLaApi,
  type ParametrosForm,
  parametrosDesdeConfiguracion,
  parametrosFormSchema,
} from '../esquemas';
import { TarjetaConfig } from './TarjetaConfig';

const Ayuda = ({ children }: { children: string }) => (
  <p className="mt-1.5 text-[12.5px] text-ink-2">{children}</p>
);

/** "Parámetros del taller" (app/config.png): tarifa, contacto y las reglas con las que se calcula la agenda. */
export function TarjetaParametros({ configuracion }: { configuracion: ConfiguracionDTO }) {
  const actualizar = useActualizarConfiguracion();
  const form = useForm<ParametrosForm>({
    resolver: zodResolver(parametrosFormSchema),
    mode: 'onTouched',
    defaultValues: parametrosDesdeConfiguracion(configuracion),
  });
  const { isDirty, dirtyFields } = form.formState;

  const guardar = form.handleSubmit((valores) => {
    actualizar.mutate(aParametrosDeLaApi(valores, dirtyFields), {
      onSuccess: (guardada) => {
        form.reset(parametrosDesdeConfiguracion(guardada));
        toast.success('Parámetros guardados.');
      },
      onError: (error) => aplicarErroresDeCampo(form, error),
    });
  });

  const error = actualizar.error;
  const vaALosCampos = error instanceof ErrorApi && error.erroresDeCampo.length > 0;

  return (
    <TarjetaConfig titulo="Parámetros del taller">
      <Form {...form}>
        <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
          {error && !vaALosCampos && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}

          <CampoTexto
            control={form.control}
            name="nombreTaller"
            etiqueta="Nombre del taller"
            autoComplete="off"
          />

          <FormField
            control={form.control}
            name="tarifaHoraManoObra"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tarifa por hora de mano de obra</FormLabel>
                <div className="relative">
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 font-mono text-[15px] text-ink-2"
                  >
                    $
                  </span>
                  <FormControl>
                    <Input {...field} inputMode="decimal" autoComplete="off" className="pl-9 font-mono" />
                  </FormControl>
                </div>
                <FormMessage />
                <Ayuda>
                  Se guarda en cada ítem al cargarlo: cambiarla no altera presupuestos ya emitidos.
                </Ayuda>
              </FormItem>
            )}
          />

          <div>
            <CampoTexto
              control={form.control}
              name="telefonoContacto"
              etiqueta="Teléfono de contacto"
              type="tel"
            />
            <Ayuda>Aparece en el aviso de seguridad del asistente.</Ayuda>
          </div>

          <div>
            <Label htmlFor="zona-horaria">Zona horaria</Label>
            <Input
              id="zona-horaria"
              value={configuracion.zonaHoraria}
              readOnly
              className="mt-2 bg-surface-2 font-mono text-[14px]"
            />
          </div>

          <fieldset className="flex flex-col gap-4 border-t border-line-soft pt-4">
            <legend className="mb-1 text-[11px] font-bold tracking-[.08em] text-ink-2 uppercase">
              Agenda
            </legend>
            <FormField
              control={form.control}
              name="granularidadTurnoMin"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Intervalo entre turnos</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {GRANULARIDADES_TURNO_MIN.map((minutos) => (
                        <SelectItem key={minutos} value={String(minutos)}>
                          {minutos} minutos
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                  <Ayuda>Los turnos arrancan en múltiplos de este intervalo.</Ayuda>
                </FormItem>
              )}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <CampoTexto
                  control={form.control}
                  name="anticipacionMinimaMin"
                  etiqueta="Anticipación mínima (minutos)"
                  inputMode="numeric"
                  autoComplete="off"
                />
                <Ayuda>También es el plazo hasta el que el cliente puede cancelar.</Ayuda>
              </div>
              <div>
                <CampoTexto
                  control={form.control}
                  name="horizonteAgendaDias"
                  etiqueta="Horizonte (días)"
                  inputMode="numeric"
                  autoComplete="off"
                />
                <Ayuda>Hasta cuántos días adelante se ofrecen turnos.</Ayuda>
              </div>
              <div>
                <CampoTexto
                  control={form.control}
                  name="horasExpiracionPrereserva"
                  etiqueta="Vencimiento de pre-reservas (horas)"
                  inputMode="numeric"
                  autoComplete="off"
                />
                <Ayuda>Si nadie la confirma, la pre-reserva se libera sola.</Ayuda>
              </div>
              <div>
                <CampoTexto
                  control={form.control}
                  name="diasValidezPresupuesto"
                  etiqueta="Validez de los presupuestos (días)"
                  inputMode="numeric"
                  autoComplete="off"
                />
                <Ayuda>Cuánto tiempo puede aprobarlos el cliente.</Ayuda>
              </div>
            </div>
          </fieldset>

          <footer className="mt-1 flex flex-wrap items-center justify-between gap-3 border-t border-line-soft pt-4">
            <p role="status" className="text-[13px] text-ink-2">
              {isDirty ? 'Tenés cambios sin guardar.' : 'Todo guardado.'}
            </p>
            <Button type="submit" disabled={!isDirty || actualizar.isPending}>
              Guardar cambios
            </Button>
          </footer>
        </form>
      </Form>
    </TarjetaConfig>
  );
}
