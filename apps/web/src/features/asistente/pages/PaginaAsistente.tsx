import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorApi } from '@/lib/http';
import { cn } from '@/lib/utils';
import { useConversacionConsulta, useConversacionTriaje, useIniciarConsulta, useIniciarTriaje } from '../api';
import { ChatAgente } from '../components/ChatAgente';
import { ChatConsulta } from '../components/ChatConsulta';

type Modo = 'TRIAJE' | 'CONSULTA';
const MODOS: { valor: Modo; etiqueta: string }[] = [
  { valor: 'TRIAJE', etiqueta: 'Tengo una falla' },
  { valor: 'CONSULTA', etiqueta: 'Consultar mi vehículo' },
];

/** Esqueleto con la forma del chat (estados/asistente-cargando.png): encabezado y burbujas, no un bloque sólido. */
function CargandoAsistente() {
  return (
    <EstadoCargando etiqueta="Cargando el asistente">
      <div className="mx-auto flex h-[min(78vh,720px)] w-full max-w-[720px] flex-col gap-4 rounded-panel border border-line bg-surface p-4">
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-16 w-4/5" />
        <Skeleton className="ml-auto h-10 w-1/2" />
        <Skeleton className="h-10 w-1/3" />
      </div>
    </EstadoCargando>
  );
}

/** Selector de modo (app/asistente-inicio.png, movil/m-asistente-consulta.png): "role=tablist" como en docs §9. */
function SelectorModo({ modo, onCambiar }: { modo: Modo; onCambiar: (modo: Modo) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Modo del asistente"
      className="mx-auto mb-4 inline-flex w-fit gap-1 rounded-control bg-segmentado p-1"
    >
      {MODOS.map((opcion) => (
        <button
          key={opcion.valor}
          type="button"
          role="tab"
          aria-selected={modo === opcion.valor}
          onClick={() => onCambiar(opcion.valor)}
          className={cn(
            'rounded-compacto px-3.5 py-2 text-[12.5px] font-semibold whitespace-nowrap transition-colors duration-150',
            modo === opcion.valor ? 'bg-surface text-ink shadow-card' : 'text-ink-2 hover:text-ink',
          )}
        >
          {opcion.etiqueta}
        </button>
      ))}
    </div>
  );
}

/** /cliente/asistente (M7-P7 + M8-P3, app/asistente-inicio.png, app/historial-consulta.png y siguientes). */
export function PaginaAsistente() {
  const [modo, setModo] = useState<Modo>('TRIAJE');
  const [triajeId, setTriajeId] = useState<number | null>(null);
  const [consultaId, setConsultaId] = useState<number | null>(null);

  const iniciarTriaje = useIniciarTriaje();
  const triaje = useConversacionTriaje(triajeId);
  const iniciarConsulta = useIniciarConsulta();
  const consulta = useConversacionConsulta(consultaId);

  function irATriaje() {
    setModo('TRIAJE');
    if (triajeId === null) iniciarTriaje.mutate(undefined, { onSuccess: (c) => setTriajeId(c.id) });
  }

  const activo = modo === 'TRIAJE' ? triaje : consulta;
  const iniciarActivo = modo === 'TRIAJE' ? iniciarTriaje : iniciarConsulta;

  if (iniciarActivo.isError) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <SelectorModo modo={modo} onCambiar={setModo} />
        <EstadoError
          titulo="El asistente no está disponible"
          texto="No pudimos empezar la conversación. Probá de nuevo en un momento."
          code={iniciarActivo.error instanceof ErrorApi ? iniciarActivo.error.code : 'ERROR_INESPERADO'}
          requestId={iniciarActivo.error instanceof ErrorApi ? iniciarActivo.error.requestId : null}
          onReintentar={() => iniciarActivo.reset()}
        />
      </div>
    );
  }

  if (activo.isError) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <SelectorModo modo={modo} onCambiar={setModo} />
        <EstadoError
          titulo="El asistente no está disponible"
          texto="No pudimos cargar la conversación. Probá de nuevo en un momento."
          code={activo.error instanceof ErrorApi ? activo.error.code : 'ERROR_INESPERADO'}
          requestId={activo.error instanceof ErrorApi ? activo.error.requestId : null}
          onReintentar={() => activo.refetch()}
        />
      </div>
    );
  }

  const idActivo = modo === 'TRIAJE' ? triajeId : consultaId;
  if (iniciarActivo.isPending || (idActivo !== null && !activo.data)) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <SelectorModo modo={modo} onCambiar={setModo} />
        <CargandoAsistente />
      </div>
    );
  }

  if (!activo.data) {
    return (
      <div className="mx-auto w-full max-w-[720px]">
        <SelectorModo modo={modo} onCambiar={setModo} />
        <EstadoVacio
          icono={Sparkles}
          titulo="Todavía no hay conversaciones"
          texto={
            modo === 'TRIAJE'
              ? 'Empezá un triaje para describir la falla de tu vehículo y sacar turno.'
              : 'Preguntale al asistente por el historial de tu vehículo o si tiene algún service pendiente.'
          }
          acciones={
            <Button
              onClick={() =>
                modo === 'TRIAJE'
                  ? iniciarTriaje.mutate(undefined, { onSuccess: (c) => setTriajeId(c.id) })
                  : iniciarConsulta.mutate(undefined, { onSuccess: (c) => setConsultaId(c.id) })
              }
            >
              {modo === 'TRIAJE' ? 'Empezar un triaje' : 'Consultar mi historial'}
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <SelectorModo modo={modo} onCambiar={setModo} />
      {modo === 'TRIAJE' && triaje.data && (
        <ChatAgente
          conversacion={triaje.data}
          onNuevaConversacion={() => {
            setTriajeId(null);
            iniciarTriaje.reset();
          }}
        />
      )}
      {modo === 'CONSULTA' && consulta.data && (
        <ChatConsulta conversacion={consulta.data} onIniciarTriaje={irATriaje} />
      )}
    </div>
  );
}
