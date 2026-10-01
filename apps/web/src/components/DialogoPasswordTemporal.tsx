import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface PasswordTemporal {
  nombre: string;
  password: string;
  /** Quién la cambia y desde dónde; difiere entre un empleado y un cliente recién habilitado. */
  detalle?: string;
}

interface DialogoPasswordTemporalProps {
  temporal: PasswordTemporal | null;
  onCerrar: () => void;
}

/**
 * Contraseña temporal de un alta, un restablecimiento o "Habilitar acceso web" (decisiones #3 y #11, sin
 * imagen: docs/wireframes "Sin dibujar"). Se muestra una sola vez: al cerrar, quien la usa la descarta y no
 * hay forma de volver a pedirla. Compartido entre usuarios (M2-P6) y clientes (M3-P2/P4).
 */
export function DialogoPasswordTemporal({ temporal, onCerrar }: DialogoPasswordTemporalProps) {
  const [copiada, setCopiada] = useState(false);

  const copiar = async () => {
    if (!temporal) return;
    try {
      await navigator.clipboard.writeText(temporal.password);
      setCopiada(true);
      setTimeout(() => setCopiada(false), 2000);
    } catch {
      toast.error('No se pudo copiar. Seleccioná la contraseña y copiala a mano.');
    }
  };

  return (
    <Dialog
      open={temporal !== null}
      onOpenChange={(abierto) => {
        if (!abierto) {
          setCopiada(false);
          onCerrar();
        }
      }}
    >
      <DialogContent className="max-w-[520px] rounded-modal p-7 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            Contraseña temporal de {temporal?.nombre}
          </DialogTitle>
          <DialogDescription className="text-ink-2">
            Se muestra una sola vez: al cerrar este diálogo no se puede volver a ver. Entregásela en persona.
          </DialogDescription>
        </DialogHeader>
        <div className="flex items-center gap-3 rounded-control border border-line bg-surface-2 p-3 pl-4">
          <output
            aria-label="Contraseña temporal"
            className="flex-1 font-mono text-[20px] font-semibold tracking-[.08em] text-ink select-all"
          >
            {temporal?.password}
          </output>
          <Button variant="outline" size="sm" onClick={copiar}>
            {copiada ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copiada ? 'Copiada' : 'Copiar'}
          </Button>
        </div>
        <p className="text-[13px] text-ink-2">
          {temporal?.detalle ?? 'El empleado puede cambiarla desde su menú de usuario.'}
        </p>
        <DialogFooter>
          <Button onClick={onCerrar}>Listo</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
