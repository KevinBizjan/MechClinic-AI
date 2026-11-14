# 02 — Arquitectura del Sistema

## 1. Estilo arquitectónico

**Monolito modular en capas, cliente-servidor desacoplado** (TFI §Arquitectura de software).

- **Cliente:** SPA React que consume una API REST JSON.
- **Servidor:** un único proceso Node/Express dividido en **módulos de dominio**. Cada módulo se organiza internamente en las cuatro capas del TFI: rutas/controladores → servicios → repositorios → BD.
- **Datos:** una sola base PostgreSQL. Las invariantes críticas se garantizan con constraints de la BD.

Un solo artefacto desplegable, transacciones ACID locales y, si algún día hiciera falta, un módulo con límites claros se puede extraer sin reescribir.

## 2. Diagrama de contexto (C4 · nivel 1)

```mermaid
flowchart LR
  cliente([Cliente<br/>móvil / desktop])
  mecanico([Mecánico<br/>tablet en piso])
  admin([Administrador<br/>recepción])
  sistema[[Sistema de Gestión<br/>del Taller]]
  gemini[(Google Gemini API)]
  smtp[(Servidor SMTP)]

  cliente -- "agente IA, turnos, aprobación de presupuestos, historial" --> sistema
  mecanico -- "OTs, presupuestos con semáforo" --> sistema
  admin -- "agenda, capacidad, clientes, catálogo, usuarios" --> sistema
  sistema -- "triaje (JSON estructurado)" --> gemini
  sistema -- "notificaciones" --> smtp
```

## 3. Diagrama de contenedores (C4 · nivel 2)

```mermaid
flowchart TB
  subgraph browser[Navegador]
    spa[SPA React + Vite<br/>Tailwind · TanStack Query]
  end

  subgraph vps[Servidor · Docker Compose]
    caddy[Caddy<br/>TLS automático · archivos estáticos · reverse proxy]
    subgraph apiProc[Contenedor api · Node 24]
      api[API REST Express<br/>monolito modular]
      bus[Event bus in-process<br/>Observer]
      jobs[Jobs node-cron]
    end
  end

  pg[(PostgreSQL 17<br/>Supabase)]
  gemini[(Gemini API)]
  smtp[(SMTP)]

  spa -- "HTTPS · mismo origen" --> caddy
  caddy -- "/ → build estático" --> spa
  caddy -- "/api/* → :3000" --> api
  api --> bus
  api -- "TLS · Drizzle/pg" --> pg
  jobs --> pg
  api -- "HTTPS" --> gemini
  bus -- "email" --> smtp
```

## 4. Capas y reglas de dependencia

```mermaid
flowchart TB
  R[Rutas + Middlewares<br/>auth · roles · validación Zod] --> C[Controladores<br/>HTTP ⇄ DTO]
  C --> S[Servicios<br/>reglas de negocio · transacciones · eventos]
  S --> P[Repositorios<br/>Drizzle · SQL]
  P --> DB[(PostgreSQL)]
  S -. "Facade IA · Factory PDF" .-> X[Adaptadores externos<br/>Gemini · PDFKit · SMTP]
```

Reglas (se verifican en code review; Fase 2 las formaliza en `CLAUDE.md`):

| Capa | Responsabilidad | Prohibido |
|---|---|---|
| **Rutas** | Declarar endpoint, middlewares de autenticación, roles y validación | Lógica de negocio |
| **Controlador** | Traducir `req` → argumentos del servicio → DTO de respuesta; elegir el status HTTP | Acceder a la BD; decidir reglas de negocio |
| **Servicio** | Reglas de negocio, máquinas de estado, autorización por propiedad, abrir transacciones, publicar eventos | Conocer `req`/`res` o Express; escribir SQL |
| **Repositorio** | Consultas y comandos SQL de **un** agregado; recibir el `tx` en curso | Reglas de negocio; llamar a otros repositorios o servicios |

**Entre módulos:** un módulo sólo usa **la API pública del servicio** de otro módulo, nunca su repositorio ni sus tablas. Las dependencias entre módulos son **acíclicas**.

## 5. Módulos del backend

```mermaid
flowchart LR
  auth --> usuarios
  clientesVehiculos[clientes-vehiculos]
  agenda --> clientesVehiculos
  agenda --> catalogo
  triaje[asistente-ia] --> agenda
  triaje --> clientesVehiculos
  triaje --> catalogo
  ot[ordenes-trabajo] --> agenda
  ot --> clientesVehiculos
  presupuestos --> ot
  presupuestos --> catalogo
  historial --> ot
  reportes --> presupuestos
  reportes --> ot
  reportes --> historial
  notificaciones -. "suscripto a eventos" .-> bus((event bus))
```

