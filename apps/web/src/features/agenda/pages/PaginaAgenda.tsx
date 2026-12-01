import type { BloqueoDTO, ConfiguracionDTO, HorarioHabilDTO, PuestoDTO, TurnoDTO } from '@taller/shared';
import { CalendarDays, Plus, Sparkles } from 'lucide-react';
import { type ReactNode, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { DialogoRecepcion } from '@/features/ordenes/components/DialogoRecepcion';
import {
  esDiaCalendario,
  formatearVencimiento,
  hoyEnElTaller,
  instanteDelTaller,
  partesEnElTaller,
} from '@/lib/fechas';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import { useAhora } from '@/lib/use-ahora';
import { CONSULTA_MOVIL, useMediaQuery } from '@/lib/use-media-query';
import { cn } from '@/lib/utils';
import {
  useBloqueosDelDia,
  useConfiguracion,
  useConfirmarTurno,
  useHorarios,
  usePreReservasPendientes,
  usePuestos,
  useTurnosDelDia,
} from '../api';
import { BarraDelDia } from '../components/BarraDelDia';
import { DialogoCancelarTurno } from '../components/DialogoCancelarTurno';
import { DialogoNuevoTurno, type PrecargaDeTurno } from '../components/DialogoNuevoTurno';
import { DialogoReprogramar } from '../components/DialogoReprogramar';
import { GrillaDelDia } from '../components/GrillaDelDia';
import { ListaDelDia } from '../components/ListaDelDia';
import { PanelTurno } from '../components/PanelTurno';
import { PreReservasPendientes } from '../components/PreReservasPendientes';
import {
  armarFilas,
  capacidadDelDia,
  crearEscala,
  diasParaElegir,
  horaDeMinutos,
  tramoDeInstantes,
  tramosHabiles,
} from '../grilla';

/** Esqueleto de estados/agenda-cargando.png: la barra del día, la grilla y las tarjetas de pre-reservas. */
function CargandoAgenda() {
  return (
    <EstadoCargando etiqueta="Cargando la agenda">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <Skeleton className="h-11 w-[300px] max-w-[60%]" />
          <Skeleton className="h-10 w-[280px] max-w-[35%]" />
        </div>
        <Skeleton className="h-[420px] lg:h-[500px]" />
        <div className="grid gap-3 md:grid-cols-3">
          {['a', 'b', 'c'].map((clave) => (
            <Skeleton key={clave} className="h-[104px]" />
          ))}
        </div>
      </div>
    </EstadoCargando>
  );
}

/** /taller/agenda (M4-P7, RF4): la agenda del día por puesto. Todos los empleados la ven; sólo el ADMIN la modifica. */
export function PaginaAgenda() {
  const [parametros, setParametros] = useSearchParams();
  const ahora = useAhora();
  const hoy = hoyEnElTaller(ahora);
  const diaDelParametro = parametros.get('dia');
  const dia = diaDelParametro && esDiaCalendario(diaDelParametro) ? diaDelParametro : hoy;
  const puedeGestionar = useUsuarioActual().rol === 'ADMIN';
  const movil = useMediaQuery(CONSULTA_MOVIL);

  // Lo abierto vive acá y no en el contenido: al cambiar de día el contenido pasa por el esqueleto y se desmonta.
  const [turnoAbierto, setTurnoAbierto] = useState<TurnoDTO | null>(null);
  const [precarga, setPrecarga] = useState<PrecargaDeTurno | null>(null);
  const [aReprogramar, setAReprogramar] = useState<TurnoDTO | null>(null);
  const [aCancelar, setACancelar] = useState<TurnoDTO | null>(null);
  const [aRecibir, setARecibir] = useState<TurnoDTO | null>(null);
  const navigate = useNavigate();

  const puestos = usePuestos();
  const horarios = useHorarios();
  const configuracion = useConfiguracion();
  const turnos = useTurnosDelDia(dia);
  const bloqueos = useBloqueosDelDia(dia);
  const preReservas = usePreReservasPendientes();

  const elegirDia = (nuevo: string) => setParametros(nuevo === hoy ? {} : { dia: nuevo }, { replace: true });
  const verTurno = (turno: TurnoDTO) => {
    // Una pre-reserva de otro día lleva la grilla a ese día: el turno se ve en su lugar.
    elegirDia(partesEnElTaller(turno.inicio).dia);
    setTurnoAbierto(turno);
  };

  const consultas = [puestos, horarios, configuracion, turnos, bloqueos, preReservas];
  const error = consultas.find((consulta) => consulta.isError)?.error;
  let contenido: ReactNode;
  if (error) {
    contenido = (
      <EstadoError
        titulo="No pudimos cargar la agenda"
        texto="No se pudo calcular la disponibilidad de los puestos. Los turnos no se modificaron."
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => {
          for (const consulta of consultas) if (consulta.isError) consulta.refetch();
        }}
      />
    );
  } else if (
    !puestos.data ||
    !horarios.data ||
    !configuracion.data ||
    !turnos.data ||
    !bloqueos.data ||
    !preReservas.data
  ) {
    contenido = <CargandoAgenda />;
  } else {
    contenido = (
      <ContenidoAgenda
        dia={dia}
        hoy={hoy}
        ahora={ahora}
        puestos={puestos.data}
        horarios={horarios.data}
        configuracion={configuracion.data}
        turnos={turnos.data}
        bloqueos={bloqueos.data}
        preReservas={preReservas.data}
        puedeGestionar={puedeGestionar}
        movil={movil}
        turnoAbiertoId={turnoAbierto?.id ?? null}
        onElegirDia={elegirDia}
        onElegirTurno={setTurnoAbierto}
        onVerTurno={verTurno}
        onAbrirAlta={setPrecarga}
        onRechazar={setACancelar}
      />
    );
  }

  return (
    <>
      {contenido}

      {turnoAbierto && (
        <PanelTurno
          key={turnoAbierto.id}
          turno={turnoAbierto}
          diaDeLaGrilla={dia}
          ahora={ahora}
          puedeGestionar={puedeGestionar}
          movil={movil}
          onCerrar={() => setTurnoAbierto(null)}
          onReprogramar={setAReprogramar}
          onRecibir={(turno) => {
            setTurnoAbierto(null);
            setARecibir(turno);
          }}
          onCancelar={setACancelar}
          onOfrecerNuevoHorario={(turno) => {
            setTurnoAbierto(null);
            setPrecarga({
              cliente: turno.cliente,
              vehiculoId: turno.vehiculo.id,
              ...(turno.subsistema && { subsistemaId: turno.subsistema.id }),
              ...(turno.motivo && { motivo: turno.motivo }),
            });
          }}
        />
      )}

      <DialogoNuevoTurno precarga={precarga} onCerrar={() => setPrecarga(null)} />
      <DialogoReprogramar turno={aReprogramar} onCerrar={() => setAReprogramar(null)} />
      <DialogoCancelarTurno turno={aCancelar} onCerrar={() => setACancelar(null)} />
      <DialogoRecepcion
        abierto={aRecibir !== null}
        turnoInicial={aRecibir}
        onCerrar={() => setARecibir(null)}
        alVerTablero={() => {
          setARecibir(null);
          navigate('/taller/ordenes');
        }}
      />
    </>
  );
}

