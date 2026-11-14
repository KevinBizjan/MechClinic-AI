import type {
  ConversacionConsultaDTO,
  MensajeConversacionConsultaDTO,
  SugerenciaMantenimientoDTO,
} from '@taller/shared';
import { History, Send, Sparkles } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AiChip } from '@/components/AiChip';
import { Button } from '@/components/ui/button';
import { formatearFecha } from '@/lib/fechas';
import { ErrorApi } from '@/lib/http';
import { cn } from '@/lib/utils';
import { useMandarMensajeConsulta } from '../api';

const MAX_MENSAJES = 20;

function TarjetaSugerencia({ sugerencia }: { sugerencia: SugerenciaMantenimientoDTO }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-control border border-line bg-surface px-3 py-2">
      <span className="min-w-0 truncate text-[12.5px] font-semibold text-ink">{sugerencia.item}</span>
      {/* Vencido va en tinta oscura: rojo, amarillo y verde son sólo del semáforo del presupuesto (CLAUDE.md §7). */}
      <span
        className={cn(
          'shrink-0 text-[12px]',
          sugerencia.vencido ? 'rounded-full bg-aviso px-2.5 py-0.5 font-semibold text-white' : 'text-ink-2',
        )}
      >
        {sugerencia.vencido ? 'Vencido' : 'Próximo'}
        {sugerencia.proximoKm !== null ? ` · ${sugerencia.proximoKm.toLocaleString('es-AR')} km` : ''}
        {!sugerencia.exacto ? ' (aprox.)' : ''}
      </span>
    </div>
  );
}

function BurbujaConsulta({
  mensaje,
  vehiculoId,
  onIniciarTriaje,
}: {
  mensaje: MensajeConversacionConsultaDTO;
  vehiculoId: number | null;
  onIniciarTriaje: () => void;
}) {
  if (mensaje.autor === 'CLIENTE') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[80%] rounded-2xl rounded-tr-sm bg-ink px-4 py-2.5 text-[13.5px] text-white">
          {mensaje.contenido}
        </p>
      </div>
    );
  }
  if (mensaje.autor === 'SISTEMA') {
    return (
      <div className="flex items-start gap-2">
        <div className="max-w-[80%] rounded-2xl rounded-tl-sm bg-aviso px-4 py-2.5 text-[13.5px] text-white">
          {mensaje.contenido}
        </div>
      </div>
    );
  }

  const respuesta = mensaje.respuesta;
  return (
    <div className="flex items-start gap-2">
      <span className="grid size-7 shrink-0 place-items-center rounded-control bg-ai text-white">
        <Sparkles className="size-3.5" aria-hidden="true" />
      </span>
      <div className="max-w-[80%] space-y-2">
        <p className="rounded-2xl rounded-tl-sm bg-ai-soft px-4 py-2.5 text-[13.5px] leading-relaxed text-ai-burbuja">
          {mensaje.contenido}
        </p>

        {respuesta && respuesta.fuentes.length > 0 && (
          <div className="space-y-1.5">
            {respuesta.fuentes.map((fuente) => (
              <Link
                key={fuente.otId}
                to={vehiculoId !== null ? `/cliente/vehiculos/${vehiculoId}/historial` : '#'}
                className="flex items-center gap-1.5 rounded-control border border-line bg-surface px-3 py-2 text-[12px] text-ink-2 hover:border-brand hover:text-ink"
              >
                <History className="size-3.5 shrink-0 text-ai-ink" aria-hidden="true" />
                <span className="truncate">
                  OT-{String(fuente.otId).padStart(6, '0')} · {formatearFecha(fuente.fecha)} ·{' '}
                  {fuente.descripcion}
                </span>
              </Link>
            ))}
          </div>
        )}

        {respuesta && respuesta.sugerenciasMantenimiento.length > 0 && (
          <div className="space-y-1.5">
            {respuesta.sugerenciasMantenimiento.map((sugerencia) => (
              <TarjetaSugerencia key={sugerencia.item} sugerencia={sugerencia} />
            ))}
          </div>
        )}

        {respuesta?.redirigirA === 'TRIAJE' && (
          <Button type="button" size="sm" onClick={onIniciarTriaje}>
            <Sparkles className="size-3.5" aria-hidden="true" />
            Iniciar triaje
          </Button>
        )}
      </div>
    </div>
  );
}

