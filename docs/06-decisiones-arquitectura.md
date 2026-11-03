# 06 — Registro de Decisiones de Arquitectura (ADR)

Formato breve: **Contexto → Decisión → Consecuencias**. Estados posibles: *Aceptada*, *Reemplazada por ADR-xxx*. Una decisión nueva que contradiga una existente se agrega como un ADR nuevo; los ADR no se editan retroactivamente.

| ADR | Título | Relación con el TFI |
|---|---|---|
| 001 | Monolito modular en capas | Implementa |
| 002 | TypeScript de punta a punta en un monorepo pnpm con paquete compartido | Complementa |
| 003 | Drizzle ORM con migraciones SQL versionadas | Complementa |
| 004 | Supabase sólo como PostgreSQL gestionado | **Acota** |
| 005 | JWT de corta vida + refresh rotativo en cookie; mismo origen | Implementa RNF3 |
| 006 | Invariantes de agenda con `EXCLUDE` en la base de datos | Implementa RF4 |
| 007 | La OT representa el ingreso; los presupuestos pertenecen a la OT | **Refina** |
| 008 | Presupuesto en dos niveles: renglón y ítem | **Refina** |
| 009 | Lo derivable no se almacena | Complementa |
| 010 | Observer sólo para efectos secundarios, publicados post-commit | **Refina** |
| 011 | IA: extractor estructurado + orquestación determinista | Implementa RF5 |
| 012 | PDFs generados a demanda, sin almacenamiento | Implementa RF3/RF6 |
| 013 | `bigint identity` como clave primaria | — |
| 014 | Capacidad = puestos × horario hábil − bloqueos | **Refina** |
| 015 | Jobs dentro del proceso con SQL idempotente | — |
| 016 | Estado `ESPERA_REPUESTOS` como sub-fase de `EN_REPARACION` | **Refina** (Fase 3) |
| 017 | Estado visible de la OT como proyección calculada | **Refina** (Fase 3) |
| 018 | Agente de consulta de historial y sugerencias, de sólo lectura y separado del triaje | Extiende RF5 (Fase 3) |
| 019 | Adjuntos (fotos) en almacenamiento de objetos externo, no en la BD | Complementa RF3 (Fase 3) |
| 020 | Estado del motor como inspección de ingreso opcional de la OT | Extiende RF2 (Fase 5) |
| 021 | RustFS en lugar de MinIO como almacenamiento S3 de desarrollo y CI | — |

---

## ADR-001 — Monolito modular en capas
**Estado:** Aceptada.
**Contexto:** Equipo chico, dominio acotado, un solo taller, requisito de transacciones ACID entre módulos (p. ej. aprobar un presupuesto cambia la OT).
**Decisión:** Un único servicio backend dividido en módulos de dominio, cada uno con capas rutas → controlador → servicio → repositorio. Los módulos se comunican a través de sus servicios, con dependencias acíclicas.
**Consecuencias:** (+) Un solo despliegue, transacciones locales y depuración simple. (−) Hay que cuidar los límites entre módulos con disciplina (code review y reglas de la Fase 2), porque el compilador no los impone.

## ADR-002 — TypeScript de punta a punta en un monorepo pnpm con paquete compartido
**Estado:** Aceptada.
**Contexto:** Los contratos entre el frontend y el backend son la principal fuente de bugs de integración.
**Decisión:** TypeScript `strict` en todo el código. `packages/shared` contiene enums y schemas Zod que usan la API (validación) y la web (formularios y tipos).
**Consecuencias:** (+) Un cambio de contrato rompe la compilación en los dos lados. (−) Hay una configuración de workspace que mantener; se mitiga usando pnpm puro, sin orquestadores.

## ADR-003 — Drizzle ORM con migraciones SQL versionadas
**Estado:** Aceptada.
**Contexto:** El modelo depende de features de PostgreSQL (`EXCLUDE`, índices parciales, columnas generadas, rangos) y el TFI exige el patrón Repository.
**Decisión:** Drizzle como *query builder* tipado; `drizzle-kit` genera las migraciones SQL, que se revisan en cada PR. Lo que el DSL no cubre se escribe en migraciones SQL custom.
**Consecuencias:** (+) SQL visible y control total del schema. (−) Parte del schema vive en SQL custom; el DDL de referencia (doc 03) es el contrato que se revisa.

