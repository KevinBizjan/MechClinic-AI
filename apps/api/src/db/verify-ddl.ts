import { getEnv } from '../config/env';
import { ejecutarCli } from './cli';
import { ULTIMA_SECCION } from './ddl-referencia';
import { exigirBaseLocal } from './guardias';
import { compararConDdl } from './verificador-ddl';

// Uso: `pnpm --filter api db:verify-ddl [--hasta=N]` (N = última sección del DDL de docs/03 a comparar).
async function verificarDdl(): Promise<void> {
  exigirBaseLocal('db:verify-ddl');
  const argumento = process.argv.find((a) => a.startsWith('--hasta='));
  const hasta = argumento ? Number(argumento.slice('--hasta='.length)) : ULTIMA_SECCION;
  if (!Number.isInteger(hasta) || hasta < 0 || hasta > ULTIMA_SECCION) {
    throw new Error(`--hasta debe ser un entero entre 0 y ${ULTIMA_SECCION}.`);
  }

  const { objetos, diferencias } = await compararConDdl(getEnv().DATABASE_URL, hasta);
  if (diferencias.length) throw new Error(`El schema no cumple docs/03:\n${diferencias.join('\n')}`);
  console.log(`Sin diferencias: ${objetos} objetos comparados (secciones 0 a ${hasta}).`);
}

await ejecutarCli(verificarDdl);
