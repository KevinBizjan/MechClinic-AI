import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { ErrorApi } from './http';

/**
 * Lleva los errores por campo de un 400 de la API a los campos del formulario. Devuelve `true` si asignó
 * alguno; si no, el llamador muestra el error como aviso general.
 */
export function aplicarErroresDeCampo<T extends FieldValues>(
  form: UseFormReturn<T>,
  error: unknown,
): boolean {
  if (!(error instanceof ErrorApi)) return false;
  const campos = new Set(Object.keys(form.getValues()));
  let aplicados = 0;
  for (const { campo, mensaje } of error.erroresDeCampo) {
    if (!campos.has(campo)) continue;
    form.setError(campo as Path<T>, { type: 'server', message: mensaje }, { shouldFocus: aplicados === 0 });
    aplicados++;
  }
  return aplicados > 0;
}

/** Mensaje para un aviso general: el de la API, o uno genérico si el error no vino de ella. */
export const mensajeDeError = (error: unknown): string =>
  error instanceof ErrorApi ? error.message : 'Ocurrió un error inesperado. Reintentá en unos segundos.';