## ADR-004 — Supabase sólo como PostgreSQL gestionado
**Estado:** Aceptada.
**Contexto:** El TFI define una API Express propia con JWT (RNF3) y arquitectura en capas. Supabase ofrece además Auth, PostgREST y RLS.
**Decisión:** Se usa **únicamente** el PostgreSQL de Supabase. La autenticación y todo el acceso a datos pasan por la API. En desarrollo y en test se usa un contenedor PostgreSQL 17 local.
**Consecuencias:** (+) Un solo modelo de seguridad y portabilidad total: se puede migrar a cualquier PostgreSQL con `pg_dump`. (−) No se aprovechan las features extra de Supabase (no son necesarias).

## ADR-005 — JWT de corta vida + refresh rotativo en cookie; mismo origen
**Estado:** Aceptada.
**Contexto:** RNF3 pide JWT. Guardar tokens de larga vida en `localStorage` los expone a XSS.
**Decisión:** Access token de 15 min en memoria; refresh token opaco de 7 días en cookie `httpOnly; Secure; SameSite=Strict`, guardado hasheado en la BD, con rotación y detección de reuso. Caddy sirve la SPA y la API bajo el mismo origen.
**Consecuencias:** (+) Sesiones revocables, sin CORS y sin CSRF. (−) Se necesita la tabla `refresh_tokens` y la lógica de refresh *single-flight* en el cliente.

## ADR-006 — Invariantes de agenda con `EXCLUDE` en la base de datos
**Estado:** Aceptada.
**Contexto:** El problema central del TFI son los sobreturnos. Una verificación sólo en la aplicación ("¿está libre? → insertar") tiene condiciones de carrera.
**Decisión:** `turnos.rango tstzrange` con `EXCLUDE USING gist (puesto_id WITH =, rango WITH &&) WHERE estado activo`. La aplicación calcula la disponibilidad para mostrarla y la BD garantiza la unicidad.
**Consecuencias:** (+) Es imposible crear un sobreturno, incluso con requests concurrentes o errores en el código. (−) Requiere `btree_gist` y una migración SQL custom; hay que traducir `23P01` a un 409.

## ADR-007 — La OT representa el ingreso; los presupuestos pertenecen a la OT
**Estado:** Aceptada. **Refina el TFI** ("transición de presupuestos aprobados a OTs activas").
**Contexto:** El presupuesto se elabora después de la inspección en fosa, así que el vehículo ya está en el taller. Hay que registrar el km y el motivo de ingreso antes de cotizar, y durante la reparación pueden surgir trabajos adicionales.
**Decisión:** La OT se crea en la recepción (`PENDIENTE`) y es la raíz del ingreso. Los presupuestos se asocian a la OT (1..N, con a lo sumo uno en curso). La "transición" del TFI es el paso `PENDIENTE → EN_REPARACION` cuando el presupuesto se aprueba.
**Consecuencias:** (+) Un solo registro por ingreso, el km se captura una vez y las ampliaciones se modelan de forma natural. (+) Se respetan los estados de RF2. (−) Existen OTs que terminan `CANCELADA` sin trabajos (rechazo total), lo cual es correcto: el ingreso existió.

## ADR-008 — Presupuesto en dos niveles: renglón y ítem
**Estado:** Aceptada. **Refina el TFI** ("asigna a cada renglón un nivel de prioridad").
**Contexto:** Si la criticidad y la aprobación fueran por ítem suelto, el cliente podría aprobar un repuesto sin su mano de obra.
**Decisión:** El *renglón* es el trabajo cotizado (criticidad 🔴/🟡/🟢 y decisión del cliente) y contiene *ítems* (repuestos y mano de obra). El cliente aprueba o rechaza renglones.
**Consecuencias:** (+) Aprobaciones siempre coherentes; los totales por criticidad son naturales. (−) Hay un nivel más en el editor de presupuestos (se resuelve con UI de renglones expandibles).

## ADR-009 — Lo derivable no se almacena
**Estado:** Aceptada.
**Contexto:** Guardar contadores de cupos, totales o el "estado de garantía" genera inconsistencias cuando algún camino de código olvida actualizarlos.
**Decisión:** Disponibilidad, totales, historial clínico, km actual y vigencia de garantías se calculan (función pura, columnas generadas, vistas SQL). Excepción controlada: los *snapshots* históricos (precio y descripción del ítem, titular al ingreso), que **deben** congelarse.
**Consecuencias:** (+) Una sola fuente de verdad. (−) Algunas consultas son más costosas; con el volumen de un taller es despreciable, y si hiciera falta se pueden usar vistas materializadas.

