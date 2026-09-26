export interface Seccion {
  numero: number;
  sql: string;
}

const BANNER = /^-- =+\n-- (\d+)\. .*\n-- =+\n/gm;

export const ULTIMA_SECCION = 10;

/** Los bloques ```sql de docs/03, en orden de aparición. */
export function extraerBloquesSql(markdown: string): string[] {
  const texto = markdown.replaceAll('\r\n', '\n');
  return [...texto.matchAll(/```sql\n([\s\S]*?)\n```/g)].map(([, bloque]) => bloque ?? '');
}

/** Parte el DDL de docs/03 §3 en sus secciones numeradas (`-- N. título`). */
export function dividirSecciones(ddl: string): Seccion[] {
  const banners = [...ddl.matchAll(BANNER)];
  return banners.map((banner, i) => ({
    numero: Number(banner[1]),
    sql: ddl.slice(banner.index + banner[0].length, banners[i + 1]?.index ?? ddl.length),
  }));
}

/** SQL de referencia hasta la sección `hasta` (las vistas de §4 solo entran con el schema completo). */
export function sqlReferencia(markdown: string, hasta = ULTIMA_SECCION): string[] {
  const bloques = extraerBloquesSql(markdown);
  const ddl = bloques.find((bloque) => bloque.includes('CREATE EXTENSION'));
  const vistas = bloques.find((bloque) => bloque.includes('CREATE VIEW'));
  if (!ddl) throw new Error('No se encontró el DDL de docs/03 §3.');

  const secciones = dividirSecciones(ddl).filter(({ numero }) => numero <= hasta);
  const sql = secciones.map((seccion) => seccion.sql);
  return hasta >= ULTIMA_SECCION && vistas ? [...sql, vistas] : sql;
}
