import { z } from 'zod';
import { rolUsuarioSchema } from '../enums';
import { nombrePersonaSchema, telefonoSchema } from './clientes';
import { emailSchema, paginacionQuerySchema, paginado } from './comun';

// Contrato del módulo usuarios: gestión de empleados por el ADMIN (docs/02 §10.2, M2-P6).

/** Los empleados son ADMIN o MECANICO; los clientes se gestionan en clientes-vehiculos. */
export const rolEmpleadoSchema = rolUsuarioSchema.exclude(['CLIENTE']);
export type RolEmpleado = z.infer<typeof rolEmpleadoSchema>;

/** Alta de empleado (app/usuarios-nuevo.png). La contraseña la genera el sistema (decisión #11). */
export const empleadoAltaSchema = z.object({
  nombre: nombrePersonaSchema('el nombre'),
  apellido: nombrePersonaSchema('el apellido'),
  email: emailSchema,
  rol: rolEmpleadoSchema,
  telefono: telefonoSchema.nullable().optional(),
});
export type EmpleadoAltaInput = z.input<typeof empleadoAltaSchema>;
export type EmpleadoAlta = z.output<typeof empleadoAltaSchema>;

export const empleadoEdicionSchema = empleadoAltaSchema.partial();
export type EmpleadoEdicionInput = z.input<typeof empleadoEdicionSchema>;
export type EmpleadoEdicion = z.output<typeof empleadoEdicionSchema>;

export const listarEmpleadosQuerySchema = paginacionQuerySchema.extend({
  /** Busca en nombre, apellido o email. */
  q: z.string().trim().max(100).optional(),
  rol: rolEmpleadoSchema.optional(),
});
export type ListarEmpleadosQuery = z.output<typeof listarEmpleadosQuerySchema>;

export const empleadoSchema = z.object({
  /** Id del usuario: es el que usan las rutas /usuarios/:id. */
  id: z.number().int(),
  empleadoId: z.number().int(),
  email: z.string(),
  rol: rolEmpleadoSchema,
  nombre: z.string(),
  apellido: z.string(),
  telefono: z.string().nullable(),
  activo: z.boolean(),
  ultimoLoginEn: z.iso.datetime({ offset: true }).nullable(),
  creadoEn: z.iso.datetime({ offset: true }),
});
export type EmpleadoDTO = z.infer<typeof empleadoSchema>;

export const paginaEmpleadosSchema = paginado(empleadoSchema);
export type PaginaEmpleadosDTO = z.infer<typeof paginaEmpleadosSchema>;

/** La contraseña temporal viaja una sola vez: en la respuesta del alta o del restablecimiento (decisión #11). */
export const passwordTemporalSchema = z.object({ passwordTemporal: z.string() });

export const empleadoCreadoSchema = passwordTemporalSchema.extend({ empleado: empleadoSchema });
export type EmpleadoCreadoDTO = z.infer<typeof empleadoCreadoSchema>;
