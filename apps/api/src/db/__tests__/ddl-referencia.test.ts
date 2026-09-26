import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dividirSecciones, extraerBloquesSql, sqlReferencia, ULTIMA_SECCION } from '../ddl-referencia';

const DOC = readFileSync(new URL('../../../../../docs/03-modelo-datos.md', import.meta.url), 'utf8');

const MINI = [
  '```sql',
  '-- ====',
  '-- 0. Uno',
  '-- ====',
  'SELECT 1;',
  '-- ====',
  '-- 1. Dos',
  '-- ====',
  'SELECT 2;',
  '```',
];

describe('dividirSecciones', () => {
  it('parte por los banners numerados y descarta el texto previo', () => {
    const [bloque] = extraerBloquesSql(MINI.join('\r\n'));
    expect(dividirSecciones(`-- convención\n${bloque}`)).toEqual([
      { numero: 0, sql: 'SELECT 1;\n' },
      { numero: 1, sql: 'SELECT 2;' },
    ]);
  });
});

// Canario: si alguien cambia el formato de docs/03, db:verify-ddl dejaría de comparar el schema completo.
describe('docs/03-modelo-datos.md', () => {
  it('tiene las secciones 0 a 10 del DDL y el bloque de vistas', () => {
    const bloques = extraerBloquesSql(DOC);
    const ddl = bloques.find((bloque) => bloque.includes('CREATE EXTENSION')) ?? '';
    expect(dividirSecciones(ddl).map(({ numero }) => numero)).toEqual([...Array(ULTIMA_SECCION + 1).keys()]);
    expect(bloques.some((bloque) => bloque.includes('CREATE VIEW v_historial_clinico'))).toBe(true);
  });

  it('limita el SQL de referencia con `hasta` y suma las vistas solo con el schema completo', () => {
    const hasta5 = sqlReferencia(DOC, 5);
    expect(hasta5).toHaveLength(6);
    expect(hasta5.join('\n')).toContain('CREATE TABLE bloqueos_agenda');
    expect(hasta5.join('\n')).not.toContain('CREATE TABLE conversaciones_ia');
    expect(sqlReferencia(DOC).join('\n')).toContain('CREATE VIEW v_presupuesto_totales');
    expect(hasta5.join('\n')).not.toContain('CREATE VIEW');
  });
});
