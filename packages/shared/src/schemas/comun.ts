import { z } from 'zod';

// Normalización en el schema (CLAUDE.md §3): la API, la web y el asistente normalizan igual.

/** Email: sin espacios alrededor y en minúsculas (la columna es citext, pero el DTO sale normalizado). */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Ingresá un email válido.'));
