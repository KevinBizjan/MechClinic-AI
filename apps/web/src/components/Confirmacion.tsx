import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

interface ConfirmacionProps {
  abierta: boolean;
  onAbiertaChange: (abierta: boolean) => void;
  titulo: string;
  descripcion: string;
  accion: string;
  /** `destructive`: botón en tinta oscura (app/usuarios-desactivar.png); nunca en rojo. */
  variante?: 'default' | 'destructive';
  pendiente?: boolean;
  onConfirmar: () => void;
}

/** Confirmación de una acción (design-tokens §8: las confirmaciones usan alertdialog). */
export function Confirmacion({
  abierta,
  onAbiertaChange,
  titulo,
  descripcion,
  accion,
  variante = 'default',
  pendiente = false,
  onConfirmar,
}: ConfirmacionProps) {
  return (
    <AlertDialog open={abierta} onOpenChange={onAbiertaChange}>
      <AlertDialogContent className="max-w-[460px] rounded-modal p-7 shadow-modal data-[size=default]:sm:max-w-[460px]">
        <AlertDialogHeader>
          <AlertDialogTitle className="font-display text-xl text-ink">{titulo}</AlertDialogTitle>
          <AlertDialogDescription className="text-[14px] leading-relaxed text-ink-2">
            {descripcion}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="mt-2 gap-2.5">
          <AlertDialogCancel disabled={pendiente}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            variant={variante}
            disabled={pendiente}
            // Queda abierta mientras corre la acción: la cierra quien la usa cuando termina.
            onClick={(evento) => {
              evento.preventDefault();
              onConfirmar();
            }}
          >
            {accion}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