interface ContenidoAgendaProps {
  dia: string;
  hoy: string;
  ahora: Date;
  puestos: PuestoDTO[];
  horarios: HorarioHabilDTO[];
  configuracion: ConfiguracionDTO;
  turnos: TurnoDTO[];
  bloqueos: BloqueoDTO[];
  preReservas: TurnoDTO[];
  puedeGestionar: boolean;
  movil: boolean;
  turnoAbiertoId: number | null;
  onElegirDia: (dia: string) => void;
  onElegirTurno: (turno: TurnoDTO) => void;
  onVerTurno: (turno: TurnoDTO) => void;
  onAbrirAlta: (precarga: PrecargaDeTurno) => void;
  onRechazar: (turno: TurnoDTO) => void;
}

function ContenidoAgenda({
  dia,
  hoy,
  ahora,
  puestos,
  horarios,
  configuracion,
  turnos,
  bloqueos,
  preReservas,
  puedeGestionar,
  movil,
  turnoAbiertoId,
  onElegirDia,
  onElegirTurno,
  onVerTurno,
  onAbrirAlta,
  onRechazar,
}: ContenidoAgendaProps) {
  const confirmar = useConfirmarTurno();

  const habiles = useMemo(() => tramosHabiles(horarios, dia), [horarios, dia]);
  const filas = useMemo(() => armarFilas(puestos, turnos, bloqueos, dia), [puestos, turnos, bloqueos, dia]);
  const escala = useMemo(
    () =>
      crearEscala(
        [
          ...habiles,
          ...filas.flatMap((fila) => fila.turnos.map((t) => tramoDeInstantes(t.inicio, t.fin, dia))),
        ],
        configuracion.granularidadTurnoMin,
      ),
    [habiles, filas, configuracion.granularidadTurnoMin, dia],
  );
  const capacidad = useMemo(() => capacidadDelDia(filas, habiles, dia), [filas, habiles, dia]);
  const atajos = useMemo(() => diasParaElegir(hoy, horarios), [hoy, horarios]);

  const hayActividad = filas.some((fila) => fila.turnos.length > 0 || fila.bloqueos.length > 0);
  const confirmandoId = confirmar.isPending ? (confirmar.variables ?? null) : null;

  const confirmarPreReserva = (turno: TurnoDTO) =>
    confirmar.mutate(turno.id, {
      onSuccess: () =>
        toast.success(`Turno de ${turno.vehiculo.patente} confirmado. Se le avisó al cliente.`),
      onError: (falla) => toast.error(mensajeDeError(falla)),
    });

  const abrirAltaEnHueco = (puesto: PuestoDTO, desdeMin: number) =>
    onAbrirAlta({ inicio: instanteDelTaller(dia, horaDeMinutos(desdeMin)), puesto });

  const sinPuestos = puestos.every((puesto) => !puesto.activo) && filas.length === 0;
  const cerrado = habiles.length === 0;

  // En un día sin nada la barra sigue arriba (para ir a otro día y para "Nuevo turno"): el vacío no repite el botón.
  let principal: ReactNode;
  if (sinPuestos) {
    principal = (
      <EstadoVacio
        icono={CalendarDays}
        titulo="Todavía no hay puestos cargados"
        texto="Sin puestos no hay agenda. El administrador los carga en Agenda y horarios."
        acciones={
          puedeGestionar && (
            <Button asChild>
              <Link to="/admin/agenda">Ir a Agenda y horarios</Link>
            </Button>
          )
        }
      />
    );
  } else if (!hayActividad) {
    principal = (
      <EstadoVacio
        icono={CalendarDays}
        titulo={cerrado ? 'El taller no atiende este día' : 'No hay turnos para este día'}
        texto={
          cerrado
            ? 'Este día no tiene horario hábil, así que no se ofrecen turnos. Los horarios se configuran en Agenda y horarios.'
            : `${filas.length === 1 ? 'El puesto está libre' : `Los ${filas.length} puestos están libres`}. Los turnos y las pre-reservas del asistente aparecen acá.`
        }
      />
    );
  } else if (movil) {
    principal = (
      <ListaDelDia
        filas={filas}
        habiles={habiles}
        dia={dia}
        puedeGestionar={puedeGestionar}
        confirmandoId={confirmandoId}
        onElegirTurno={onElegirTurno}
        onElegirHueco={abrirAltaEnHueco}
        onConfirmar={confirmarPreReserva}
        onRechazar={onRechazar}
      />
    );
  } else {
    principal = (
      <GrillaDelDia
        filas={filas}
        habiles={habiles}
        escala={escala}
        dia={dia}
        ahora={ahora}
        turnoAbiertoId={turnoAbiertoId}
        puedeCrear={puedeGestionar}
        onElegirTurno={onElegirTurno}
        onElegirHueco={abrirAltaEnHueco}
      />
    );
  }

  return (
    // Con el botón flotante, el final de la lista necesita aire para no quedar tapado.
    <div className={cn('flex flex-col gap-4', movil && puedeGestionar && 'pb-20')}>
      <BarraDelDia
        dia={dia}
        hoy={hoy}
        atajos={atajos}
        capacidad={capacidad}
        habiles={habiles}
        movil={movil}
        puedeCrear={puedeGestionar}
        onElegirDia={onElegirDia}
        onNuevoTurno={() => onAbrirAlta({})}
      />

      {movil && preReservas.length > 0 && (
        <AvisoDePreReservas preReservas={preReservas} ahora={ahora} onVer={onVerTurno} />
      )}

      {principal}

      {!movil && (
        <PreReservasPendientes
          preReservas={preReservas}
          hoy={hoy}
          ahora={ahora}
          puedeConfirmar={puedeGestionar}
          confirmandoId={confirmandoId}
          onConfirmar={confirmarPreReserva}
          onVer={onVerTurno}
        />
      )}

      {movil && puedeGestionar && (
        <Button
          size="lg"
          className="fixed right-4 bottom-5 z-20 h-14 rounded-[18px] px-5 shadow-primario"
          onClick={() => onAbrirAlta({})}
        >
          <Plus aria-hidden="true" />
          Nuevo turno
        </Button>
      )}
    </div>
  );
}

