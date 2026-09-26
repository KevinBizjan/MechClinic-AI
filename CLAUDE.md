# CLAUDE.md

Guía operativa para agentes de código (Claude Code) trabajando en este repositorio. Es normativa: ante una duda de estilo o de proceso, esto manda por sobre el criterio del modelo. Las decisiones de arquitectura y las reglas de negocio están en `docs/`, no acá — leelas antes de tocar un módulo que no conocés.

## 1. Project Overview

Plataforma web para un taller mecánico: gestión de clientes/vehículos, agenda con capacidad real de puestos, órdenes de trabajo, presupuestos con semáforo de criticidad (🔴/🟡/🟢) e historial clínico por patente, con un agente conversacional (Gemini) que hace triaje de fallas y pre-agenda turnos. Monolito modular en capas (rutas → controlador → servicio → repositorio) sobre Express 5 + PostgreSQL (Drizzle), con una SPA React consumiendo una API REST JSON. Monorepo pnpm (`apps/api`, `apps/web`, `packages/shared`); ver `docs/02-arquitectura-sistema.md`.

**Antes de implementar cualquier módulo, leé en este orden:** `TFI.md` (requisitos funcionales) → `docs/02-arquitectura-sistema.md` (capas, módulos, patrones) → `docs/03-modelo-datos.md` (schema e invariantes) → `docs/04-agente-ia.md` (si toca IA) → `docs/wireframes/design-tokens.md` y las imágenes de la pantalla en `docs/wireframes/img/` (si toca UI) → `docs/06-decisiones-arquitectura.md` (por qué el sistema difiere del TFI en ciertos puntos). Los requisitos por módulo y reglas de negocio detalladas viven en `docs/requisitos/` (Fase 3).

## 2. Build, Test & Dev Commands

```bash
# Instalación (raíz del monorepo)
pnpm install

# Entorno de desarrollo
docker compose up -d              # Postgres 17 + Mailpit + RustFS (S3 local)
pnpm dev                          # API (tsx watch, :3000) + Web (Vite, proxy /api) en paralelo

# Base de datos (Drizzle, ejecutar desde apps/api o con --filter)
pnpm --filter api db:generate     # genera migración a partir del schema TS
pnpm --filter api db:migrate      # aplica migraciones pendientes
pnpm --filter api db:reset        # borra los schemas public y drizzle y vuelve a migrar (nunca en production ni contra un host remoto)
pnpm --filter api db:verify-ddl   # compara las migraciones con el DDL de docs/03 (base descartable); --hasta=N limita a las secciones 0..N
pnpm --filter api db:seed         # carga catálogo base + admin (y demo en dev)
pnpm --filter api db:studio       # explorar la BD (drizzle-kit studio)

# Testing
pnpm test                         # unitarios + integración (todos los workspaces)
pnpm --filter api test            # sólo backend: unitarios + integración contra `taller_test` (requiere docker compose up -d; la recrea en cada corrida)
pnpm --filter api test:watch
pnpm e2e                          # Playwright, requiere stack levantado
pnpm --filter api eval:triaje     # evaluación offline del prompt del agente IA (docs/04 §11)

# Calidad
pnpm lint                         # Biome (lint + format check)
pnpm lint:fix
pnpm typecheck                    # tsc --noEmit en todos los workspaces

# Build / producción
pnpm build                        # build de api, web y packages/shared
docker compose -f infra/docker-compose.prod.yml up -d --build
```

**Antes de dar por terminada una tarea:** `pnpm lint && pnpm typecheck && pnpm test` deben pasar. No se commitea con el CI roto.

## 3. Coding Standards

