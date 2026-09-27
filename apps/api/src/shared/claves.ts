import { randomBytes, randomInt } from 'node:crypto';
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

// Se dicta o se copia en mostrador: sin caracteres que se confunden (0/O/o, 1/l/I).
const ALFABETO_TEMPORAL = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const LARGO_TEMPORAL = 12;

/**
 * Contraseña temporal de un alta o restablecimiento (decisiones #3 y #11 de docs/plan/README.md §5): se
 * devuelve una sola vez al ADMIN y sólo se guarda su hash. La usan usuarios (M2-P6) y clientes (M3-P2).
 */
export function generarPasswordTemporal(): string {
  return Array.from(
    { length: LARGO_TEMPORAL },
    () => ALFABETO_TEMPORAL[randomInt(ALFABETO_TEMPORAL.length)],
  ).join('');
}
