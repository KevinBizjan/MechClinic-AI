# M0 — Fundación del monorepo

| | |
|---|---|
| **Objetivo** | Repositorio, tooling, entorno Docker de desarrollo y CI funcionando. Todavía sin código de negocio. |
| **Responsable** | Kevin |
| **Depende de** | — |
| **Cierra en el TFI** | Nada visible; habilita todo (Docker, monorepo) |
| **Etapa** | A |

---

### M0-P1 · Estructura del monorepo · 🧭

```text
Inicializá el monorepo según docs/02-arquitectura-sistema.md §6 y docs/01-stack-tecnologico.md §1:
- git init con rama main.
- pnpm-workspace.yaml con apps/* y packages/*.
- apps/api, apps/web y packages/shared con un package.json mínimo cada uno (nombres: api, web, @taller/shared), todavía sin frameworks.
- tsconfig.base.json en la raíz: strict, noUncheckedIndexedAccess, module/moduleResolution modernos; cada paquete extiende de él.
- .nvmrc con 24; "engines" y "packageManager" (pnpm 10) en el package.json raíz.
- .gitignore (node_modules, dist, coverage, .env, .env.*, !.env.example) y .editorconfig.
No instales Express, React ni Drizzle todavía.
```

✔ `pnpm install` sin errores · `git status` muestra sólo los archivos esperados · `node -v` → v24.

---

### M0-P2 · Biome y scripts raíz

```text
Configurá Biome 2 en la raíz (biome.json) como linter y formatter de todo el repo: comillas simples, punto y coma, ancho 110, reglas recomendadas + useExhaustiveDependencies. Ignorá dist, coverage y las migraciones generadas.
Scripts en el package.json raíz: lint (biome ci), lint:fix, typecheck (pnpm -r typecheck), test (pnpm -r test), dev (pnpm -r --parallel dev), build (pnpm -r build).
Cada workspace tiene scripts typecheck (tsc --noEmit) y test (vitest run), con Vitest como devDependency y un test trivial por paquete, para que el pipeline ya sea real.
```

✔ `pnpm lint && pnpm typecheck && pnpm test` → verde.

---

### M0-P3 · Docker Compose de desarrollo

```text
Creá docker-compose.yml en la raíz para desarrollo (docs/02 §13, docs/01 §4):
- postgres:17 con volumen nombrado, healthcheck (pg_isready) y un script de init que cree dos bases: taller (desarrollo) y taller_test (tests).
- mailpit (SMTP 1025, UI 8025).
- rustfs (API 9000, consola 9001; reemplaza a MinIO, ADR-021) y un servicio one-shot con amazon/aws-cli que cree el bucket "adjuntos".
Creá .env.example con TODAS las variables de docs/01-stack-tecnologico.md §4, con valores de desarrollo que funcionen con este compose (sin secretos reales).
README.md corto en la raíz: cómo levantar el entorno en 4 comandos.
```

✔ `cp .env.example .env && docker compose up -d && docker compose ps` → servicios `healthy` · `docker compose exec postgres psql -U postgres -c '\l'` lista `taller` y `taller_test` · http://localhost:8025 (Mailpit) y http://localhost:9001/rustfs/console/ (consola de RustFS) abren.

---

### M0-P4 · Paquete compartido y enums

```text
Configurá packages/shared (@taller/shared) como paquete TypeScript consumible desde apps/api y apps/web como código fuente (exports apuntando a src, sin build previo). Instalá Zod 4.
Creá src/enums.ts con TODOS los enums del DDL de docs/03-modelo-datos.md §3 (sección "1. Enums"), incluidos los de la Fase 3 (ESPERA_REPUESTOS, WEB_CLIENTE, tipo_conversacion): cada uno como array `as const`, tipo derivado y schema z.enum. Agregá ESTADOS_VISIBLES_OT de docs/requisitos/02-ordenes-trabajo.md §2.
Test unitario que compare cada enum con la lista literal del DDL.
Agregá un import de prueba de ESTADOS_OT en apps/api/src/index.ts y apps/web/src/index.ts para verificar que la resolución del workspace funciona.
```

✔ `pnpm --filter @taller/shared test` verde · `pnpm typecheck` verde en los tres paquetes.

---

### M0-P5 · Integración continua

> Paso manual previo: Kevin crea el repo privado en GitHub e invita al equipo. `main` no se protege en GitHub: ver [`README.md §4`](README.md#4-reglas-de-trabajo-en-equipo).

```text
Creá .github/workflows/ci.yml (docs/05-planificacion-inicial.md §4.3): en pull_request y push a main → checkout, pnpm con cache, Node 24, pnpm install --frozen-lockfile, pnpm lint, pnpm typecheck y pnpm test con un service postgres:17 (DATABASE_URL apuntando a una base taller_test). Todavía sin build de imágenes (llega en M2-P8).
```

✔ Push de una rama + PR → el workflow queda en verde (job `verify`). Un PR no se mergea sin ese check en verde, por convención del equipo.

---

## Verificación del hito M0

- [x] En un **clon limpio**: `pnpm install && cp .env.example .env && docker compose up -d && pnpm lint && pnpm typecheck && pnpm test` → todo verde. _Verificado el 2026-09-25 (PR #6)._
- [x] CI verde en GitHub (job `verify`, PR #6). `main` **no** se protege: el plan gratuito de GitHub no ofrece protección de ramas en repos privados; la regla (PR, CI en verde y 1 aprobación) se sostiene por convención, ver [`README.md §4`](README.md#4-reglas-de-trabajo-en-equipo).
- [ ] **Sebastian y Valentino** hicieron el clon limpio en sus máquinas y les funciona (evita el "en mi máquina anda"). _Pendiente de confirmar._

> **Estado del hito: cerrado** el 2026-09-25 (PR #6, `aa6ff12`). Lo único que queda abierto es el clon limpio de Sebastian y Valentino.
