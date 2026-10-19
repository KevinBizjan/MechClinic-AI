import { zodResolver } from '@hookform/resolvers/zod';
import type { BloqueoAltaInput, PuestoDTO, TurnoAfectadoDTO } from '@taller/shared';
import { TriangleAlert } from 'lucide-react';
import { useEffect, useMemo } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { AvisoSistema } from '@/components/AvisoSistema';
import { CampoTexto } from '@/components/formularios/CampoTexto';
import { Button } from '@/components/ui/button';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { formatearDiaYHora, hoyEnElTaller } from '@/lib/fechas';
import { aplicarErroresDeCampo, mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useValorDiferido } from '@/lib/use-valor-diferido';
import { useCrearBloqueo, useVistaPreviaBloqueo } from '../api';
import { ALCANCE_TODOS, aBloqueoDeLaApi, type BloqueoForm, bloqueoFormSchema } from '../esquemas';

interface FormularioBloqueoProps {
  puestos: PuestoDTO[];
  onCerrar: () => void;
}

/** "Patente · jue 14:00 · E1, Patente · jue 14:00 · FOSA y …", como en app/config-bloqueo.png. */
function listarAfectados(turnos: TurnoAfectadoDTO[]): string {
  const textos = turnos.map(
    (turno) => `${turno.vehiculo.patente} · ${formatearDiaYHora(turno.inicio)} · ${turno.puesto.codigo}`,
  );
  return textos.length > 1
    ? `${textos.slice(0, -1).join(', ')} y ${textos[textos.length - 1]}`
    : (textos[0] ?? '');
}

const cantidadDeTurnos = (n: number) => (n === 1 ? '1 turno' : `${n} turnos`);

/** Vista previa de los turnos que quedarían dentro del bloqueo: la gente que ya reservó ahí hay que reprogramarla. */
function VistaPrevia({ cuerpo }: { cuerpo: BloqueoAltaInput | null }) {
  const vistaPrevia = useVistaPreviaBloqueo(cuerpo);

  if (cuerpo === null) {
    return <p className="text-[13px] text-ink-2">Completá las fechas para ver qué turnos afecta.</p>;
  }
  if (vistaPrevia.isError) {
    return <AvisoSistema>{mensajeDeError(vistaPrevia.error)}</AvisoSistema>;
  }
  if (!vistaPrevia.data) {
    return (
      <p role="status" className="text-[13px] text-ink-2">
        Calculando los turnos afectados…
      </p>
    );
  }

  const { turnosAfectados } = vistaPrevia.data;
  if (turnosAfectados.length === 0) {
    return <p className="text-[13px] text-ink-2">No afecta a ningún turno.</p>;
  }
  return (
    <div
      role="status"
      className="flex items-start gap-3 rounded-control bg-aviso px-4 py-3 text-[14px] leading-snug text-white"
    >
      <TriangleAlert className="mt-px size-[18px] shrink-0" aria-hidden="true" />
      <p>
        <strong className="font-bold">Afecta a {cantidadDeTurnos(turnosAfectados.length)}:</strong>{' '}
        {listarAfectados(turnosAfectados)}. Quedan en su lugar: reprogramalos o cancelalos desde la agenda
        para avisar a los clientes.
      </p>
    </div>
  );
}

export function FormularioBloqueo({ puestos, onCerrar }: FormularioBloqueoProps) {
  const crear = useCrearBloqueo();
  const hoy = hoyEnElTaller();
  const form = useForm<BloqueoForm>({
    resolver: zodResolver(bloqueoFormSchema),
    mode: 'onTouched',
    defaultValues: {
      desde: hoy,
      hasta: hoy,
      alcance: ALCANCE_TODOS,
      motivo: '',
      porHoras: false,
      horaDesde: '08:00',
      horaHasta: '10:00',
    },
  });

  // Si el último día queda antes del primero, lo acompaña.
  useEffect(() => {
    const suscripcion = form.watch(({ desde, hasta }, { name }) => {
      if (name === 'desde' && desde && hasta && hasta < desde) form.setValue('hasta', desde);
    });
    return () => suscripcion.unsubscribe();
  }, [form]);

  const valores = form.watch();
  const porHoras = valores.porHoras;
  // La clave es un texto: así se espera a que el formulario deje de cambiar sin depender de la identidad de objetos.
  const claveDiferida = useValorDiferido(JSON.stringify(aBloqueoDeLaApi(valores, { vistaPrevia: true })));
  const cuerpo = useMemo(() => JSON.parse(claveDiferida) as BloqueoAltaInput | null, [claveDiferida]);

  const guardar = form.handleSubmit((datos) => {
    const alta = aBloqueoDeLaApi(datos);
    if (!alta) return;
    crear.mutate(alta, {
      onSuccess: ({ turnosAfectados }) => {
        toast.success('Bloqueo creado.', {
          description:
            turnosAfectados.length > 0
              ? `${cantidadDeTurnos(turnosAfectados.length)} quedaron adentro: reprogramalos o cancelalos desde la agenda.`
              : undefined,
        });
        onCerrar();
      },
      onError: (error) => aplicarErroresDeCampo(form, error),
    });
  });

  const error = crear.error;
  const vaALosCampos = error instanceof ErrorApi && error.erroresDeCampo.length > 0;

  return (
    <Form {...form}>
      <form
        onSubmit={guardar}
        noValidate
        aria-label="Nuevo bloqueo"
        className="mt-3 flex flex-col gap-4 rounded-card border border-line-soft bg-surface-2 p-4"
      >
        {error && !vaALosCampos && <AvisoSistema>{mensajeDeError(error)}</AvisoSistema>}
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_1.25fr]">
          <CampoTexto control={form.control} name="desde" etiqueta="Desde" type="date" />
          <CampoTexto control={form.control} name="hasta" etiqueta="Hasta" type="date" />
          <FormField
            control={form.control}
            name="alcance"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Alcance</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value={ALCANCE_TODOS}>Todos los puestos</SelectItem>
                    {puestos
                      .filter((puesto) => puesto.activo)
                      .map((puesto) => (
                        <SelectItem key={puesto.id} value={String(puesto.id)}>
                          {puesto.codigo} · {puesto.nombre}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>
        <CampoTexto
          control={form.control}
          name="motivo"
          etiqueta="Motivo"
          autoComplete="off"
          placeholder="Feriado, mantenimiento, ausencia…"
        />
        <FormField
          control={form.control}
          name="porHoras"
          render={({ field }) => (
            <FormItem className="flex flex-row items-center gap-3 space-y-0">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel className="font-normal text-ink">Sólo una parte del día</FormLabel>
            </FormItem>
          )}
        />
        {porHoras && (
          <div className="grid grid-cols-2 gap-3 sm:max-w-[360px]">
            <CampoTexto control={form.control} name="horaDesde" etiqueta="De" type="time" />
            <CampoTexto control={form.control} name="horaHasta" etiqueta="A" type="time" />
          </div>
        )}
        <VistaPrevia cuerpo={cuerpo} />
        <div className="flex flex-wrap justify-end gap-2.5">
          <Button type="button" variant="outline" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={crear.isPending}>
            Confirmar bloqueo
          </Button>
        </div>
      </form>
    </Form>
  );
}
