import type { BloqueoDTO, HorarioHabilDTO, PuestoDTO } from '@taller/shared';
import { CalendarDays } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Confirmacion } from '@/components/Confirmacion';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { formatearTramoDeBloqueo } from '@/lib/fechas';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import {
  useAgregarFranja,
  useBloqueos,
  useConfiguracion,
  useEditarPuesto,
  useHorarios,
  usePuestos,
  useQuitarBloqueo,
  useQuitarFranjas,
} from '../api';
import { DialogoFranja } from '../components/DialogoFranja';
import { DialogoPuesto } from '../components/DialogoPuesto';
import { TarjetaBloqueos } from '../components/TarjetaBloqueos';
import { TarjetaHorarios } from '../components/TarjetaHorarios';
import { TarjetaParametros } from '../components/TarjetaParametros';
import { TarjetaPuestos } from '../components/TarjetaPuestos';
import { FRANJA_POR_DEFECTO, nombreDelDia } from '../constantes';

/** Esqueleto de estados/config-cargando.png: las cuatro tarjetas. */
function CargandoConfiguracion() {
  return (
    <EstadoCargando etiqueta="Cargando la configuración de la agenda">
      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        {['puestos', 'horarios', 'bloqueos', 'parametros'].map((clave) => (
          <Skeleton key={clave} className="h-[300px] lg:h-[372px]" />
        ))}
      </div>
    </EstadoCargando>
  );
}

type EdicionPuesto = { puesto: PuestoDTO | null } | null;