| Módulo | Responsabilidad | RF |
|---|---|---|
| `auth` | Login, refresh, logout, registro de clientes, `me` | RF7 |
| `usuarios` | Alta/baja de empleados (admin, mecánico), activación | RF7 |
| `clientes-vehiculos` | Clientes, vehículos, titularidades (transferencias) | RF1 |
| `catalogo` | Subsistemas (taxonomía), repuestos, configuración del taller | RF4, RF5, RF6 |
| `agenda` | Puestos, horarios hábiles, bloqueos, **cálculo de disponibilidad**, turnos | RF4 |
| `asistente-ia` | Conversaciones; `triaje/` (fachada de triaje y pre-reserva) y `consulta/` (fachada de sólo lectura sobre el historial, ADR-018) | RF5 |
| `ordenes-trabajo` | Ingreso, transiciones de estado, consumos reales, garantías, estado del motor (inspección de ingreso) | RF2 |
| `presupuestos` | Renglones con semáforo, ítems, emisión, respuesta del cliente | RF6 |
| `historial` | Consultas de solo lectura del historial clínico por vehículo | RF3 |
| `reportes` | Generación de PDF (Factory Method) | RF3, RF6 |
| `notificaciones` | Suscriptores del event bus: notificaciones in-app y email | — |

## 6. Estructura del repositorio

```
gestion-mecanica/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── main.ts                  # arranque: env → container → app.listen → jobs
│   │   │   ├── app.ts                   # construcción de Express (middlewares globales, rutas, errores)
│   │   │   ├── container.ts             # composition root: instancia repos, servicios, facade, bus
│   │   │   ├── config/env.ts            # schema Zod de variables de entorno
│   │   │   ├── db/
│   │   │   │   ├── client.ts            # pool pg + instancia Drizzle (casing snake_case)
│   │   │   │   ├── schema/              # tablas Drizzle, un archivo por módulo
│   │   │   │   ├── migrations/          # SQL generado + custom (EXCLUDE, vistas, triggers)
│   │   │   │   └── seeds/               # subsistemas, puestos, horarios, config, admin, demo
│   │   │   ├── shared/
│   │   │   │   ├── errors/              # AppError y subclases, mapeo de errores de PostgreSQL
│   │   │   │   ├── http/                # middlewares: authenticate, requireRole, validate, errorHandler
│   │   │   │   ├── events/              # EventBus tipado (Observer) + catálogo de eventos
│   │   │   │   ├── time/                # helpers de zona horaria
│   │   │   │   └── types.ts             # Actor, Tx, DbExecutor
│   │   │   ├── modules/
│   │   │   │   └── <modulo>/
│   │   │   │       ├── <modulo>.routes.ts
│   │   │   │       ├── <modulo>.controller.ts
│   │   │   │       ├── <modulo>.service.ts
│   │   │   │       ├── <modulo>.repository.ts
│   │   │   │       ├── <modulo>.mapper.ts       # fila de BD → DTO
│   │   │   │       ├── domain/                  # funciones puras: máquinas de estado, cálculos
│   │   │   │       └── __tests__/
│   │   │   └── jobs/                    # tareas node-cron (SQL idempotente)
│   │   ├── test/                        # helpers de integración (BD de test, factories)
│   │   ├── drizzle.config.ts
│   │   └── Dockerfile
│   └── web/
│       ├── src/
│       │   ├── app/                     # router, providers, layouts por rol
│       │   ├── features/<feature>/      # api.ts (hooks de TanStack Query), components/, pages/
│       │   ├── components/ui/           # componentes shadcn
│       │   ├── components/              # Semaforo, EstadoBadge, Money, PatenteInput…
│       │   └── lib/                     # http client, auth, formateo
│       └── Dockerfile                   # build → imagen Caddy con el dist
├── packages/
│   └── shared/src/
│       ├── enums.ts                     # arrays `as const` → pgEnum de Drizzle y z.enum
│       └── schemas/                     # DTOs Zod por módulo (request y response)
├── infra/
│   ├── Caddyfile
│   └── docker-compose.prod.yml
├── docs/
├── docker-compose.yml                   # dev: postgres:17 + mailpit
├── biome.json
├── pnpm-workspace.yaml
└── TFI.md
```

**Una sola fuente para los enums:** `packages/shared/src/enums.ts` define `ESTADOS_OT = ['PENDIENTE', …] as const`. Drizzle lo usa para `pgEnum`, Zod para `z.enum` y el frontend para los badges. Si se agrega un estado, se toca en un único lugar y la migración lo refleja.

## 7. Aspectos transversales

### 7.1 Ciclo de vida de una request

```
helmet → pino-http (requestId) → express.json({limit:'100kb'}) → rate limit (por ruta)
  → router → authenticate (JWT) → requireRole(...) → validate(Zod: params/query/body)
  → controller → service → repository → mapper (DTO) → res.json
  → [si hay error] errorHandler → respuesta de error estándar
```

### 7.2 Validación

- **Entrada:** todo `body`, `query` y `params` se valida con schemas de `packages/shared`. El controlador recibe datos ya tipados y parseados.
- **Salida:** los controladores devuelven DTOs construidos por un *mapper*, **nunca filas crudas** (evita filtrar `password_hash` u otras columnas internas).
- **Normalización** en el schema: patente → mayúsculas sin espacios ni guiones; email → minúsculas; `trim` en textos.

