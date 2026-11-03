import type { AdjuntoDTO } from '@taller/shared';
import { ChevronLeft, ChevronRight, ImageIcon, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { ETIQUETA_TIPO_ADJUNTO } from '../formato';

interface GaleriaFotosProps {
  fotos: AdjuntoDTO[];
  /** Nombre del trabajo al que pertenecen, para el texto alternativo y el título del visor. */
  descripcion: string;
  /** Vuelve a pedir el historial: las URLs firmadas duran 5 minutos y la foto puede haber vencido. */
  onActualizar?: () => void;
}

/** Foto de la galería: si la URL ya venció, queda el ícono de imagen en lugar de un ícono roto. */
function Miniatura({
  foto,
  descripcion,
  onAbrir,
}: {
  foto: AdjuntoDTO;
  descripcion: string;
  onAbrir: () => void;
}) {
  const [fallo, setFallo] = useState(false);
  return (
    <button
      type="button"
      onClick={onAbrir}
      aria-label={`Ver la foto ${ETIQUETA_TIPO_ADJUNTO[foto.tipo].toLowerCase()} de ${descripcion}`}
      className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-control border border-line bg-column transition-colors hover:border-line-input focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      {fallo ? (
        <ImageIcon className="size-5 text-ink-3" aria-hidden="true" />
      ) : (
        <img
          src={foto.url}
          alt=""
          loading="lazy"
          onError={() => setFallo(true)}
          className="size-full object-cover"
        />
      )}
    </button>
  );
}

function ImagenDelVisor({
  foto,
  descripcion,
  onActualizar,
}: {
  foto: AdjuntoDTO;
  descripcion: string;
  onActualizar?: (() => void) | undefined;
}) {
  const [fallo, setFallo] = useState(false);
  if (!fallo) {
    return (
      <img
        src={foto.url}
        alt={`${ETIQUETA_TIPO_ADJUNTO[foto.tipo]}: ${descripcion}`}
        onError={() => setFallo(true)}
        className="max-h-[70dvh] max-w-full rounded-control object-contain"
      />
    );
  }
  return (
    <div role="alert" className="flex flex-col items-center gap-3 p-8 text-center">
      <ImageIcon className="size-8 text-lateral-seccion" aria-hidden="true" />
      <p className="max-w-[320px] text-[13.5px] text-lateral-texto">
        Esta foto ya no está disponible porque el enlace venció. Actualizá la pantalla para verla.
      </p>
      {onActualizar && (
        <Button type="button" variant="outline" onClick={onActualizar}>
          Actualizar
        </Button>
      )}
    </div>
  );
}

/** Galería de fotos de un trabajo, con visor ampliado (lightbox) y navegación por teclado. */
export function GaleriaFotos({ fotos, descripcion, onActualizar }: GaleriaFotosProps) {
  const [abierta, setAbierta] = useState<number | null>(null);

  if (fotos.length === 0) return null;

  const foto = abierta === null ? null : (fotos[abierta] ?? null);
  const mover = (delta: number) =>
    setAbierta((actual) => (actual === null ? null : (actual + delta + fotos.length) % fotos.length));

  return (
    <>
      <ul className="flex flex-wrap gap-2" aria-label={`Fotos de ${descripcion}`}>
        {fotos.map((adjunto, indice) => (
          <li key={adjunto.id}>
            <Miniatura foto={adjunto} descripcion={descripcion} onAbrir={() => setAbierta(indice)} />
          </li>
        ))}
      </ul>

      <Dialog open={foto !== null} onOpenChange={(abrir) => !abrir && setAbierta(null)}>
        <DialogContent
          showCloseButton={false}
          className="max-w-[min(960px,calc(100vw-2rem))] gap-3 rounded-modal bg-lateral p-4 text-white shadow-modal"
          onKeyDown={(evento) => {
            if (evento.key === 'ArrowRight') mover(1);
            if (evento.key === 'ArrowLeft') mover(-1);
          }}
        >
          {foto && (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <DialogTitle className="truncate font-display text-[16px] text-white">
                    {descripcion}
                  </DialogTitle>
                  <DialogDescription className="text-[13px] text-lateral-texto">
                    {ETIQUETA_TIPO_ADJUNTO[foto.tipo]}
                    {foto.descripcion ? ` · ${foto.descripcion}` : ''} · {(abierta ?? 0) + 1} de{' '}
                    {fotos.length}
                  </DialogDescription>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Cerrar la foto"
                  className="text-white hover:bg-lateral-hover hover:text-white"
                  onClick={() => setAbierta(null)}
                >
                  <X className="size-5" aria-hidden="true" />
                </Button>
              </div>

              <div className="relative grid min-h-[260px] place-items-center rounded-control bg-lateral-tarjeta">
                {/* `key`: cada foto reintenta su carga, el fallo es de una URL y no del visor. */}
                <ImagenDelVisor
                  key={foto.id}
                  foto={foto}
                  descripcion={descripcion}
                  onActualizar={onActualizar}
                />
                {fotos.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Foto anterior"
                      onClick={() => mover(-1)}
                      className={cn(botonNavegacion, 'left-2')}
                    >
                      <ChevronLeft className="size-5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label="Foto siguiente"
                      onClick={() => mover(1)}
                      className={cn(botonNavegacion, 'right-2')}
                    >
                      <ChevronRight className="size-5" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

// Áreas táctiles de 44 px (design-tokens §8).
const botonNavegacion =
  'absolute top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-lateral/80 text-white transition-colors hover:bg-lateral-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