/** /admin/agenda (M4-P6, RF4): puestos, horarios hábiles, bloqueos y parámetros del taller. Sólo ADMIN. */
export function PaginaConfigAgenda() {
  const puestos = usePuestos();
  const horarios = useHorarios();
  const bloqueos = useBloqueos();
  const configuracion = useConfiguracion();
  const editarPuesto = useEditarPuesto();
  const agregarFranja = useAgregarFranja();
  const quitarFranjas = useQuitarFranjas();
  const quitarBloqueo = useQuitarBloqueo();

  const [edicionPuesto, setEdicionPuesto] = useState<EdicionPuesto>(null);
  const [puestoADesactivar, setPuestoADesactivar] = useState<PuestoDTO | null>(null);
  const [diaDeLaFranja, setDiaDeLaFranja] = useState<number | null>(null);
  const [diaACerrar, setDiaACerrar] = useState<{ dia: number; franjas: HorarioHabilDTO[] } | null>(null);
  const [bloqueoAQuitar, setBloqueoAQuitar] = useState<BloqueoDTO | null>(null);

  const consultas = [puestos, horarios, bloqueos, configuracion];
  if (consultas.some((consulta) => consulta.isPending)) return <CargandoConfiguracion />;
  const conError = consultas.find((consulta) => consulta.isError);
  if (conError?.error) {
    const error = conError.error;
    return (
      <EstadoError
        titulo="No pudimos cargar la configuración"
        texto="Los puestos, horarios y bloqueos no llegaron. No se modificó nada de la agenda."
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => {
          for (const consulta of consultas) if (consulta.isError) consulta.refetch();
        }}
      />
    );
  }
  if (!puestos.data || !horarios.data || !bloqueos.data || !configuracion.data)
    return <CargandoConfiguracion />;

  if (puestos.data.length === 0) {
    return (
      <>
        <EstadoVacio
          icono={CalendarDays}
          titulo="Todavía no hay puestos cargados"
          texto="Sin puestos no se pueden ofrecer turnos. Cargá el primero para armar la agenda del taller."
          acciones={<Button onClick={() => setEdicionPuesto({ puesto: null })}>Nuevo puesto</Button>}
        />
        <DialogoPuesto
          puesto={null}
          abierto={edicionPuesto !== null}
          onCerrar={() => setEdicionPuesto(null)}
        />
      </>
    );
  }

  const cambiarActivo = (puesto: PuestoDTO, activo: boolean) => {
    if (!activo) {
      setPuestoADesactivar(puesto);
      return;
    }
    editarPuesto.mutate(
      { id: puesto.id, cambios: { activo: true } },
      {
        onSuccess: () => toast.success(`El puesto ${puesto.codigo} vuelve a ofrecer turnos.`),
        onError: (error) => toast.error(mensajeDeError(error)),
      },
    );
  };

  const confirmarDesactivacion = () => {
    if (!puestoADesactivar) return;
    editarPuesto.mutate(
      { id: puestoADesactivar.id, cambios: { activo: false } },
      {
        onSuccess: () => toast.success(`El puesto ${puestoADesactivar.codigo} dejó de ofrecer turnos.`),
        // Un puesto con turnos por delante no se desactiva (PUESTO_CON_TURNOS): el mensaje de la API lo explica.
        onError: (error) => toast.error(mensajeDeError(error)),
        onSettled: () => setPuestoADesactivar(null),
      },
    );
  };

  const abrirDia = (dia: number) =>
    agregarFranja.mutate(
      { diaSemana: dia, ...FRANJA_POR_DEFECTO },
      {
        onSuccess: () =>
          toast.success(
            `${nombreDelDia(dia)} abierto de ${FRANJA_POR_DEFECTO.horaDesde} a ${FRANJA_POR_DEFECTO.horaHasta}.`,
          ),
        onError: (error) => toast.error(mensajeDeError(error)),
      },
    );

  const confirmarCierreDelDia = () => {
    if (!diaACerrar) return;
    quitarFranjas.mutate(
      diaACerrar.franjas.map((franja) => franja.id),
      {
        onSuccess: () => toast.success(`${nombreDelDia(diaACerrar.dia)} quedó cerrado.`),
        onError: (error) => toast.error(mensajeDeError(error)),
        onSettled: () => setDiaACerrar(null),
      },
    );
  };

  const quitarUnaFranja = (franja: HorarioHabilDTO) =>
    quitarFranjas.mutate([franja.id], {
      onSuccess: () => toast.success('Franja quitada.'),
      onError: (error) => toast.error(mensajeDeError(error)),
    });

  const confirmarQuitarBloqueo = () => {
    if (!bloqueoAQuitar) return;
    quitarBloqueo.mutate(bloqueoAQuitar.id, {
      onSuccess: () => toast.success('Bloqueo quitado.'),
      onError: (error) => toast.error(mensajeDeError(error)),
      onSettled: () => setBloqueoAQuitar(null),
    });
  };

  const cambiandoId = editarPuesto.isPending ? (editarPuesto.variables?.id ?? null) : null;
  const diaEnCurso = agregarFranja.isPending
    ? (agregarFranja.variables?.diaSemana ?? null)
    : quitarFranjas.isPending
      ? (diaACerrar?.dia ?? null)
      : null;

  return (
    <>
      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <TarjetaPuestos
          puestos={puestos.data}
          cambiandoId={cambiandoId}
          onNuevo={() => setEdicionPuesto({ puesto: null })}
          onEditar={(puesto) => setEdicionPuesto({ puesto })}
          onCambiarActivo={cambiarActivo}
        />
        <TarjetaHorarios
          horarios={horarios.data}
          cambiandoDia={diaEnCurso}
          onAbrirDia={abrirDia}
          onCerrarDia={(dia, franjas) => setDiaACerrar({ dia, franjas })}
          onAgregarFranja={setDiaDeLaFranja}
          onQuitarFranja={quitarUnaFranja}
        />
        <TarjetaBloqueos bloqueos={bloqueos.data} puestos={puestos.data} onQuitar={setBloqueoAQuitar} />
        <TarjetaParametros key={configuracion.data.actualizadoEn} configuracion={configuracion.data} />
      </div>

      <DialogoPuesto
        puesto={edicionPuesto?.puesto ?? null}
        abierto={edicionPuesto !== null}
        onCerrar={() => setEdicionPuesto(null)}
      />
      <DialogoFranja dia={diaDeLaFranja} onCerrar={() => setDiaDeLaFranja(null)} />

      {puestoADesactivar && (
        <Confirmacion
          abierta
          onAbiertaChange={(abierta) => !abierta && setPuestoADesactivar(null)}
          titulo={`¿Desactivar el puesto ${puestoADesactivar.codigo}?`}
          descripcion="Deja de ofrecer turnos nuevos. Los que ya tiene tienen que reprogramarse o cancelarse antes: si queda alguno por delante, no se puede desactivar."
          accion="Desactivar"
          variante="destructive"
          pendiente={editarPuesto.isPending}
          onConfirmar={confirmarDesactivacion}
        />
      )}
      {diaACerrar && (
        <Confirmacion
          abierta
          onAbiertaChange={(abierta) => !abierta && setDiaACerrar(null)}
          titulo={`¿Cerrar el ${nombreDelDia(diaACerrar.dia).toLowerCase()}?`}
          descripcion={`Se ${diaACerrar.franjas.length === 1 ? 'quita su franja' : `quitan sus ${diaACerrar.franjas.length} franjas`} y ese día deja de ofrecer turnos. Los que ya existen no se tocan.`}
          accion="Cerrar el día"
          variante="destructive"
          pendiente={quitarFranjas.isPending}
          onConfirmar={confirmarCierreDelDia}
        />
      )}
      {bloqueoAQuitar && (
        <Confirmacion
          abierta
          onAbiertaChange={(abierta) => !abierta && setBloqueoAQuitar(null)}
          titulo={`¿Quitar el bloqueo de ${formatearTramoDeBloqueo(bloqueoAQuitar.inicio, bloqueoAQuitar.fin)}?`}
          descripcion={`"${bloqueoAQuitar.motivo}": ese tramo vuelve a ofrecer turnos.`}
          accion="Quitar bloqueo"
          variante="destructive"
          pendiente={quitarBloqueo.isPending}
          onConfirmar={confirmarQuitarBloqueo}
        />
      )}
    </>
  );
}
