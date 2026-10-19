import { type TurnoDTO, turnoAltaSchema } from '@taller/shared';
import { Car } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { AvisoSistema } from '@/components/AvisoSistema';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import {
  useConfiguracionPublica,
  useCrearTurno,
  useDisponibilidad,
  useSubsistemas,
} from '@/features/agenda/api';
import { useVehiculosDeCliente } from '@/features/clientes/api';
import {
  formatearDiaConFecha,
  formatearDuracion,
  hoyEnElTaller,
  partesEnElTaller,
  sumarDiasAlDia,
} from '@/lib/fechas';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import { cn } from '@/lib/utils';
import { describirHoras } from '../reglas';
import { TurnoSolicitado } from './TurnoSolicitado';

const PASOS = ['Vehículo', 'Motivo', 'Horario', 'Confirmar'] as const;
const ULTIMO_PASO = PASOS.length - 1;
/** Hasta cuántos días por delante se ofrecen horarios en el pedido. */
const DIAS_A_OFRECER = 14;
const HORARIOS_POR_TANDA = 6;

function Progreso({ paso, variante }: { paso: number; variante: 'tarjeta' | 'pagina' }) {
  return (
    <div className="flex flex-col gap-2">
      {variante === 'pagina' && (
        <p className="text-[13px] font-semibold text-ink">
          Paso {paso + 1} de {PASOS.length} · {PASOS[paso]}
        </p>
      )}
      <ol aria-label="Pasos del pedido" className="grid grid-cols-4 gap-2">
        {PASOS.map((nombre, indice) => (
          <li key={nombre} aria-current={indice === paso ? 'step' : undefined}>
            <span
              aria-hidden="true"
              className={cn('block h-1.5 rounded-full', indice <= paso ? 'bg-brand' : 'bg-segmentado')}
            />
            <span
              className={cn(
                variante === 'tarjeta' ? 'mt-1.5 block text-[13px]' : 'sr-only',
                indice === paso ? 'font-bold text-ink' : 'text-ink-2',
              )}
            >
              {nombre}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

interface PedirTurnoProps {
  /** `tarjeta`: columna de la pantalla de turnos en escritorio. `pagina`: pantalla propia del celular. */
  variante: 'tarjeta' | 'pagina';
}

/**
 * "Pedir turno sin asistente" (app/turnos*.png, movil/m-nuevo-turno-*.png): vehículo, motivo, horario y confirmar.
 * Los horarios son los que ofrece la API para el subsistema; el turno queda pre-reservado hasta que el taller lo confirme.
 */
export function PedirTurno({ variante }: PedirTurnoProps) {
  const yo = useUsuarioActual();
  const navegar = useNavigate();
  const hoy = hoyEnElTaller();
  const vehiculos = useVehiculosDeCliente(yo.clienteId);
  const subsistemas = useSubsistemas();
  const configuracion = useConfiguracionPublica();
  const crear = useCrearTurno();

  const [paso, setPaso] = useState(0);
  const [vehiculoId, setVehiculoId] = useState<number | null>(null);
  const [subsistemaId, setSubsistemaId] = useState<number | null>(null);
  const [detalle, setDetalle] = useState('');
  const [inicio, setInicio] = useState<string | null>(null);
  const [visibles, setVisibles] = useState(HORARIOS_POR_TANDA);
  const [solicitado, setSolicitado] = useState<TurnoDTO | null>(null);

  const unicoVehiculo = vehiculos.data?.length === 1 ? (vehiculos.data[0]?.id ?? null) : null;
  const vehiculo = vehiculos.data?.find((v) => v.id === (vehiculoId ?? unicoVehiculo));
  const subsistema = subsistemas.data?.find((s) => s.id === subsistemaId);
  const disponibilidad = useDisponibilidad(
    paso >= 2 ? hoy : null,
    subsistemaId,
    sumarDiasAlDia(hoy, DIAS_A_OFRECER - 1),
  );
  const franja = disponibilidad.data?.find(
    (f) => inicio !== null && Date.parse(f.inicio) === Date.parse(inicio),
  );

  const puedeContinuar = [vehiculo !== undefined, subsistema !== undefined, franja !== undefined, true][paso];
  const irAlPaso = (nuevo: number) => {
    crear.reset();
    setPaso(nuevo);
  };

  const confirmar = () => {
    if (!vehiculo || !subsistema || !franja) return;
    const alta = turnoAltaSchema.safeParse({
      vehiculoId: vehiculo.id,
      subsistemaId: subsistema.id,
      inicio: franja.inicio,
      motivo: detalle,
    });
    if (!alta.success) return;
    crear.mutate(alta.data, {
      onSuccess: setSolicitado,
      // Alguien se llevó el horario mientras se completaba el pedido: se vuelve a elegir.
      onError: (error) => {
        if (error instanceof ErrorApi && error.code === 'TURNO_SUPERPUESTO') {
          setInicio(null);
          setPaso(2);
        }
      },
    });
  };

  const reiniciar = () => {
    crear.reset();
    setSolicitado(null);
    setPaso(0);
    setVehiculoId(null);
    setSubsistemaId(null);
    setDetalle('');
    setInicio(null);
    setVisibles(HORARIOS_POR_TANDA);
  };

  let contenido: ReactNode;
  if (solicitado) {
    contenido = (
      <TurnoSolicitado
        turno={solicitado}
        horasExpiracion={configuracion.data?.horasExpiracionPrereserva ?? 0}
        onVerMisTurnos={variante === 'pagina' ? () => navegar('/cliente/turnos') : undefined}
        onPedirOtro={reiniciar}
      />
    );
  } else if (paso === 0) {
    contenido = (
      <>
        <h3 className="mb-3 text-[15px] font-bold text-ink">¿Para qué vehículo?</h3>
        {vehiculos.isPending ? (
          <Skeleton className="h-[84px]" />
        ) : vehiculos.isError ? (
          <p className="text-[13.5px] text-ink-2">{mensajeDeError(vehiculos.error)}</p>
        ) : vehiculos.data.length === 0 ? (
          <div className="flex flex-col items-start gap-3 rounded-card border border-dashed border-line-input p-4">
            <p className="text-[13.5px] text-ink-2">
              Para pedir un turno primero tenés que agregar tu vehículo.
            </p>
            <Button asChild size="sm">
              <Link to="/cliente/vehiculos">Ir a Mis vehículos</Link>
            </Button>
          </div>
        ) : (
          <fieldset className="flex flex-col gap-3 border-0 p-0">
            <legend className="sr-only">Vehículo</legend>
            {vehiculos.data.map((v) => (
              <label
                key={v.id}
                className="flex min-h-[84px] cursor-pointer items-center gap-3.5 rounded-card border border-line bg-surface p-4 transition-colors has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-brand"
              >
                <input
                  type="radio"
                  name="vehiculo"
                  className="sr-only"
                  checked={v.id === vehiculo?.id}
                  onChange={() => setVehiculoId(v.id)}
                />
                <span
                  className="grid size-12 shrink-0 place-items-center rounded-control bg-ink text-white"
                  aria-hidden="true"
                >
                  <Car className="size-5" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-display text-[15px] font-semibold text-ink">
                    {v.marca} {v.modelo} {v.anio}
                  </span>
                  <span className="mt-0.5 block font-mono text-[12.5px] text-ink-2">{v.patente}</span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
      </>
    );
  } else if (paso === 1) {
    contenido = (
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <Label htmlFor="parte-del-vehiculo" className="text-[15px] font-bold">
            ¿Qué parte del vehículo?
          </Label>
          <Select
            value={subsistemaId === null ? '' : String(subsistemaId)}
            onValueChange={(valor) => {
              setSubsistemaId(Number(valor));
              setInicio(null);
            }}
            disabled={!subsistemas.data}
          >
            <SelectTrigger id="parte-del-vehiculo">
              <SelectValue placeholder={subsistemas.isError ? 'No se pudo cargar' : 'Elegí una opción'} />
            </SelectTrigger>
            <SelectContent>
              {subsistemas.data?.map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.nombre}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="que-pasa" className="text-[15px] font-bold">
            Contanos qué pasa
          </Label>
          <Textarea
            id="que-pasa"
            value={detalle}
            maxLength={500}
            placeholder="Qué notás, cuándo pasa y desde cuándo"
            onChange={(evento) => setDetalle(evento.target.value)}
          />
          <p className="text-[12.5px] text-ink-2">
            Sin precios ni datos personales: sólo lo que le pasa al vehículo.
          </p>
        </div>
      </div>
    );
  } else if (paso === 2) {
    const horarios = disponibilidad.data ?? [];
    contenido = (
      <>
        <h3 className="text-[15px] font-bold text-ink">
          Elegí un horario disponible
          {subsistema && (
            <span className="block text-[13px] font-normal text-ink-2 lg:inline">
              <span className="hidden lg:inline"> · </span>
              Duración estimada: {formatearDuracion(subsistema.duracionEstimadaMin)}
            </span>
          )}
        </h3>
        {crear.error && <AvisoSistema className="mt-3">{mensajeDeError(crear.error)}</AvisoSistema>}
        <div className="mt-3">
          {disponibilidad.isPending ? (
            <div
              role="status"
              aria-busy="true"
              aria-label="Buscando horarios"
              className="grid gap-3 lg:grid-cols-2"
            >
              {['a', 'b', 'c', 'd'].map((clave) => (
                <Skeleton key={clave} className="h-[62px]" />
              ))}
            </div>
          ) : disponibilidad.isError ? (
            <div className="flex flex-col items-start gap-3">
              <p className="text-[13.5px] text-ink-2">{mensajeDeError(disponibilidad.error)}</p>
              <Button size="sm" onClick={() => disponibilidad.refetch()}>
                Reintentar
              </Button>
            </div>
          ) : horarios.length === 0 ? (
            <p className="rounded-card border border-dashed border-line-input p-4 text-[13.5px] text-ink-2">
              No hay horarios disponibles en los próximos {DIAS_A_OFRECER} días para este motivo.
              {configuracion.data && ` Llamá al taller: ${configuracion.data.telefonoContacto}.`}
            </p>
          ) : (
            <>
              <ul aria-label="Horarios disponibles" className="grid gap-3 lg:grid-cols-2">
                {horarios.slice(0, visibles).map((h) => {
                  const { dia, hora } = partesEnElTaller(h.inicio);
                  const activa = franja?.inicio === h.inicio;
                  return (
                    <li key={h.inicio}>
                      <button
                        type="button"
                        aria-pressed={activa}
                        onClick={() => {
                          crear.reset();
                          setInicio(h.inicio);
                        }}
                        className={cn(
                          'flex min-h-14 w-full items-center justify-between gap-3 rounded-card border px-4 py-2.5 text-left transition-colors lg:flex-col lg:items-start lg:justify-center lg:gap-0.5',
                          activa ? 'border-brand bg-brand-soft' : 'border-line bg-surface hover:bg-surface-2',
                        )}
                      >
                        <span className="text-[14.5px] font-bold text-ink">{formatearDiaConFecha(dia)}</span>{' '}
                        <span className="font-mono text-[13px] text-ink-2">
                          {hora} a {partesEnElTaller(h.fin).hora}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {horarios.length > visibles && (
                <Button
                  type="button"
                  variant="outline"
                  className="mt-3 w-full"
                  onClick={() => setVisibles((cantidad) => cantidad + HORARIOS_POR_TANDA)}
                >
                  Ver más horarios
                </Button>
              )}
            </>
          )}
        </div>
      </>
    );
  } else {
    const { dia, hora } = franja ? partesEnElTaller(franja.inicio) : { dia: '', hora: '' };
    const filas: [string, string][] = [
      ['Vehículo', vehiculo ? `${vehiculo.marca} ${vehiculo.modelo} · ${vehiculo.patente}` : ''],
      ['Motivo', subsistema?.nombre ?? ''],
      ...(detalle.trim() ? [['Detalle', detalle.trim()] as [string, string]] : []),
      ['Horario', franja ? `${formatearDiaConFecha(dia)} · ${hora}` : ''],
    ];
    contenido = (
      <>
        <h3 className="mb-3 text-[15px] font-bold text-ink">Revisá y confirmá</h3>
        {crear.error && <AvisoSistema className="mb-3">{mensajeDeError(crear.error)}</AvisoSistema>}
        <dl className="rounded-card border border-line bg-surface-2 p-4">
          {filas.map(([etiqueta, valor]) => (
            <div key={etiqueta} className="flex items-baseline justify-between gap-4 py-1.5 text-[14px]">
              <dt className="shrink-0 text-ink-2">{etiqueta}</dt>
              <dd className="min-w-0 truncate text-right font-semibold text-ink">{valor}</dd>
            </div>
          ))}
        </dl>
        {configuracion.data && (
          <p className="mt-3 rounded-card bg-turno-prereservado p-3.5 text-[13.5px] leading-snug text-turno-prereservado-texto">
            El turno queda <strong className="font-semibold">pre-reservado</strong> hasta que el taller lo
            confirme. Si nadie lo confirma en {describirHoras(configuracion.data.horasExpiracionPrereserva)},
            se libera solo.
          </p>
        )}
      </>
    );
  }

  const botones = !solicitado && (
    <>
      <Button
        type="button"
        size="lg"
        variant="outline"
        disabled={paso === 0 || crear.isPending}
        onClick={() => irAlPaso(paso - 1)}
      >
        Volver
      </Button>
      {paso < ULTIMO_PASO ? (
        <Button
          type="button"
          size="lg"
          className={variante === 'pagina' ? 'flex-1' : 'min-w-[140px]'}
          disabled={!puedeContinuar}
          onClick={() => irAlPaso(paso + 1)}
        >
          Continuar
        </Button>
      ) : (
        <Button
          type="button"
          size="lg"
          className={variante === 'pagina' ? 'flex-1' : 'min-w-[160px]'}
          disabled={crear.isPending}
          onClick={confirmar}
        >
          Confirmar turno
        </Button>
      )}
    </>
  );

  if (variante === 'tarjeta') {
    return (
      <section
        aria-label="Pedir turno"
        className="flex min-h-[560px] flex-col rounded-panel border border-line bg-surface shadow-card"
      >
        <div className="flex flex-col gap-3 px-5 pt-5">
          <h2 className="font-display text-xl font-semibold text-ink">Pedir turno</h2>
          {!solicitado && <Progreso paso={paso} variante="tarjeta" />}
        </div>
        <div className="flex-1 px-5 py-4">{contenido}</div>
        {botones && (
          <footer className="flex items-center justify-between gap-3 border-t border-line-soft p-4">
            {botones}
          </footer>
        )}
      </section>
    );
  }
  return (
    <div className={cn('mx-auto flex max-w-[560px] flex-col gap-4', !solicitado && 'pb-28')}>
      {!solicitado && <Progreso paso={paso} variante="pagina" />}
      <div>{contenido}</div>
      {botones && (
        <div className="fixed inset-x-0 bottom-[calc(68px+env(safe-area-inset-bottom))] z-30 flex gap-3 bg-canvas p-4">
          {botones}
        </div>
      )}
    </div>
  );
}
