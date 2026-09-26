import { boolean, pgTable, text, unique } from 'drizzle-orm/pg-core';
import { actualizadoEn, creadoEn, fkBigint, idBigint, instante, RESTRICT } from './columnas';
import { citext } from './custom-types';
import { rolUsuario } from './enums';

export const usuarios = pgTable(
  'usuarios',
  {
    id: idBigint(),
    email: citext().notNull(),
    passwordHash: text().notNull(),
    rol: rolUsuario().notNull(),
    activo: boolean().notNull().default(true),
    ultimoLoginEn: instante(),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [unique('usuarios_email_key').on(t.email)],
);

export const empleados = pgTable(
  'empleados',
  {
    id: idBigint(),
    usuarioId: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    nombre: text().notNull(),
    apellido: text().notNull(),
    telefono: text(),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [unique('empleados_usuario_id_key').on(t.usuarioId)],
);
