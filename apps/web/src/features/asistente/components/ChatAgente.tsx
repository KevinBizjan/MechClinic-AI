import type { ConversacionTriajeDTO, MensajeConversacionDTO } from '@taller/shared';
import { Send, Sparkles, TriangleAlert } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { AiChip } from '@/components/AiChip';
import { Button } from '@/components/ui/button';
import { formatearDiaYHora } from '@/lib/fechas';
import { ErrorApi } from '@/lib/http';
import { useMandarMensajeTriaje, useReservarTriaje } from '../api';

const MAX_MENSAJES = 12;

function BurbujaMensaje({ mensaje }: { mensaje: MensajeConversacionDTO }) {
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
        <span className="grid size-7 shrink-0 place-items-center rounded-control bg-aviso text-white">
          <TriangleAlert className="size-3.5" aria-hidden="true" />
        </span>
        <div className="max-w-[80%] rounded-2xl rounded-tl-sm bg-aviso px-4 py-2.5 text-white">
          <p className="text-[11px] font-bold tracking-wide uppercase">Aviso del sistema</p>
          <p className="mt-0.5 text-[13.5px] leading-relaxed">{mensaje.contenido}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-start gap-2">
      <span className="grid size-7 shrink-0 place-items-center rounded-control bg-ai text-white">
        <Sparkles className="size-3.5" aria-hidden="true" />
      </span>
      <p className="max-w-[80%] rounded-2xl rounded-tl-sm bg-ai-soft px-4 py-2.5 text-[13.5px] leading-relaxed text-ai-burbuja">
        {mensaje.contenido}
      </p>
    </div>
  );
}

interface ChatAgenteProps {
  conversacion: ConversacionTriajeDTO;
  onNuevaConversacion: () => void;
}

/** Chat del asistente de triaje (mobile-first, docs/02 §12; app/asistente-*.png, movil/m-asistente.png). */
export function ChatAgente({ conversacion, onNuevaConversacion }: ChatAgenteProps) {
  const [texto, setTexto] = useState('');
  const finRef = useRef<HTMLDivElement>(null);
  const mandarMensaje = useMandarMensajeTriaje(conversacion.id);
  const reservar = useReservarTriaje(conversacion.id);

  useEffect(() => {
    finRef.current?.scrollIntoView({ block: 'end' });
  }, []);

  const cerrada = conversacion.estado === 'DERIVADA' || conversacion.estado === 'RESERVADA';
  const cantidadCliente = conversacion.mensajes.filter((m) => m.autor === 'CLIENTE').length;
  const enviando = mandarMensaje.isPending || reservar.isPending;

  function enviarTexto(e: FormEvent) {
    e.preventDefault();
    const valor = texto.trim();
    if (!valor || enviando || cerrada) return;
    setTexto('');
    mandarMensaje.mutate({ tipo: 'TEXTO', texto: valor });
  }

  const error = mandarMensaje.error ?? reservar.error;

  return (
    <div className="borde-ia flex h-[min(78vh,720px)] flex-col overflow-hidden rounded-panel bg-surface shadow-elevada">
      <header className="flex items-center gap-3 border-line border-b px-4 py-3">
        <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-ai to-ai-glint text-white">
          <Sparkles className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display font-semibold text-ink text-sm">Asistente MechClinic</p>
          <p className="truncate text-[11.5px] text-ink-2">
            Triaje y pre-reserva · Pre-diagnóstico orientativo
          </p>
        </div>
        <AiChip />
      </header>

      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {conversacion.mensajes.map((mensaje) => (
          <BurbujaMensaje key={mensaje.id} mensaje={mensaje} />
        ))}

        {conversacion.estado === 'ACTIVA' &&
          !conversacion.ficha.tieneVehiculo &&
          conversacion.vehiculosDisponibles.length > 0 && (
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
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={enviando}
                onClick={() => mandarMensaje.mutate({ tipo: 'OTRO_VEHICULO' })}
              >
                Otro vehículo
              </Button>
            </div>
          )}

        {conversacion.estado === 'TRIAJE_COMPLETO' && conversacion.franjas && (
          <div>
            <p className="mb-2 font-bold text-[11.5px] text-ai-ink tracking-wide uppercase">
              Elegí un horario disponible
            </p>
            <p className="mb-2 text-[12.5px] text-ink-2">
              Si te falta contar algo, escribilo abajo antes de elegir.
            </p>
            {conversacion.franjas.length === 0 ? (
              <p className="text-[13px] text-ink-2">
                No hay horarios cercanos libres. Probá más tarde o{' '}
                <Link className="underline" to="/cliente/turnos/nuevo">
                  pedí tu turno sin asistente
                </Link>
                .
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {conversacion.franjas.map((franja) => (
                  <Button
                    key={franja.inicio}
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={enviando}
                    onClick={() => reservar.mutate(franja.inicio)}
                  >
                    {formatearDiaYHora(franja.inicio)}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}

        {conversacion.estado === 'RESERVADA' && (
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to="/cliente/turnos">Ver mis turnos</Link>
            </Button>
            <Button type="button" variant="outline" onClick={onNuevaConversacion}>
              Nueva conversación
            </Button>
          </div>
        )}

        {error && (
          <p className="text-[13px] text-ink-2">
            {error instanceof ErrorApi && error.status === 429
              ? 'Llegaste al límite de mensajes por hora. Esperá un poco y probá de nuevo.'
              : error instanceof ErrorApi && error.code === 'HORARIO_NO_OFRECIDO'
                ? 'Ese horario ya no está disponible: elegí otro de la lista actualizada.'
                : 'No pudimos procesar eso. Probá de nuevo en un momento.'}
          </p>
        )}

        <div ref={finRef} />
      </div>

      <form onSubmit={enviarTexto} className="border-line border-t p-3">
        {conversacion.estado !== 'RESERVADA' && (
          <Link
            to="/cliente/turnos/nuevo"
            className="mb-2 block text-center text-[12.5px] text-brand underline underline-offset-2"
          >
            ¿Preferís elegir vos el horario? Pedir turno sin asistente
          </Link>
        )}
        <div className="flex items-center gap-2">
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            disabled={cerrada || enviando}
            maxLength={1000}
            placeholder={
              conversacion.estado === 'RESERVADA'
                ? 'Ya reservaste tu turno.'
                : cerrada
                  ? 'Conversación derivada a una persona del taller.'
                  : conversacion.estado === 'TRIAJE_COMPLETO'
                    ? '¿Querés agregar algo antes de agendar?'
                    : 'Contale al asistente qué le pasa a tu auto'
            }
            aria-label="Mensaje para el asistente"
            className="h-11 flex-1 rounded-control border border-line-input bg-surface px-3.5 text-[13.5px] text-ink placeholder:text-ink-3 disabled:opacity-60"
          />
          <span className="hidden shrink-0 text-[12px] text-ink-3 sm:inline">
            {cantidadCliente}/{MAX_MENSAJES}
          </span>
          <Button
            type="submit"
            size="icon"
            disabled={cerrada || enviando || texto.trim() === ''}
            aria-label="Enviar"
          >
            <Send className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </form>

      <p className="border-line border-t px-4 py-3 text-[11.5px] text-ink-3 leading-relaxed">
        Pre-diagnóstico orientativo; el diagnóstico final lo realiza el mecánico. El asistente no recibe tus
        datos personales y no informa precios.
      </p>
    </div>
  );
}
