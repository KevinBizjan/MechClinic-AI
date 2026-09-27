import { cp, readFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Build de producción (docs/02 §13): tsc no puede emitir este código (imports sin extensión y @taller/shared
// exporta TypeScript fuente), así que se empaqueta con esbuild. Las dependencias quedan externas y se
// instalan en la imagen; @taller/shared se empaqueta porque no tiene build propio.

const raiz = new URL('../', import.meta.url);
const paquete = JSON.parse(await readFile(new URL('package.json', raiz), 'utf8')) as {
  dependencies: Record<string, string>;
};
const externas = Object.keys(paquete.dependencies).filter((dependencia) => dependencia !== '@taller/shared');

const dist = new URL('dist/', raiz);
await rm(dist, { recursive: true, force: true });

await build({
  entryPoints: {
    main: 'src/main.ts',
    migrate: 'src/db/migrate.ts',
    seed: 'src/db/seed.ts',
  },
  absWorkingDir: fileURLToPath(raiz),
  outdir: 'dist',
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  external: externas,
  sourcemap: true,
  logLevel: 'info',
});

// rutas.ts resuelve las migraciones relativas a sí misma (import.meta.url): en el bundle, dist/migrations.
await cp(new URL('src/db/migrations/', raiz), new URL('migrations/', dist), { recursive: true });
