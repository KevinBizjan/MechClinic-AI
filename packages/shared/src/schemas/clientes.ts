import { z } from 'zod';
import { type TipoDocumento, tipoDocumentoSchema } from '../enums';
import { emailSchema, paginacionQuerySchema, paginado, siVacioAusente } from './comun';

// Base que necesita el registro web (M2-P2). M3-P1 completa CUIT, pasaporte y los DTOs del módulo
// (docs/requisitos/01-vehicular-clientes.md).

/** DNI: se quitan puntos y espacios; 7 u 8 dígitos. */
export const dniSchema = z
  .string()
  .transform((valor) => valor.replace(/[.\s]/g, ''))
  .pipe(z.string().regex(/^\d{7,8}$/, 'Ingresá 7 u 8 números, sin puntos.'));

/** Teléfono: se quitan espacios, guiones y paréntesis; admite un + inicial y de 8 a 15 dígitos. */
export const telefonoSchema = z
  .string()
  .transform((valor) => valor.replace(/[\s()-]/g, ''))
  .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Ingresá un teléfono válido.'));

/** Nombre o apellido de una persona: sin espacios alrededor y no vacío. */
export const nombrePersonaSchema = (campo: string) =>
  z.string().trim().min(1, `Ingresá ${campo}.`).max(100, 'No puede superar los 100 caracteres.');

// Multiplicadores del dígito verificador de un CUIT/CUIL (módulo 11, posiciones de izquierda a derecha).
const MULTIPLICADORES_CUIT = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

function cuitValido(cuit: string): boolean {
  const digitos = cuit.split('').map(Number);
  const suma = digitos
    .slice(0, 10)
    .reduce((acumulado, digito, i) => acumulado + digito * (MULTIPLICADORES_CUIT[i] ?? 0), 0);
  const resto = suma % 11;
  const verificador = resto === 0 ? 0 : 11 - resto;
  return verificador < 10 && verificador === digitos[10];
}

/** CUIT/CUIL: se quitan puntos, guiones y espacios; 11 dígitos con dígito verificador válido. */
export const cuitSchema = z
  .string()
  .transform((valor) => valor.replace(/[.\-\s]/g, ''))
  .pipe(
    z
      .string()
      .regex(/^\d{11}$/, 'Ingresá un CUIT de 11 números.')
      .refine(cuitValido, 'Ese CUIT no es válido.'),
  );

/** Pasaporte: alfanumérico, se pasa a mayúsculas y se quitan espacios; 6 a 13 caracteres (docs/03 §2). */
export const pasaporteSchema = z
  .string()
  .transform((valor) => valor.replace(/\s/g, '').toUpperCase())
  .pipe(z.string().regex(/^[0-9A-Z]{6,13}$/, 'Ingresá un número de pasaporte válido.'));

/** Un documento según su tipo, para reusar donde haga falta el par completo (p. ej. el formulario web). */
export const documentoSchema = z.discriminatedUnion('tipoDocumento', [
  z.object({ tipoDocumento: z.literal('DNI'), nroDocumento: dniSchema }),
  z.object({ tipoDocumento: z.literal('CUIT'), nroDocumento: cuitSchema }),
  z.object({ tipoDocumento: z.literal('PASAPORTE'), nroDocumento: pasaporteSchema }),
]);
export type Documento = z.output<typeof documentoSchema>;

const NORMALIZADORES_DOCUMENTO: Record<TipoDocumento, z.ZodType<string, string>> = {
  DNI: dniSchema,
  CUIT: cuitSchema,
  PASAPORTE: pasaporteSchema,
};

/** Valida `nroDocumento` con el schema del `tipoDocumento` recibido y deja el valor ya normalizado. */
function validarDocumento(tipoDocumento: TipoDocumento, nroDocumento: string, ctx: z.RefinementCtx): string {
  const resultado = NORMALIZADORES_DOCUMENTO[tipoDocumento].safeParse(nroDocumento);
  if (resultado.success) return resultado.data;
  for (const issue of resultado.error.issues) ctx.addIssue({ ...issue, path: ['nroDocumento'] });
  return z.NEVER;
}

const datosClienteSchema = z.object({
  nombre: nombrePersonaSchema('el nombre o la razón social'),
  // NULL para persona jurídica (docs/03 §2).
  apellido: siVacioAusente(nombrePersonaSchema('el apellido').nullable().optional()),
  tipoDocumento: tipoDocumentoSchema,
  nroDocumento: z.string(),
  telefono: telefonoSchema,
  email: siVacioAusente(emailSchema.nullable().optional()),
});

/** Alta en mostrador (V-4, V-7). El registro web (`registroSchema` en `auth.ts`) es sólo con DNI. */
export const clienteAltaSchema = datosClienteSchema.transform((datos, ctx) => ({
  ...datos,
  nroDocumento: validarDocumento(datos.tipoDocumento, datos.nroDocumento, ctx),
}));
export type ClienteAltaInput = z.input<typeof clienteAltaSchema>;
export type ClienteAlta = z.output<typeof clienteAltaSchema>;

/**
 * Edición: cambios parciales. Si se manda el documento, van los dos campos juntos (si faltara uno, quedaría
 * un tipo o un número sin el otro, lo que rompe `uq_clientes_documento`); si no se manda ninguno, no cambia.
 */
export const clienteEdicionSchema = datosClienteSchema.partial().transform((datos, ctx) => {
  if (datos.tipoDocumento === undefined && datos.nroDocumento === undefined) return datos;
  if (datos.tipoDocumento === undefined || datos.nroDocumento === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: ['nroDocumento'],
      message: 'Para cambiar el documento, enviá el tipo y el número juntos.',
    });
    return z.NEVER;
  }
  return { ...datos, nroDocumento: validarDocumento(datos.tipoDocumento, datos.nroDocumento, ctx) };
});
export type ClienteEdicionInput = z.input<typeof clienteEdicionSchema>;
export type ClienteEdicion = z.output<typeof clienteEdicionSchema>;

export const listarClientesQuerySchema = paginacionQuerySchema.extend({
  // Un solo buscador (app/clientes.png): busca en documento, nombre, apellido o email (V-4: alcanza para
  // encontrar un documento existente antes de dar de alta uno nuevo).
  q: z.string().trim().max(100).optional(),
});
export type ListarClientesQuery = z.output<typeof listarClientesQuerySchema>;

export const clienteSchema = z.object({
  id: z.number().int(),
  usuarioId: z.number().int().nullable(),
  nombre: z.string(),
  apellido: z.string().nullable(),
  tipoDocumento: tipoDocumentoSchema,
  nroDocumento: z.string(),
  telefono: z.string(),
  email: z.string().nullable(),
  creadoEn: z.iso.datetime({ offset: true }),
  actualizadoEn: z.iso.datetime({ offset: true }),
});
export type ClienteDTO = z.infer<typeof clienteSchema>;

export const paginaClientesSchema = paginado(clienteSchema);
export type PaginaClientesDTO = z.infer<typeof paginaClientesSchema>;

/** `POST /clientes/:id/acceso-web` (sólo ADMIN): crea la cuenta CLIENTE con una temporal (decisión #3). */
export const accesoWebSchema = z.object({ email: emailSchema });
export type AccesoWebInput = z.input<typeof accesoWebSchema>;

// La temporal se devuelve una sola vez, igual que empleadoCreadoSchema en usuarios.ts.
export const clienteAccesoWebCreadoSchema = z.object({
  cliente: clienteSchema,
  passwordTemporal: z.string(),
});
export type ClienteAccesoWebCreadoDTO = z.infer<typeof clienteAccesoWebCreadoSchema>;