### 7.3 Errores

Jerarquía `AppError` (`status`, `code`, `message`, `details?`) con subclases `ValidationError` (400), `UnauthorizedError` (401), `ForbiddenError` (403), `NotFoundError` (404), `ConflictError` (409) y `BusinessRuleError` (422). El `errorHandler` también traduce errores de PostgreSQL:

| SQLSTATE | Significado | HTTP / `code` |
|---|---|---|
| `23505` unique_violation | Patente, email o documento duplicado | 409 `DUPLICADO` (con el nombre del constraint) |
| `23P01` exclusion_violation | Turno superpuesto o titularidad solapada | 409 `TURNO_SUPERPUESTO` / `TITULARIDAD_SUPERPUESTA` |
| `23503` foreign_key_violation | Referencia inexistente | 422 `REFERENCIA_INVALIDA` |
| `23514` check_violation | Invariante de dominio violada | 422 `REGLA_VIOLADA` |

Formato único de error:

```json
{ "status": 409, "code": "TURNO_SUPERPUESTO", "message": "El horario elegido ya no está disponible.", "details": null }
```

Los errores inesperados devuelven 500 con un mensaje genérico y el `requestId`; el stack trace sólo va al log.

Otros códigos fijos:
- `VALIDACION` (400) lleva en `details` un error por campo: `[{ "campo": "body.email", "mensaje": "…" }]`.
- `JSON_INVALIDO` (400) y `CUERPO_DEMASIADO_GRANDE` (413, más de 100 kb) los produce `express.json`.
- `BD_NO_DISPONIBLE` (503) lo devuelve `/api/ready`.
- Cada subclase tiene un `code` por defecto (`VALIDACION`, `NO_AUTENTICADO`, `PROHIBIDO`, `NO_ENCONTRADO`, `CONFLICTO`, `REGLA_NEGOCIO`), y un servicio puede reemplazarlo por uno más específico.

### 7.4 Transacciones y concurrencia

- **El servicio define el límite transaccional** con `db.transaction(async (tx) => …)` y pasa `tx` a cada repositorio. Todo método de repositorio acepta un `DbExecutor` (`db` o `tx`).
- **Transiciones de estado:** se lee el agregado con `SELECT … FOR UPDATE` dentro de la transacción, se valida la transición contra la máquina de estados (función pura en `domain/`) y se escribe. Así se evitan carreras del tipo "dos personas aprueban el mismo presupuesto".
- **Reservas de agenda:** no requieren aislamiento `SERIALIZABLE`. El constraint `EXCLUDE` es la garantía final; si dos reservas compiten por el mismo puesto, una recibe `23P01` y el servicio prueba el siguiente puesto libre o responde 409. El mostrador puede mandar `puestoId` (el hueco que tocó en la grilla): se prueba primero, y si no está libre entra otro; un CLIENTE no elige puesto. Cada intento va en un savepoint (un `23P01` aborta la transacción en curso) y toma antes un lock consultivo de transacción sobre el puesto (`TurnosRepository.bloquearPuesto`): sin él, dos `INSERT` en conflicto bajo un `EXCLUDE` pueden terminar en deadlock (`40P01`) en vez de `23P01`, porque cada uno inserta su fila y espera a la del otro. El lock sólo ordena a quienes compiten por el mismo puesto; la garantía sigue siendo el `EXCLUDE`.
- **Efectos que deben ser consistentes van en la misma transacción** (p. ej. finalizar una OT marca su turno como `COMPLETADO`). Los eventos quedan para efectos secundarios no críticos (ver §9.3).

### 7.5 Tiempo y zona horaria

- En la BD, todo instante es `timestamptz` (UTC). Los intervalos de agenda son `tstzrange` semiabiertos `[inicio, fin)`.
- Los horarios hábiles son **hora local** (`time`) interpretada con la zona de `configuracion_taller.zona_horaria` (`America/Argentina/Buenos_Aires`).
- La API intercambia ISO-8601 con offset; el frontend formatea en local. **Prohibido** `new Date('2026-09-12')` sin zona para lógica de negocio: se usan los helpers de `shared/time`.

### 7.6 Dinero

- `numeric(14,2)` en la BD; **nunca** `float`/`real`.
- Los subtotales son **columnas generadas** y los totales son `SUM` en SQL (vista `v_presupuesto_totales`). El cálculo autoritativo vive en la BD.
- En JSON, los montos viajan como **string decimal** (`"125000.50"`). En TypeScript, si hace falta operar, se usa `big.js`.
- Precios con IVA incluido; no hay facturación fiscal en el MVP.

### 7.7 Logs y observabilidad

