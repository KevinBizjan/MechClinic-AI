import type { Tx } from '../../shared/types';
import { sembrarCatalogo } from './catalogo';
import { sembrarSubsistemas } from './subsistemas';
import { sembrarAgenda, sembrarConfiguracion } from './taller';

export { asegurarAdmin } from './admin';
export { sembrarDemo } from './demo';

/** Datos que necesita cualquier instalación (docs/03 §8). El orden respeta las FK. */
export async function sembrarBase(tx: Tx): Promise<void> {
  await sembrarConfiguracion(tx);
  await sembrarSubsistemas(tx);
  await sembrarAgenda(tx);
  await sembrarCatalogo(tx);
}
