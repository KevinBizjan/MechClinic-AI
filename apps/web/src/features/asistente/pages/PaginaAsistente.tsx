import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { EstadoCargando } from '@/components/estados/EstadoCargando';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorApi } from '@/lib/http';
import { useConversacionTriaje, useIniciarTriaje } from '../api';
import { ChatAgente } from '../components/ChatAgente';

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

/** /cliente/asistente (M7-P7, app/asistente-inicio.png y siguientes, estados/asistente-*.png). */
export function PaginaAsistente() {
  const [conversacionId, setConversacionId] = useState<number | null>(null);
  const iniciar = useIniciarTriaje();
  const conversacion = useConversacionTriaje(conversacionId);

  if (iniciar.isError) {
    return (
      <EstadoError
        titulo="El asistente no está disponible"
        texto="No pudimos empezar la conversación. Probá de nuevo en un momento."
        code={iniciar.error instanceof ErrorApi ? iniciar.error.code : 'ERROR_INESPERADO'}
        requestId={iniciar.error instanceof ErrorApi ? iniciar.error.requestId : null}
        onReintentar={() => iniciar.reset()}
      />
    );
  }

  if (conversacion.isError) {
    return (
      <EstadoError
        titulo="El asistente no está disponible"
        texto="No pudimos cargar la conversación. Probá de nuevo en un momento."
        code={conversacion.error instanceof ErrorApi ? conversacion.error.code : 'ERROR_INESPERADO'}
        requestId={conversacion.error instanceof ErrorApi ? conversacion.error.requestId : null}
        onReintentar={() => conversacion.refetch()}
      />
    );
  }

  if (iniciar.isPending || (conversacionId !== null && !conversacion.data)) {
    return <CargandoAsistente />;
  }

  if (!conversacion.data) {
    return (
      <EstadoVacio
        icono={Sparkles}
        titulo="Todavía no hay conversaciones"
        texto="Empezá un triaje para describir la falla de tu vehículo y sacar turno."
        acciones={
          <Button onClick={() => iniciar.mutate(undefined, { onSuccess: (c) => setConversacionId(c.id) })}>
            Empezar un triaje
          </Button>
        }
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-[720px]">
      <ChatAgente
        conversacion={conversacion.data}
        onNuevaConversacion={() => {
          setConversacionId(null);
          iniciar.reset();
        }}
      />
    </div>
  );
}
