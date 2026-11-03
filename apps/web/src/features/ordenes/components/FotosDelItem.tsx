import {
  type AdjuntoDTO,
  type OrdenTrabajoDetalleDTO,
  type OtItemDTO,
  TIPOS_ADJUNTO,
  type TipoAdjunto,
} from '@taller/shared';
import { Camera, Check, ChevronLeft, ImageIcon, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { AvisoSistema } from '@/components/AvisoSistema';
import { EstadoOtBadge } from '@/components/EstadoOtBadge';
import { EstadoError } from '@/components/estados/EstadoError';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { ETIQUETA_TIPO_ADJUNTO } from '@/features/historial/formato';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { errorDeFoto, formatearTamanio, reducirFoto } from '@/lib/imagenes';
import { cn } from '@/lib/utils';
import { useAdjuntosDeItem, useEditarObservaciones, useItemsDeOt, useSubirFoto } from '../api';

interface FotosDelItemProps {
  ot: OrdenTrabajoDetalleDTO;
  /** Ítem con el que se abre; `null` con la pantalla cerrada. */
  itemInicial: number | null;
  onCerrar: () => void;
}

/**
 * Consumos y fotos por ítem (dialogos/fotos-tablet.png, 1024 × 768): observaciones del mecánico y fotos, con la
 * cámara de la tablet o la galería. Es una pantalla completa: el taller trabaja en piso con una sola mano.
 */
export function FotosDelItem({ ot, itemInicial, onCerrar }: FotosDelItemProps) {
  return (
    <Dialog open={itemInicial !== null} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent
        showCloseButton={false}
        className="h-dvh max-h-none w-screen max-w-none translate-x-[-50%] translate-y-[-50%] grid-rows-[auto_1fr] gap-0 overflow-hidden rounded-none border-0 bg-canvas p-0 sm:max-w-none"
      >
        {itemInicial !== null && <Contenido ot={ot} itemInicial={itemInicial} onCerrar={onCerrar} />}
      </DialogContent>
    </Dialog>
  );
}

function Contenido({
  ot,
  itemInicial,
  onCerrar,
}: {
  ot: OrdenTrabajoDetalleDTO;
  itemInicial: number;
  onCerrar: () => void;
}) {
  const items = useItemsDeOt(ot.id);
  const [elegido, setElegido] = useState(itemInicial);

  return (
    <>
      <header className="flex items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-3.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Volver al detalle de la orden"
            className="size-11 shrink-0"
            onClick={onCerrar}
          >
            <ChevronLeft className="size-5" aria-hidden="true" />
          </Button>
          <div className="min-w-0">
            <DialogTitle className="truncate font-display text-[19px] font-semibold text-ink">
              OT-{String(ot.id).padStart(6, '0')} · {ot.vehiculo.marca} {ot.vehiculo.modelo}
            </DialogTitle>
            <DialogDescription className="text-[13px] text-ink-2">
              Consumos y fotos por ítem
            </DialogDescription>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2.5">
          <PatenteBadge patente={ot.vehiculo.patente} className="text-[13px]" />
          <EstadoOtBadge estado={ot.estadoVisible} />
        </div>
      </header>

      <div className="min-h-0 overflow-y-auto p-5">
        {items.isPending && (
          <div
            role="status"
            aria-busy="true"
            aria-label="Cargando los ítems"
            className="grid gap-4 md:grid-cols-[290px_1fr]"
          >
            <Skeleton className="h-[220px] rounded-card" />
            <Skeleton className="h-[420px] rounded-card" />
          </div>
        )}
        {items.isError && (
          <EstadoError
            titulo="No pudimos cargar los ítems"
            code={items.error instanceof ErrorApi ? items.error.code : 'ERROR_INESPERADO'}
            requestId={items.error instanceof ErrorApi ? items.error.requestId : null}
            onReintentar={() => items.refetch()}
          />
        )}
        {items.isSuccess && (
          <div className="grid items-start gap-5 md:grid-cols-[290px_1fr]">
            <nav aria-label="Ítems de la orden">
              <p className="mb-2.5 text-[11.5px] font-bold tracking-[.08em] text-ink-2 uppercase">
                Ítems de la orden
              </p>
              <ul className="flex flex-col gap-2">
                {items.data.items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={item.id === elegido ? 'true' : undefined}
                      onClick={() => setElegido(item.id)}
                      className={cn(
                        'flex min-h-[56px] w-full items-center justify-between gap-3 rounded-control border px-3.5 py-2.5 text-left text-[14px] transition-colors',
                        item.id === elegido
                          ? 'border-brand bg-brand-soft-2 font-semibold text-ink'
                          : 'border-line bg-surface text-ink hover:bg-surface-2',
                      )}
                    >
                      <span className="min-w-0">{item.descripcion}</span>
                      <span className="grid size-7 shrink-0 place-items-center rounded-full bg-surface font-mono text-[12.5px] font-semibold text-ink">
                        <span aria-hidden="true">{item.adjuntosCount}</span>
                        <span className="sr-only">{item.adjuntosCount} fotos</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </nav>
            {(() => {
              const item = items.data.items.find((fila) => fila.id === elegido) ?? items.data.items[0];
              return item ? (
                <DetalleDelItem key={item.id} otId={ot.id} item={item} editable={items.data.editable} />
              ) : (
                <p className="text-[13.5px] text-ink-2">Esta orden todavía no tiene ítems cargados.</p>
              );
            })()}
          </div>
        )}
      </div>
    </>
  );
}

function Observaciones({ otId, item, editable }: { otId: number; item: OtItemDTO; editable: boolean }) {
  const editar = useEditarObservaciones();
  const [texto, setTexto] = useState(item.descripcion);
  const cambio = texto.trim() !== item.descripcion && texto.trim().length > 0;

  const guardar = () =>
    editar.mutate(
      { otId, itemId: item.id, descripcion: texto.trim() },
      {
        onSuccess: () => toast.success('Observaciones guardadas.'),
        onError: (error) => toast.error(mensajeDeError(error)),
      },
    );

  return (
    <section
      aria-label="Observaciones del ítem"
      className="rounded-card border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-[17px] font-semibold text-ink">Observaciones del ítem</h3>
        <span
          className={cn(
            'rounded-full px-3 py-1 text-[12px] font-semibold',
            editable ? 'bg-brand-soft-2 text-brand-ink' : 'bg-garantia-vencida text-garantia-vencida-texto',
          )}
        >
          {editable ? 'OT abierta: se puede editar' : 'OT cerrada: sólo lectura'}
        </span>
      </div>
      <Textarea
        value={texto}
        onChange={(evento) => setTexto(evento.target.value)}
        readOnly={!editable}
        maxLength={500}
        aria-label="Observaciones del ítem"
        className="mt-3 min-h-[96px]"
      />
      {editable && (
        <div className="mt-3 flex justify-end">
          <Button type="button" onClick={guardar} disabled={!cambio || editar.isPending}>
            {editar.isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
            Guardar observaciones
          </Button>
        </div>
      )}
    </section>
  );
}

type EstadoSubida = 'pendiente' | 'subiendo' | 'subida' | 'error';

interface EntradaDeCola {
  clave: string;
  archivo: Blob;
  nombre: string;
  tipo: TipoAdjunto;
  estado: EstadoSubida;
  progreso: number;
  error: string | null;
  /** El error fue de tamaño: la acción es reducir la foto en vez de reintentar tal cual. */
  porTamanio: boolean;
  /** Un error de red o del servidor se puede reintentar; uno de tipo o de límite no, la foto no va a cambiar. */
  reintentable: boolean;
}

/** Errores que reintentar con la misma foto no arregla (H-2, H-3 y H-6 de docs/requisitos/03). */
const CODIGOS_SIN_REINTENTO = [
  'TIPO_ARCHIVO_NO_PERMITIDO',
  'LIMITE_ADJUNTOS',
  'OT_ENTREGADA',
  'OT_CANCELADA',
];

let contadorDeEntradas = 0;

function Fotos({ otId, item, editable }: { otId: number; item: OtItemDTO; editable: boolean }) {
  const guardadas = useAdjuntosDeItem(otId, item.id);
  const subir = useSubirFoto();
  const [cola, setCola] = useState<EntradaDeCola[]>([]);
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);

  const cambiar = (clave: string, cambios: Partial<EntradaDeCola>) =>
    setCola((actual) =>
      actual.map((entrada) => (entrada.clave === clave ? { ...entrada, ...cambios } : entrada)),
    );

  const agregar = (archivos: FileList | null) => {
    if (!archivos) return;
    const nuevas: EntradaDeCola[] = Array.from(archivos).map((archivo) => {
      const problema = errorDeFoto(archivo);
      return {
        clave: `foto-${++contadorDeEntradas}`,
        archivo,
        nombre: archivo.name,
        tipo: 'FOTO_ANTES',
        estado: problema ? 'error' : 'pendiente',
        progreso: 0,
        error: problema?.mensaje ?? null,
        porTamanio: problema?.porTamanio ?? false,
        reintentable: false,
      };
    });
    setCola((actual) => [...actual, ...nuevas]);
  };

  const subirEntrada = (entrada: EntradaDeCola) => {
    cambiar(entrada.clave, {
      estado: 'subiendo',
      progreso: 0,
      error: null,
      porTamanio: false,
      reintentable: false,
    });
    subir.mutate(
      {
        otId,
        itemId: item.id,
        archivo: entrada.archivo,
        nombre: entrada.nombre,
        tipo: entrada.tipo,
        onProgreso: (fraccion) => cambiar(entrada.clave, { progreso: fraccion }),
      },
      {
        onSuccess: () => cambiar(entrada.clave, { estado: 'subida', progreso: 1 }),
        onError: (error) =>
          cambiar(entrada.clave, {
            estado: 'error',
            error: mensajeDeError(error),
            porTamanio: error instanceof ErrorApi && error.code === 'ARCHIVO_DEMASIADO_GRANDE',
            reintentable: !(error instanceof ErrorApi && CODIGOS_SIN_REINTENTO.includes(error.code)),
          }),
      },
    );
  };

  const reducirYReintentar = async (entrada: EntradaDeCola) => {
    const reducida = await reducirFoto(entrada.archivo);
    if (!reducida) {
      cambiar(entrada.clave, {
        error: 'No pudimos reducir la imagen. Sacá la foto de nuevo con menos resolución.',
      });
      return;
    }
    const reducidaEntrada = {
      ...entrada,
      archivo: reducida,
      nombre: entrada.nombre.replace(/\.\w+$/, '.jpg'),
    };
    cambiar(entrada.clave, { archivo: reducida, nombre: reducidaEntrada.nombre, porTamanio: false });
    subirEntrada(reducidaEntrada);
  };

  const cantidad = guardadas.data?.length ?? item.adjuntosCount;

  return (
    <section
      aria-label="Fotos del ítem"
      className="rounded-card border border-line bg-surface p-5 shadow-card"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-[17px] font-semibold text-ink">Fotos</h3>
        <p className="text-[12.5px] text-ink-2">
          {cantidad} {cantidad === 1 ? 'guardada' : 'guardadas'} · JPG, PNG o WebP · hasta 5 MB
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {guardadas.isPending && <Skeleton className="aspect-[4/3] rounded-control" />}
        {guardadas.isError && (
          <p role="alert" className="col-span-full text-[13px] text-ink-2">
            No pudimos cargar las fotos guardadas.{' '}
            <button
              type="button"
              className="font-medium text-brand-ink underline"
              onClick={() => guardadas.refetch()}
            >
              Reintentar
            </button>
          </p>
        )}
        {guardadas.data?.map((foto) => (
          <FotoGuardada key={foto.id} foto={foto} />
        ))}
        <div className="grid aspect-[4/3] place-items-center rounded-control border-[1.5px] border-dashed border-interruptor p-3 text-center text-[12.5px] text-ink-2">
          Se suman acá al terminar la subida
        </div>
      </div>

      {editable ? (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Button type="button" className="h-14 text-[15px]" onClick={() => camara.current?.click()}>
              <Camera aria-hidden="true" />
              Sacar foto
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-14 text-[15px]"
              onClick={() => galeria.current?.click()}
            >
              <ImageIcon aria-hidden="true" />
              Elegir de la galería
            </Button>
            {/* `capture` abre la cámara trasera de la tablet o el celular. */}
            <input
              ref={camara}
              type="file"
              accept="image/*"
              capture="environment"
              hidden
              aria-label="Sacar foto con la cámara"
              onChange={(evento) => {
                agregar(evento.target.files);
                evento.target.value = '';
              }}
            />
            <input
              ref={galeria}
              type="file"
              accept="image/*"
              multiple
              hidden
              aria-label="Elegir fotos de la galería"
              onChange={(evento) => {
                agregar(evento.target.files);
                evento.target.value = '';
              }}
            />
          </div>

          <ul className="mt-4 flex flex-col gap-3">
            {cola.map((entrada) => (
              <EntradaDeSubida
                key={entrada.clave}
                entrada={entrada}
                onTipo={(tipo) => cambiar(entrada.clave, { tipo })}
                onSubir={() => subirEntrada(entrada)}
                onReducir={() => reducirYReintentar(entrada)}
                onQuitar={() => setCola((actual) => actual.filter((otra) => otra.clave !== entrada.clave))}
              />
            ))}
          </ul>
        </>
      ) : (
        <p className="mt-4 text-[13px] text-ink-2">
          La orden ya no admite fotos nuevas. Una corrección se agrega como nota desde el historial clínico.
        </p>
      )}
    </section>
  );
}

function FotoGuardada({ foto }: { foto: AdjuntoDTO }) {
  const [fallo, setFallo] = useState(false);
  return (
    <figure className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-control bg-column">
      {fallo ? (
        <ImageIcon className="size-7 text-ink-3" aria-hidden="true" />
      ) : (
        <img
          src={foto.url}
          alt={`Foto ${ETIQUETA_TIPO_ADJUNTO[foto.tipo].toLowerCase()}`}
          loading="lazy"
          onError={() => setFallo(true)}
          className="size-full object-cover"
        />
      )}
      <figcaption className="absolute bottom-2 left-2 rounded-full bg-surface px-3 py-1 text-[12px] font-semibold text-ink">
        {ETIQUETA_TIPO_ADJUNTO[foto.tipo]}
      </figcaption>
    </figure>
  );
}

function EntradaDeSubida({
  entrada,
  onTipo,
  onSubir,
  onReducir,
  onQuitar,
}: {
  entrada: EntradaDeCola;
  onTipo: (tipo: TipoAdjunto) => void;
  onSubir: () => void;
  onReducir: () => void;
  onQuitar: () => void;
}) {
  const [vista, setVista] = useState<string | null>(null);
  useEffect(() => {
    // La vista previa es una URL local del archivo: se libera al sacar la foto de la cola.
    const url = URL.createObjectURL(entrada.archivo);
    setVista(url);
    return () => URL.revokeObjectURL(url);
  }, [entrada.archivo]);

  const { estado } = entrada;
  const porcentaje = Math.round(entrada.progreso * 100);
  const texto =
    estado === 'subida'
      ? `${formatearTamanio(entrada.archivo.size)} · Subida`
      : estado === 'subiendo'
        ? `${formatearTamanio(entrada.archivo.size)} · Subiendo ${porcentaje} %`
        : estado === 'error'
          ? `${formatearTamanio(entrada.archivo.size)} · ${entrada.error ?? 'No se pudo subir'}`
          : `${formatearTamanio(entrada.archivo.size)} · Lista para subir`;

  return (
    <li
      className={cn(
        'rounded-control border p-3.5',
        estado === 'error' ? 'border-line bg-surface-2' : 'border-line bg-surface',
      )}
    >
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-compacto bg-column">
          {vista && entrada.archivo.type.startsWith('image/') ? (
            <img src={vista} alt="" className="size-full object-cover" />
          ) : (
            <ImageIcon className="size-5 text-ink-3" aria-hidden="true" />
          )}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-semibold text-ink">{entrada.nombre}</p>
          <p className="text-[12.5px] text-ink-2">{texto}</p>
        </div>
        {estado === 'subida' && (
          <span
            className="grid size-8 shrink-0 place-items-center rounded-full bg-brand text-white"
            role="img"
            aria-label="Subida"
          >
            <Check className="size-4" aria-hidden="true" />
          </span>
        )}
        {estado === 'pendiente' && (
          <div className="flex shrink-0 gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onQuitar}>
              Quitar
            </Button>
            <Button type="button" size="sm" onClick={onSubir}>
              Subir
            </Button>
          </div>
        )}
        {estado === 'error' && (
          <div className="flex shrink-0 gap-2">
            <Button type="button" variant="ghost" size="sm" onClick={onQuitar}>
              Quitar
            </Button>
            {entrada.porTamanio && (
              <Button type="button" variant="outline" size="sm" onClick={onReducir}>
                Reducir y reintentar
              </Button>
            )}
            {entrada.reintentable && (
              <Button type="button" variant="outline" size="sm" onClick={onSubir}>
                Reintentar
              </Button>
            )}
          </div>
        )}
      </div>
      {estado === 'subiendo' && (
        <div
          role="progressbar"
          aria-label={`Subiendo ${entrada.nombre}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={porcentaje}
          className="mt-3 h-2 overflow-hidden rounded-full bg-segmentado"
        >
          <div
            className="h-full rounded-full bg-brand transition-[width]"
            style={{ width: `${porcentaje}%` }}
          />
        </div>
      )}
      <fieldset className="mt-3 flex flex-wrap gap-2" disabled={estado === 'subiendo' || estado === 'subida'}>
        <legend className="sr-only">Tipo de foto</legend>
        {TIPOS_ADJUNTO.map((tipo) => (
          <button
            key={tipo}
            type="button"
            aria-pressed={entrada.tipo === tipo}
            onClick={() => onTipo(tipo)}
            className={cn(
              'min-h-11 min-w-[72px] rounded-full border px-4 text-[14px] font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60',
              entrada.tipo === tipo
                ? 'border-ink bg-ink text-white'
                : 'border-line-input bg-surface text-ink hover:bg-surface-2',
            )}
          >
            {ETIQUETA_TIPO_ADJUNTO[tipo]}
          </button>
        ))}
      </fieldset>
    </li>
  );
}

function DetalleDelItem({ otId, item, editable }: { otId: number; item: OtItemDTO; editable: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {!editable && (
        <AvisoSistema>
          Esta orden ya no admite cambios: las fotos y observaciones quedan como registro.
        </AvisoSistema>
      )}
      <Observaciones otId={otId} item={item} editable={editable} />
      <Fotos otId={otId} item={item} editable={editable} />
    </div>
  );
}
