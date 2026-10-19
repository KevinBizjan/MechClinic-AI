# 01 — Stack Tecnológico

Se toma como base el stack del TFI (Node/Express, React/Tailwind, PostgreSQL/Supabase, Gemini, PDFKit, Docker) y se completa con las piezas necesarias para un proyecto mantenible. Criterios de selección, en orden: **simplicidad**, **tipado de punta a punta**, **consistencia relacional**, **madurez/comunidad**.

> **Versiones:** al iniciar el proyecto se fija la última versión estable de cada dependencia en el lockfile (`pnpm-lock.yaml`). Las versiones mayores de abajo son las que se asumen en esta documentación.

## 1. Resumen

| Capa | Tecnología | Versión mayor | Rol |
|---|---|---|---|
| Lenguaje | **TypeScript** (modo `strict`) | 5.x+ | Tipado en backend, frontend y paquete compartido |
| Runtime | **Node.js LTS** | 24 | Ejecución del backend |
| Gestor / monorepo | **pnpm workspaces** | 10 | `apps/api`, `apps/web`, `packages/shared` |
| Framework HTTP | **Express** | 5 | API REST (manejo nativo de errores `async`) |
| Validación | **Zod** | 4 | DTOs compartidos, validación de env, contrato del LLM (`z.toJSONSchema`) |
| Acceso a datos | **Drizzle ORM** + `drizzle-kit` + `pg` | última | Schema tipado, migraciones SQL versionadas, transacciones |
| Base de datos | **PostgreSQL** (Supabase en prod, contenedor en dev) | 17 | Persistencia ACID; extensiones `citext` y `btree_gist` |
| Autenticación | **jose** (JWT) + **bcrypt** | última | Access token firmado; hash de contraseñas (costo 12) |
| IA | **@google/genai** (SDK oficial unificado de Gemini) | última | Triaje con salida JSON estructurada |
| PDF | **PDFKit** | última | Reportes server-side (presupuesto, OT, historial) |
| Email | **Nodemailer** (+ **Mailpit** en dev) | última | Notificaciones del Observer |
| Jobs | **node-cron** | última | Vencimiento de pre-reservas, presupuestos y conversaciones |
| Fechas | **date-fns** + **@date-fns/tz** | 4 | Horarios hábiles en `America/Argentina/Buenos_Aires` |
| Dinero | **big.js** | última | Aritmética decimal en TS cuando no la resuelve SQL |
| Logs | **pino** + **pino-http** | última | Logs JSON con `requestId` y redacción de datos sensibles |
| Seguridad HTTP | **helmet**, **express-rate-limit** | última | Headers seguros; límites en `/auth` y `/triaje` |
| Almacenamiento de objetos ✨ | **Supabase Storage** (prod) / **RustFS** (dev y CI, ADR-021) vía **@aws-sdk/client-s3** | — | Fotos del historial clínico (`ot_item_adjuntos`). Un solo adaptador S3 para ambos entornos; se sirven con URLs prefirmadas de corta vida (Fase 3, ADR-019) |
| Carga de archivos ✨ | **multer** (memoria, sin disco) | última | Valida tipo/tamaño en el borde antes de subir al bucket |
| Frontend | **React** + **Vite** | 19 / última | SPA |
| Estilos / UI | **Tailwind CSS** + **shadcn/ui** (Radix) + **lucide-react** | 4 / — | Diseño responsive y componentes accesibles |
| Ruteo | **React Router** (modo librería) | 7 | Rutas por rol con guards |
| Estado del servidor | **TanStack Query** | 5 | Cache, reintentos e invalidación de datos remotos |
| Formularios | **React Hook Form** + `@hookform/resolvers/zod` | 7 | Formularios validados con los mismos schemas del backend |
| Tablas | **TanStack Table** (vía shadcn Data Table) | 8 | Listados de admin |
| Calidad | **Biome** | 2 | Linter + formatter en una sola herramienta |
| Tests | **Vitest** + **Supertest** + **Playwright** | última | Unitarios, integración de API y E2E de flujos críticos |
| Contenedores | **Docker** + **Docker Compose** | — | Dev (PostgreSQL, Mailpit) y prod (Caddy + API) |
| Proxy / TLS | **Caddy** | 2 | HTTPS automático (Let's Encrypt), sirve la SPA y hace proxy de `/api` |
| CI | **GitHub Actions** | — | Lint, typecheck, tests y build de imágenes |

## 2. Justificación de las decisiones relevantes

### TypeScript en todo el monorepo
El TFI dice "Node.js" y "React.js"; TypeScript es un superconjunto compatible. Beneficio concreto: **un único schema Zod** define el contrato de cada endpoint y lo usan el validador del backend, el formulario del frontend y los tipos de ambos. Se elimina una clase entera de bugs (el front manda un campo que el back no espera).

### pnpm workspaces (monorepo liviano)
Tres paquetes y nada más. No se usa Nx ni Turborepo: con `pnpm -r` alcanza. `packages/shared` contiene **enums, schemas Zod y tipos de DTO**; no contiene lógica de negocio.

### Express 5
Es el framework que pide el TFI; la versión 5 propaga automáticamente los errores de handlers `async` al middleware de errores (se elimina `express-async-errors`). No hay DI framework: la composición de dependencias se hace a mano en un único `container.ts`.

### Drizzle ORM (y no Prisma, Sequelize ni TypeORM)
- El schema se escribe en TypeScript y **genera migraciones SQL legibles** que se revisan en el PR y se versionan en git.
- Expone SQL real: `CHECK`, índices parciales, columnas generadas, `numeric`, `tstzrange`. Lo que no soporta en el DSL (constraint `EXCLUDE`, triggers, vistas) se escribe en **migraciones SQL custom** (`drizzle-kit generate --custom`).
- Transacciones explícitas (`db.transaction(async tx => …)`), fáciles de propagar a los repositorios.
- Opción `casing: 'snake_case'`: TypeScript en `camelCase`, BD en `snake_case`, sin mapeos manuales.

Descartados: **Prisma** (su schema oculta el SQL, y constraints avanzados como `EXCLUDE` y los índices parciales quedan fuera del modelo), **TypeORM/Sequelize** (tipado débil, *active record* acopla dominio y persistencia y choca con el patrón Repository del TFI).

### PostgreSQL en Supabase, usado **sólo como base de datos gestionada**
El backend Express es el **único** punto de acceso a los datos. **No** se usan Supabase Auth, PostgREST, Realtime ni RLS: tener dos sistemas de autenticación (JWT propio + Supabase Auth) o dos caminos de acceso a datos (API + PostgREST) duplica la superficie de seguridad y rompe la arquitectura en capas del TFI.
- **Dev/test:** contenedor `postgres:17` local (sin depender de internet ni de cuotas).
- **Prod:** Supabase (PostgreSQL 17) mediante conexión directa o *session pooler* (puerto 5432). **No** usar el *transaction pooler* (6543) con un servidor Node persistente: no soporta *prepared statements* ni sesiones.
- Extensiones requeridas: `citext`, `btree_gist` (ambas disponibles en Supabase).

### Autenticación: jose + bcrypt
`jose` es la librería JWT mantenida y moderna (sin dependencias nativas). `bcrypt` con costo 12 cumple el RNF3 al pie de la letra. Detalle del esquema de tokens en [02 §8](02-arquitectura-sistema.md#8-seguridad).

### Gemini con `@google/genai`
Es el SDK oficial unificado (el paquete anterior `@google/generative-ai` está discontinuado). Se usa un modelo de la **familia Flash GA** (no *preview*), configurable por la variable `GEMINI_MODEL`: la tarea es extracción/clasificación, donde Flash rinde bien con baja latencia y costo. La salida se fuerza a JSON con `responseMimeType: 'application/json'` + `responseJsonSchema` generado desde Zod.

### Agenda sin librería de calendario pesada
La vista de piso es una matriz **puestos × franjas** (p. ej. 4 puestos × 20 franjas de 30 min). Se construye con CSS Grid + Tailwind + date-fns: control total, cero licencias. (FullCalendar cobra licencia *premium* por las vistas por recurso, justo las que se necesitan.)

### Biome en lugar de ESLint + Prettier
Una sola herramienta, una sola configuración, mucho más rápida. Cubre las reglas de hooks de React (`useExhaustiveDependencies`).

### Caddy como borde
Con un `Caddyfile` de ~10 líneas: HTTPS automático (RNF3), sirve el build estático de la SPA y hace proxy de `/api/*` a la API. Al quedar **todo bajo el mismo origen**, no se necesita CORS en producción y la cookie de refresh puede ser `SameSite=Strict`.

## 3. Lo que deliberadamente **no** se usa

| Tecnología | Motivo |
|---|---|
| Microservicios | Un equipo chico y un dominio acotado: sólo sumarían latencia de red, despliegues coordinados y transacciones distribuidas. |
| Redis / colas (BullMQ, RabbitMQ) | Los jobs son pocos, idempotentes y periódicos; los eventos son in-process. Sin evidencia de carga, no se justifican. |
| GraphQL | Recursos CRUD con comandos de estado: REST es más simple de asegurar, cachear y documentar. |
| Next.js / SSR | El TFI pide SPA; no hay requisitos de SEO. SSR agregaría un segundo runtime de servidor. |
| Redux / Zustand para datos remotos | TanStack Query ya resuelve el estado del servidor; el estado de UI local alcanza con `useState`/Context. |
| Supabase Auth / RLS / PostgREST | Ver justificación arriba: un solo camino de autenticación y de acceso a datos. |
| LangChain / frameworks de agentes | Una llamada con salida estructurada y orquestación propia es más predecible, testeable y liviana (ver [04](04-agente-ia.md)). |

## 4. Variables de entorno (backend)

Validadas con Zod al arrancar: si falta o es inválida alguna, el proceso **no inicia** (*fail fast*).

| Variable | Ejemplo | Descripción |
|---|---|---|
| `NODE_ENV` | `development` \| `test` \| `production` | Entorno |
| `PORT` | `3000` | Puerto de la API |
| `APP_URL` | `https://taller.ejemplo.com` | URL pública (links en emails) |
| `DATABASE_URL` | `postgres://…:5432/taller` | Conexión PostgreSQL (TLS obligatorio en prod) |
| `JWT_ACCESS_SECRET` | ≥ 32 bytes aleatorios | Firma HS256 del access token |
| `JWT_ACCESS_TTL` | `15m` | Vida del access token |
| `REFRESH_TTL_DAYS` | `7` | Vida del refresh token |
| `GEMINI_API_KEY` | — | Clave de la API de Gemini |
| `GEMINI_MODEL` | modelo Flash GA vigente | Modelo usado por el triaje |
| `LLM_PROVIDER` | `gemini` \| `fake` | `fake` usa `FakeLlmClient` (tests, E2E y desarrollo sin clave) |
| `S3_ENDPOINT` / `S3_REGION` / `S3_BUCKET` | `http://localhost:9000` / `us-east-1` / `adjuntos` | Almacenamiento de adjuntos (RustFS en dev y CI, Supabase Storage en prod) |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | — | Credenciales del bucket |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | — | Administrador inicial que crea el seed (sólo si no existe) |
| `SMTP_URL` | `smtp://mailpit:1025` | Servidor de correo |
| `MAIL_FROM` | `Taller <no-reply@dominio>` | Remitente de los avisos por correo. Opcional: sin ella, `MechClinic <no-reply@mechclinic.local>` |
| `LOG_LEVEL` | `info` | Nivel de pino |

Los parámetros **de negocio** (tarifa horaria, duración de franja, vencimientos, zona horaria) **no** van en variables de entorno: viven en la tabla `configuracion_taller` y los edita el administrador.
