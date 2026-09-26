import { sql } from 'drizzle-orm';
import { index, pgTable, text } from 'drizzle-orm/pg-core';
import { creadoEn, fkBigint, idBigint, instante, RESTRICT } from './columnas';
import { usuarios } from './usuarios';

export const notificaciones = pgTable(
  'notificaciones',
  {
    id: idBigint(),
    usuarioId: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    // Tipo del evento de dominio ('presupuesto.emitido').
    tipo: text().notNull(),
    titulo: text().notNull(),
    cuerpo: text().notNull(),
    // Ruta interna de la SPA ('/cliente/presupuestos/45').
    ruta: text(),
    leidaEn: instante(),
    creadoEn: creadoEn(),
  },
  (t) => [
    index('ix_notificaciones_no_leidas')
      .on(t.usuarioId, t.creadoEn.desc().nullsFirst())
      .where(sql`${t.leidaEn} IS NULL`),
  ],
);
