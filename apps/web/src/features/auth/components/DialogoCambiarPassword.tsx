import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { FormularioCambiarPassword } from './FormularioCambiarPassword';

interface DialogoCambiarPasswordProps {
  abierto: boolean;
  onAbiertoChange: (abierto: boolean) => void;
}

/** Cambio de contraseña desde el menú de usuario (design-tokens §9: el formulario de movil/m-cuenta.png). */
export function DialogoCambiarPassword({ abierto, onAbiertoChange }: DialogoCambiarPasswordProps) {
  return (
    <Dialog open={abierto} onOpenChange={onAbiertoChange}>
      <DialogContent className="max-w-[520px] rounded-modal p-7 shadow-modal">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">Cambiar contraseña</DialogTitle>
          <DialogDescription className="text-ink-2">
            Al guardarla se cierran tus sesiones abiertas en otros dispositivos.
          </DialogDescription>
        </DialogHeader>
        {abierto && <FormularioCambiarPassword onGuardado={() => onAbiertoChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
