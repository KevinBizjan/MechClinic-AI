import { type OtAltaInput, patenteSchema, type TurnoDTO } from '@taller/shared';
import { Car, Check } from 'lucide-react';
import { useState } from 'react';
import { AvisoSistema } from '@/components/AvisoSistema';
import { PatenteBadge } from '@/components/PatenteBadge';
import { PatenteInput } from '@/components/PatenteInput';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { nombreCompleto } from '@/features/clientes/components/DialogoCliente';
import { useVehiculoPorPatente } from '@/features/vehiculos/api';
import { formatearDiaCorto, hoyEnElTaller, partesEnElTaller } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useValorDiferido } from '@/lib/use-valor-diferido';
import { cn } from '@/lib/utils';
import { useRecibirVehiculo, useTurnosConfirmadosHoy } from '../api';

type OrigenRecepcion = 'TURNO' | 'PATENTE';

const SEGMENTADO_ITEM =
  'h-9 flex-1 rounded-[10px] text-[13px] font-semibold text-ink-2 data-[state=on]:bg-surface data-[state=on]:text-ink data-[state=on]:shadow-card';

const formatearKm = (km: number) => `${new Intl.NumberFormat('es-AR').format(km)} km`;

interface DialogoRecepcionProps {
  abierto: boolean;
  onCerrar: () => void;
  /** Turno ya elegido (viene de la agenda): la recepción arranca con él, sea de hoy o de otro día. */
  turnoInicial?: TurnoDTO | null;
  /** Qué hace "Ver en el tablero"; si no se pasa, cierra el diálogo. */
  alVerTablero?: () => void;
}

/**
 * Recepción de vehículo (ADMIN, dialogos/recepcion*.png): desde un turno confirmado de hoy o por patente, con
 * la alerta de km menor y el override con nota del ADMIN (S5 de docs/03 §5.2). El detalle de la OT creada se
 * abre desde el tablero en el próximo paso de M5-P6; acá sólo se confirma la recepción.
 */
