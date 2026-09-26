# 05 — Planificación Inicial

> **Documento histórico (Fases 1–2).** El plan de implementación vigente, con hitos M0–M9, prompts y responsables, está en [`plan/README.md`](plan/README.md); la numeración de hitos de este documento (M0–M7) **no** es la de `plan/`.
> - **Siguen vigentes:** §4.2 (*Definition of Done*), §5 (riesgos) y §6 (decisiones de negocio abiertas, origen de la numeración de [`plan/README.md §5`](plan/README.md#5-decisiones-de-negocio-pendientes-gates)).
> - **Reemplazados por `plan/`:** §2 (Sprint 0) y §3 (hitos). Se conservan como referencia.

Este documento define **cómo arrancar** el proyecto y el orden macro de construcción. El plan detallado de trabajo, con estimaciones y calendario, se hará en la **Fase 4**.

## 1. Estrategia de construcción

- **Esqueleto ejecutable primero (*walking skeleton*):** antes de construir funcionalidad, un "hola mundo" autenticado recorre todas las capas (SPA → Caddy → API → PostgreSQL) y **se despliega en el entorno real**. Los problemas de infraestructura (TLS, cookies, conexión a Supabase, Docker) aparecen en la semana 1, no en la última.
- **Rebanadas verticales:** cada hito entrega un flujo completo (migración + API + UI + tests) que se puede demostrar, no una capa aislada.
- **Los riesgos técnicos se atacan temprano:** el *spike* de Gemini con salida estructurada y el `EXCLUDE` de la agenda se validan en el Sprint 0.

## 2. Sprint 0 — Fundación

| # | Tarea | Resultado verificable |
|---|---|---|
| 0.1 | Repositorio git, `pnpm-workspace.yaml`, `apps/api`, `apps/web`, `packages/shared`, TypeScript `strict`, Biome, `.editorconfig`, `.env.example` | `pnpm lint` y `pnpm typecheck` pasan en limpio |
| 0.2 | `docker-compose.yml` de desarrollo: `postgres:17` (con volumen) + `mailpit` | `docker compose up -d` y conexión exitosa con `psql` |
| 0.3 | API base: Express 5, `config/env.ts` (Zod), pino, helmet, `errorHandler`, `/api/health`, `/api/ready`, `container.ts` | `curl /api/ready` → 200 |
| 0.4 | Drizzle: `client.ts`, `drizzle.config.ts`, migración `0001` (extensiones, enums, `usuarios`, `empleados`, `clientes`, `refresh_tokens`, `configuracion_taller`, trigger `set_actualizado_en`) y seed del admin | `pnpm db:migrate && pnpm db:seed` sobre una BD vacía |
| 0.5 | `packages/shared`: `enums.ts` y primeros schemas (auth) consumidos por la API y la web | Cambiar un enum rompe el typecheck en ambos lados |
| 0.6 | Web base: Vite + React 19 + Tailwind 4 + shadcn/ui + React Router + TanStack Query; layouts por rol; proxy `/api` | Pantalla de login responsive |
| 0.7 | **Auth completa de punta a punta:** login, refresh rotativo, logout, `me`, guard de rutas por rol, cliente HTTP con refresh *single-flight* | Test de integración de auth + login manual desde el móvil |
| 0.8 | CI en GitHub Actions: install → lint → typecheck → tests (con un *service* de PostgreSQL) → build de imágenes | PR con check en verde obligatorio para mergear |
| 0.9 | Dockerfiles (API multi-stage, web → imagen Caddy), `infra/docker-compose.prod.yml`, `Caddyfile` | Esqueleto desplegado con HTTPS en el dominio real |
| 0.10 | Proyecto Supabase: verificar `citext` y `btree_gist`, conexión TLS por *session pooler* o conexión directa, y usuario de BD de la app sin privilegios de superusuario | Migraciones aplicadas en Supabase |
| 0.11 | **Spike IA:** script aislado que llama a Gemini con el schema de salida (§6 del doc 04) sobre 10 frases de prueba | JSON válido y latencia medida; resultado documentado |
| 0.12 | **Spike agenda:** migración con `turnos` + `EXCLUDE` y un test de dos inserciones concurrentes superpuestas | La segunda falla con `23P01` y la API responde 409 |

**Criterio de salida del Sprint 0:** un usuario inicia sesión en la URL pública con HTTPS, el CI está en verde y los dos spikes están resueltos.

## 3. Hitos (orden por dependencias)

> **Reemplazado por la Fase 4:** el plan vigente, con hitos M0–M9, prompts para Claude Code y responsables, está en [`plan/README.md`](plan/README.md). Esta sección queda como referencia de la planificación original.

```mermaid
flowchart LR
  M0[M0 Fundación<br/>Sprint 0] --> M1[M1 Clientes y vehículos<br/>RF1 · RF7 completo]
  M1 --> M2[M2 Agenda y capacidad<br/>RF4]
  M1 --> M3[M3 OT y recepción<br/>RF2]
  M2 --> M3
  M3 --> M4[M4 Presupuestos + semáforo<br/>RF6 + PDF]
  M4 --> M5[M5 Historial clínico<br/>RF3 + PDF]
  M2 --> M6[M6 Agente IA<br/>RF5]
  M1 --> M6
  M5 --> M7[M7 Endurecimiento<br/>RNF · E2E · deploy final]
  M6 --> M7
```

| Hito | Alcance | Demo de cierre |
|---|---|---|
| **M0** | Sprint 0 | Login en producción con HTTPS |
| **M1** | Gestión de empleados; clientes y vehículos (patente, VIN, motor); titularidades y transferencias; registro de clientes; autorización por propiedad | El admin da de alta un cliente con su vehículo; el cliente se registra y ve sólo lo suyo |
| **M2** | Puestos, horarios hábiles, bloqueos, configuración, cálculo de disponibilidad, turnos de mostrador, grilla puestos × franjas, job de expiración | Intentar un sobreturno → rechazado; un feriado bloquea la agenda |
| **M3** | Recepción desde un turno o sin turno; OT con estados, historial de estados, asignación de mecánico, consumos y garantías; tablero del taller | Un vehículo ingresa y recorre PENDIENTE → … → ENTREGADO |
| **M4** | Editor de presupuesto (renglones + ítems + semáforo), totales con la vista SQL, emisión inmutable, respuesta del cliente por renglón, paso automático de la OT a EN_REPARACION, notificaciones (Observer), PDF con semáforo (Factory) | El mecánico cotiza, el cliente aprueba en parte desde el móvil y descarga el PDF |
| **M5** | Historial clínico por patente con garantías calculadas; PDF del historial y de la OT | Consulta de una patente con 3 servicios y una garantía vigente |
| **M6** | Facade del agente, prompt v1, contrato Zod, reglas de seguridad, oferta de horarios, pre-reserva, derivación, dataset y `eval:triaje`, UI de chat | Un cliente describe una falla y queda pre-reservado; un caso crítico muestra el aviso de seguridad |
| **M7** | E2E con Playwright, revisión de rendimiento (p95), seguridad (headers, rate limits), backups, monitoreo, seeds de demo, manual de despliegue | Ensayo completo de la defensa sobre producción |

> M6 depende sólo de M1 y M2, así que puede desarrollarse **en paralelo** con M3–M5 si hay más de una persona trabajando.

## 4. Flujo de trabajo y calidad

### 4.1 Git

- **Trunk-based:** `main` siempre desplegable; ramas cortas `feat/…`, `fix/…`, `docs/…` que se integran por PR.
- **Conventional Commits** (`feat(agenda): calcular franjas disponibles`).
- PR chico (idealmente < 400 líneas), con descripción, tests y, si cambia el modelo, la migración revisada.

### 4.2 Definition of Done (por historia)

- [ ] Migración *forward-only* revisada; el schema de Drizzle y el DDL de referencia (doc 03) coinciden.
- [ ] Schemas Zod en `packages/shared` usados por la API y la web.
- [ ] Reglas de negocio en el servicio o en `domain/`; nada de lógica en controladores ni repositorios.
- [ ] Tests: unitarios del dominio y de integración del endpoint (camino feliz + autorización + regla crítica).
- [ ] UI responsive, verificada a 390 px y a 1280 px.
- [ ] Errores con `code` estándar; sin `console.log`; sin datos sensibles en los logs.
- [ ] CI en verde; documentación actualizada si cambió una decisión (con su ADR).

### 4.3 Pipeline de CI

```
pnpm install --frozen-lockfile
pnpm biome ci
pnpm -r typecheck
pnpm -r test            # Vitest; integración contra el service postgres:17 de GitHub Actions
pnpm -r build
docker build (api, web)  # push a GHCR sólo en main
```

## 5. Riesgos y mitigaciones

| Riesgo | Prob. | Impacto | Mitigación |
|---|---|---|---|
| Variabilidad o regresiones del LLM (clasificación incorrecta, JSON inválido) | Media | Alto | Salida estructurada + Zod + reglas deterministas + dataset de evaluación con umbrales + camino alternativo sin IA |
| Cambios de modelo o *deprecations* de Gemini | Media | Medio | Modelo configurable por env; adaptador `LlmClient`; volver a correr `eval:triaje` antes de cambiar |
| **Pausa de un proyecto Supabase gratuito por inactividad** (justo en la defensa) | Alta | Alto | Plan pago durante la defensa, o actividad programada (el healthcheck `/api/ready` consulta la BD) + `pg_dump` listo para restaurar localmente |
| Errores de zona horaria en la agenda | Media | Alto | `timestamptz` + helpers únicos de tiempo + tests con fechas fijas y límites de franja |
| Crecimiento del alcance (inventario, facturación, WhatsApp) | Alta | Alto | Fuera de alcance explícito (README); todo agregado entra por ADR |
| Complejidad del `EXCLUDE` con Drizzle | Baja | Medio | Migración SQL custom; validado en el spike 0.12 |
| Cambios de requisitos del taller real | Media | Medio | Parámetros en `configuracion_taller`, taxonomía en BD, hitos demostrables para validar temprano |

## 6. Decisiones abiertas para la Fase 3 (reglas de negocio)

Estas preguntas afectan reglas, no la arquitectura. El modelo ya las soporta; hay que fijar el comportamiento.

1. **Ocupación del puesto:** ¿el turno reserva el puesto sólo durante el bloque estimado (y el vehículo espera en playa entre bloques), o durante toda la estadía? *Recomendación:* sólo el bloque; si hace falta más tiempo, se extiende el turno o se agenda uno nuevo.
2. **Confirmación de pre-reservas:** ¿las confirma siempre el admin, o se confirman solas cuando la severidad es BAJA/MEDIA y hay capacidad holgada? Vencimiento por defecto: 24 h.
3. **Vinculación de una cuenta web con un cliente de mostrador** (mismo DNI): ¿cómo se verifica la identidad para no permitir que alguien tome la ficha de otro? *Recomendación:* código de vinculación que entrega el taller, o validación por el admin.
4. ✅ **Resuelto en Fase 3** — [`docs/requisitos/03-historial-clinico.md` H-4](requisitos/03-historial-clinico.md): sí, el técnico completo; el nombre del responsable en OTs anteriores a la titularidad actual sólo lo ven ADMIN/MECANICO, no el nuevo titular.
5. ✅ **Resuelto en Fase 3** — [`docs/requisitos/02-ordenes-trabajo.md` OT-6](requisitos/02-ordenes-trabajo.md): rechazo total → la OT pasa a `CANCELADA`; si el taller quiere cobrar el diagnóstico, debe cargarlo como renglón propio antes de emitir.
6. **Cancelación por el cliente:** ¿con qué anticipación mínima? ¿hay penalización por ausencias repetidas?
7. **Garantías por defecto:** ¿meses y km por tipo de trabajo o por subsistema? ¿las carga el mecánico en cada ítem?
8. **Aprobación fuera del sistema:** si el cliente aprueba por teléfono, el admin registra la respuesta (queda `respondido_por`). ¿Se requiere algún respaldo adicional?
9. ✅ **Resuelto en Fase 3** — [`docs/requisitos/01-vehicular-clientes.md` V-3](requisitos/01-vehicular-clientes.md): se permite sólo con nota obligatoria y confirmación de un ADMIN (nunca un MECANICO).
10. ✅ **Resuelto en Fase 3** — [`docs/requisitos/02-ordenes-trabajo.md` PR-4](requisitos/02-ordenes-trabajo.md): una única tarifa horaria en `configuracion_taller`; cada ítem guarda su precio como snapshot.
