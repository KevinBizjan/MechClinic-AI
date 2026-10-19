import { z } from 'zod';

// Normalización en el schema (CLAUDE.md §3): la API, la web y el asistente normalizan igual.

/** Email: sin espacios alrededor y en minúsculas (la columna es citext, pero el DTO sale normalizado). */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Ingresá un email válido.'));

/** `:id` numérico de una ruta. */
export const idParamsSchema = z.object({ id: z.coerce.number().int().positive() });

/** `?page=1&pageSize=20` (docs/02 §10.1). */
export const paginacionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type PaginacionQuery = z.output<typeof paginacionQuerySchema>;

/** Respuesta paginada: `{ data, meta: { page, pageSize, total } }` (docs/02 §10.1). */
export const paginado = <T extends z.ZodType>(item: T) =>
  z.object({
    data: z.array(item),
    meta: z.object({ page: z.number().int(), pageSize: z.number().int(), total: z.number().int() }),
  });

/** Dinero (docs/02 §7.6): string decimal con hasta 2 decimales, el `numeric(14,2)` de la BD; nunca un `number`. */
export const montoSchema = z
  .string()
  .trim()
  .regex(/^\d{1,12}(\.\d{1,2})?$/, 'Ingresá un monto válido, con hasta 2 decimales.');

/**
 * Un campo opcional que viene de un formulario web deja `''`, no `undefined`: un `CampoTexto` sin tocar manda
 * cadena vacía (`value={field.value ?? ''}`). `.optional()` sólo trata `undefined` como ausente, así que sin
 * esto un campo "opcional" vacío fallaría la validación del schema que envuelve.
 */
export const siVacioAusente = <T extends z.ZodType>(schema: T) =>
  z.preprocess((valor) => (typeof valor === 'string' && valor.trim() === '' ? undefined : valor), schema);
