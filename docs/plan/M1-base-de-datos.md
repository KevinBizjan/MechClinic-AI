# M1 — Base de datos completa

| | |
|---|---|
| **Objetivo** | Todo el schema de `docs/03` (incluida la Fase 3) en migraciones versionadas, con seeds idempotentes y tests que prueban cada invariante. Se hace **completo de una vez** para que los hitos paralelos casi no necesiten migraciones (ver README §4). |
| **Responsable** | Kevin (Sebastian revisa el PR contra el DDL) |
| **Depende de** | M0 |
| **Cierra en el TFI** | Base de datos PostgreSQL con persistencia ACID e integridad referencial |
| **Etapa** | A |

---

### M1-P1 · Drizzle y configuración

```text
En apps/api instalá drizzle-orm, pg, drizzle-kit, tsx y dotenv.
- src/config/env.ts: schema Zod con todas las variables de docs/01-stack-tecnologico.md §4 (las de Gemini y S3 opcionales salvo en production); si falta una, el proceso termina con un mensaje claro.
- src/db/client.ts: Pool de pg + drizzle con casing 'snake_case'.
- drizzle.config.ts: schema en src/db/schema, migraciones en src/db/migrations.
- src/shared/types.ts: tipos Db, Tx y DbExecutor (docs/02 §7.4).
- Scripts: db:generate, db:migrate (script propio con el migrator de Drizzle, nunca `drizzle-kit push`), db:studio y db:reset (sólo si NODE_ENV !== 'production': borra el schema public y vuelve a migrar).
```

✔ `pnpm --filter api db:migrate` conecta y termina sin migraciones · con `DATABASE_URL` inválida, el error es legible.

---

### M1-P2 · Schema parte 1: identidad, clientes, catálogo, agenda · 🧭

```text
Implementá en Drizzle (src/db/schema/, un archivo por módulo de docs/02 §5) las secciones 0 a 5 del DDL de docs/03-modelo-datos.md §3: enums (importando los arrays de @taller/shared), usuarios, refresh_tokens, empleados, clientes, vehiculos, titularidades, configuracion_taller, subsistemas, repuestos, puestos_trabajo, horarios_habiles y bloqueos_agenda.
Respetá EXACTAMENTE nombres, tipos, CHECK, UNIQUE e índices del DDL.
Lo que Drizzle no exprese (extensiones citext y btree_gist, función y triggers set_actualizado_en, EXCLUDE de titularidades, tipos daterange/tstzrange con customType) va en una migración SQL custom (drizzle-kit generate --custom).
Generá las migraciones y mostrame el SQL resultante para compararlo con el DDL.
```

✔ `pnpm --filter api db:reset` aplica todo · `\d titularidades` muestra `ex_titularidad_sin_solape` · `\df set_actualizado_en` existe.

---

### M1-P3 · Schema parte 2: IA, turnos, OT, presupuestos, historial · 🧭

```text
Continuá con las secciones 6 a 10 del DDL de docs/03-modelo-datos.md §3: conversaciones_ia (con columna tipo), mensajes_ia, triajes, turnos (EXCLUDE parcial ex_turno_sin_superposicion), ordenes_trabajo (índices parciales que incluyen ESPERA_REPUESTOS), ot_historial_estados, ot_inspecciones_ingreso (CHECK de rangos y de formato OBD-II), presupuestos, presupuesto_renglones, presupuesto_items y ot_items (subtotal como columna generada), ot_item_adjuntos, ot_notas_correccion, intervalos_mantenimiento y notificaciones.
Después, en una migración SQL custom: las vistas v_presupuesto_totales y v_historial_clinico de §4 y los triggers de actualizado_en de estas tablas.
Mostrame el SQL final y confirmá la cantidad de tablas y vistas.
```

✔ `psql "$DATABASE_URL" -c '\dt'` → **27 tablas** (más la de control de Drizzle) · `\dv` → **2 vistas**.

---

### M1-P4 · Tests de invariantes

```text
Armá la infraestructura de tests de integración de apps/api (docs/02 §14): setup global de Vitest que migra taller_test una vez, helper que trunca las tablas entre tests y factories mínimas en apps/api/test/ (crearUsuario, crearCliente, crearVehiculo, crearPuesto, crearTurno, crearOt…).
Escribí un test por cada invariante I1 a I13 de docs/03-modelo-datos.md §5.1: la operación inválida falla con el SQLSTATE esperado (23P01, 23505, 23514…) y la válida pasa. Incluí dos inserciones concurrentes de turnos superpuestos (Promise.all) donde falla exactamente una.
```

