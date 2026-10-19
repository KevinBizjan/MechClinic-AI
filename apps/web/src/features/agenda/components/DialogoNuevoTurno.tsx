import { type PuestoDTO, turnoAltaSchema } from '@taller/shared';
import { useState } from 'react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useVehiculosDeCliente } from '@/features/clientes/api';
import { hoyEnElTaller, partesEnElTaller } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/formularios';
import { useCrearTurno, useDisponibilidad, useSubsistemas } from '../api';
import { BuscadorDeCliente, type ClienteElegido } from './BuscadorDeCliente';
import { SelectorDeHorario } from './SelectorDeHorario';

/** Lo que el alta arranca ya cargado: un hueco de la grilla, o un turno vencido que se vuelve a ofrecer. */
export interface PrecargaDeTurno {
  /** Instante (ISO) del hueco tocado; con `puesto`, la reserva intenta ese puesto. */
  inicio?: string;
  puesto?: PuestoDTO;
  cliente?: ClienteElegido;
  vehiculoId?: number;
  subsistemaId?: number;
  motivo?: string;
}

interface DialogoNuevoTurnoProps {
  /** `null` con el diálogo cerrado. */
  precarga: PrecargaDeTurno | null;
  onCerrar: () => void;
}

/** Alta de un turno en el mostrador: queda confirmado a nombre del cliente que se elige (docs/plan/README.md §5, #2). */
export function DialogoNuevoTurno({ precarga, onCerrar }: DialogoNuevoTurnoProps) {
  return (
    <Dialog open={precarga !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-[560px] overflow-y-auto rounded-modal p-7 shadow-modal">
        {precarga && <FormularioNuevoTurno precarga={precarga} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function FormularioNuevoTurno({ precarga, onCerrar }: { precarga: PrecargaDeTurno; onCerrar: () => void }) {
  const hoy = hoyEnElTaller();
  const crear = useCrearTurno();
  const subsistemas = useSubsistemas();

  const [cliente, setCliente] = useState<ClienteElegido | null>(precarga.cliente ?? null);
  const [vehiculoId, setVehiculoId] = useState<number | null>(precarga.vehiculoId ?? null);
  const [subsistemaId, setSubsistemaId] = useState<number | null>(precarga.subsistemaId ?? null);
  const [dia, setDia] = useState(precarga.inicio ? partesEnElTaller(precarga.inicio).dia : hoy);
  const [inicio, setInicio] = useState<string | null>(precarga.inicio ?? null);
  const [motivo, setMotivo] = useState(precarga.motivo ?? '');

  const vehiculos = useVehiculosDeCliente(cliente?.id ?? null);
  // Con un solo vehículo no hay nada que elegir.
  const unicoVehiculo = vehiculos.data?.length === 1 ? (vehiculos.data[0]?.id ?? null) : null;
  const vehiculoElegido = vehiculoId ?? unicoVehiculo;

  // El puesto tocado en la grilla sólo vale para el horario tocado: si se elige otro, el servicio asigna uno libre.
  const respetaElHueco =
    precarga.puesto !== undefined &&
    precarga.inicio !== undefined &&
    inicio !== null &&
    Date.parse(inicio) === Date.parse(precarga.inicio);

  // El horario traído de la grilla puede no entrar con la duración del subsistema que se elige después: se pide
  // a la misma consulta que usa el selector (una sola request) y se confirma sólo uno que la API ofrece.
  const disponibilidad = useDisponibilidad(dia, subsistemaId);
  const ofrecido =
    inicio !== null &&
    (disponibilidad.data?.some((franja) => Date.parse(franja.inicio) === Date.parse(inicio)) ?? false);

  const alta =
    cliente && vehiculoElegido !== null && subsistemaId !== null && inicio !== null && ofrecido
      ? turnoAltaSchema.safeParse({
          clienteId: cliente.id,
          vehiculoId: vehiculoElegido,
          subsistemaId,
          inicio,
          motivo,
          puestoId: respetaElHueco ? precarga.puesto?.id : undefined,
        })
      : null;

  const guardar = () => {
    if (!alta?.success) return;
    crear.mutate(alta.data, {
      onSuccess: (turno) => {
        const desde = partesEnElTaller(turno.inicio).hora;
        const hasta = partesEnElTaller(turno.fin).hora;
        toast.success(`Turno confirmado en ${turno.puesto.codigo}, de ${desde} a ${hasta}.`);
        onCerrar();
      },
    });
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">Nuevo turno</DialogTitle>
        <DialogDescription className="text-[13.5px] leading-relaxed text-ink-2">
          Queda confirmado a nombre del cliente. Los horarios salen de la disponibilidad real del taller.
          {precarga.puesto && precarga.inicio && (
            <>
              {' '}
              Hueco elegido: <strong className="text-ink">{precarga.puesto.codigo}</strong> a las{' '}
              <strong className="font-mono text-ink">{partesEnElTaller(precarga.inicio).hora}</strong>.
            </>
          )}
        </DialogDescription>
      </DialogHeader>

      {crear.error && <AvisoSistema>{mensajeDeError(crear.error)}</AvisoSistema>}

      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <span className="text-sm leading-none font-medium">Cliente</span>
          <BuscadorDeCliente
            elegido={cliente}
            onElegir={(elegido) => {
              setCliente(elegido);
              setVehiculoId(null);
            }}
          />
        </div>

        {cliente && (
          <div className="flex flex-col gap-2">
            <Label htmlFor="vehiculo-del-turno">Vehículo</Label>
            {vehiculos.isPending ? (
              <p className="text-[13px] text-ink-2">Buscando sus vehículos…</p>
            ) : vehiculos.isError ? (
              <p className="text-[13px] text-ink-2">{mensajeDeError(vehiculos.error)}</p>
            ) : vehiculos.data.length === 0 ? (
              <p className="text-[13px] text-ink-2">
                Este cliente no tiene vehículos cargados. Cargalo desde Clientes y vehículos.
              </p>
            ) : (
              <Select
                value={vehiculoElegido === null ? '' : String(vehiculoElegido)}
                onValueChange={(valor) => setVehiculoId(Number(valor))}
              >
                <SelectTrigger id="vehiculo-del-turno">
                  <SelectValue placeholder="Elegí el vehículo" />
                </SelectTrigger>
                <SelectContent>
                  {vehiculos.data.map((vehiculo) => (
                    <SelectItem key={vehiculo.id} value={String(vehiculo.id)}>
                      {vehiculo.patente} · {vehiculo.marca} {vehiculo.modelo}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <Label htmlFor="subsistema-del-turno">Motivo del turno</Label>
          <Select
            value={subsistemaId === null ? '' : String(subsistemaId)}
            onValueChange={(valor) => setSubsistemaId(Number(valor))}
            disabled={!subsistemas.data}
          >
            <SelectTrigger id="subsistema-del-turno">
              <SelectValue placeholder={subsistemas.isError ? 'No se pudo cargar' : 'Elegí el subsistema'} />
            </SelectTrigger>
            <SelectContent>
              {subsistemas.data?.map((subsistema) => (
                <SelectItem key={subsistema.id} value={String(subsistema.id)}>
                  {subsistema.nombre} · {subsistema.duracionEstimadaMin} min
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <SelectorDeHorario
          subsistemaId={subsistemaId}
          dia={dia}
          desde={hoy}
          onDia={setDia}
          inicio={inicio}
          onInicio={setInicio}
        />

        <div className="flex flex-col gap-2">
          <Label htmlFor="detalle-del-turno">Detalle (opcional)</Label>
          <Input
            id="detalle-del-turno"
            value={motivo}
            maxLength={500}
            placeholder="Qué le pasa al vehículo"
            onChange={(evento) => setMotivo(evento.target.value)}
          />
        </div>
      </div>

      <DialogFooter className="mt-1 gap-2.5">
        <Button type="button" variant="outline" onClick={onCerrar} disabled={crear.isPending}>
          Cancelar
        </Button>
        <Button type="button" onClick={guardar} disabled={!alta?.success || crear.isPending}>
          Confirmar turno
        </Button>
      </DialogFooter>
    </>
  );
}
