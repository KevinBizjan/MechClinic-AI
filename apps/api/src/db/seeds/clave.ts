import bcrypt from 'bcrypt';

// RNF3 (docs/01 §2): bcrypt con costo 12.
const COSTO_BCRYPT = 12;

export const hashClave = (clave: string): Promise<string> => bcrypt.hash(clave, COSTO_BCRYPT);