## ADR-010 — Observer sólo para efectos secundarios publicados post-commit
**Estado:** Aceptada. **Refina el TFI** ("se disparan notificaciones automáticas y se actualizan cupos en la agenda").
**Contexto:** Si una actualización crítica (liberar el turno al finalizar la OT) se ejecuta en un suscriptor asíncrono y falla, los datos quedan inconsistentes. Si un evento se publica dentro de una transacción que después se revierte, se notifica algo que nunca ocurrió.
**Decisión:** El `EventBus` in-process publica **después del commit**, y sólo para efectos no críticos: notificaciones in-app, emails y logs. Los cambios que deben ser consistentes se hacen en la misma transacción. Los "cupos" no se actualizan porque se calculan (ADR-009).
**Consecuencias:** (+) Consistencia garantizada; se sigue usando el patrón Observer del TFI donde aporta. (−) Si el proceso cae entre el commit y la publicación, se puede perder una notificación (aceptable; si dejara de serlo, se usaría una tabla *outbox*).

## ADR-011 — IA: extractor estructurado + orquestación determinista
**Estado:** Aceptada.
**Contexto:** Un agente autónomo con herramientas es menos predecible, más caro y difícil de testear, y abre la puerta a acciones indebidas por inyección de prompt.
**Decisión:** Una llamada al LLM por mensaje, con salida JSON validada por Zod. El backend mantiene la ficha y la máquina de estados, calcula los horarios y crea la pre-reserva. El LLM no tiene herramientas. Detalle en el doc 04.
**Consecuencias:** (+) Seguro, testeable con un LLM falso, costo acotado. (−) Menos flexibilidad conversacional para casos fuera del flujo (se derivan a una persona).

## ADR-012 — PDFs generados a demanda, sin almacenamiento
**Estado:** Aceptada.
**Contexto:** Guardar archivos requiere *storage*, políticas de acceso y sincronización con los datos.
**Decisión:** PDFKit genera cada PDF en *streaming* desde la BD. Es reproducible porque los presupuestos emitidos son inmutables y los ítems guardan *snapshots*.
**Consecuencias:** (+) Sin almacenamiento de archivos y siempre consistente con los datos. (−) Un rediseño de la plantilla cambia también cómo se ven los PDFs viejos (aceptable; el contenido no cambia).

## ADR-013 — `bigint identity` como clave primaria
**Estado:** Aceptada.
**Contexto:** Las alternativas eran UUID o enteros. Las OTs y los presupuestos necesitan números legibles para el taller.
**Decisión:** `bigint GENERATED ALWAYS AS IDENTITY`. El id se muestra con formato (`OT-000123`). La exposición de ids secuenciales se mitiga con la autorización por propiedad obligatoria en cada servicio (un recurso ajeno devuelve 404).
**Consecuencias:** (+) Simple, eficiente y legible al depurar; un solo identificador. (−) Revela el volumen aproximado de OTs (irrelevante para el negocio).

## ADR-014 — Capacidad = puestos × horario hábil − bloqueos
**Estado:** Aceptada. **Refina el TFI** ("disponibilidad horaria del personal").
**Contexto:** Modelar turnos individuales por mecánico (con francos, licencias y habilidades) multiplica la complejidad de la agenda.
**Decisión:** La unidad de capacidad es el **puesto** en el horario hábil del taller. La falta de personal se representa como **bloqueo** del puesto afectado (p. ej. "mecánico ausente: se inhabilita BOX2 el jueves"). El mecánico se asigna a la OT, no al turno.
**Consecuencias:** (+) Agenda simple y robusta, que resuelve el problema de saturación física. (−) No modela la especialización de los mecánicos; si se necesitara, se agrega una tabla de disponibilidad por empleado sin romper el resto.

## ADR-015 — Jobs dentro del proceso con SQL idempotente
**Estado:** Aceptada.
**Contexto:** Hay pocas tareas periódicas (vencer pre-reservas, presupuestos y conversaciones) y una sola instancia.
**Decisión:** `node-cron` dentro de la API; cada job es un `UPDATE … WHERE` idempotente. La expiración de pre-reservas se ejecuta además antes de calcular disponibilidad y antes de reservar.
**Consecuencias:** (+) Sin infraestructura extra. (−) Con varias instancias habría que coordinarlos (`pg_try_advisory_lock` o `pg_cron`).