✔ `pnpm --filter api test` → tests de invariantes en verde · CI verde.

---

### M1-P5 · Seeds

```text
Implementá db:seed en src/db/seeds/ con inserciones idempotentes (CLAUDE.md §4):
- configuracion_taller: fila única con los valores por defecto del DDL (tarifa 25000.00, teléfono de contacto de ejemplo).
- subsistemas: la taxonomía de docs/04-agente-ia.md §5.2, con los síntomas típicos en la descripción.
- puestos_trabajo y horarios_habiles de docs/03 §8.
- repuestos base y 8 intervalos_mantenimiento realistas (service de aceite 10.000 km/12 meses, correa de distribución 60.000 km/48 meses vinculada al repuesto "kit de distribución", líquido de frenos 24 meses, etc.).
- Admin inicial desde SEED_ADMIN_EMAIL/SEED_ADMIN_PASSWORD (bcrypt costo 12), sólo si no existe.
- Datos demo sólo con NODE_ENV=development: 5 clientes, 8 vehículos, 2 mecánicos y 3 OTs ENTREGADAS con ítems (una con el kit de distribución) sobre un mismo vehículo, respetando todos los CHECK de fechas; cada OT con su estado del motor (una con el código OBD P0810).
```

✔ Correr `pnpm --filter api db:seed` **dos veces**: sin errores y sin duplicados (`select count(*) from subsistemas` no cambia) · `select email, rol from usuarios` muestra el admin.

---

## Verificación del hito M1

- [x] `db:reset && db:seed` sobre una base vacía, sin errores. _Verificado el 2026-09-26; el seed corrido dos veces no duplica nada._
- [ ] **Sebastian** compara el SQL de las migraciones con `docs/03 §3`, tabla por tabla, y aprueba el PR. _Pendiente (PR #8). `pnpm --filter api db:verify-ddl` automatiza la comparación (480 objetos, sin diferencias); a ojo quedan las desviaciones de las notas de abajo._
- [x] Tests de invariantes verdes en CI. _Job `verify` del PR #8._
- [x] Prueba manual en `psql`: insertar dos turnos activos superpuestos en el mismo puesto →
      `ERROR: conflicting key value violates exclusion constraint "ex_turno_sin_superposicion"`. _Verificada el 2026-09-26; ahora también la cubre `apps/api/test/invariantes/agenda.test.ts`._

> **Estado del hito: implementado** (P1 a P5, PR #8). Falta la aprobación de Sebastian y la demo interna de 10 minutos; después se marca cerrado, como M0.

### Notas de implementación

Lo que difiere del texto de los prompts, y por qué:

- **Migraciones:** son 5, no una por prompt. `0000` (extensiones y `set_actualizado_en`) va antes de las tablas porque `usuarios.email` es `citext`; `0002` y `0004` (custom) agregan los `EXCLUDE`, las vistas y los triggers que Drizzle no expresa.
- **Nombres de constraints:** los `UNIQUE` y `CHECK` sin nombre en el DDL se nombran como lo haría Postgres (`usuarios_email_key`, `clientes_nro_documento_check`), porque el 409 de la API devuelve ese nombre.
- **`docs/03` corregido en el mismo PR** (`CLAUDE.md §4`): FK sin cláusula `ON DELETE` son `RESTRICT` (convención de §1) y 10 índices de FK que el DDL omitía (`ix_turnos_creado_por`, `ix_ot_items_registrado_por`, etc.).
- **Índices descendentes** con `NULLS FIRST` (el `DESC` de Postgres): Drizzle emite `NULLS LAST`, con el que un `ORDER BY … DESC` no usaría el índice.
- **`db:verify-ddl`** (no estaba en el plan): aplica el DDL de `docs/03` y las migraciones a dos bases descartables y compara sus catálogos. Desde P4 también corre como test, así que el documento y el schema no pueden divergir sin romper el CI.
- **Tests (P4):** dos proyectos de Vitest, `unit` (sin BD) e `integration` (contra `taller_test`, que se recrea en cada corrida). Requieren `docker compose up -d`.
- **Seeds (P5):** `DO NOTHING` y no `DO UPDATE`, para no pisar los ajustes del taller. `SEED_ADMIN_*` son opcionales en `env.ts` (el seed las exige solo si hay que crear el admin) para poder retirarlas de producción. Los datos demo solo se cargan con `NODE_ENV=development` y una base local, y sus usuarios comparten la clave del admin.
