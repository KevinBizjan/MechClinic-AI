import type { db } from '../db/client';

// Derivados de `db` para que sigan su tipo cuando se le pase el schema (docs/02 §7.4).
export type Db = typeof db;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

/** Lo que reciben los repositorios: la conexión normal o la transacción en curso que abrió el servicio. */
export type DbExecutor = Db | Tx;