---

## ADR-016 — Estado `ESPERA_REPUESTOS` como sub-fase de `EN_REPARACION`
**Estado:** Aceptada.
**Contexto:** La Fase 3 (`docs/requisitos/02`) pidió modelar explícitamente el tiempo en que una OT queda parada esperando un repuesto — un caso real y frecuente que la Fase 1 no distinguía de `EN_REPARACION`.
**Decisión:** Se agrega `ESPERA_REPUESTOS` al enum `estado_ot`, alcanzable únicamente desde `EN_REPARACION` y que sólo vuelve a `EN_REPARACION` (nunca salta a `FINALIZADO`). El motivo se registra como nota en `ot_historial_estados` en el MVP; no bloquea el puesto de trabajo (el turno ya se cerró en la recepción).
**Consecuencias:** (+) El tablero del taller distingue "trabajando" de "frenado por un tercero", información operativa real. (−) Un estado más en la máquina de estados y en los índices parciales que lo filtran (`ux_ot_vehiculo_abierta`, `ix_ot_estado`), ya actualizados en `docs/03`.

## ADR-017 — Estado visible de la OT como proyección calculada
**Estado:** Aceptada.
**Contexto:** La Fase 3 pidió un ciclo de vida de 7 pasos (`Borrador → Presupuestado → Aprobado → En Reparación → Espera de Repuestos → Finalizado → Entregado`) que mezcla, en una sola secuencia, el estado de la OT (ADR-007) y el del presupuesto (ADR-008) — que deliberadamente se mantienen como entidades separadas.
**Decisión:** No se fusionan las tablas. Se agrega una función pura `estadoVisibleOT(ot, presupuestoVigente)` (`modules/ordenes-trabajo/domain/estado-visible.ts`) que deriva el paso de 7 estados combinando ambas columnas, siguiendo el principio de ADR-009 (lo derivable no se almacena). El tablero del taller y la vista del cliente usan esa proyección.
**Consecuencias:** (+) Se cumple exactamente la experiencia pedida sin sacrificar la trazabilidad de presupuestos rechazados/reemplazados que motivó ADR-007/008. (−) Un desarrollador que sólo mire `ordenes_trabajo.estado` no ve "Presupuestado" ni "Aprobado" — debe conocer esta función; queda documentada y testeada como parte del dominio del módulo.

## ADR-018 — Agente de consulta de historial y sugerencias, de sólo lectura y separado del triaje
**Estado:** Aceptada.
**Contexto:** La Fase 3 pidió que el agente responda preguntas sobre el historial ("¿cuándo se cambió la correa de distribución?") y sugiera mantenimiento preventivo por km/tiempo — capacidades que `docs/04` (Fase 1) había dejado fuera del MVP y, sobre todo, que exceden el propósito del agente de triaje (terminar en una pre-reserva).
**Decisión:** Se agrega `AgenteConsultaFacade`, un componente separado del `AgenteTriajeFacade`, sin ninguna capacidad de escritura (ADR-011 extendido). Usa extracción de intención estructurada (paso 1) + consulta determinista del backend sobre `v_historial_clinico`/`intervalos_mantenimiento` + redacción de la respuesta acotada a esas filas (paso 2) — el LLM nunca genera ni ejecuta SQL. Se reutiliza `conversaciones_ia`/`mensajes_ia` con una columna discriminadora `tipo` (`TRIAJE`/`CONSULTA`).
**Consecuencias:** (+) Cubre el caso de uso pedido sin ampliar la superficie de riesgo del agente que sí puede reservar turnos; reduce a cero la posibilidad de alucinar una fecha o un km porque el LLM sólo redacta sobre datos ya autorizados por el backend. (−) Dos Facades y dos prompts que mantener y evaluar por separado (`docs/requisitos/04 §6 IA-6`); se acepta porque separar responsabilidades por nivel de riesgo es más seguro que un único agente más "capaz".