- pino en JSON, un `requestId` por request (se devuelve en el header `X-Request-Id`).
- `redact`: `password`, `authorization`, `cookie`, `*.token`.
- Métrica mínima para el RNF2: `pino-http` registra `responseTime`; se revisa el p95 por ruta.
- `GET /api/health` (liveness) y `GET /api/ready` (hace `SELECT 1`) para los healthchecks de Docker.

### 7.8 Jobs programados

`node-cron` dentro del proceso de la API (hay una sola instancia). Cada job es **un `UPDATE` idempotente**:

| Job | Frecuencia | Acción |
|---|---|---|
| Expirar pre-reservas | cada 5 min | `PRE_RESERVADO` con `expira_en < now()` → `EXPIRADO` |
| Vencer presupuestos | diario 00:10 | `EMITIDO` con `valido_hasta < current_date` → `VENCIDO` |
| Abandonar conversaciones | cada hora | `ACTIVA`/`TRIAJE_COMPLETO` sin actividad por 24 h → `ABANDONADA` |

Además, la expiración de pre-reservas se ejecuta **también al inicio** de cada cálculo de disponibilidad y de cada reserva, así que un turno vencido nunca bloquea un puesto aunque el job se atrase.

> Si en el futuro hubiera más de una instancia, los jobs se protegen con `pg_try_advisory_lock` o se migran a `pg_cron`.

## 8. Seguridad