/** Aviso de móvil (movil/m-agenda.png): cuántas pre-reservas esperan y cuándo vence la más próxima. */
function AvisoDePreReservas({
  preReservas,
  ahora,
  onVer,
}: {
  preReservas: TurnoDTO[];
  ahora: Date;
  onVer: (turno: TurnoDTO) => void;
}) {
  const proxima = [...preReservas].sort(
    (a, b) => Date.parse(a.expiraEn ?? a.inicio) - Date.parse(b.expiraEn ?? b.inicio),
  )[0];
  if (!proxima) return null;
  const delAsistente = preReservas.every((turno) => turno.origen === 'AGENTE_IA');
  const cantidad = `${preReservas.length} ${preReservas.length === 1 ? 'pre-reserva' : 'pre-reservas'}${delAsistente ? ' del asistente' : ''}`;
  const vencimiento = proxima.expiraEn ? formatearVencimiento(proxima.expiraEn, ahora) : null;

  return (
    <button
      type="button"
      onClick={() => onVer(proxima)}
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-card p-3.5 text-left text-[14px] text-ink',
        delAsistente ? 'borde-ia' : 'border border-line bg-surface shadow-card',
      )}
    >
      <span
        className={cn(
          'grid size-9 shrink-0 place-items-center rounded-compacto text-white',
          delAsistente ? 'bg-ai' : 'bg-ink',
        )}
      >
        <Sparkles className="size-[18px]" aria-hidden="true" />
      </span>
      <span>
        <strong className="font-semibold">{cantidad}</strong> por confirmar.
        {vencimiento &&
          ` ${preReservas.length === 1 ? vencimiento : `La próxima ${vencimiento.toLowerCase()}`}.`}
      </span>
    </button>
  );
}