interface ChatConsultaProps {
  conversacion: ConversacionConsultaDTO;
  onIniciarTriaje: () => void;
}

/** Chat del asistente de consulta (M8-P3; app/historial-consulta.png, movil/m-asistente-consulta*.png). */
export function ChatConsulta({ conversacion, onIniciarTriaje }: ChatConsultaProps) {
  const [texto, setTexto] = useState('');
  const finRef = useRef<HTMLDivElement>(null);
  const mandarMensaje = useMandarMensajeConsulta(conversacion.id);

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: 'end' });
  }, []);

  const cantidadCliente = conversacion.mensajes.filter((m) => m.autor === 'CLIENTE').length;
  const enviando = mandarMensaje.isPending;

  function enviarTexto(e: FormEvent) {
    e.preventDefault();
    const valor = texto.trim();
    if (!valor || enviando) return;
    setTexto('');
    mandarMensaje.mutate({ tipo: 'TEXTO', texto: valor });
  }

  return (
    <div className="borde-ia flex h-[min(78vh,720px)] flex-col overflow-hidden rounded-panel bg-surface shadow-elevada">
      <header className="flex items-center gap-3 border-line border-b px-4 py-3">
        <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-ai to-ai-glint text-white">
          <Sparkles className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display font-semibold text-ink text-sm">Preguntale al historial</p>
          <p className="truncate text-[11.5px] text-ink-2">Sólo lectura · No informa precios</p>
        </div>
        <AiChip />
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {conversacion.mensajes.map((mensaje) => (
          <BurbujaConsulta
            key={mensaje.id}
            mensaje={mensaje}
            vehiculoId={conversacion.vehiculoId}
            onIniciarTriaje={onIniciarTriaje}
          />
        ))}

        {conversacion.vehiculosDisponibles.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {conversacion.vehiculosDisponibles.map((vehiculo) => (
              <Button
                key={vehiculo.id}
                type="button"
                variant="outline"
                size="sm"
                disabled={enviando}
                onClick={() => mandarMensaje.mutate({ tipo: 'VEHICULO', vehiculoId: vehiculo.id })}
              >
                {vehiculo.marca} {vehiculo.modelo} · {vehiculo.patente}
              </Button>
            ))}
          </div>
        )}

        {conversacion.vehiculoId === null && conversacion.vehiculosDisponibles.length === 0 && (
          <Button asChild variant="outline" size="sm">
            <Link to="/cliente/vehiculos">Ir a Mis vehículos</Link>
          </Button>
        )}

        {mandarMensaje.error && (
          <p className="text-[13px] text-ink-2">
            {mandarMensaje.error instanceof ErrorApi && mandarMensaje.error.status === 429
              ? 'Llegaste al límite de mensajes por hora. Esperá un poco y probá de nuevo.'
              : 'No pudimos procesar eso. Probá de nuevo en un momento.'}
          </p>
        )}

        <div ref={finRef} />
      </div>

      <form onSubmit={enviarTexto} className="border-line border-t p-3">
        <Link
          to="/cliente/turnos/nuevo"
          className="mb-2 block text-center text-[12.5px] text-brand underline underline-offset-2"
        >
          ¿Preferís elegir vos el horario? Pedir turno sin asistente
        </Link>
        <div className="flex items-center gap-2">
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            disabled={enviando}
            maxLength={1000}
            placeholder="Preguntá por un servicio o una revisión"
            aria-label="Pregunta para el asistente"
            className="h-11 flex-1 rounded-control border border-line-input bg-surface px-3.5 text-[13.5px] text-ink placeholder:text-ink-3 disabled:opacity-60"
          />
          <span className="hidden shrink-0 text-[12px] text-ink-3 sm:inline">
            {cantidadCliente}/{MAX_MENSAJES}
          </span>
          <Button type="submit" size="icon" disabled={enviando || texto.trim() === ''} aria-label="Enviar">
            <Send className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </form>

      <p className="border-line border-t px-4 py-3 text-[11.5px] text-ink-3 leading-relaxed">
        Respuestas basadas sólo en el historial registrado por el taller. El asistente no informa precios ni
        hace cambios en tus turnos u órdenes.
      </p>
    </div>
  );
}