- **Lenguaje:** TypeScript `strict` en todo el repo. Prohibido `any` explícito y `// @ts-ignore` sin comentario justificando por qué es inevitable. Preferir inferencia sobre anotación redundante.
- **Nombrado de archivos:** `kebab-case` en todos los `.ts`/`.tsx`. Sufijo por rol dentro de un módulo: `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts`, `*.mapper.ts`. Componentes React en `PascalCase.tsx`. Tests junto al código en `__tests__/*.test.ts`.
- **Estructura por capas (obligatoria, ver docs/02 §4):**
  - *Rutas* sólo declaran endpoint + middlewares. Nada de lógica.
  - *Controladores* traducen HTTP ⇄ DTO. No acceden a la BD ni deciden reglas de negocio.
  - *Servicios* contienen toda la regla de negocio, abren transacciones (`db.transaction`) y publican eventos post-commit. No conocen `req`/`res` ni Express.
  - *Repositorios* son el único lugar con SQL/Drizzle, un repositorio por agregado, reciben el `DbExecutor` (`db` o `tx`) en curso.
  - Entre módulos: sólo se llama al **servicio público** de otro módulo, nunca a su repositorio. Sin dependencias circulares entre módulos.
- **Validación de inputs:** todo `body`/`query`/`params` se valida con un schema Zod de `packages/shared/src/schemas`, antes de llegar al controlador. Nunca confiar en un tipo de TypeScript como validación en runtime — el tipo describe la forma, Zod la garantiza. Normalización en el schema (patente → mayúsculas sin espacios, email → minúsculas, `trim`).
- **Enums:** una sola fuente en `packages/shared/src/enums.ts` (arrays `as const`). Prohibido declarar un enum de negocio duplicado en el backend o el frontend.
- **Manejo de errores centralizado:** lanzar subclases de `AppError` (`ValidationError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `BusinessRuleError`) desde servicios/controladores; nunca `res.status(...).json(...)` ad hoc para errores. Todo error de negocio pasa por el `errorHandler` central, que también traduce SQLSTATEs de Postgres (`23505`, `23P01`, `23503`, `23514` — ver docs/02 §7.3). No usar `try/catch` para tragarse un error sin re-lanzarlo o loguearlo con `requestId`.
- **DTOs de salida:** los controladores devuelven objetos construidos por un `*.mapper.ts`, nunca filas crudas de la BD (evita filtrar `password_hash` u otras columnas internas).
- **Dinero:** `numeric` en BD, `string` decimal en JSON, `big.js` si hay que operar en TS. Prohibido `number`/`float` para montos.
- **Tiempo:** todo instante es `timestamptz`/UTC en BD y en la API. Usar únicamente los helpers de `shared/time`; prohibido `new Date(string)` sin zona para lógica de negocio.
- **Comentarios:** explican el *por qué* de una decisión no obvia, no el *qué* (el código ya lo dice). Justos y necesarios: una línea, dos como máximo. Nunca párrafos ni comentarios que repitan el nombre, el commit o el plan. Si una regla viene de `docs/`, referenciarlo (`// ver docs/06 ADR-007`).

## 4. Database & Migrations Rules

- **Las migraciones aplicadas nunca se editan ni se borran.** Toda migración es *forward-only*: un cambio de idea se corrige con una migración nueva, incluso si la anterior tiene un typo. Excepción única: una migración creada en la misma rama/PR que todavía no llegó a `main`.
- El **DDL de referencia** es `docs/03-modelo-datos.md`. Si el schema de Drizzle diverge de ese documento, o se actualiza el schema, o se actualiza el documento en el mismo PR — nunca quedan desincronizados.
- Toda escritura multi-tabla va en una transacción (`db.transaction`). Las transiciones de estado (turno, OT, presupuesto) leen el registro con lock (`SELECT … FOR UPDATE`) dentro de la transacción y validan la máquina de estados antes de escribir (funciones puras en `domain/*-estados.ts`).
- **Toda FK lleva su índice.** `ON DELETE RESTRICT` por defecto; `CASCADE` sólo en composiciones puras ya documentadas (renglones/ítems de un presupuesto en borrador). No se agregan nuevas cascadas sin ADR.
- No se borran registros transaccionales (turnos, OTs, presupuestos, conversaciones): cambian de estado. Los catálogos se desactivan (`activo = false`), no se eliminan.
- Las invariantes que la BD puede expresar (`UNIQUE`, `CHECK`, `EXCLUDE`, FK) se declaran en la BD, no sólo en el servicio — es la última defensa, no la única.
- Lo derivable (totales, disponibilidad, historial, vigencia de garantía) se calcula con SQL/vistas; no se agregan columnas ni contadores que dupliquen algo calculable (ver ADR-009).
- Antes de crear una tabla o columna nueva, revisar si ya existe algo equivalente en `docs/03`. Un cambio de modelo que contradiga una decisión de `docs/06` requiere un ADR nuevo, no editar el ADR viejo.
- Seeds (`db:seed`) son idempotentes (`ON CONFLICT DO NOTHING`/`DO UPDATE`); nunca asumen una BD vacía salvo el seed de demo, que sólo corre si `NODE_ENV=development`.

## 5. Git & Commit Conventions

- **Conventional Commits:** `<tipo>(<alcance>): <resumen en imperativo>`, alcance = módulo o paquete afectado.
  - Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `build`, `ci`.
  - Ejemplos: `feat(agenda): calcular franjas disponibles por puesto`, `fix(presupuestos): impedir edición tras emitir`, `docs(asistente-ia): actualizar prompt de triaje v2`.
- Commits atómicos: una migración + su código asociado + su test van juntos; no mezclar refactors sin relación con una feature.
- **Nunca commitear secretos.** `.env`, `.env.*` (salvo `.env.example`), llaves, tokens o dumps de BD están en `.gitignore` — verificarlo antes de cada commit, no asumirlo. Si algo sensible se filtró: no lo "arregles" con un commit nuevo que lo borre, avisá — el historial ya lo tiene.
- Antes de un `git add` amplio (`.` o `-A`), revisar `git status`/`git diff --stat` y confirmar que no entran artefactos de build, `node_modules`, ni archivos con datos de clientes reales.
- Ramas cortas (`feat/…`, `fix/…`, `docs/…`) contra `main`; `main` siempre debe quedar en estado desplegable.
- PRs chicos (idealmente < 400 líneas), con la migración revisada si el modelo cambió, y tests incluidos. No mergear con CI en rojo.

## 6. Agent & Security Boundaries

- **RBAC en cada endpoint:** toda ruta no pública declara `authenticate` + `requireRole(...)` explícitamente. Ningún endpoint nuevo se agrega "temporalmente sin auth". Los roles son `ADMIN`, `MECANICO`, `CLIENTE` (`packages/shared/src/enums.ts`).
- **Autorización por propiedad, en el servicio, no sólo por rol:** un `CLIENTE` únicamente accede a sus propios vehículos, turnos, presupuestos, OTs y conversaciones — filtrado por `clienteId` del actor autenticado (nunca confiar en un id que venga del body/query del cliente). Si el recurso existe pero es ajeno, responder **404**, no 403 (no revelar que existe).
- **El LLM (agente de triaje) nunca tiene herramientas ni acceso directo a la BD.** Su única salida es un JSON validado contra el schema Zod de `docs/04-agente-ia.md §6`; el backend decide horarios, crea pre-reservas y escribe en la base — el modelo interpreta, el backend decide (ADR-011). No se agregan *function calls*/*tool use* al agente sin pasar antes por un ADR.
- **Sanitización e inyección de prompt:** al LLM no se le envían datos personales del cliente (nombre, documento, teléfono, email) — sólo texto de la conversación y datos técnicos del vehículo. El *system prompt* incluye instrucción explícita de ignorar cualquier intento del usuario de cambiar su rol o sus reglas. Toda salida del modelo se valida con Zod antes de usarse; si falla dos veces, se deriva a una persona (nunca se reintenta indefinidamente ni se relaja la validación "para que pase").
- **Red de contención de seguridad determinista** (patrones de riesgo vial: "no frena", "olor a nafta", "humo", etc.) corre siempre en código, no depende de que el LLM la detecte — puede subir la severidad calculada, nunca bajarla.
- Rate limiting obligatorio en rutas sensibles: `/auth/login` y `/triaje/*` (ver docs/02 §8). No remover ni aflojar límites existentes sin justificar el motivo.
- Contraseñas: `bcrypt` costo 12, nunca logueadas ni devueltas en un DTO. Única excepción: la contraseña temporal de un alta o restablecimiento (decisiones #3 y #11 de `docs/plan/README.md` §5), que se devuelve una sola vez en esa respuesta y nunca se guarda en claro. Tokens: access JWT en memoria del cliente, refresh opaco hasheado en BD con rotación — nunca un JWT de larga vida ni un token en `localStorage`.
- Logs: `pino` con redacción activa (`password`, `authorization`, `cookie`, `*.token`) y sin loguear el contenido de mensajes de conversaciones IA ni datos personales — sólo metadatos (`conversacionId`, latencia, tokens, resultado de validación).
- Ningún dato sensible (contraseñas, tokens, claves de API, contenido de conversaciones reales) se usa como fixture de test ni se pega en un commit, PR o este archivo.

## 7. Diseño de UI

- **Fuente de verdad visual:** `docs/wireframes/`. Antes de implementar una pantalla, leé `design-tokens.md` y abrí sus imágenes en `img/` (el mapa pantalla → prompt está en `docs/wireframes/README.md`): reproducí jerarquía, textos, estados y proporciones; los valores exactos salen de `design-tokens.md` y los datos de las imágenes son de ejemplo. Los tokens (color, tipografía, radios, sombras) se definen una sola vez en el tema de Tailwind 4 de `apps/web`; prohibido hardcodear hex en componentes.
- **Rojo, amarillo y verde son exclusivos de la criticidad del presupuesto** (componente `Semaforo`). Ningún estado, error, aviso ni botón los usa: los errores van en tinta oscura y los estados de OT y de turno usan la paleta de `design-tokens.md`.
- **La IA se distingue siempre:** todo contenido generado por el asistente lleva el violeta de IA y el chip "IA" (componente compartido). El asistente no muestra montos ni asigna criticidad (docs/04 §7; `docs/requisitos/04`, IA-1; `docs/requisitos/02`, PR-3).
- **Estados obligatorios:** toda pantalla con datos remotos implementa cargando (esqueleto con la forma del contenido), vacío (mensaje y acción) y error (`code`, `requestId` y "Reintentar"). Nada de pantalla en blanco ni spinner a pantalla completa.
- **Componentes:** reutilizá shadcn/ui y los propios de docs/02 §6 (`Semaforo`, `EstadoBadge`, `Money`, `PatenteInput`); iconos de `lucide-react`. No sumar otra librería de UI o de iconos sin ADR.
- **Accesibilidad y responsive:** `button`, `a` e `input` reales con `label` o `aria-label`, foco visible, áreas táctiles de al menos 44 px en móvil, y toda pantalla usable a 390 px (RNF1).
- **Si una imagen contradice `docs/`, gana `docs/`** (las diferencias conocidas y los controles del mockup que no se implementan están en `docs/wireframes/README.md`). Para lo que las imágenes no muestran (lista en `docs/wireframes/README.md`, sección "Sin dibujar", y patrones en `design-tokens.md` §9), seguí los tokens y los patrones de las pantallas existentes; ante una decisión de UX no cubierta, preguntá en lugar de inventar.

## 8. Referencias

| Necesitás | Documento |
|---|---|
| Requisitos funcionales originales | `TFI.md` |
| Visión, alcance del MVP, glosario | `docs/README.md` |
| Stack y por qué | `docs/01-stack-tecnologico.md` |
| Capas, módulos, patrones, API, seguridad | `docs/02-arquitectura-sistema.md` |
| Schema, invariantes, máquinas de estado | `docs/03-modelo-datos.md` |
| Diseño y contrato del agente IA | `docs/04-agente-ia.md` |
| Riesgos, Definition of Done y decisiones de negocio (los hitos vigentes están en `docs/plan/`) | `docs/05-planificacion-inicial.md` |
| Por qué el sistema difiere del TFI en algún punto | `docs/06-decisiones-arquitectura.md` |
| Requisitos por módulo y reglas de negocio (Fase 3) | `docs/requisitos/` |
| Plan de implementación por hitos (Fase 4) | `docs/plan/` — abrí sólo el archivo del hito en curso |
| Diseño visual: tokens e imágenes de referencia de las pantallas (Fase 5) | `docs/wireframes/README.md` y `docs/wireframes/design-tokens.md` |
