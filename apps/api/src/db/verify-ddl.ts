import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Client, Pool } from 'pg';
import { getEnv } from '../config/env';
import { ejecutarCli } from './cli';
import { sqlReferencia, ULTIMA_SECCION } from './ddl-referencia';
import { exigirBaseLocal } from './guardias';
import { MIGRATIONS_FOLDER } from './migrator';

// Compara el schema real (migraciones) con el DDL normativo de docs/03 §3-§4, aplicando cada uno a una
// base descartable. Uso: `pnpm --filter api db:verify-ddl [--hasta=N]` (N = última sección del DDL a comparar).

const BASE_REFERENCIA = 'taller_verify_ref';
const BASE_MIGRACIONES = 'taller_verify_mig';
const DOC_MODELO = fileURLToPath(new URL('../../../../docs/03-modelo-datos.md', import.meta.url));

// Cada consulta devuelve una línea por objeto; se comparan como conjuntos.
const CONSULTAS = [
  `select 'EXTENSION ' || extname from pg_extension`,
  `select 'TABLE ' || relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind = 'r'`,
  `select 'ENUM ' || t.typname || ' (' || string_agg(e.enumlabel, ', ' order by e.enumsortorder) || ')'
     from pg_type t join pg_enum e on e.enumtypid = t.oid join pg_namespace n on n.oid = t.typnamespace
     where n.nspname = 'public' group by t.typname`,
  `select 'COLUMN ' || c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod)
       || case when a.attnotnull then ' NOT NULL' else '' end
       || case a.attidentity when 'a' then ' IDENTITY ALWAYS' when 'd' then ' IDENTITY BY DEFAULT' else '' end
       || case when a.attgenerated = 's' then ' GENERATED ' || pg_get_expr(d.adbin, d.adrelid)
               when d.adbin is not null then ' DEFAULT ' || pg_get_expr(d.adbin, d.adrelid) else '' end
     from pg_attribute a join pg_class c on c.oid = a.attrelid join pg_namespace n on n.oid = c.relnamespace
     left join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
     where n.nspname = 'public' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped`,
  // Las FK se comparan por definición: Drizzle las nombra distinto de Postgres y no salen en la API.
  `select 'CONSTRAINT ' || c.relname || ' ' || case when k.contype = 'f' then '(fk)' else k.conname end
       || ' ' || pg_get_constraintdef(k.oid)
     from pg_constraint k join pg_class c on c.oid = k.conrelid join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public'`,
  // Los índices que respaldan un PK/UNIQUE/EXCLUDE ya quedan cubiertos por su constraint.
  `select 'INDEX ' || pg_get_indexdef(x.indexrelid)
     from pg_index x join pg_class c on c.oid = x.indrelid join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and not exists (select 1 from pg_constraint k where k.conindid = x.indexrelid)`,
  `select 'FUNCTION ' || pg_get_functiondef(p.oid)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind = 'f'
       and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')`,
  `select 'TRIGGER ' || pg_get_triggerdef(t.oid)
     from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and not t.tgisinternal`,
  `select 'VIEW ' || viewname || ' ' || definition from pg_views where schemaname = 'public'`,
];

// CLAUDE.md §4: toda FK lleva su índice. Se exige sobre las migraciones, aunque el DDL de docs/03 también lo omita.
const FK_SIN_INDICE = `select c.conrelid::regclass || '.' || a.attname
  from pg_constraint c join pg_attribute a on a.attrelid = c.conrelid and a.attnum = c.conkey[1]
  where c.contype = 'f' and c.connamespace = 'public'::regnamespace
    and not exists (select 1 from pg_index i where i.indrelid = c.conrelid and i.indkey[0] = c.conkey[1])
  order by 1`;

// docs/03 §1: una FK sin cláusula ON DELETE es RESTRICT; Postgres imprime la cláusula solo si está.
const normalizar = (linea: string) => linea.replaceAll(' ON DELETE RESTRICT', '').replace(/\s+/g, ' ').trim();

async function conCliente<T>(connectionString: string, tarea: (client: Client) => Promise<T>): Promise<T> {
  const client = new Client({ connectionString });
  await client.connect();
  try {
    return await tarea(client);
  } finally {
    await client.end();
  }
}

