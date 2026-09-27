import { cambiarPasswordSchema, registroSchema } from '@taller/shared';
import { z } from 'zod';

// Schemas sólo de formulario: suman la repetición de la contraseña, que no viaja a la API.

export const registroFormSchema = registroSchema
  .safeExtend({ repetirPassword: z.string() })
  .refine((datos) => datos.repetirPassword !== '' && datos.repetirPassword === datos.password, {
    path: ['repetirPassword'],
    message: 'No coincide con la contraseña.',
  });
export type RegistroForm = z.input<typeof registroFormSchema>;

export const cambiarPasswordFormSchema = cambiarPasswordSchema
  .safeExtend({ repetirPassword: z.string() })
  .refine((datos) => datos.repetirPassword !== '' && datos.repetirPassword === datos.passwordNueva, {
    path: ['repetirPassword'],
    message: 'No coincide con la contraseña nueva.',
  });
export type CambiarPasswordForm = z.input<typeof cambiarPasswordFormSchema>;
