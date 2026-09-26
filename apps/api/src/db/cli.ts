import { getEnv } from '../config/env';
import { closeDb } from './client';
import { describirErrorDb } from './describir-error';

/** Envoltorio de los scripts de `package.json` (migrate, reset, seed): error legible, exit code y cierre del pool. */
export async function ejecutarCli(tarea: () => Promise<void>): Promise<void> {
  try {
    await tarea();
  } catch (error) {
    console.error(describirErrorDb(error, getEnv().DATABASE_URL));
    process.exitCode = 1;
  } finally {
    await closeDb();
  }
}
