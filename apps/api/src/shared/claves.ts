import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';

// RNF3 (docs/01 §2): bcrypt con costo 12.
const COSTO_BCRYPT = 12;

export const hashClave = (clave: string): Promise<string> => bcrypt.hash(clave, COSTO_BCRYPT);

// Hash de una clave descartable, calculado una sola vez y recién cuando hace falta.
let hashFicticio: Promise<string> | undefined;

/**
 * Compara la clave con el hash. Sin hash (email inexistente) igual corre bcrypt contra uno ficticio, para que
 * el tiempo de respuesta del login no revele qué emails tienen cuenta.
 */
export async function verificarClave(clave: string, hash: string | null): Promise<boolean> {
  if (hash === null) {
    hashFicticio ??= hashClave(randomBytes(16).toString('hex'));
    await bcrypt.compare(clave, await hashFicticio);
    return false;
  }
  return bcrypt.compare(clave, hash);
}
