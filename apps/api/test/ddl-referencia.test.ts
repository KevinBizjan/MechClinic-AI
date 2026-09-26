import { describe, expect, it } from 'vitest';
import { compararConDdl } from '../src/db/verificador-ddl';
import { urlBaseDeTests } from './entorno';

// Mantiene sincronizados docs/03 y el schema (CLAUDE.md §4): un cambio en uno sin el otro rompe el CI.
describe('schema migrado vs DDL de docs/03', () => {
  it('coincide en todos los objetos y toda FK tiene índice', async () => {
    const { objetos, diferencias } = await compararConDdl(urlBaseDeTests());

    expect(diferencias).toEqual([]);
    expect(objetos).toBeGreaterThan(400);
  }, 60_000);
});