## ADR-019 — Adjuntos (fotos) en almacenamiento de objetos externo, no en la BD
**Estado:** Aceptada.
**Contexto:** La Fase 3 pidió carga de fotos y observaciones en el historial clínico; no había una decisión de almacenamiento de archivos en la Fase 1 porque no hacía falta hasta ahora.
**Decisión:** `ot_item_adjuntos` guarda sólo metadatos y una `storage_key`; el archivo se sube a un bucket S3-compatible (Supabase Storage, mismo proveedor que la BD — ver `docs/01 addendum`). Validación de tipo (`image/jpeg|png|webp`) y tamaño (≤ 5 MB) en el borde (`multer`) y reforzada con `CHECK` en la tabla.
**Consecuencias:** (+) La BD no crece con binarios ni complica backups/pooling; el storage escala independiente. (−) Un componente externo más del que depender (mitigado: mismo proveedor que ya se usa para PostgreSQL, sin infraestructura nueva que operar).

## ADR-020 — Estado del motor como inspección de ingreso opcional de la OT
**Estado:** Aceptada.
**Contexto:** El diseño del detalle de la OT (Fase 5, `docs/wireframes/`) muestra el "Estado del motor": temperatura del refrigerante, presión de aceite, tensión de batería y códigos OBD-II. Ni el TFI ni la Fase 3 lo pedían; el equipo decidió incluirlo como dato de apoyo para el mecánico, sin que altere el ciclo de la OT.
**Decisión:** Se agrega `ot_inspecciones_ingreso`: una fila opcional por OT (`UNIQUE (ot_id)`), con `CHECK` de rango físico y de formato OBD-II, que se crea o se reemplaza con `PUT /ordenes-trabajo/:id/estado-motor` mientras la OT esté abierta. Es informativa: no participa de la máquina de estados, del presupuesto, de los PDF ni del historial clínico; el cliente no la ve y el asistente de IA no la recibe. "Dentro de rango" y "Fuera de rango" se **derivan** (ADR-009) de rangos de referencia constantes en `packages/shared`; no se guardan ni se configuran por taller. Detalle en `docs/requisitos/02 OT-7`.
**Consecuencias:** (+) Aporta contexto técnico al mecánico sin tocar el flujo ni el modelo existente. (−) Una tabla y un endpoint más (27 tablas en total). Los rangos fijos están pensados para vehículos livianos de 12 V; si el taller atendiera otros (por ejemplo, de 24 V), se pasarían a `configuracion_taller` sin cambiar el modelo.

## ADR-021 — RustFS en lugar de MinIO como almacenamiento S3 de desarrollo y CI
**Estado:** Aceptada. Ajusta el entorno de desarrollo de ADR-019 (surgió al implementar M0).
**Contexto:** El plan usaba MinIO como S3 local (`docs/01`, `docs/02 §13`, `docs/plan/M0-fundacion.md`). Al implementar M0-P3 (2026-09-25) se comprobó que ya no se puede descargar: los repositorios `minio/minio` y `minio/mc` responden 404 en Docker Hub (incluso con tags viejos) y `quay.io/minio/minio:latest` no existe. Sin imagen, `docker compose up` no puede levantar el almacenamiento.
**Decisión:** Se usa **RustFS** (Apache-2.0, API compatible con S3), fijado en `rustfs/rustfs:1.0.0`, con la consola en el puerto 9001 y el bucket `adjuntos` creado por un servicio *one-shot* con `amazon/aws-cli`. El código no cambia: sigue hablando S3 estándar con `@aws-sdk/client-s3` y `S3_ENDPOINT` (ADR-019), y producción sigue siendo Supabase Storage.
**Consecuencias:** (+) Se mantiene la paridad de entorno —un S3 real en desarrollo, CI y producción— con los mismos puertos y variables `S3_*`. (−) RustFS publicó su 1.0.0 el 2026-09-16, después de 12 betas y 6 candidatas a versión, así que se fija la versión exacta en vez de `latest`. La compatibilidad con URLs prefirmadas y con los checksums por defecto del SDK se valida en M6-P1; si diera problemas, SeaweedFS o Garage lo reemplazan sin tocar la aplicación, porque sólo se usa la API S3.
**Validación (M6-P1, 2026-11-02):** contra `rustfs/rustfs:1.0.0` funcionan las URLs prefirmadas (con vencimiento, y una firma no sirve para otra clave) y la subida de 5 MB, tanto con los checksums por defecto del SDK como con `WHEN_REQUIRED`. El adaptador usa `forcePathStyle` y `WHEN_REQUIRED` para no depender de ello en Supabase Storage, que todavía no se probó. Lo cubre `apps/api/test/storage/s3-storage.test.ts`; el CI levanta RustFS con el mismo `docker-compose.yml`.
