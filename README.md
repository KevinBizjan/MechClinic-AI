# MechClinic-AI

Plataforma web para un taller mecánico: clientes y vehículos, agenda con capacidad real, órdenes de trabajo, presupuestos con semáforo de criticidad e historial clínico por patente, con un agente conversacional (Gemini) que hace el triaje de fallas y pre-agenda turnos.

Es un monorepo pnpm: `apps/api` (Express 5 + PostgreSQL), `apps/web` (React) y `packages/shared` (enums y schemas Zod). La documentación está en [`docs/`](docs/README.md) y las reglas de trabajo, en [`CLAUDE.md`](CLAUDE.md).

## Requisitos

- Node 24 (ver `.nvmrc`).
- pnpm 10, con Corepack: `corepack enable pnpm` (la versión exacta la fija `packageManager`).
- Docker con Compose.

## Levantar el entorno en 4 comandos

```bash
pnpm install
cp .env.example .env
docker compose up -d
pnpm lint && pnpm typecheck && pnpm test
```

La API y la web llegan en el hito M2; hasta entonces, el último comando verifica la base del monorepo.

### Servicios

| Servicio | Acceso | Notas |
|---|---|---|
| PostgreSQL 17 | `localhost:5432` | bases `taller` (desarrollo) y `taller_test` (tests); usuario y clave `postgres` |
| Mailpit | http://localhost:8025 (SMTP en `1025`) | bandeja de los correos que envía la API |
| RustFS (S3) | API `localhost:9000` · consola http://localhost:9001/rustfs/console/ | bucket `adjuntos`; usuario y clave `rustfsadmin` (el aviso de credenciales por defecto en sus logs es normal en desarrollo) |

`docker compose ps -a` debe mostrar `postgres`, `mailpit` y `rustfs` en `healthy`, y `rustfs-init` en `Exited (0)` (crea el bucket y termina).

### Si un puerto está ocupado

Los puertos del host se leen de `.env` (`POSTGRES_PORT`, `MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT`, `S3_PORT`, `S3_CONSOLE_PORT`). Cambiá el que choque y el mismo puerto en `DATABASE_URL`, `SMTP_URL` o `S3_ENDPOINT`.

### Empezar de cero

`docker compose down -v` borra los volúmenes (bases y bucket). El script que crea `taller_test` corre solo al inicializar un volumen vacío, así que después de un cambio en `infra/postgres/init/` hace falta este comando.

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm lint` / `pnpm lint:fix` | Biome: revisa (o arregla) lint y formato |
| `pnpm typecheck` | `tsc --noEmit` en todos los paquetes |
| `pnpm test` | Vitest en todos los paquetes |
| `pnpm dev` / `pnpm build` | API y web en paralelo / build de todo (disponibles desde M2) |
