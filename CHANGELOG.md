# Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versiones según
[SemVer](https://semver.org/lang/es/). Generado a partir de los [Conventional Commits](https://www.conventionalcommits.org/)
del historial (`git log`); el detalle de cada hito está en [`docs/plan/`](docs/plan/) y la trazabilidad
contra el TFI en [`docs/plan/trazabilidad-tfi.md`](docs/plan/trazabilidad-tfi.md).

## [Unreleased]

### Added

- **Paneles de inicio** (M2-P4, M3-P6): el panel del taller (pre-reservas, órdenes abiertas, presupuestos en
  espera con sus totales por criticidad y el triaje del asistente con "Confirmar turno") y "Mi panel" del
  cliente (orden en curso con sus pasos, próximo turno y próximos servicios), con estados de carga, vacío y error.
- **Anular un presupuesto emitido** desde su pantalla (MECANICO, ADMIN), con confirmación (PR-1).

### Changed

- **Triaje del asistente**: no ofrece horarios con un mensaje vago; pide "desde cuándo" antes de cerrar salvo
  que el caso sea crítico (prompt `triaje.v2`, `listaParaAgendar`).

### Removed

- Código sin uso: el placeholder `PaginaEnConstruccion` y el componente `ui/card`.

## [1.0.0] — 2026-11-07

Primera versión: los 7 requisitos funcionales y los 4 no funcionales del TFI, más dos extras (agente de
consulta y estado del motor).

### Added

- **RF7 — Control de acceso y roles** (M2): login, refresh rotativo con detección de reuso, logout, registro
  de clientes, guards `authenticate`/`requireRole`, gestión de empleados con contraseña temporal, SPA con
  tema, marco por rol y estados de carga/vacío/error.
- **RF1 — Clientes y vehículos** (M3): alta, edición y habilitación de acceso web de clientes; alta,
  normalización de patente/VIN y transferencia de titularidad de vehículos.
- **RF4 — Agenda y capacidad** (M4): puestos, horarios hábiles y bloqueos; cálculo de franjas disponibles;
  reserva y comandos de turnos (confirmar, cancelar, reprogramar, marcar ausente); notificaciones por correo
  y jobs programados (expirar pre-reservas, vencer presupuestos, abandonar conversaciones — ADR-015).
- **RF2 / RF6 — Órdenes de trabajo y presupuestos con semáforo** (M5): máquinas de estado de OT y
  presupuesto; recepción, estado del motor (extra), editor de presupuesto con semáforo 🔴🟡🟢, emisión,
  respuesta del cliente (aprobación por renglón) y respuesta telefónica registrada por el ADMIN; PDFs reales
  con PDFKit (Factory + Template Method); avisos de presupuesto emitido y vehículo listo.
- **RF3 — Historial clínico** (M6): adjuntos en S3 (RustFS en dev/CI, Supabase Storage en producción —
  ADR-019/ADR-021), notas de corrección, cronología por patente con la regla H-4 (no se revela el titular
  anterior), próximos servicios por km/tiempo y PDF.
- **RF5 — Agente de triaje** (M7): adaptador `LlmClient` (Gemini real + `FakeLlmClient` para dev/tests),
  dominio determinista (reglas de seguridad, completitud, máquina de estados), prompt v1, Facade de triaje,
  reserva real (alta de vehículo + triaje + turno `PRE_RESERVADO` en una transacción), chat `ChatAgente`
  mobile-first y evaluación del prompt contra el modelo real (`eval:triaje`).
- **Extra — Agente de consulta de historial** (M8, ADR-018): `AgenteConsultaFacade` de sólo lectura
  (clasificación de intención + redacción acotada a los datos que ya autorizó el backend, sin inventar
  fechas ni kilometrajes); pestaña "Consultar mi vehículo" con fuentes, tarjetas de mantenimiento y
  redirección a triaje o a contacto con el taller; evaluación del prompt contra el modelo real
  (`eval:consulta`).
- **RNF1 / RNF2 — Responsividad y rendimiento** (M9-P1, M9-P2): suite E2E con Playwright (3 flujos críticos,
  390 px y 1280 px); seed de volumen (2.000 clientes, 3.000 vehículos, 10.000 OT, 20.000 turnos) y medición
  de p95 de las rutas más usadas.
- **RNF3 — Seguridad** (M9-P3): matriz de autorización automatizada sobre todas las rutas registradas × los
  3 roles + anónimo, con un inventario que se verifica contra el propio código fuente; tests de rate limit,
  cookies de refresh y ausencia de datos sensibles en los DTOs y en los logs.
- **RNF4 — Disponibilidad y backups** (M9-P4): `pg_dump` diario comprimido con retención de 14 días hacia el
  almacenamiento S3 existente; procedimiento de restauración verificado contra una base local; runbook de
  deploy, rollback, restauración y rotación de secretos en `infra/README.md`.
- Datos y guion de demostración para la presentación (M9-P5).

### Fixed

- `notificaciones`: el aviso de "vehículo listo" no esperaba la promesa del envío (quedaba huérfana).
- `presupuestos`: el cliente dueño no podía leer su propio presupuesto.
- `web`: ruta `/taller/asistente` sin implementación, sacada del menú y del router.
- `e2e`: `JWT_ACCESS_SECRET` de los E2E generado al azar en vez de hardcodeado.
- `wireframes`: URL de tipografías y filtros de las fuentes del mockup.

### Infraestructura

- Monorepo pnpm, Biome, CI con Postgres de servicio (M0).
- Imágenes Docker, Caddy (HSTS, CSP, `frame-ancestors 'none'`) y `docker-compose.prod.yml`, publicadas en
  GHCR en cada push a `main` (M2-P8).
