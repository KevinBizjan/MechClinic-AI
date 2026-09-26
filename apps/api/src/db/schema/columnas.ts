import { bigint, smallint, timestamp } from 'drizzle-orm/pg-core';

export const idBigint = () => bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity();
export const idSmall = () => smallint().primaryKey().generatedAlwaysAsIdentity();

export const instante = () => timestamp({ withTimezone: true });
export const creadoEn = () => instante().notNull().defaultNow();
// El valor lo mantiene el trigger set_actualizado_en (docs/03 §1), no la aplicación.
export const actualizadoEn = () => instante().notNull().defaultNow();

export const fkBigint = () => bigint({ mode: 'number' });

// docs/03 §1: toda FK es RESTRICT salvo las composiciones puras (CASCADE explícito).
export const RESTRICT = { onDelete: 'restrict' } as const;