async function volcarCatalogo(client: Client): Promise<Set<string>> {
  const lineas = new Set<string>();
  for (const text of CONSULTAS) {
    const { rows } = await client.query<[string]>({ text, rowMode: 'array' });
    for (const [linea] of rows) lineas.add(normalizar(linea));
  }
  return lineas;
}

async function aplicarReferencia(client: Client, secciones: string[]): Promise<void> {
  for (const sql of secciones) await client.query(sql);
  // docs/03 §3 describe los triggers de `actualizado_en` solo como comentario: se derivan de las columnas.
  const { rows } = await client.query<{ tabla: string }>(
    `select table_name as tabla from information_schema.columns
       where table_schema = 'public' and column_name = 'actualizado_en'`,
  );
  for (const { tabla } of rows) {
    await client.query(
      `CREATE TRIGGER trg_${tabla}_actualizado BEFORE UPDATE ON ${tabla}
         FOR EACH ROW EXECUTE FUNCTION set_actualizado_en()`,
    );
  }
}

function informe(esperado: Set<string>, real: Set<string>): string[] {
  const faltan = [...esperado].filter((linea) => !real.has(linea));
  const sobran = [...real].filter((linea) => !esperado.has(linea));
  return [
    ...(faltan.length
      ? ['Falta en las migraciones (o difiere de docs/03):', ...faltan.map((l) => `  - ${l}`)]
      : []),
    ...(sobran.length ? ['No está en docs/03 (o difiere):', ...sobran.map((l) => `  + ${l}`)] : []),
  ];
}

const urlDeBase = (urlBase: string, nombre: string) => {
  const url = new URL(urlBase);
  url.pathname = `/${nombre}`;
  return url.toString();
};

async function verificarDdl(): Promise<void> {
  exigirBaseLocal('db:verify-ddl');
  const argumento = process.argv.find((a) => a.startsWith('--hasta='));
  const hasta = argumento ? Number(argumento.slice('--hasta='.length)) : ULTIMA_SECCION;
  if (!Number.isInteger(hasta) || hasta < 0 || hasta > ULTIMA_SECCION) {
    throw new Error(`--hasta debe ser un entero entre 0 y ${ULTIMA_SECCION}.`);
  }

  const urlBase = getEnv().DATABASE_URL;
  const urlReferencia = urlDeBase(urlBase, BASE_REFERENCIA);
  const urlMigraciones = urlDeBase(urlBase, BASE_MIGRACIONES);
  const descartar = (admin: Client) =>
    Promise.all(
      [BASE_REFERENCIA, BASE_MIGRACIONES].map((base) =>
        admin.query(`DROP DATABASE IF EXISTS ${base} WITH (FORCE)`),
      ),
    );

  await conCliente(urlDeBase(urlBase, 'postgres'), async (admin) => {
    await descartar(admin);
    try {
      await Promise.all(
        [BASE_REFERENCIA, BASE_MIGRACIONES].map((base) => admin.query(`CREATE DATABASE ${base}`)),
      );

      const secciones = sqlReferencia(readFileSync(DOC_MODELO, 'utf8'), hasta);
      await conCliente(urlReferencia, (client) => aplicarReferencia(client, secciones));
      const pool = new Pool({ connectionString: urlMigraciones });
      try {
        await migrate(drizzle({ client: pool }), { migrationsFolder: MIGRATIONS_FOLDER });
      } finally {
        await pool.end();
      }

      const esperado = await conCliente(urlReferencia, volcarCatalogo);
      const real = await conCliente(urlMigraciones, volcarCatalogo);
      const sinIndice = await conCliente(urlMigraciones, async (client) => {
        const { rows } = await client.query<[string]>({ text: FK_SIN_INDICE, rowMode: 'array' });
        return rows.map(([columna]) => `  ! ${columna}`);
      });
      const diferencias = [
        ...informe(esperado, real),
        ...(sinIndice.length ? ['FK sin índice (CLAUDE.md §4):', ...sinIndice] : []),
      ];
      if (diferencias.length) throw new Error(`El schema no cumple docs/03:\n${diferencias.join('\n')}`);
      console.log(`Sin diferencias: ${esperado.size} objetos comparados (secciones 0 a ${hasta}).`);
    } finally {
      await descartar(admin);
    }
  });
}

await ejecutarCli(verificarDdl);
