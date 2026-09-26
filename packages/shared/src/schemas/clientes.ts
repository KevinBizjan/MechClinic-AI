import { z } from 'zod';

// Base que necesita el registro web (M2-P2). M3-P1 completa CUIT, pasaporte y los DTOs del módulo
// (docs/requisitos/01-vehicular-clientes.md).

/** DNI: se quitan puntos y espacios; 7 u 8 dígitos. */
export const dniSchema = z
  .string()
  .transform((valor) => valor.replace(/[.\s]/g, ''))
  .pipe(z.string().regex(/^\d{7,8}$/, 'El DNI tiene 7 u 8 dígitos.'));

/** Teléfono: se quitan espacios, guiones y paréntesis; admite un + inicial y de 8 a 15 dígitos. */
export const telefonoSchema = z
  .string()
  .transform((valor) => valor.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Ingresá un teléfono válido, con código de área.'));

/** Nombre o apellido de una persona: sin espacios alrededor y no vacío. */
export const nombrePersonaSchema = (campo: string) =>
  z.string().trim().min(1, `Ingresá ${campo}.`).max(100, 'No puede superar los 100 caracteres.');
