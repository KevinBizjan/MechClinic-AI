import { z } from 'zod';
import { rolUsuarioSchema } from '../enums';
import { dniSchema, nombrePersonaSchema, telefonoSchema } from './clientes';
import { emailSchema } from './comun';

// Contrato del módulo auth (docs/02 §8 y §10.2).

const LARGO_MINIMO_PASSWORD = 8;
// bcrypt ignora en silencio lo que pase de 72 bytes: dos contraseñas con ese prefijo serían iguales.
const BYTES_MAXIMOS_PASSWORD = 72;

export const passwordNuevaSchema = z
  .string()
  .min(LARGO_MINIMO_PASSWORD, `Usá ${LARGO_MINIMO_PASSWORD} caracteres o más.`)
  .refine(
    (valor) => new TextEncoder().encode(valor).length <= BYTES_MAXIMOS_PASSWORD,
    'La contraseña es demasiado larga.',
  );

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Ingresá tu contraseña.'),
});
export type LoginInput = z.input<typeof loginSchema>;

/** Registro web de un cliente: sólo con DNI (acceso/registro.png). */
export const registroSchema = z.object({
  nombre: nombrePersonaSchema('tu nombre'),
  apellido: nombrePersonaSchema('tu apellido'),
  nroDocumento: dniSchema,
  telefono: telefonoSchema,
  email: emailSchema,
  password: passwordNuevaSchema,
});
export type RegistroInput = z.input<typeof registroSchema>;
export type Registro = z.output<typeof registroSchema>;

// El checklist de movil/m-cuenta-validacion.png pide que la nueva sea distinta de la actual.
export const cambiarPasswordSchema = z
  .object({
    passwordActual: z.string().min(1, 'Ingresá tu contraseña actual.'),
    passwordNueva: passwordNuevaSchema,
  })
  .refine((datos) => datos.passwordNueva !== datos.passwordActual, {
    path: ['passwordNueva'],
    message: 'Tiene que ser distinta de la actual.',
  });
export type CambiarPasswordInput = z.input<typeof cambiarPasswordSchema>;

export const usuarioSesionSchema = z.object({
  id: z.number().int(),
  email: z.string(),
  rol: rolUsuarioSchema,
  nombre: z.string(),
  apellido: z.string().nullable(),
  clienteId: z.number().int().nullable(),
  empleadoId: z.number().int().nullable(),
});
export type UsuarioSesionDTO = z.infer<typeof usuarioSesionSchema>;

/** Respuesta de login, registro y refresh. El refresh token nunca viaja en el JSON: va en la cookie. */
export const sesionSchema = z.object({
  accessToken: z.string(),
  usuario: usuarioSesionSchema,
});
export type SesionDTO = z.infer<typeof sesionSchema>;
