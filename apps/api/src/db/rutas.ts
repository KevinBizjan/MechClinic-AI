import { fileURLToPath } from 'node:url';

export const MIGRATIONS_FOLDER = fileURLToPath(new URL('./migrations', import.meta.url));
export const DOC_MODELO = fileURLToPath(new URL('../../../../docs/03-modelo-datos.md', import.meta.url));
