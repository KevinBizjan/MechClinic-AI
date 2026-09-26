import { sql } from 'drizzle-orm';
import { db } from '../src/db/client';

export const SQLSTATE = {
  UNIQUE: '23505',
  CHECK: '23514',
  EXCLUSION: '23P01',
  GENERATED_ALWAYS: '428C9',
} as const;

let tablas: string[] | undefined;

/** Vacía todas las tablas de `public` y reinicia las identities. Corre antes de cada test. */
export async function limpiarTablas(): Promise<void> {
  tablas ??= (
    await db.execute<{ tablename: string }>(sql`select tablename from pg_tables where schemaname = 'public'`)
  ).rows.map(({ tablename }) => tablename);
  await db.execute(
    sql.raw(`TRUNCATE ${tablas.map((tabla) => `"${tabla}"`).join(', ')} RESTART IDENTITY CASCADE`),
  );
}

export interface ErrorSql {
  code?: string;
  constraint?: string;
}

/** SQLSTATE y constraint de un error de Postgres. Drizzle envuelve el error de `pg` en `cause`. */
export function detalleSql(error: unknown): ErrorSql {
  const origen = (error as { cause?: ErrorSql }).cause ?? (error as ErrorSql);
  return { code: origen.code, constraint: origen.constraint };
}

/** Espera que la operación falle y devuelve el SQLSTATE y la constraint; si termina bien, el test falla. */
export async function errorSql(operacion: PromiseLike<unknown>): Promise<ErrorSql> {
  try {
    await operacion;
  } catch (error) {
    return detalleSql(error);
  }
  throw new Error('La operación debía fallar y terminó bien.');
}