export function DialogoRecepcion({
  abierto,
  onCerrar,
  turnoInicial = null,
  alVerTablero,
}: DialogoRecepcionProps) {
  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[640px] overflow-y-auto rounded-modal p-7 shadow-modal">
        {abierto && (
          <ContenidoRecepcion
            onCerrar={onCerrar}
            turnoInicial={turnoInicial}
            alVerTablero={alVerTablero ?? onCerrar}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ContenidoRecepcion({
  onCerrar,
  turnoInicial,
  alVerTablero,
}: {
  onCerrar: () => void;
  turnoInicial: TurnoDTO | null;
  alVerTablero: () => void;
}) {
  const [origen, setOrigen] = useState<OrigenRecepcion>('TURNO');
  const [turno, setTurno] = useState<TurnoDTO | null>(turnoInicial);
  const [patenteTexto, setPatenteTexto] = useState('');
  const [kmIngreso, setKmIngreso] = useState('');
  const [motivoIngreso, setMotivoIngreso] = useState(turnoInicial?.motivo ?? '');
  const [confirmaKm, setConfirmaKm] = useState(false);
  const [ultimoKm, setUltimoKm] = useState<number | null>(null);
  const [creada, setCreada] = useState<{ id: number; vehiculo: string; km: number } | null>(null);

  const recibir = useRecibirVehiculo();
  const turnos = useTurnosConfirmadosHoy();
  const turnosAMostrar = turnoInicial ? [turnoInicial] : (turnos.data ?? []);

  const patenteBuscada = useValorDiferido(patenteTexto);
  const patenteValida = patenteSchema.safeParse(patenteBuscada).success;
  const busqueda = useVehiculoPorPatente(patenteBuscada, origen === 'PATENTE' && patenteValida);

  const vehiculoId = origen === 'TURNO' ? (turno?.vehiculo.id ?? null) : (busqueda.data?.id ?? null);

  const elegirTurno = (elegido: TurnoDTO) => {
    setTurno(elegido);
    setUltimoKm(null);
    setConfirmaKm(false);
    if (!motivoIngreso && elegido.motivo) setMotivoIngreso(elegido.motivo);
  };

  const cambiarOrigen = (nuevo: OrigenRecepcion) => {
    setOrigen(nuevo);
    setUltimoKm(null);
    setConfirmaKm(false);
  };

  const cambiarKm = (valor: string) => {
    setKmIngreso(valor);
    setUltimoKm(null);
    setConfirmaKm(false);
  };

  const kmNumero = kmIngreso === '' ? null : Number(kmIngreso);
  const listoParaEnviar =
    vehiculoId !== null &&
    kmNumero !== null &&
    kmNumero >= 0 &&
    motivoIngreso.trim() !== '' &&
    (ultimoKm === null || confirmaKm);

  const enviar = () => {
    if (!listoParaEnviar || vehiculoId === null || kmNumero === null) return;
    const datos: OtAltaInput = {
      vehiculoId,
      kmIngreso: kmNumero,
      motivoIngreso: motivoIngreso.trim(),
      ...(origen === 'TURNO' && turno ? { turnoId: turno.id } : {}),
      ...(confirmaKm && {
        overrideKm: { nota: 'Kilometraje confirmado por un Admin al recibir el vehículo.' },
      }),
    };
    recibir.mutate(datos, {
      onSuccess: (ot) => {
        setCreada({ id: ot.id, vehiculo: `${ot.vehiculo.marca} ${ot.vehiculo.modelo}`, km: ot.kmIngreso });
      },
      onError: (error) => {
        if (error instanceof ErrorApi && error.code === 'KM_MENOR') {
          const detalle = error.details as { ultimoKm?: number } | null;
          setUltimoKm(typeof detalle?.ultimoKm === 'number' ? detalle.ultimoKm : 0);
        }
      },
    });
  };

  const reiniciar = () => {
    setCreada(null);
    setTurno(null);
    setPatenteTexto('');
    setKmIngreso('');
    setMotivoIngreso('');
    setUltimoKm(null);
    setConfirmaKm(false);
    recibir.reset();
  };

  if (creada) {
    return (
      <div className="flex flex-col items-center gap-4 py-4 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-brand text-white">
          <Check className="size-7" aria-hidden="true" />
        </span>
        <div>
          <p className="font-display text-xl font-semibold text-ink">
            OT-{String(creada.id).padStart(6, '0')} creada
          </p>
          <p className="mt-1.5 max-w-[420px] text-[13.5px] leading-relaxed text-ink-2">
            {creada.vehiculo} ingresó con {formatearKm(creada.km)}. La orden queda en Borrador
            {origen === 'TURNO' && turno ? ' y el turno pasa a Ingresado.' : '.'}
          </p>
        </div>
        <div className="flex gap-2.5">
          <Button type="button" variant="outline" onClick={reiniciar}>
            Recibir otro
          </Button>
          <Button type="button" onClick={alVerTablero}>
            Ver en el tablero
          </Button>
        </div>
      </div>
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">Recibir vehículo</DialogTitle>
      </DialogHeader>

      <ToggleGroup
        type="single"
        value={origen}
        onValueChange={(nuevo) => nuevo && cambiarOrigen(nuevo as OrigenRecepcion)}
        spacing={2}
        className="rounded-[12px] bg-segmentado p-1"
      >
        <ToggleGroupItem value="TURNO" className={SEGMENTADO_ITEM}>
          Desde un turno
        </ToggleGroupItem>
        <ToggleGroupItem value="PATENTE" className={SEGMENTADO_ITEM}>
          Sin turno (por patente)
        </ToggleGroupItem>
      </ToggleGroup>

      {recibir.error && (!(recibir.error instanceof ErrorApi) || recibir.error.code !== 'KM_MENOR') && (
        <AvisoSistema>{mensajeDeError(recibir.error)}</AvisoSistema>
      )}

      {origen === 'TURNO' ? (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] font-semibold text-ink-2">
            {turnoInicial ? 'Turno a recibir' : 'Turnos confirmados de hoy'}
          </p>
          {!turnoInicial && turnos.isPending ? (
            <div className="flex flex-col gap-2">
              <Skeleton className="h-14" />
              <Skeleton className="h-14" />
            </div>
          ) : !turnoInicial && turnos.isError ? (
            <p className="text-[13px] text-ink-2">No pudimos cargar los turnos de hoy.</p>
          ) : turnosAMostrar.length === 0 ? (
            <p className="text-[13px] text-ink-2">No hay turnos confirmados para hoy.</p>
          ) : (
            <ul className="flex max-h-[260px] flex-col gap-2 overflow-y-auto">
              {turnosAMostrar.map((t) => (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => elegirTurno(t)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-control border px-4 py-3 text-left transition-colors duration-150',
                      turno?.id === t.id ? 'border-brand bg-brand-soft' : 'border-line-input hover:bg-canvas',
                    )}
                  >
                    <span className="flex w-14 shrink-0 flex-col font-mono text-[13px] font-semibold text-ink">
                      {partesEnElTaller(t.inicio).hora}
                      {partesEnElTaller(t.inicio).dia !== hoyEnElTaller() && (
                        <span className="font-normal text-[11px] text-ink-2">
                          {formatearDiaCorto(partesEnElTaller(t.inicio).dia)}
                        </span>
                      )}
                    </span>
                    <PatenteBadge patente={t.vehiculo.patente} />
                    <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">
                      <strong className="font-semibold">
                        {t.vehiculo.marca} {t.vehiculo.modelo}
                      </strong>
                      {t.motivo && <> · {t.motivo}</>}
                    </span>
                    <span className="shrink-0 text-[12px] text-ink-2">{t.puesto.codigo}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <Label htmlFor="patente-recepcion">Patente</Label>
          <PatenteInput
            id="patente-recepcion"
            value={patenteTexto}
            onChange={setPatenteTexto}
            placeholder="AB123CD"
            autoComplete="off"
          />
          <p className="text-[12.5px] text-ink-2">Se normaliza sola: mayúsculas, sin espacios ni guiones.</p>
          {patenteBuscada !== '' &&
            patenteValida &&
            (busqueda.isPending ? (
              <Skeleton className="h-14" />
            ) : busqueda.isError ? (
              <p className="text-[13px] text-ink-2">
                {busqueda.error instanceof ErrorApi && busqueda.error.status === 404
                  ? `No encontramos ningún vehículo con la patente ${patenteBuscada}.`
                  : 'No se pudo buscar la patente. Reintentá en unos segundos.'}
              </p>
            ) : busqueda.data ? (
              <div className="flex items-center gap-3 rounded-control border border-brand bg-brand-soft px-4 py-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-control bg-ink text-white">
                  <Car className="size-5" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-ink">
                    {busqueda.data.marca} {busqueda.data.modelo}
                  </p>
                  <p className="truncate text-[12.5px] text-ink-2">
                    Titular: {busqueda.data.titular ? nombreCompleto(busqueda.data.titular) : 'Sin titular'}
                    {busqueda.data.kmActual !== null &&
                      ` · último km: ${formatearKm(busqueda.data.kmActual)}`}
                  </p>
                </div>
              </div>
            ) : null)}
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="km-recepcion">Kilometraje de ingreso</Label>
          <div className="relative">
            <Input
              id="km-recepcion"
              type="number"
              inputMode="numeric"
              min={0}
              value={kmIngreso}
              onChange={(evento) => cambiarKm(evento.target.value)}
              className="pr-11"
            />
            <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[13px] text-ink-2">
              km
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="motivo-recepcion">Motivo de ingreso</Label>
          <Input
            id="motivo-recepcion"
            value={motivoIngreso}
            maxLength={1000}
            placeholder="Qué pidió o describió el cliente"
            onChange={(evento) => setMotivoIngreso(evento.target.value)}
          />
        </div>
      </div>

      {ultimoKm !== null && (
        <div className="rounded-control bg-aviso px-4 py-3.5 text-white">
          <p className="text-[13.5px] leading-snug">
            <strong className="font-semibold">
              El km es menor al último registrado ({formatearKm(ultimoKm)}).
            </strong>{' '}
            Puede ser un error de carga.
          </p>
          <div className="mt-2.5 flex items-center gap-2.5 text-[13px]">
            <Checkbox
              id="confirma-km-correcto"
              checked={confirmaKm}
              onCheckedChange={(valor) => setConfirmaKm(valor === true)}
              className="border-white/60 text-aviso data-[state=checked]:border-white data-[state=checked]:bg-white"
            />
            <label htmlFor="confirma-km-correcto">Confirmo que el km es correcto (sólo Admin)</label>
          </div>
        </div>
      )}

      <DialogFooter className="mt-1 gap-2.5">
        <Button type="button" variant="outline" onClick={onCerrar} disabled={recibir.isPending}>
          Cancelar
        </Button>
        <Button type="button" onClick={enviar} disabled={!listoParaEnviar || recibir.isPending}>
          Recibir vehículo
        </Button>
      </DialogFooter>
    </>
  );
}
