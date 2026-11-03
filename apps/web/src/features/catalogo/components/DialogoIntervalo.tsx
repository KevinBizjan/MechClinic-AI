import { type IntervaloDTO, intervaloAltaSchema } from '@taller/shared';
import { useState } from 'react';
import { AvisoSistema } from '@/components/AvisoSistema';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { mensajeDeError } from '@/lib/formularios';
import { ErrorApi } from '@/lib/http';
import { cn } from '@/lib/utils';
import { useCrearIntervalo, useEditarIntervalo, useRepuestosActivos, useSubsistemas } from '../api';

interface DialogoIntervaloProps {
  abierto: boolean;
  /** `null`: alta. Con un intervalo: edición. */
  intervalo: IntervaloDTO | null;
  onCerrar: () => void;
  onGuardado: (intervalo: IntervaloDTO, esAlta: boolean) => void;
}

type Campo = 'nombre' | 'subsistemaId' | 'intervaloKm';
type Errores = Partial<Record<Campo, string>>;

// Mismo campo que `Input` (design-tokens §4): el `<select>` nativo se abre con el selector del teléfono.
const CLASE_SELECT =
  'h-12 w-full rounded-control border border-line-input bg-surface px-4 text-[15px] text-ink focus-visible:border-brand disabled:opacity-50';

/**
 * Alta y edición de un intervalo (app/intervalos-dialogo.png y intervalos-dialogo-error.png): sólo km, sólo meses
 * o ambos. Los errores van en tinta oscura, debajo del campo, nunca en rojo.
 */
export function DialogoIntervalo({ abierto, intervalo, onCerrar, onGuardado }: DialogoIntervaloProps) {
  return (
    <Dialog open={abierto} onOpenChange={(abrir) => !abrir && onCerrar()}>
      <DialogContent className="max-w-[580px] rounded-modal p-7 shadow-modal">
        {abierto && <Formulario intervalo={intervalo} onCerrar={onCerrar} onGuardado={onGuardado} />}
      </DialogContent>
    </Dialog>
  );
}

