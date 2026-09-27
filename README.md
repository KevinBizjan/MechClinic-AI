# MechClinic-AI

Plataforma web para un taller mecánico: clientes y vehículos, agenda con capacidad real, órdenes de trabajo, presupuestos con semáforo de criticidad e historial clínico por patente, con un agente conversacional (Gemini) que hace el triaje de fallas y pre-agenda turnos.

Es un monorepo pnpm: `apps/api` (Express 5 + PostgreSQL), `apps/web` (React) y `packages/shared` (enums y schemas Zod). La documentación está en [`docs/`](docs/README.md) y las reglas de trabajo, en [`CLAUDE.md`](CLAUDE.md).

## Qué necesitás en tu máquina

| Herramienta | Versión | Cómo verificarla o instalarla |
|---|---|---|
| Git | reciente | `git --version` |
| Node.js | **24** (LTS) | `node -v` tiene que mostrar `v24.x`. La versión está en `.nvmrc`: con nvm o fnm alcanza con `nvm use` o `fnm use`; con nvm-windows, `nvm install 24` y `nvm use 24` |
| pnpm | **10.34.5** | Se activa con Corepack, que viene con Node 24: `corepack enable pnpm`. No hace falta instalar esa versión a mano: la fija `packageManager` en el `package.json` |
| Docker | Docker Desktop (Windows y macOS) o Docker Engine (Linux), con Compose v2 | `docker compose version`. Tiene que estar abierto. Levanta PostgreSQL, Mailpit y el S3 local, así que **no instalás PostgreSQL** aparte |
| Espacio y puertos | unos 1,7 GB para las imágenes la primera vez; puertos libres 5432, 1025, 8025, 9000 y 9001 | Más adelante también 3000 (API) y 5173 (web). Si alguno está ocupado, ver [Si un puerto está ocupado](#si-un-puerto-está-ocupado) |

## Puesta en marcha

Una sola vez por máquina, en una terminal (Git Bash, PowerShell, macOS o Linux):

```bash
git clone https://github.com/KevinBizjan/MechClinic-AI.git   # el repo es privado: hace falta la invitación
cd MechClinic-AI

corepack enable pnpm       # solo si `pnpm -v` no se reconoce
pnpm install               # dependencias de los tres paquetes, según pnpm-lock.yaml
cp .env.example .env       # tu archivo de variables de entorno (ver más abajo)
docker compose up -d       # PostgreSQL, Mailpit y RustFS
pnpm --filter api db:reset # crea el schema (migraciones) en la base `taller`
pnpm --filter api db:seed  # catálogo base, administrador y datos demo
```

La primera vez que corras `pnpm`, Corepack puede pedir confirmar la descarga de la versión fijada: respondé `Y`. `docker compose up -d` baja las imágenes (varios minutos); las veces siguientes arranca en segundos y los datos quedan en volúmenes de Docker.

### Comprobar que quedó bien

```bash
pnpm lint
pnpm typecheck
pnpm test
docker compose ps -a
```

Los tres comandos de `pnpm` tienen que terminar sin errores. `docker compose ps -a` tiene que mostrar `postgres`, `mailpit` y `rustfs` en `healthy`, y `rustfs-init` en `Exited (0)` (crea el bucket y termina).

### Levantar la app

```bash
pnpm dev   # API en http://localhost:3000 y web en http://localhost:5173 (Vite hace de proxy de /api)
```

Abrí http://localhost:5173 e ingresá con el administrador del seed: `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` de tu `.env`. Los datos demo suman mecánicos y un cliente con la misma contraseña. Desde el menú de usuario se cambia la contraseña; desde `/registro`, un cliente crea su cuenta.

`pnpm test` **necesita `docker compose up -d`**: los tests de integración de la API corren contra Postgres (siempre la base `taller_test`, que recrean en cada corrida; nunca tocan `taller`).

### El archivo `.env`

`.env.example` está versionado y trae valores de desarrollo que ya funcionan con el `docker-compose.yml`. `cp .env.example .env` crea tu copia personal:

- **`.env` no se commitea** (está en `.gitignore`). Las claves reales, como la de Gemini o las de Supabase, van solo ahí: nunca en `.env.example`, en un commit ni en un PR.
- Copialo **una sola vez**: si ya tenés un `.env` y volvés a copiar, pisás tus cambios.
- Docker Compose lee de este archivo los puertos, y la API el resto (`DATABASE_URL`, `JWT_ACCESS_SECRET`, etc.): si falta una variable o es inválida, el comando termina diciendo cuál. `db:seed` usa `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` para crear el administrador inicial.
- Si un PR agrega una variable a `.env.example`, sumala a mano a tu `.env`.

## Servicios

| Servicio | Acceso | Notas |
|---|---|---|
| PostgreSQL 17 | `localhost:5432` | bases `taller` (desarrollo) y `taller_test` (tests); usuario y clave `postgres` |
| Mailpit | http://localhost:8025 (SMTP en `1025`) | bandeja de los correos que envía la API |
| RustFS (S3) | API `localhost:9000` · consola http://localhost:9001/rustfs/console/ | bucket `adjuntos`; usuario y clave `rustfsadmin` (el aviso de credenciales por defecto en sus logs es normal en desarrollo) |

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm lint` / `pnpm lint:fix` | Biome: revisa (o arregla) lint y formato |
| `pnpm typecheck` | `tsc --noEmit` en todos los paquetes |
| `pnpm test` | Vitest en todos los paquetes (la API, además, con tests de integración: requiere Docker) |
| `pnpm --filter api db:reset` | Borra el schema de `taller` y aplica todas las migraciones (nunca en producción ni contra un host remoto) |
| `pnpm --filter api db:migrate` / `db:seed` | Aplica las migraciones pendientes / carga los datos base (y los demo, solo en desarrollo) |
| `pnpm --filter api db:generate` | Genera una migración a partir de los cambios en `src/db/schema` |
| `pnpm --filter api db:verify-ddl` | Compara las migraciones con el DDL de `docs/03` en bases descartables |
| `pnpm dev` / `pnpm build` | API y web en paralelo / build de producción (bundle de la API y SPA) |
| `docker compose -f infra/docker-compose.prod.yml up --build` | Las imágenes de producción en local, en http://localhost. El deploy y sus pasos manuales están en [`infra/README.md`](infra/README.md) |
| `docker compose up -d` / `docker compose down` | Levanta / detiene el entorno; los datos se conservan |
| `docker compose down -v` | Detiene y **borra** los datos locales (bases y bucket) |
| `docker compose ps -a` | Estado de los servicios |
| `docker compose logs -f <servicio>` | Logs de `postgres`, `mailpit` o `rustfs` |

Antes de abrir un PR corré `pnpm lint`, `pnpm typecheck` y `pnpm test`: son los mismos pasos que corre el CI de GitHub, y no se mergea con el CI en rojo. Las convenciones de commits, ramas y estilo están en [`CLAUDE.md`](CLAUDE.md) y en [`docs/plan/README.md`](docs/plan/README.md).

## Si algo falla

### Si un puerto está ocupado

Docker falla con `Bind for 0.0.0.0:5432 failed: port is already allocated` (o parecido) cuando otro programa, por ejemplo otro PostgreSQL, usa ese puerto. Los puertos del host se leen de `.env` (`POSTGRES_PORT`, `MAILPIT_SMTP_PORT`, `MAILPIT_UI_PORT`, `S3_PORT`, `S3_CONSOLE_PORT`): cambiá el que choque y el mismo puerto en `DATABASE_URL`, `SMTP_URL` o `S3_ENDPOINT`. Por ejemplo, para PostgreSQL:

```dotenv
POSTGRES_PORT=5433
DATABASE_URL=postgres://postgres:postgres@localhost:5433/taller
```

Después, `docker compose up -d` otra vez.

### Empezar de cero

`docker compose down -v` borra los volúmenes (bases y bucket). El script que crea `taller_test` corre solo al inicializar un volumen vacío, así que después de un cambio en `infra/postgres/init/` hace falta este comando.

### Otros problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `pnpm` no se reconoce | Corepack no está habilitado: `corepack enable pnpm` |
| `pnpm install` dice `Your Node version is incompatible … Expected version: >=24` | Estás usando otra versión de Node: instalá y activá Node 24 (`node -v`) |
| `docker compose` no llega a Docker | Docker Desktop está cerrado: abrilo y esperá a que termine de arrancar |

### Notas para Windows

- Usá Git Bash o PowerShell: los comandos de este README funcionan en ambos (`cp` es un alias en PowerShell; en `cmd.exe` es `copy .env.example .env`). Windows PowerShell 5.1 no entiende `&&`: corré los comandos de a uno.
- Si `corepack enable pnpm` da un error de permisos, abrí la terminal como administrador o instalá pnpm con `npm install -g pnpm@10.34.5`.
- Los saltos de línea los fija el repo (`.gitattributes` fuerza LF): no hace falta tocar `core.autocrlf`.