| Aspecto | Implementación |
|---|---|
| Contraseñas | `bcrypt`, costo 12. Política mínima: 8+ caracteres. Nunca se loguean ni se devuelven, salvo la contraseña temporal de un alta o restablecimiento: se muestra una sola vez al ADMIN y no se guarda en claro (decisiones #3 y #11 de `docs/plan/README.md` §5). |
| Access token | JWT HS256 (`jose`), vida 15 min, claims `sub`, `rol`, `clienteId?`, `empleadoId?`. Se guarda **sólo en memoria** en el frontend. Viaja en `Authorization: Bearer`. |
| Refresh token | Token opaco aleatorio (32 bytes). En la BD se guarda **su hash SHA-256** (`refresh_tokens`). Cookie `httpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`. Vida 7 días. **Rotación** en cada uso; si se reutiliza uno ya rotado, se revocan todas las sesiones del usuario. |
| CSRF | La API usa Bearer (no es vulnerable a CSRF). La única ruta con cookie (`/auth/refresh`) queda cubierta por `SameSite=Strict` y el mismo origen. |
| Autorización (RBAC) | `requireRole('ADMIN', 'MECANICO')` a nivel de ruta. |
| Autorización por propiedad | En el **servicio**: un `CLIENTE` sólo accede a sus vehículos, turnos, presupuestos, OTs y conversaciones. Las consultas se filtran por `clienteId` del actor; si el recurso es ajeno, se responde **404** (no 403) para no revelar que existe. |
| Transporte | HTTPS por Caddy (Let's Encrypt) + HSTS. TLS obligatorio hacia Supabase (`sslmode=require`). |
| Headers | `helmet` (CSP estricta para la SPA en Caddy, `X-Content-Type-Options`, `frame-ancestors 'none'`). |
| Rate limiting | `/auth/login`: 5 intentos/min por IP+email. `/triaje/*` y `/asistente/consultas/*/mensajes`: 30 mensajes/hora por usuario. General: 300 req/min por IP. |
| Inyección SQL | Sólo consultas parametrizadas (Drizzle). Prohibido concatenar strings de usuario en SQL; en el template `sql` de Drizzle sólo se usan placeholders. |
| Secretos | Sólo en variables de entorno; `.env` en `.gitignore`; `.env.example` versionado. |
| IA | Ver [04 §8](04-agente-ia.md#8-seguridad-y-privacidad): inyección de prompt, minimización de datos personales, validación estricta de la salida. |

## 9. Patrones de diseño (TFI) aplicados

### 9.1 Repository

Un repositorio por agregado. Encapsula Drizzle y **devuelve objetos planos tipados**; el servicio nunca ve SQL.

```ts
// modules/clientes-vehiculos/vehiculos.repository.ts
export class VehiculosRepository {
  constructor(private readonly db: Db) {}

  async buscarPorPatente(patente: string, ex: DbExecutor = this.db) {
    const [fila] = await ex.select().from(vehiculos).where(eq(vehiculos.patente, patente)).limit(1);
    return fila ?? null;
  }

  async crear(datos: NuevoVehiculo, ex: DbExecutor = this.db) {
    const [fila] = await ex.insert(vehiculos).values(datos).returning();
    return fila;
  }
}
```

### 9.2 Facade — subsistema de IA

El controlador de triaje sólo conoce `AgenteTriajeFacade`. Detrás quedan el cliente del LLM, el armado del prompt, la persistencia de la conversación, la validación de la salida, las reglas de seguridad y la agenda.

```ts
export class AgenteTriajeFacade {
  constructor(
    private readonly llm: LlmClient,                 // adaptador: GeminiLlmClient | FakeLlmClient
    private readonly prompts: PromptBuilder,
    private readonly conversaciones: ConversacionesRepository,
    private readonly subsistemas: CatalogoService,
    private readonly agenda: AgendaService,
    private readonly vehiculos: ClientesVehiculosService,
    private readonly eventos: EventBus,
  ) {}

  iniciar(actor: ActorCliente): Promise<ConversacionDTO>;
  procesarMensaje(conversacionId: number, texto: string, actor: ActorCliente): Promise<RespuestaAgenteDTO>;
  reservar(conversacionId: number, inicio: string, actor: ActorCliente): Promise<TurnoDTO>;
}
```

### 9.3 Observer — eventos de dominio

`EventBus` tipado sobre `EventEmitter`. **Reglas:**

1. Los eventos se publican **después del commit** (nunca dentro de la transacción): si hay rollback, no se notifica nada.
2. Los suscriptores sólo producen **efectos secundarios no críticos**: notificación in-app, email, logs. Si uno falla, se loguea el error y la operación principal no se ve afectada.
3. Un método que recibe un `ex` (puede correr dentro de una transacción ajena, como `AgendaService.reservarTurno`) **no** publica: lo hace quien posee la transacción, una vez confirmada.
4. **Refinamiento del TFI:** "actualizar cupos de la agenda" **no** es un efecto de un evento. La disponibilidad se **calcula** desde los turnos (no hay contador de cupos que actualizar) y el cierre del turno al finalizar la OT ocurre **en la misma transacción**. Ver [ADR-010](06-decisiones-arquitectura.md#adr-010--observer-sólo-para-efectos-secundarios-publicados-post-commit).

```ts
export type EventoDominio =
  | { tipo: 'turno.prereservado'; turnoId: number; severidad: Severidad | null } // null: pedido por la web, sin triaje
  | { tipo: 'turno.confirmado'; turnoId: number }
  | { tipo: 'turno.cancelado'; turnoId: number; motivo: string | null; canceladoPor: 'CLIENTE' | 'TALLER' }
  | { tipo: 'turno.reprogramado'; turnoId: number }
  | { tipo: 'triaje.derivado'; conversacionId: number }
  | { tipo: 'presupuesto.emitido'; presupuestoId: number; otId: number }
  | { tipo: 'presupuesto.respondido'; presupuestoId: number; estado: EstadoPresupuesto }
  | { tipo: 'ot.estado_cambiado'; otId: number; desde: EstadoOT; hacia: EstadoOT };

// uso en un servicio
const p = await this.db.transaction(async (tx) => { /* validar transición y persistir */ });
this.eventos.publicar({ tipo: 'presupuesto.emitido', presupuestoId: p.id, otId: p.otId }); // post-commit
```

### 9.4 Factory Method — reportes PDF

```ts
export type TipoReporte = 'PRESUPUESTO' | 'ORDEN_TRABAJO' | 'HISTORIAL_CLINICO';

abstract class ReportePdf<T> {
  generar(datos: T, destino: NodeJS.WritableStream): void {
    const doc = new PDFDocument({ size: 'A4', margin: 40 });
    doc.pipe(destino);
    this.encabezado(doc, datos);   // logo, datos del taller, título
    this.cuerpo(doc, datos);       // lo implementa cada subclase
    this.pie(doc);                 // numeración, fecha de emisión
    doc.end();
  }
  protected abstract cuerpo(doc: PDFKit.PDFDocument, datos: T): void;
  // encabezado() y pie() comunes (Template Method)
}

export const ReporteFactory = {
  crear(tipo: TipoReporte): ReportePdf<unknown> {
    switch (tipo) {
      case 'PRESUPUESTO': return new PresupuestoSemaforoPdf();
      case 'ORDEN_TRABAJO': return new OrdenTrabajoPdf();
      case 'HISTORIAL_CLINICO': return new HistorialClinicoPdf();
    }
  },
};
```

- Los PDFs se generan **a demanda** y se transmiten en *streaming* (`Content-Type: application/pdf`); no se almacenan. Son reproducibles porque los ítems guardan una **copia** de la descripción y el precio al momento de cotizar, y un presupuesto emitido es inmutable.
- Semáforo en PDF: las fuentes estándar de PDFKit **no** tienen emojis. Los indicadores 🔴🟡🟢 se dibujan como **círculos vectoriales** de color más la etiqueta de texto (también por accesibilidad e impresión en blanco y negro).

## 10. API REST

### 10.1 Convenciones

- Base: `/api/v1`. Recursos en plural y en `kebab-case`. JSON en `camelCase`.
- CRUD con `GET`/`POST`/`PATCH`; **no** hay `DELETE` de registros transaccionales. Las únicas bajas físicas son de configuración de la agenda (franjas de `horarios-habiles` y `bloqueos`), que ningún otro registro referencia.
- **Las transiciones de estado son comandos explícitos**, no un `PATCH` del campo `estado`: `POST /ordenes-trabajo/:id/finalizar`. Cada comando valida la máquina de estados y registra quién lo ejecutó.
- Paginación: `?page=1&pageSize=20` → `{ "data": [...], "meta": { "page": 1, "pageSize": 20, "total": 134 } }`.
- Fechas en ISO-8601; montos como string decimal; ids numéricos.

### 10.2 Mapa de recursos (alto nivel — la Fase 3 detalla cada módulo)

| Recurso | Endpoints principales | Roles |
|---|---|---|
| Auth | `POST /auth/login` · `/auth/refresh` · `/auth/logout` · `/auth/registro` · `GET /auth/me` | público / autenticado |
| Usuarios | `GET/POST/PATCH /usuarios` · `POST /usuarios/:id/{desactivar,reactivar,restablecer-password}` | ADMIN |
| Clientes | `GET/POST/PATCH /clientes` · `GET /clientes/:id/vehiculos` | ADMIN, MECANICO (lectura) |
| Vehículos | `GET/POST/PATCH /vehiculos` · `GET /vehiculos?patente=` · `POST /vehiculos/:id/transferir` | ADMIN; CLIENTE sólo los propios |
| Historial | `GET /vehiculos/:id/historial` · `GET /vehiculos/:id/historial.pdf` · `GET /vehiculos/:id/proximos-servicios` | todos (CLIENTE sólo los propios) |
| Intervalos de mantenimiento | `GET/POST/PATCH /intervalos-mantenimiento` | ADMIN |
| Catálogo | `GET /subsistemas` · `GET/POST/PATCH /repuestos` · `GET/PATCH /configuracion` | lectura: autenticado (un CLIENTE ve sólo contacto y reglas de la agenda en `/configuracion`); escritura: ADMIN |
| Agenda | `GET/POST/PATCH /puestos` · `GET/POST/DELETE /horarios-habiles` · `GET/POST/DELETE /bloqueos` · `POST /bloqueos/vista-previa` · `GET /disponibilidad?desde&hasta&subsistema` | ADMIN escribe y lee la configuración; MECANICO la lee (grilla del taller) |
| Turnos | `GET/POST /turnos` · `GET /turnos/:id` · `POST /turnos/:id/{confirmar,cancelar,reprogramar,marcar-ausente}` | ADMIN; MECANICO lee; CLIENTE pide, ve y cancela los propios |
| Triaje IA | `POST /triaje/conversaciones` · `POST /triaje/conversaciones/:id/mensajes` · `GET /triaje/conversaciones/:id` · `POST /triaje/conversaciones/:id/reserva` | CLIENTE |
| Consulta IA | `POST /asistente/consultas` · `POST /asistente/consultas/:id/mensajes` · `GET /asistente/consultas/:id` | CLIENTE |
| OTs | `GET/POST /ordenes-trabajo` · `POST /ordenes-trabajo/:id/{pausar-espera-repuestos,reanudar,finalizar,entregar,cancelar}` · `GET/POST/PATCH /ordenes-trabajo/:id/items` · `GET/POST /ordenes-trabajo/:id/items/:itemId/adjuntos` · `POST /ordenes-trabajo/:id/items/:itemId/notas-correccion` · `PUT /ordenes-trabajo/:id/estado-motor` · `GET /ordenes-trabajo/:id/pdf` | ADMIN, MECANICO; CLIENTE lectura propia; las notas de corrección, sólo ADMIN |
| Presupuestos | `POST /ordenes-trabajo/:id/presupuestos` · `GET /presupuestos/:id` · `…/renglones` · `…/renglones/:id/items` · `POST /presupuestos/:id/{emitir,anular}` · `POST /presupuestos/:id/respuesta` · `GET /presupuestos/:id/pdf` | MECANICO/ADMIN edita; CLIENTE responde |
| Notificaciones | `GET /notificaciones` (con `meta.noLeidas` para la campana) · `POST /notificaciones/:id/leer` · `POST /notificaciones/leer-todas` | autenticado; siempre las propias |

## 11. Flujo principal de negocio

```mermaid
sequenceDiagram
  autonumber
  actor C as Cliente
  participant IA as Agente IA (Facade)
  participant AG as Agenda
  actor A as Admin
  actor M as Mecánico
  participant OT as Órdenes de Trabajo
  participant PR as Presupuestos

  C->>IA: describe la falla en lenguaje natural
  IA->>IA: extrae ficha (vehículo, síntomas, subsistema, severidad)
  IA->>AG: disponibilidad(duración según subsistema)
  AG-->>C: opciones de horario
  C->>IA: elige horario
  IA->>AG: turno PRE_RESERVADO + triaje (1 transacción)
  A->>AG: confirma turno → CONFIRMADO
  C->>A: llega al taller
  A->>OT: recepción: OT PENDIENTE (km, motivo) · turno → INGRESADO
  M->>PR: inspección en fosa → presupuesto BORRADOR (renglones 🔴🟡🟢 + ítems)
  M->>PR: emitir → EMITIDO (inmutable, PDF)
  PR-->>C: notificación "presupuesto listo"
  C->>PR: aprueba/rechaza cada renglón → APROBADO / APROBADO_PARCIAL
  PR->>OT: (misma transacción) OT → EN_REPARACION + ítems aprobados copiados a la OT
  M->>OT: registra consumos reales y garantías → FINALIZADO (turno → COMPLETADO)
  A->>OT: entrega → ENTREGADO
  OT-->>C: historial clínico actualizado + PDF
```

## 12. Frontend

- **Organización por feature** (`features/agenda`, `features/presupuestos`, …); cada feature expone sus hooks de datos en `api.ts` (`useTurnos`, `useEmitirPresupuesto`) sobre TanStack Query.
- **Rutas por rol** con layouts separados:
  - `/cliente/*` — mis vehículos, asistente IA, mis turnos, presupuestos para aprobar, historial. **Diseñado primero para móvil.**
  - `/taller/*` — agenda del día (grilla puestos × franjas), recepción, OTs, editor de presupuestos. **Pensado para tablet.**
  - `/admin/*` — configuración, puestos, horarios, bloqueos, usuarios, catálogo.
- **Autenticación:** el access token vive en memoria (en un módulo `auth`), nunca en `localStorage`. El cliente HTTP adjunta el Bearer; ante un 401 llama a `/auth/refresh` **una sola vez** (single-flight, las requests concurrentes esperan la misma promesa) y reintenta. Al recargar la página, el primer paso es un refresh silencioso.
- **Formularios:** React Hook Form + `zodResolver(schemaCompartido)`.
- **Componentes de dominio reutilizables:** `<Semaforo criticidad />`, `<EstadoBadge estado />`, `<Money value />`, `<PatenteInput />`, `<ChatAgente />` (burbujas + botones de respuesta rápida para elegir vehículo y horario).
- **Totales del presupuesto** en el editor: vista previa local; el valor autoritativo es el que devuelve la API.

### 12.1 Mapa de rutas

Un único marco parametrizado por el rol de la sesión (design-tokens §6): un ADMIN ve su menú también en `/taller/*`. Todas las rutas de M2 a M7 están implementadas (`apps/web/src/app/router.tsx`); sólo falta M8 (modo consulta del asistente).

| Ruta | Pantalla | Roles | Hito |
|---|---|---|---|
| `/login` · `/registro` | Ingreso y registro de cliente | público | M2-P5 |
| `/admin` | Panel del taller | ADMIN | M4 en adelante |
| `/admin/agenda` | Agenda y horarios (puestos, horarios, bloqueos) | ADMIN | M4-P6 |
| `/admin/usuarios` | Usuarios | ADMIN | M2-P7 |
| `/admin/catalogo/intervalos` | Intervalos de servicio | ADMIN | M6-P7 |
| `/taller` | Panel del taller | MECANICO, ADMIN | M4 en adelante |
| `/taller/agenda` | Agenda y puestos (grilla del día) | MECANICO, ADMIN | M4-P7 |
| `/taller/ordenes` · `/taller/ordenes/:id` | Tablero y detalle de órdenes | MECANICO, ADMIN | M5-P6 |
| `/taller/presupuestos` | Editor de presupuestos | MECANICO, ADMIN | M5-P7 |
| `/taller/clientes` · `/taller/vehiculos/:id` | Clientes y vehículos (el menú lo muestra sólo al ADMIN) | ADMIN; MECANICO lectura | M3-P4 y M3-P5 |
| `/taller/historial` · `/taller/vehiculos/:id/historial` | Historial clínico: se elige el vehículo por patente y se abre su cronología | MECANICO, ADMIN | M6-P6 |
| `/cliente` | Mi panel (en móvil redirige a `/cliente/vehiculos`) | CLIENTE | M3-P6 y M5-P8 |
| `/cliente/vehiculos` | Mis vehículos | CLIENTE | M3-P6 |
| `/cliente/turnos` | Mis turnos, con el pedido de turno al lado en escritorio | CLIENTE | M4-P8 |
| `/cliente/turnos/nuevo` | Pedir turno sin asistente, en su propia pantalla (celular; en escritorio lleva a `/cliente/turnos`) | CLIENTE | M4-P8 |
| `/cliente/presupuestos` · `/cliente/historial` · `/cliente/vehiculos/:id/historial` | Presupuestos e historial propios (con selector si tiene más de un vehículo) | CLIENTE | M5-P8 · M6-P6 |
| `/avisos` | Notificaciones, para el celular (en escritorio las abre la campana del header) | ADMIN, MECANICO, CLIENTE | M4-P8 |
| `/cliente/asistente` | Asistente IA (triaje y consulta) | CLIENTE | M7-P7 y M8-P3 |
| `/cliente/cuenta` | Mi cuenta: datos, cambio de contraseña y cierre de sesión | CLIENTE | M2-P5 (mínima) y M3-P6 (DNI) |

`/taller/asistente` figuraba en el menú de las imágenes, pero ningún prompt del plan la implementa: M7-P7 y M8-P3 sólo cubren `/cliente/asistente`. Se sacó del menú y del router (M7): no hay ningún requisito del TFI que pida una vista de IA para el taller, y una sección "no disponible" en el menú real no aporta nada. Si en algún momento el equipo quiere que el mecánico vea ahí las conversaciones que el asistente derivó, es una tarea nueva, con su propio ADR si cambia el alcance del agente.

## 13. Despliegue

```mermaid
flowchart LR
  dev[Push a main] --> ci[GitHub Actions<br/>lint · typecheck · tests · build]
  ci --> img[Imágenes Docker<br/>api · web-caddy]
  img --> vps[VPS · docker compose pull && up -d]
  vps --> mig[Entrypoint API:<br/>drizzle migrate → node dist/main.js]
```

- **Dev:** `docker compose up -d` levanta `postgres:17`, `mailpit` y `rustfs` (almacenamiento S3 local, Fase 3; ver ADR-021); `pnpm dev` corre la API (`tsx watch`) y Vite (con proxy `/api` → `:3000`, así no hace falta CORS tampoco en dev).
- **Prod:** `infra/docker-compose.prod.yml` con dos servicios, `caddy` (imagen con el `dist/` de la SPA + `Caddyfile`) y `api`, ambos con `restart: unless-stopped` y healthcheck. La BD es Supabase (externa).
- **Migraciones:** se aplican en el entrypoint de la API antes de arrancar. Es válido porque hay una única instancia; las migraciones deben ser *forward-only* y compatibles hacia atrás.
- **Backups:** además de los de Supabase, un `pg_dump` diario comprimido a almacenamiento externo (el plan gratuito de Supabase no ofrece restauración a un punto en el tiempo).
- **Imagen de la API:** multi-stage sobre `node:24-slim` (Debian, para que `bcrypt` use binarios precompilados), usuario no root, sólo dependencias de producción. El código es un bundle de esbuild (`apps/api/scripts/build.ts`) porque `tsc` no puede emitirlo: imports sin extensión y `@taller/shared` exporta TypeScript fuente, así que se empaqueta y el resto de las dependencias queda externo. Archivos y pasos manuales del deploy: [`infra/README.md`](../infra/README.md).

## 14. Estrategia de pruebas

| Nivel | Qué cubre | Herramienta | Criterio |
|---|---|---|---|
| **Unitario (dominio)** | Funciones puras: máquinas de estado, cálculo de franjas disponibles, normalización de patentes, merge de la ficha IA, reglas de seguridad del triaje | Vitest | Cobertura ≥ 90 % en `domain/` |
| **Integración (API + BD real)** | Endpoints completos contra PostgreSQL de test: constraints (`EXCLUDE`, `UNIQUE`), autorización por rol y propiedad, transacciones | Vitest + Supertest + contenedor PostgreSQL | Cada RF con al menos su camino feliz y sus reglas críticas |
| **IA (offline)** | Precisión del triaje sobre un dataset etiquetado | Script `pnpm eval:triaje` | Ver [04 §11](04-agente-ia.md#11-evaluación-y-calidad) |
| **IA (offline)** | Clasificación del modo consulta (sin dato inventado, acción siempre rechazada) sobre un dataset etiquetado | Script `pnpm eval:consulta` | Ver [requisitos/04 §6](requisitos/04-agente-ia-casos-uso.md#6-reglas-de-validación-de-negocio), IA-6 |
| **E2E** | 3 flujos críticos: agendar con el agente, presupuestar y aprobar, historial + PDF | Playwright | Deben pasar antes de cada release |

- En los tests unitarios y de integración el LLM se reemplaza por `FakeLlmClient` (respuestas fijas): **no** se hacen llamadas a Gemini en CI.
- Base de test: se aplican las migraciones una vez; cada test corre dentro de una transacción que se revierte al final, o se hace `TRUNCATE` por suite.

## 15. Trazabilidad de los RNF

| RNF | Cómo se cumple | Cómo se verifica |
|---|---|---|
| RNF1 Responsive | Tailwind *mobile-first*; cliente pensado para móvil y taller para tablet | Playwright con viewports 390 px y 1280 px |
| RNF2 < 2 s | Índices en FKs y búsquedas, paginación, agregaciones en SQL, sin N+1 | p95 por ruta en logs; tests de carga livianos. **Excepción explícita:** las respuestas del LLM (2–8 s típicos) quedan fuera del RNF2; la UI muestra "escribiendo…" |
| RNF3 Seguridad | bcrypt, HTTPS (Caddy), JWT + refresh rotativo, RBAC + propiedad, rate limit | Tests de integración de autorización; revisión de headers |
| RNF4 Disponibilidad | Contenedores con `restart` y healthcheck; BD gestionada; backups | Healthchecks y monitoreo de uptime externo (p. ej. UptimeRobot sobre `/api/health`) |
