import type { TurnoDTO } from '@taller/shared';
import { CalendarDays, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { Confirmacion } from '@/components/Confirmacion';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useCancelarTurno, useConfiguracionPublica } from '@/features/agenda/api';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { useAhora } from '@/lib/use-ahora';
import { CONSULTA_MOVIL, useMediaQuery } from '@/lib/use-media-query';
import { useTurnosAnteriores, useTurnosProximos } from '../api';
import { PedirTurno } from '../components/PedirTurno';
import { etiquetaDelTurno, TarjetaDeTurno } from '../components/TarjetaDeTurno';
import { TurnosAnteriores } from '../components/TurnosAnteriores';

/** Esqueleto de estados/turnos-cargando.png: las dos listas a la izquierda y el pedido a la derecha. */
function CargandoTurnos() {
  return (
    <EstadoCargando etiqueta="Cargando tus turnos">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          <Skeleton className="h-7 w-[130px]" />
          <Skeleton className="h-[140px]" />
          <Skeleton className="h-[140px]" />
          <Skeleton className="h-7 w-[150px]" />
          <Skeleton className="h-[200px]" />
        </div>
        <Skeleton className="hidden min-h-[560px] lg:block" />
      </div>
    </EstadoCargando>
  );
}

const TITULO_DE_LISTA =
  'text-[12px] font-bold tracking-[.08em] text-ink-2 uppercase lg:font-display lg:text-lg lg:font-semibold lg:tracking-normal lg:text-ink lg:normal-case';

/** /cliente/turnos (app/turnos.png, movil/m-turnos.png): los turnos del cliente y, en escritorio, el pedido al lado. */
export function PaginaMisTurnos() {
  const movil = useMediaQuery(CONSULTA_MOVIL);
  const ahora = useAhora();
  const proximos = useTurnosProximos();
  const anteriores = useTurnosAnteriores();
  const configuracion = useConfiguracionPublica();
  const cancelar = useCancelarTurno();
  const [aCancelar, setACancelar] = useState<TurnoDTO | null>(null);

  const consultas = [proximos, anteriores, configuracion];
  const falla = consultas.find((consulta) => consulta.isError)?.error;
  if (falla) {
    return (
      <EstadoError
        titulo="No pudimos cargar tus turnos"
        texto="La lista de turnos no llegó. No se canceló ni se creó ninguno."
        code={falla instanceof ErrorApi ? falla.code : 'ERROR_INESPERADO'}
        requestId={falla instanceof ErrorApi ? falla.requestId : null}
        onReintentar={() => {
          for (const consulta of consultas) if (consulta.isError) consulta.refetch();
        }}
      />
    );
  }
  if (!proximos.data || !anteriores.data || !configuracion.data) return <CargandoTurnos />;

  const sinTurnos = proximos.data.length === 0 && anteriores.data.length === 0;
  const cancelarTurno = () => {
    if (!aCancelar) return;
    cancelar.mutate(
      { id: aCancelar.id, datos: {} },
      {
        onSuccess: () => toast.success('Turno cancelado.'),
        onError: (error) => toast.error(mensajeDeError(error)),
        onSettled: () => setACancelar(null),
      },
    );
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3 lg:mx-0 lg:max-w-none">
        {movil && (
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-[22px] font-semibold text-ink">Mis turnos</h2>
            <Button asChild>
              <Link to="/cliente/turnos/nuevo">
                <Plus aria-hidden="true" />
                Pedir turno
              </Link>
            </Button>
          </div>
        )}

        {sinTurnos ? (
          <EstadoVacio
            icono={CalendarDays}
            titulo="No tenés turnos"
            texto="Pedí uno eligiendo un horario disponible."
          />
        ) : (
          <>
            <h2 className={TITULO_DE_LISTA}>Próximos</h2>
            {proximos.data.length === 0 ? (
              <p className="rounded-card border border-dashed border-line-input bg-surface px-4 py-4 text-[13.5px] text-ink-2">
                No tenés turnos próximos.
              </p>
            ) : (
              proximos.data.map((turno) => (
                <TarjetaDeTurno
                  key={turno.id}
                  turno={turno}
                  ahora={ahora}
                  configuracion={configuracion.data}
                  onCancelar={setACancelar}
                />
              ))
            )}
            {anteriores.data.length > 0 && (
              <>
                <h2 className={`${TITULO_DE_LISTA} mt-2`}>Anteriores</h2>
                <TurnosAnteriores turnos={anteriores.data} />
              </>
            )}
          </>
        )}
      </div>

      {!movil && <PedirTurno variante="tarjeta" />}

      {aCancelar && (
        <Confirmacion
          abierta
          onAbiertaChange={(abierta) => !abierta && setACancelar(null)}
          titulo="¿Cancelar este turno?"
          descripcion={`Turno del ${etiquetaDelTurno(aCancelar.inicio)}. El horario queda libre para otros clientes.`}
          accion="Cancelar turno"
          variante="destructive"
          pendiente={cancelar.isPending}
          onConfirmar={cancelarTurno}
        />
      )}
    </div>
  );
}