function Formulario({ intervalo, onCerrar, onGuardado }: Omit<DialogoIntervaloProps, 'abierto'>) {
  const subsistemas = useSubsistemas();
  const repuestos = useRepuestosActivos();
  const crear = useCrearIntervalo();
  const editar = useEditarIntervalo();
  const esAlta = intervalo === null;

  const [nombre, setNombre] = useState(intervalo?.nombre ?? '');
  const [subsistemaId, setSubsistemaId] = useState(intervalo ? String(intervalo.subsistema.id) : '');
  const [repuestoId, setRepuestoId] = useState(intervalo?.repuesto ? String(intervalo.repuesto.id) : '');
  const [km, setKm] = useState(intervalo?.intervaloKm?.toString() ?? '');
  const [meses, setMeses] = useState(intervalo?.intervaloMeses?.toString() ?? '');
  const [errores, setErrores] = useState<Errores>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);

  // El subsistema inicial de un alta es el primero de la lista: el select nunca queda sin valor.
  const idSubsistema = subsistemaId || String(subsistemas.data?.[0]?.id ?? '');

  const numeroODeVacio = (texto: string): number | null | 'invalido' => {
    if (texto.trim() === '') return null;
    return /^\d+$/.test(texto.trim()) ? Number(texto.trim()) : 'invalido';
  };

  const guardar = (evento: React.FormEvent) => {
    evento.preventDefault();
    setErrorGeneral(null);
    const intervaloKm = numeroODeVacio(km);
    const intervaloMeses = numeroODeVacio(meses);
    if (intervaloKm === 'invalido' || intervaloMeses === 'invalido') {
      setErrores({ intervaloKm: 'Ingresá sólo números enteros.' });
      return;
    }

    const datos = {
      nombre,
      subsistemaId: Number(idSubsistema),
      repuestoId: repuestoId ? Number(repuestoId) : null,
      intervaloKm,
      intervaloMeses,
    };
    const validado = intervaloAltaSchema.safeParse(datos);
    if (!validado.success) {
      const nuevos: Errores = {};
      for (const { path, message } of validado.error.issues) {
        const campo = path[0];
        if (campo === 'nombre' || campo === 'subsistemaId' || campo === 'intervaloKm')
          nuevos[campo] ??= message;
        else if (campo === 'intervaloMeses') nuevos.intervaloKm ??= message;
      }
      setErrores(nuevos);
      return;
    }
    setErrores({});

    const alFallar = (error: unknown) => {
      if (error instanceof ErrorApi && error.erroresDeCampo.length > 0) {
        const delServidor: Errores = {};
        for (const { campo, mensaje } of error.erroresDeCampo) {
          if (campo === 'nombre' || campo === 'subsistemaId' || campo === 'intervaloKm')
            delServidor[campo] ??= mensaje;
          else if (campo === 'intervaloMeses') delServidor.intervaloKm ??= mensaje;
        }
        setErrores(delServidor);
        return;
      }
      setErrorGeneral(mensajeDeError(error));
    };

    if (esAlta) {
      crear.mutate(validado.data, { onSuccess: (creado) => onGuardado(creado, true), onError: alFallar });
    } else {
      editar.mutate(
        { id: intervalo.id, cambios: validado.data },
        { onSuccess: (editado) => onGuardado(editado, false), onError: alFallar },
      );
    }
  };

  const pendiente = crear.isPending || editar.isPending;

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display text-xl">
          {esAlta ? 'Nuevo intervalo' : 'Editar intervalo'}
        </DialogTitle>
      </DialogHeader>
      <form onSubmit={guardar} noValidate className="flex flex-col gap-4">
        {errorGeneral && <AvisoSistema>{errorGeneral}</AvisoSistema>}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="intervalo-nombre">Nombre del servicio</Label>
          <Input
            id="intervalo-nombre"
            value={nombre}
            onChange={(evento) => setNombre(evento.target.value)}
            placeholder="Ej.: Correa de distribución"
            aria-invalid={errores.nombre ? true : undefined}
            aria-describedby={errores.nombre ? 'intervalo-nombre-error' : undefined}
            autoComplete="off"
          />
          {errores.nombre && (
            <p id="intervalo-nombre-error" className="text-[13px] font-semibold text-ink">
              {errores.nombre}
            </p>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="intervalo-subsistema">Subsistema</Label>
            <select
              id="intervalo-subsistema"
              value={idSubsistema}
              onChange={(evento) => setSubsistemaId(evento.target.value)}
              className={CLASE_SELECT}
              disabled={subsistemas.isPending}
            >
              {subsistemas.data?.map((subsistema) => (
                <option key={subsistema.id} value={subsistema.id}>
                  {subsistema.codigo}
                </option>
              ))}
            </select>
            {errores.subsistemaId && (
              <p className="text-[13px] font-semibold text-ink">{errores.subsistemaId}</p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="intervalo-repuesto">Repuesto vinculado (opcional)</Label>
            <select
              id="intervalo-repuesto"
              value={repuestoId}
              onChange={(evento) => setRepuestoId(evento.target.value)}
              className={CLASE_SELECT}
              disabled={repuestos.isPending}
            >
              <option value="">Sin vínculo</option>
              {/* Un repuesto desactivado después de vincularlo sigue apareciendo para no perder el vínculo al editar. */}
              {intervalo?.repuesto && !repuestos.data?.some((r) => r.id === intervalo.repuesto?.id) && (
                <option value={intervalo.repuesto.id}>{intervalo.repuesto.descripcion}</option>
              )}
              {repuestos.data?.map((repuesto) => (
                <option key={repuesto.id} value={repuesto.id}>
                  {repuesto.descripcion}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="intervalo-km">Cada cuántos km</Label>
            <Input
              id="intervalo-km"
              inputMode="numeric"
              value={km}
              onChange={(evento) => setKm(evento.target.value)}
              placeholder="Ej.: 60000"
              aria-invalid={errores.intervaloKm ? true : undefined}
              aria-describedby={errores.intervaloKm ? 'intervalo-medida-error' : undefined}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="intervalo-meses">Cada cuántos meses</Label>
            <Input
              id="intervalo-meses"
              inputMode="numeric"
              value={meses}
              onChange={(evento) => setMeses(evento.target.value)}
              placeholder="Ej.: 48"
              aria-invalid={errores.intervaloKm ? true : undefined}
              aria-describedby={errores.intervaloKm ? 'intervalo-medida-error' : undefined}
            />
          </div>
          {errores.intervaloKm && (
            <p id="intervalo-medida-error" className={cn('text-[13px] font-semibold text-ink sm:col-span-2')}>
              {errores.intervaloKm}
            </p>
          )}
        </div>

        <DialogFooter className="mt-1 gap-2.5">
          <Button type="button" variant="outline" onClick={onCerrar}>
            Cancelar
          </Button>
          <Button type="submit" disabled={pendiente}>
            Guardar intervalo
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}
