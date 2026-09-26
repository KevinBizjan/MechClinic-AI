import type { db } from '../db/client';

// Se derivan de la instancia real para que sigan a `db` cuando el schema se le pase a `drizzle()` (docs/02 §7.4).
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Lo que reciben los repositorios: la conexión normal o la transacción en curso que abrió el servicio. */
export type DbExecutor = Db | Tx;
