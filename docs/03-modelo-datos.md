# 03 — Modelo de Datos Relacional

Motor: **PostgreSQL 17**. El schema **fuente de verdad** es el de Drizzle (`apps/api/src/db/schema`), más migraciones SQL custom para lo que el DSL no expresa (`EXCLUDE`, vistas, triggers). El DDL de este documento es la **referencia normativa**: el schema de Drizzle debe producir exactamente esto.

## 1. Convenciones

| Aspecto | Regla |
|---|---|
| Nombres | `snake_case`, en español, tablas en **plural** (`ordenes_trabajo`), columnas en singular. Enums en `UPPER_SNAKE` (`EN_REPARACION`). |
| Claves primarias | `id bigint GENERATED ALWAYS AS IDENTITY` (catálogos chicos: `smallint`). |
| Claves foráneas | `<entidad>_id`, `ON DELETE RESTRICT` (por defecto). `CASCADE` sólo en composiciones puras (renglones e ítems de un presupuesto en borrador). **Toda FK lleva índice.** |
| Auditoría | `creado_en timestamptz NOT NULL DEFAULT now()`; `actualizado_en` mantenido por el trigger `set_actualizado_en()`. |
| Tiempo | `timestamptz` para instantes, `date` para fechas calendario, `time` para horarios locales, `tstzrange '[)'` para intervalos de agenda. |
| Dinero | `numeric(14,2)`. Cantidades: `numeric(10,2)` (admite 1,5 h o 4,5 l). |
| Texto | `text` + `CHECK` cuando hay formato; `citext` para emails (unicidad sin distinguir mayúsculas). |
| Estados | `ENUM` de PostgreSQL generados desde `packages/shared/src/enums.ts`. |
| Borrado | No se borran registros transaccionales; se cambia su estado. Los catálogos usan `activo boolean`. |
| JSONB | **Sólo** para cargas semiestructuradas que nunca se unen ni se referencian: la salida del LLM, los síntomas y la ficha en curso. Nunca como sustituto de columnas o relaciones. |
| Snapshots | Los ítems copian `descripcion` y `precio_unitario` al cotizar; la OT guarda `cliente_id` al ingreso. Si más adelante cambia el catálogo o el titular, lo histórico no se altera. |

## 2. Diagrama entidad-relación

```mermaid
erDiagram
  USUARIOS ||--o| EMPLEADOS : "perfil de staff"
  USUARIOS ||--o| CLIENTES : "cuenta web"
  USUARIOS ||--o{ REFRESH_TOKENS : "sesiones"
  USUARIOS ||--o{ NOTIFICACIONES : "recibe"

  CLIENTES ||--o{ TITULARIDADES : "es titular"
  VEHICULOS ||--o{ TITULARIDADES : "pertenece"

  CLIENTES ||--o{ CONVERSACIONES_IA : "inicia"
  CONVERSACIONES_IA ||--o{ MENSAJES_IA : "contiene"
  CONVERSACIONES_IA ||--o| TRIAJES : "produce"
  VEHICULOS ||--o{ TRIAJES : "evaluado en"
  SUBSISTEMAS ||--o{ TRIAJES : "clasifica"

  PUESTOS_TRABAJO ||--o{ TURNOS : "reservado por"
  PUESTOS_TRABAJO |o--o{ BLOQUEOS_AGENDA : "bloqueado por"
  CLIENTES ||--o{ TURNOS : "solicita"
  VEHICULOS ||--o{ TURNOS : "agenda"
  TRIAJES |o--o| TURNOS : "origina"

  TURNOS |o--o| ORDENES_TRABAJO : "ingresa como"
  VEHICULOS ||--o{ ORDENES_TRABAJO : "ingresa"
  CLIENTES ||--o{ ORDENES_TRABAJO : "responsable"
  EMPLEADOS |o--o{ ORDENES_TRABAJO : "mecánico asignado"
  ORDENES_TRABAJO ||--o{ OT_HISTORIAL_ESTADOS : "traza"
  ORDENES_TRABAJO ||--o{ OT_ITEMS : "consume"
  ORDENES_TRABAJO ||--o| OT_INSPECCIONES_INGRESO : "se inspecciona al ingreso"

  ORDENES_TRABAJO ||--o{ PRESUPUESTOS : "cotiza"
  EMPLEADOS ||--o{ PRESUPUESTOS : "elabora"
  PRESUPUESTOS ||--o{ PRESUPUESTO_RENGLONES : "contiene"
  PRESUPUESTO_RENGLONES ||--o{ PRESUPUESTO_ITEMS : "detalla"
  SUBSISTEMAS ||--o{ PRESUPUESTO_RENGLONES : "clasifica"
  REPUESTOS |o--o{ PRESUPUESTO_ITEMS : "referencia"

  PRESUPUESTO_ITEMS |o--o| OT_ITEMS : "se ejecuta como"
  REPUESTOS |o--o{ OT_ITEMS : "referencia"
  SUBSISTEMAS ||--o{ OT_ITEMS : "clasifica"

  OT_ITEMS ||--o{ OT_ITEM_ADJUNTOS : "documenta"
  OT_ITEMS ||--o{ OT_NOTAS_CORRECCION : "corrige"
  SUBSISTEMAS ||--o{ INTERVALOS_MANTENIMIENTO : "agrupa"
  REPUESTOS |o--o{ INTERVALOS_MANTENIMIENTO : "vincula"
```

Tablas de configuración sin relaciones: `CONFIGURACION_TALLER` (una sola fila) y `HORARIOS_HABILES`.

### Decisiones de modelado clave

1. **La OT representa el ingreso** y es la raíz del agregado: se abre en la recepción (`PENDIENTE`) y los presupuestos cuelgan de ella. La "transición de presupuesto aprobado a OT activa" del TFI es el paso `PENDIENTE → EN_REPARACION`. Una OT admite presupuestos adicionales si durante la reparación aparecen trabajos nuevos. ([ADR-007](06-decisiones-arquitectura.md))
2. **El presupuesto tiene dos niveles:** el *renglón* (trabajo con criticidad 🔴/🟡/🟢, que el cliente aprueba o rechaza) y el *ítem* (repuesto o mano de obra). El cliente decide sobre trabajos completos, no sobre "la pastilla sin la mano de obra". ([ADR-008](06-decisiones-arquitectura.md))
3. **Identidad separada del perfil:** `usuarios` guarda sólo credenciales y rol; los datos personales viven en `clientes` (el cliente puede no tener cuenta, si se lo dio de alta en mostrador) o en `empleados`.
4. **La titularidad es histórica** (`titularidades` con rango de fechas) y la BD impide que un vehículo tenga dos titulares a la vez.
5. **La capacidad no se almacena:** se calcula como horario hábil − bloqueos − turnos activos, por puesto. La BD garantiza que no haya sobreturnos con `EXCLUDE`. ([ADR-006](06-decisiones-arquitectura.md), [ADR-009](06-decisiones-arquitectura.md))

## 3. DDL de referencia

```sql
-- Convención (§1): toda FK sin cláusula ON DELETE se crea con ON DELETE RESTRICT.
-- ============================================================
-- 0. Extensiones y utilidades
-- ============================================================
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gist;   -- permite '=' sobre bigint dentro de EXCLUDE USING gist
CREATE EXTENSION IF NOT EXISTS pg_trgm;      -- búsqueda por texto de clientes y repuestos (RNF2, M9-P2)

CREATE FUNCTION set_actualizado_en() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.actualizado_en := now();
  RETURN NEW;
END $$;
-- A cada tabla con columna actualizado_en:
--   CREATE TRIGGER trg_<tabla>_actualizado BEFORE UPDATE ON <tabla>
--   FOR EACH ROW EXECUTE FUNCTION set_actualizado_en();

-- ============================================================
-- 1. Enums (generados desde packages/shared/src/enums.ts)
-- ============================================================
CREATE TYPE rol_usuario         AS ENUM ('ADMIN', 'MECANICO', 'CLIENTE');
CREATE TYPE tipo_documento      AS ENUM ('DNI', 'CUIT', 'PASAPORTE');
CREATE TYPE tipo_puesto         AS ENUM ('ELEVADOR', 'BOX', 'FOSA');
CREATE TYPE estado_turno        AS ENUM ('PRE_RESERVADO', 'CONFIRMADO', 'INGRESADO', 'COMPLETADO',
                                         'CANCELADO', 'AUSENTE', 'EXPIRADO');
CREATE TYPE origen_turno        AS ENUM ('AGENTE_IA', 'WEB_CLIENTE', 'MOSTRADOR');  -- WEB_CLIENTE: "pedir turno sin asistente" (doc 04 §9)
CREATE TYPE estado_conversacion AS ENUM ('ACTIVA', 'TRIAJE_COMPLETO', 'RESERVADA', 'DERIVADA', 'ABANDONADA');
CREATE TYPE autor_mensaje       AS ENUM ('CLIENTE', 'AGENTE', 'SISTEMA');
CREATE TYPE severidad_triaje    AS ENUM ('BAJA', 'MEDIA', 'ALTA', 'CRITICA');
CREATE TYPE estado_ot           AS ENUM ('PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS', 'FINALIZADO',
                                         'ENTREGADO', 'CANCELADA');  -- ESPERA_REPUESTOS: ver ADR-016 (Fase 3)
CREATE TYPE tipo_conversacion    AS ENUM ('TRIAJE', 'CONSULTA');  -- ver requisitos/04 (Fase 3)
CREATE TYPE estado_presupuesto  AS ENUM ('BORRADOR', 'EMITIDO', 'APROBADO', 'APROBADO_PARCIAL',
                                         'RECHAZADO', 'VENCIDO', 'ANULADO');
CREATE TYPE criticidad          AS ENUM ('ROJO', 'AMARILLO', 'VERDE');
CREATE TYPE decision_renglon    AS ENUM ('PENDIENTE', 'APROBADO', 'RECHAZADO');
CREATE TYPE tipo_item           AS ENUM ('REPUESTO', 'MANO_OBRA');

-- ============================================================
-- 2. Seguridad e identidad
-- ============================================================
CREATE TABLE usuarios (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email           citext      NOT NULL UNIQUE,
  password_hash   text        NOT NULL,
  rol             rol_usuario NOT NULL,
  activo          boolean     NOT NULL DEFAULT true,
  ultimo_login_en timestamptz,
  creado_en       timestamptz NOT NULL DEFAULT now(),
  actualizado_en  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE refresh_tokens (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id      bigint      NOT NULL REFERENCES usuarios(id),
  token_hash      text        NOT NULL UNIQUE,          -- SHA-256 del token opaco; nunca el token en claro
  expira_en       timestamptz NOT NULL,
  revocado_en     timestamptz,
  reemplazado_por bigint      REFERENCES refresh_tokens(id),  -- cadena de rotación (detección de reuso)
  creado_en       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_refresh_tokens_usuario ON refresh_tokens (usuario_id);
CREATE INDEX ix_refresh_tokens_reemplazado ON refresh_tokens (reemplazado_por);

CREATE TABLE empleados (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id      bigint      NOT NULL UNIQUE REFERENCES usuarios(id),
  nombre          text        NOT NULL,
  apellido        text        NOT NULL,
  telefono        text,
  creado_en       timestamptz NOT NULL DEFAULT now(),
  actualizado_en  timestamptz NOT NULL DEFAULT now()
);

-- ============================================================
-- 3. Clientes y parque vehicular
-- ============================================================
CREATE TABLE clientes (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id      bigint UNIQUE REFERENCES usuarios(id),  -- NULL: cliente sin cuenta web (alta en mostrador)
  nombre          text           NOT NULL,                -- razón social si es persona jurídica
  apellido        text,                                   -- NULL para personas jurídicas
  tipo_documento  tipo_documento NOT NULL,
  nro_documento   text           NOT NULL CHECK (nro_documento ~ '^[0-9A-Z]{6,13}$'),
  telefono        text           NOT NULL,
  email           citext,
  -- Columna real para el índice GIN trgm de abajo (RNF2, M9-P2): así el filtro de ClientesRepository.buscar
  -- coincide exactamente con la expresión indexada, en vez de depender de repetirla al dedillo en la query.
  nombre_completo text GENERATED ALWAYS AS (nombre || ' ' || coalesce(apellido, '')) STORED,
  creado_en       timestamptz    NOT NULL DEFAULT now(),
  actualizado_en  timestamptz    NOT NULL DEFAULT now(),
  CONSTRAINT uq_clientes_documento UNIQUE (tipo_documento, nro_documento)
);
-- Búsqueda por texto (RNF2, M9-P2): ClientesRepository.buscar hace ILIKE '%...%' sobre estas tres columnas.
CREATE INDEX ix_clientes_nombre_completo_trgm ON clientes USING gin (nombre_completo gin_trgm_ops);
CREATE INDEX ix_clientes_nro_documento_trgm ON clientes USING gin (nro_documento gin_trgm_ops);
CREATE INDEX ix_clientes_email_trgm ON clientes USING gin ((email::text) gin_trgm_ops);

CREATE TABLE vehiculos (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  patente         text     NOT NULL UNIQUE CHECK (patente ~ '^[A-Z0-9]{6,7}$'),  -- normalizada
  vin             text     UNIQUE CHECK (vin ~ '^[A-Z0-9]{8,17}$'),             -- nro. de chasis
  nro_motor       text,
  marca           text     NOT NULL,
  modelo          text     NOT NULL,
  anio            smallint NOT NULL CHECK (anio >= 1950),   -- el límite superior (año actual + 1) se valida en la app
  creado_en       timestamptz NOT NULL DEFAULT now(),
  actualizado_en  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE titularidades (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vehiculo_id     bigint NOT NULL REFERENCES vehiculos(id),
  cliente_id      bigint NOT NULL REFERENCES clientes(id),
  desde           date   NOT NULL DEFAULT current_date,
  hasta           date,                                   -- NULL = titular vigente
  creado_en       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_titularidad_rango CHECK (hasta IS NULL OR hasta > desde),
  -- Un vehículo nunca tiene dos titulares en fechas superpuestas (incluye un único titular vigente).
  CONSTRAINT ex_titularidad_sin_solape
    EXCLUDE USING gist (vehiculo_id WITH =, daterange(desde, hasta, '[)') WITH &&)
);
CREATE INDEX ix_titularidades_cliente ON titularidades (cliente_id);
-- Sólo el GiST del EXCLUDE cubría vehiculo_id: el JOIN de "titular vigente" necesita un btree propio (RNF2, M9-P2).
CREATE INDEX ix_titularidades_vehiculo ON titularidades (vehiculo_id);

-- ============================================================
-- 4. Catálogos y configuración
-- ============================================================
CREATE TABLE configuracion_taller (
  id                          smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),  -- fila única
  nombre_taller               text          NOT NULL,
  telefono_contacto           text          NOT NULL,
  zona_horaria                text          NOT NULL DEFAULT 'America/Argentina/Buenos_Aires',
  granularidad_turno_min      smallint      NOT NULL DEFAULT 30  CHECK (granularidad_turno_min IN (15, 30, 60)),
  anticipacion_minima_min     integer       NOT NULL DEFAULT 120 CHECK (anticipacion_minima_min >= 0),
  horizonte_agenda_dias       smallint      NOT NULL DEFAULT 30  CHECK (horizonte_agenda_dias > 0),
  horas_expiracion_prereserva smallint      NOT NULL DEFAULT 24  CHECK (horas_expiracion_prereserva > 0),
  dias_validez_presupuesto    smallint      NOT NULL DEFAULT 7   CHECK (dias_validez_presupuesto > 0),
  tarifa_hora_mano_obra       numeric(14,2) NOT NULL CHECK (tarifa_hora_mano_obra >= 0),
  actualizado_en              timestamptz   NOT NULL DEFAULT now()
);

-- Taxonomía de subsistemas: la usan el agente IA (prompt + enum de salida), los renglones y los ítems.
CREATE TABLE subsistemas (
  id                    smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo                text     NOT NULL UNIQUE CHECK (codigo ~ '^[A-Z_]+$'),
  nombre                text     NOT NULL,
  descripcion           text     NOT NULL,     -- síntomas típicos; se inyecta en el prompt
  duracion_estimada_min integer  NOT NULL CHECK (duracion_estimada_min > 0),  -- duración del turno por defecto
  activo                boolean  NOT NULL DEFAULT true
);

CREATE TABLE repuestos (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo            text          NOT NULL UNIQUE,
  descripcion       text          NOT NULL,
  marca             text,
  precio_referencia numeric(14,2) NOT NULL CHECK (precio_referencia >= 0),
  activo            boolean       NOT NULL DEFAULT true,
  creado_en         timestamptz   NOT NULL DEFAULT now(),
  actualizado_en    timestamptz   NOT NULL DEFAULT now()
);
-- Búsqueda por texto (RNF2, M9-P2): RepuestosRepository.listar hace ILIKE '%...%' sobre código y descripción.
CREATE INDEX ix_repuestos_codigo_trgm ON repuestos USING gin (codigo gin_trgm_ops);
CREATE INDEX ix_repuestos_descripcion_trgm ON repuestos USING gin (descripcion gin_trgm_ops);

-- ============================================================
-- 5. Agenda y capacidad
-- ============================================================
CREATE TABLE puestos_trabajo (
  id              smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo          text        NOT NULL UNIQUE,   -- 'E1', 'BOX2'
  nombre          text        NOT NULL,
  tipo            tipo_puesto NOT NULL,
  orden           smallint    NOT NULL DEFAULT 0, -- orden de asignación y de visualización
  activo          boolean     NOT NULL DEFAULT true,
  creado_en       timestamptz NOT NULL DEFAULT now(),
  actualizado_en  timestamptz NOT NULL DEFAULT now()
);

-- Franjas semanales del taller (hora local). Admite turno cortado: dos filas por día.
CREATE TABLE horarios_habiles (
  id              smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  dia_semana      smallint NOT NULL CHECK (dia_semana BETWEEN 1 AND 7),  -- ISO-8601: 1 = lunes
  hora_desde      time     NOT NULL,
  hora_hasta      time     NOT NULL,
  CONSTRAINT ck_horario_rango CHECK (hora_hasta > hora_desde),
  CONSTRAINT uq_horario UNIQUE (dia_semana, hora_desde)
  -- El solapamiento entre franjas del mismo día se valida en el servicio.
);

-- Feriados, mantenimiento de un elevador, ausencia de personal que inhabilita un puesto.
CREATE TABLE bloqueos_agenda (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  puesto_id       smallint  REFERENCES puestos_trabajo(id),  -- NULL = todo el taller
  rango           tstzrange NOT NULL,
  motivo          text      NOT NULL,
  creado_por      bigint    NOT NULL REFERENCES usuarios(id),
  creado_en       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_bloqueo_rango CHECK (
    NOT isempty(rango) AND NOT lower_inf(rango) AND NOT upper_inf(rango)
    AND lower_inc(rango) AND NOT upper_inc(rango))
);
CREATE INDEX ix_bloqueos_rango  ON bloqueos_agenda USING gist (rango);
CREATE INDEX ix_bloqueos_puesto ON bloqueos_agenda (puesto_id);
CREATE INDEX ix_bloqueos_creado_por ON bloqueos_agenda (creado_por);

-- ============================================================
-- 6. Inteligencia artificial y triaje
-- ============================================================
CREATE TABLE conversaciones_ia (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cliente_id      bigint              NOT NULL REFERENCES clientes(id),
  tipo            tipo_conversacion   NOT NULL DEFAULT 'TRIAJE',  -- TRIAJE (doc 04) o CONSULTA (requisitos/04)
  estado          estado_conversacion NOT NULL DEFAULT 'ACTIVA',
  ficha           jsonb               NOT NULL DEFAULT '{}'::jsonb,  -- borrador acumulado (ver doc 04)
  modelo_llm      text                NOT NULL,
  prompt_version  text                NOT NULL,
  creado_en       timestamptz         NOT NULL DEFAULT now(),
  actualizado_en  timestamptz         NOT NULL DEFAULT now()
);
CREATE INDEX ix_conversaciones_cliente ON conversaciones_ia (cliente_id);

CREATE TABLE mensajes_ia (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversacion_id bigint        NOT NULL REFERENCES conversaciones_ia(id),
  autor           autor_mensaje NOT NULL,
  contenido       text          NOT NULL CHECK (char_length(contenido) <= 4000),
  salida_llm      jsonb,         -- JSON validado devuelto por el modelo (sólo autor = AGENTE)
  tokens_entrada  integer,
  tokens_salida   integer,
  latencia_ms     integer,
  creado_en       timestamptz   NOT NULL DEFAULT now()
);
CREATE INDEX ix_mensajes_conversacion ON mensajes_ia (conversacion_id, id);

-- Informe preliminar estructurado para el mecánico. Se persiste al concretar la pre-reserva.
CREATE TABLE triajes (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  conversacion_id bigint           NOT NULL UNIQUE REFERENCES conversaciones_ia(id),
  vehiculo_id     bigint           NOT NULL REFERENCES vehiculos(id),
  subsistema_id   smallint         NOT NULL REFERENCES subsistemas(id),
  severidad       severidad_triaje NOT NULL,
  confianza       numeric(3,2)     NOT NULL CHECK (confianza BETWEEN 0 AND 1),
  sintomas        jsonb            NOT NULL
                  CHECK (jsonb_typeof(sintomas) = 'array' AND jsonb_array_length(sintomas) > 0),
  senales_alerta  text[]           NOT NULL DEFAULT '{}',
  resumen_tecnico text             NOT NULL,
  creado_en       timestamptz      NOT NULL DEFAULT now()
);
CREATE INDEX ix_triajes_vehiculo   ON triajes (vehiculo_id);
CREATE INDEX ix_triajes_subsistema ON triajes (subsistema_id);

CREATE TABLE turnos (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cliente_id      bigint       NOT NULL REFERENCES clientes(id),
  vehiculo_id     bigint       NOT NULL REFERENCES vehiculos(id),
  puesto_id       smallint     NOT NULL REFERENCES puestos_trabajo(id),
  subsistema_id   smallint     REFERENCES subsistemas(id),
  triaje_id       bigint       UNIQUE REFERENCES triajes(id),   -- NULL: turno cargado en mostrador
  rango           tstzrange    NOT NULL,
  estado          estado_turno NOT NULL,
  origen          origen_turno NOT NULL,
  motivo          text,
  expira_en       timestamptz,                                  -- obligatorio sólo en PRE_RESERVADO
  creado_por      bigint       NOT NULL REFERENCES usuarios(id),
  creado_en       timestamptz  NOT NULL DEFAULT now(),
  actualizado_en  timestamptz  NOT NULL DEFAULT now(),
  CONSTRAINT ck_turno_rango CHECK (
    NOT isempty(rango) AND NOT lower_inf(rango) AND NOT upper_inf(rango)
    AND lower_inc(rango) AND NOT upper_inc(rango)),
  CONSTRAINT ck_turno_expiracion CHECK (estado <> 'PRE_RESERVADO' OR expira_en IS NOT NULL),
  CONSTRAINT ck_turno_origen_ia  CHECK (origen <> 'AGENTE_IA' OR triaje_id IS NOT NULL),
  -- Invariante central de RF4: un puesto no puede tener dos turnos activos superpuestos.
  CONSTRAINT ex_turno_sin_superposicion
    EXCLUDE USING gist (puesto_id WITH =, rango WITH &&)
    WHERE (estado IN ('PRE_RESERVADO', 'CONFIRMADO', 'INGRESADO'))
);
CREATE INDEX ix_turnos_rango    ON turnos USING gist (rango);
CREATE INDEX ix_turnos_cliente  ON turnos (cliente_id);
CREATE INDEX ix_turnos_vehiculo ON turnos (vehiculo_id);
CREATE INDEX ix_turnos_subsistema ON turnos (subsistema_id);
CREATE INDEX ix_turnos_creado_por ON turnos (creado_por);
CREATE INDEX ix_turnos_prereserva_vence ON turnos (expira_en) WHERE estado = 'PRE_RESERVADO';

-- ============================================================
-- 7. Órdenes de trabajo
-- ============================================================
CREATE TABLE ordenes_trabajo (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,   -- se muestra como "OT-000123"
  vehiculo_id     bigint      NOT NULL REFERENCES vehiculos(id),
  cliente_id      bigint      NOT NULL REFERENCES clientes(id),     -- responsable al ingreso (snapshot)
  turno_id        bigint      UNIQUE REFERENCES turnos(id),         -- NULL: ingreso sin turno
  mecanico_id     bigint      REFERENCES empleados(id),             -- asignado; puede definirse después
  estado          estado_ot   NOT NULL DEFAULT 'PENDIENTE',
  km_ingreso      integer     NOT NULL CHECK (km_ingreso >= 0),
  motivo_ingreso  text        NOT NULL,                             -- lo que reporta el cliente en recepción
  diagnostico     text,
  observaciones   text,
  ingresado_en    timestamptz NOT NULL DEFAULT now(),
  finalizado_en   timestamptz,
  entregado_en    timestamptz,
  creado_por      bigint      NOT NULL REFERENCES usuarios(id),
  creado_en       timestamptz NOT NULL DEFAULT now(),
  actualizado_en  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT ck_ot_finalizada CHECK (estado NOT IN ('FINALIZADO', 'ENTREGADO') OR finalizado_en IS NOT NULL),
  CONSTRAINT ck_ot_entregada  CHECK (estado <> 'ENTREGADO' OR entregado_en IS NOT NULL),
  CONSTRAINT ck_ot_cronologia CHECK (
    (finalizado_en IS NULL OR finalizado_en >= ingresado_en) AND
    (entregado_en  IS NULL OR finalizado_en IS NULL OR entregado_en >= finalizado_en))
);
-- Un vehículo no puede tener dos ingresos abiertos a la vez.
CREATE UNIQUE INDEX ux_ot_vehiculo_abierta ON ordenes_trabajo (vehiculo_id)
  WHERE estado IN ('PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS', 'FINALIZADO');
CREATE INDEX ix_ot_vehiculo_fecha ON ordenes_trabajo (vehiculo_id, ingresado_en DESC);  -- historial clínico
CREATE INDEX ix_ot_cliente        ON ordenes_trabajo (cliente_id);
CREATE INDEX ix_ot_mecanico       ON ordenes_trabajo (mecanico_id);
CREATE INDEX ix_ot_creado_por     ON ordenes_trabajo (creado_por);
CREATE INDEX ix_ot_estado         ON ordenes_trabajo (estado)
  WHERE estado IN ('PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS', 'FINALIZADO');       -- tablero del taller

CREATE TABLE ot_historial_estados (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ot_id           bigint      NOT NULL REFERENCES ordenes_trabajo(id),
  estado_anterior estado_ot,                     -- NULL en la creación
  estado_nuevo    estado_ot   NOT NULL,
  usuario_id      bigint      NOT NULL REFERENCES usuarios(id),
  nota            text,
  creado_en       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_ot_historial_ot ON ot_historial_estados (ot_id, creado_en);
CREATE INDEX ix_ot_historial_usuario ON ot_historial_estados (usuario_id);

-- Estado del motor al ingreso (Fase 5; ver docs/requisitos/02 OT-7 y ADR-020). Una fila opcional por OT:
-- se crea o se reemplaza con PUT mientras la OT esté abierta. Las lecturas son informativas.
CREATE TABLE ot_inspecciones_ingreso (
  id                         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ot_id                      bigint       NOT NULL UNIQUE REFERENCES ordenes_trabajo(id),
  temperatura_refrigerante_c smallint     NOT NULL CHECK (temperatura_refrigerante_c BETWEEN -40 AND 150),
  presion_aceite_bar         numeric(3,1) NOT NULL CHECK (presion_aceite_bar BETWEEN 0 AND 10),
  voltaje_bateria_v          numeric(3,1) NOT NULL CHECK (voltaje_bateria_v BETWEEN 0 AND 30),
  codigos_obd                text[]       NOT NULL DEFAULT '{}',    -- vacío: el escáner no informó fallas
  registrado_por             bigint       NOT NULL REFERENCES usuarios(id),
  creado_en                  timestamptz  NOT NULL DEFAULT now(),
  actualizado_en             timestamptz  NOT NULL DEFAULT now(),
  -- Cada elemento debe ser un código OBD-II válido. Se valida sobre la forma textual del arreglo
  -- ('{P0810,P0300}'), que deja sin efecto los elementos vacíos, nulos o con espacios. Los repetidos los rechaza Zod.
  CONSTRAINT ck_inspeccion_codigos_obd CHECK (
    cardinality(codigos_obd) <= 20
    AND codigos_obd::text ~ '^[{]([PCBU][0-3][0-9A-F]{3}(,[PCBU][0-3][0-9A-F]{3})*)?[}]$')
);
CREATE INDEX ix_ot_inspecciones_registrado_por ON ot_inspecciones_ingreso (registrado_por);

-- ============================================================
-- 8. Presupuestos con semáforo
-- ============================================================
CREATE TABLE presupuestos (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,   -- se muestra como "P-000045"
  ot_id           bigint             NOT NULL REFERENCES ordenes_trabajo(id),
  mecanico_id     bigint             NOT NULL REFERENCES empleados(id),
  estado          estado_presupuesto NOT NULL DEFAULT 'BORRADOR',
  observaciones   text,
  emitido_en      timestamptz,
  valido_hasta    date,
  respondido_en   timestamptz,
  respondido_por  bigint             REFERENCES usuarios(id),  -- el cliente, o el admin si aprobó por teléfono
  creado_en       timestamptz        NOT NULL DEFAULT now(),
  actualizado_en  timestamptz        NOT NULL DEFAULT now(),
  CONSTRAINT ck_presupuesto_emitido CHECK (
    estado = 'BORRADOR' OR estado = 'ANULADO' OR (emitido_en IS NOT NULL AND valido_hasta IS NOT NULL)),
  CONSTRAINT ck_presupuesto_respondido CHECK (
    estado NOT IN ('APROBADO', 'APROBADO_PARCIAL', 'RECHAZADO')
    OR (respondido_en IS NOT NULL AND respondido_por IS NOT NULL))
);
-- Como máximo un presupuesto "en curso" (borrador o esperando respuesta) por OT.
CREATE UNIQUE INDEX ux_presupuesto_en_curso ON presupuestos (ot_id) WHERE estado IN ('BORRADOR', 'EMITIDO');
CREATE INDEX ix_presupuestos_ot       ON presupuestos (ot_id);
CREATE INDEX ix_presupuestos_mecanico ON presupuestos (mecanico_id);
CREATE INDEX ix_presupuestos_respondido_por ON presupuestos (respondido_por);
CREATE INDEX ix_presupuestos_vence    ON presupuestos (valido_hasta) WHERE estado = 'EMITIDO';

CREATE TABLE presupuesto_renglones (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  presupuesto_id  bigint           NOT NULL REFERENCES presupuestos(id) ON DELETE CASCADE,
  orden           smallint         NOT NULL,
  descripcion     text             NOT NULL,   -- "Reemplazo de pastillas y discos delanteros"
  subsistema_id   smallint         NOT NULL REFERENCES subsistemas(id),
  criticidad      criticidad       NOT NULL,   -- 🔴 ROJO · 🟡 AMARILLO · 🟢 VERDE (la asigna el mecánico)
  decision        decision_renglon NOT NULL DEFAULT 'PENDIENTE',
  CONSTRAINT uq_renglon_orden UNIQUE (presupuesto_id, orden)
);
CREATE INDEX ix_renglones_subsistema ON presupuesto_renglones (subsistema_id);

CREATE TABLE presupuesto_items (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  renglon_id      bigint        NOT NULL REFERENCES presupuesto_renglones(id) ON DELETE CASCADE,
  tipo            tipo_item     NOT NULL,
  repuesto_id     bigint        REFERENCES repuestos(id),    -- opcional: repuesto de catálogo
  descripcion     text          NOT NULL,                    -- snapshot
  cantidad        numeric(10,2) NOT NULL CHECK (cantidad > 0),   -- unidades u horas
  precio_unitario numeric(14,2) NOT NULL CHECK (precio_unitario >= 0),  -- snapshot
  subtotal        numeric(14,2) GENERATED ALWAYS AS (round(cantidad * precio_unitario, 2)) STORED,
  CONSTRAINT ck_item_repuesto CHECK (tipo = 'REPUESTO' OR repuesto_id IS NULL)
);
CREATE INDEX ix_presupuesto_items_renglon  ON presupuesto_items (renglon_id);
CREATE INDEX ix_presupuesto_items_repuesto ON presupuesto_items (repuesto_id);

-- Consumos reales de la OT (precargados desde los ítems aprobados y ajustados por el mecánico).
CREATE TABLE ot_items (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ot_id               bigint        NOT NULL REFERENCES ordenes_trabajo(id),
  presupuesto_item_id bigint        UNIQUE REFERENCES presupuesto_items(id),  -- trazabilidad cotizado → ejecutado
  subsistema_id       smallint      NOT NULL REFERENCES subsistemas(id),
  tipo                tipo_item     NOT NULL,
  repuesto_id         bigint        REFERENCES repuestos(id),
  descripcion         text          NOT NULL,
  cantidad            numeric(10,2) NOT NULL CHECK (cantidad > 0),
  precio_unitario     numeric(14,2) NOT NULL CHECK (precio_unitario >= 0),
  subtotal            numeric(14,2) GENERATED ALWAYS AS (round(cantidad * precio_unitario, 2)) STORED,
  garantia_meses      smallint      CHECK (garantia_meses > 0),
  garantia_km         integer       CHECK (garantia_km > 0),
  registrado_por      bigint        NOT NULL REFERENCES usuarios(id),
  creado_en           timestamptz   NOT NULL DEFAULT now(),
  actualizado_en      timestamptz   NOT NULL DEFAULT now(),
  CONSTRAINT ck_ot_item_repuesto CHECK (tipo = 'REPUESTO' OR repuesto_id IS NULL)
);
CREATE INDEX ix_ot_items_ot         ON ot_items (ot_id);
CREATE INDEX ix_ot_items_subsistema ON ot_items (subsistema_id);
CREATE INDEX ix_ot_items_repuesto   ON ot_items (repuesto_id);
CREATE INDEX ix_ot_items_registrado_por ON ot_items (registrado_por);

-- ============================================================
-- 9. Historial clínico extendido (Fase 3 — ver docs/requisitos/03 y ADR-018/019)
-- ============================================================

-- Fotos y adjuntos de un ítem de OT. Sólo la referencia: el archivo vive en almacenamiento
-- de objetos externo (Supabase Storage), no en la base (ADR-019).
CREATE TABLE ot_item_adjuntos (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ot_item_id      bigint      NOT NULL REFERENCES ot_items(id),
  tipo            text        NOT NULL CHECK (tipo IN ('FOTO_ANTES', 'FOTO_DESPUES', 'FOTO_PIEZA', 'OTRO')),
  storage_key     text        NOT NULL,
  content_type    text        NOT NULL CHECK (content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  tamanio_bytes   integer     NOT NULL CHECK (tamanio_bytes > 0 AND tamanio_bytes <= 5242880),  -- 5 MB
  descripcion     text,
  subido_por      bigint      NOT NULL REFERENCES usuarios(id),
  creado_en       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_ot_item_adjuntos_item ON ot_item_adjuntos (ot_item_id);
CREATE INDEX ix_ot_item_adjuntos_subido_por ON ot_item_adjuntos (subido_por);

-- Correcciones post-entrega: se agregan, nunca se sobrescribe el registro original (requisitos/03 H-3).
CREATE TABLE ot_notas_correccion (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ot_item_id      bigint      NOT NULL REFERENCES ot_items(id),
  texto           text        NOT NULL CHECK (char_length(texto) BETWEEN 1 AND 2000),
  creado_por      bigint      NOT NULL REFERENCES usuarios(id),
  creado_en       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_ot_notas_correccion_item ON ot_notas_correccion (ot_item_id);
CREATE INDEX ix_ot_notas_correccion_creado_por ON ot_notas_correccion (creado_por);

-- Catálogo de servicios recurrentes por km/tiempo (correa de distribución, service de aceite, etc.).
-- Alimenta /vehiculos/:id/proximos-servicios y el modo "sugerencia" del agente de consulta.
CREATE TABLE intervalos_mantenimiento (
  id                smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subsistema_id     smallint NOT NULL REFERENCES subsistemas(id),
  repuesto_id       bigint   REFERENCES repuestos(id),  -- vínculo exacto si corresponde a una pieza del catálogo
  nombre            text     NOT NULL,
  intervalo_km      integer  CHECK (intervalo_km > 0),
  intervalo_meses   smallint CHECK (intervalo_meses > 0),
  activo            boolean  NOT NULL DEFAULT true,
  CONSTRAINT ck_intervalo_al_menos_uno CHECK (intervalo_km IS NOT NULL OR intervalo_meses IS NOT NULL)
);
CREATE INDEX ix_intervalos_subsistema ON intervalos_mantenimiento (subsistema_id);
CREATE INDEX ix_intervalos_repuesto   ON intervalos_mantenimiento (repuesto_id);

-- ============================================================
-- 10. Notificaciones
-- ============================================================
CREATE TABLE notificaciones (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  usuario_id      bigint      NOT NULL REFERENCES usuarios(id),
  tipo            text        NOT NULL,        -- = tipo del evento de dominio ('presupuesto.emitido')
  titulo          text        NOT NULL,
  cuerpo          text        NOT NULL,
  ruta            text,                        -- ruta interna de la SPA ('/cliente/presupuestos/45')
  leida_en        timestamptz,
  creado_en       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_notificaciones_no_leidas ON notificaciones (usuario_id, creado_en DESC) WHERE leida_en IS NULL;
```

## 4. Vistas (datos derivados, no almacenados)

```sql
-- Totales del presupuesto por criticidad, por tipo y por decisión del cliente.
CREATE VIEW v_presupuesto_totales AS
SELECT
  r.presupuesto_id,
  COALESCE(SUM(i.subtotal), 0)                                              AS total_general,
  COALESCE(SUM(i.subtotal) FILTER (WHERE r.criticidad = 'ROJO'), 0)         AS total_rojo,
  COALESCE(SUM(i.subtotal) FILTER (WHERE r.criticidad = 'AMARILLO'), 0)     AS total_amarillo,
  COALESCE(SUM(i.subtotal) FILTER (WHERE r.criticidad = 'VERDE'), 0)        AS total_verde,
  COALESCE(SUM(i.subtotal) FILTER (WHERE i.tipo = 'REPUESTO'), 0)           AS total_repuestos,
  COALESCE(SUM(i.subtotal) FILTER (WHERE i.tipo = 'MANO_OBRA'), 0)          AS total_mano_obra,
  COALESCE(SUM(i.subtotal) FILTER (WHERE r.decision = 'APROBADO'), 0)       AS total_aprobado
FROM presupuesto_renglones r
LEFT JOIN presupuesto_items i ON i.renglon_id = r.id
GROUP BY r.presupuesto_id;

-- Historial clínico: trabajos ejecutados en OTs entregadas, con vencimiento de garantía calculado.
CREATE VIEW v_historial_clinico AS
SELECT
  ot.vehiculo_id,
  ot.id               AS ot_id,
  ot.ingresado_en,
  ot.entregado_en,
  ot.km_ingreso,
  ot.diagnostico,
  s.codigo            AS subsistema,
  i.tipo,
  i.descripcion,
  i.cantidad,
  i.repuesto_id,
  i.garantia_meses,
  i.garantia_km,
  (ot.entregado_en + make_interval(months => i.garantia_meses))::date AS garantia_vence_el,
  ot.km_ingreso + i.garantia_km                                       AS garantia_vence_km
FROM ordenes_trabajo ot
JOIN ot_items    i ON i.ot_id = ot.id
JOIN subsistemas s ON s.id = i.subsistema_id
WHERE ot.estado = 'ENTREGADO';
```

El **estado de garantía** (vigente / vencida) se evalúa en la consulta comparando con `current_date` y con el último `km_ingreso` del vehículo, porque depende de "hoy". El **kilometraje actual** de un vehículo es `max(km_ingreso)` de sus OTs; tampoco se almacena.

## 5. Catálogo de invariantes

### 5.1 Garantizadas por la base de datos

| # | Invariante | Mecanismo |
|---|---|---|
| I1 | Un puesto no tiene dos turnos activos superpuestos (**sin sobreturnos**) | `ex_turno_sin_superposicion` (`EXCLUDE` gist parcial) |
| I2 | Un vehículo tiene a lo sumo un titular en cada fecha | `ex_titularidad_sin_solape` |
| I3 | Patente, VIN, email y documento únicos | `UNIQUE` (+ normalización previa) |
| I4 | Un vehículo tiene a lo sumo una OT abierta | `ux_ot_vehiculo_abierta` |
| I5 | Una OT tiene a lo sumo un presupuesto en borrador o emitido | `ux_presupuesto_en_curso` |
| I6 | Un turno origina a lo sumo una OT; un triaje, a lo sumo un turno; una conversación, a lo sumo un triaje | `UNIQUE` en `turno_id`, `triaje_id`, `conversacion_id` |
| I7 | Todo turno del agente IA tiene triaje; toda pre-reserva tiene vencimiento | `ck_turno_origen_ia`, `ck_turno_expiracion` |
| I8 | Subtotales = cantidad × precio, redondeados | Columnas generadas |
| I9 | Cantidades > 0, precios ≥ 0, km ≥ 0 | `CHECK` |
| I10 | Estados terminales con su fecha correspondiente, en orden cronológico | `ck_ot_*`, `ck_presupuesto_*` |
| I11 | La mano de obra no referencia un repuesto | `ck_item_repuesto`, `ck_ot_item_repuesto` |
| I12 | Una sola fila de configuración | `CHECK (id = 1)` |
| I13 | Una OT tiene a lo sumo una inspección de ingreso; sus lecturas están en rango físico y sus códigos OBD-II tienen formato válido | `UNIQUE (ot_id)`, `CHECK` de cada lectura y `ck_inspeccion_codigos_obd` |

### 5.2 Validadas en la capa de servicio (cruzan tablas o dependen del tiempo)

| # | Invariante | Dónde |
|---|---|---|
| S1 | Las transiciones de estado respetan su máquina (ver §7) | `domain/*-estados.ts` + `SELECT … FOR UPDATE` |
| S2 | Un presupuesto `EMITIDO` o posterior es **inmutable** (renglones e ítems) | `PresupuestosService`; los repositorios no exponen escritura fuera de `BORRADOR` |
| S3 | El vehículo del turno o de la OT pertenece al cliente indicado (titular vigente) | `AgendaService`, `OrdenesTrabajoService` |
| S4 | Un turno cae completo dentro de **una** franja hábil, fuera de bloqueos, con la anticipación mínima y dentro del horizonte | `domain/disponibilidad.ts` |
| S5 | `km_ingreso` ≥ último km registrado del vehículo (salvo corrección explícita con nota) | `OrdenesTrabajoService` |
| S6 | Un `ot_item` con `presupuesto_item_id` referencia un ítem de un renglón `APROBADO` de un presupuesto de **la misma OT** | `PresupuestosService.responder` |
| S7 | El rol del usuario coincide con su perfil (`CLIENTE` ↔ `clientes`, `ADMIN`/`MECANICO` ↔ `empleados`) | `UsuariosService`, `AuthService.registro` |
| S8 | Las franjas de un mismo día no se solapan | `AgendaService` |
| S9 | La inspección de ingreso sólo se crea o modifica mientras la OT no esté `ENTREGADO` ni `CANCELADA` | `OrdenesTrabajoService` |

## 6. Cálculo de disponibilidad (RF4)

Función pura `calcularFranjasDisponibles(entrada)` en `modules/agenda/domain/disponibilidad.ts`. El repositorio sólo trae los datos crudos.

```
Entrada: rango de fechas, duración requerida (subsistema.duracion_estimada_min, redondeada
         hacia arriba a la granularidad), granularidad, zona horaria, anticipación mínima,
         horarios_habiles, bloqueos del rango, turnos activos del rango, puestos activos.

1. Por cada día del rango: convertir sus franjas hábiles (hora local) a intervalos UTC.
2. Restar los bloqueos globales (puesto_id NULL) → ventanas del taller.
3. Por cada puesto activo: ventanas del taller − bloqueos del puesto − turnos activos del puesto.
4. Candidatos: inicios cada `granularidad` minutos, con [inicio, inicio + duración) contenido
   por completo en una ventana libre del puesto y con inicio ≥ now() + anticipación mínima.
5. Agregar por inicio: { inicio, fin, puestosLibres: n }. Al cliente no se le muestra el puesto.
```

**Reserva:** dentro de una transacción se expiran las pre-reservas vencidas, se buscan los puestos libres para `[inicio, fin)` en orden de `puestos_trabajo.orden` y se inserta en el primero. Si aparece `23P01` (otro usuario tomó el hueco), se prueba el siguiente; si no queda ninguno, se responde **409 `TURNO_SUPERPUESTO`** y la UI vuelve a pedir disponibilidad.

## 7. Máquinas de estado

### 7.1 Turno

```mermaid
stateDiagram-v2
  [*] --> PRE_RESERVADO : agente IA o web del cliente
  [*] --> CONFIRMADO : alta en mostrador
  PRE_RESERVADO --> CONFIRMADO : admin confirma
  PRE_RESERVADO --> EXPIRADO : job (expira_en)
  PRE_RESERVADO --> CANCELADO : cliente / admin
  CONFIRMADO --> INGRESADO : recepción (crea la OT)
  CONFIRMADO --> CANCELADO : cliente / admin
  CONFIRMADO --> AUSENTE : no se presentó
  INGRESADO --> COMPLETADO : OT finalizada (misma transacción)
  INGRESADO --> CANCELADO : OT cancelada (misma transacción)
  COMPLETADO --> [*]
  CANCELADO --> [*]
  AUSENTE --> [*]
  EXPIRADO --> [*]
```

### 7.2 Orden de trabajo (RF2)

```mermaid
stateDiagram-v2
  [*] --> PENDIENTE : recepción (km, motivo)
  PENDIENTE --> EN_REPARACION : presupuesto APROBADO / APROBADO_PARCIAL
  PENDIENTE --> CANCELADA : rechazo total (RF-OT-6) o desistimiento
  EN_REPARACION --> ESPERA_REPUESTOS : falta un repuesto (motivo obligatorio)
  ESPERA_REPUESTOS --> EN_REPARACION : repuesto disponible
  EN_REPARACION --> FINALIZADO : trabajos terminados
  FINALIZADO --> ENTREGADO : retiro del vehículo
  ENTREGADO --> [*]
  CANCELADA --> [*]
```

Durante `EN_REPARACION` puede emitirse un **presupuesto adicional**; su aprobación suma ítems a la OT sin cambiar su estado. Cada transición inserta una fila en `ot_historial_estados`. `ESPERA_REPUESTOS` es una sub-fase de `EN_REPARACION` agregada en la Fase 3 (**ADR-016**): sólo se entra y se sale desde/hacia `EN_REPARACION`, nunca directo a `FINALIZADO`. Ver también el **estado visible** (proyección para UI que combina esto con el estado del presupuesto, **ADR-017**) en `docs/requisitos/02-ordenes-trabajo.md §2`.

### 7.3 Presupuesto (RF6)

```mermaid
stateDiagram-v2
  [*] --> BORRADOR : mecánico crea
  BORRADOR --> EMITIDO : emitir (se congelan renglones e ítems)
  BORRADOR --> ANULADO : descartar
  EMITIDO --> APROBADO : todos los renglones aprobados
  EMITIDO --> APROBADO_PARCIAL : al menos uno aprobado y uno rechazado
  EMITIDO --> RECHAZADO : todos rechazados
  EMITIDO --> VENCIDO : job (valido_hasta)
  EMITIDO --> ANULADO : corrección (se reemplaza por uno nuevo)
```

La respuesta del cliente es **atómica**: debe decidir sobre **todos** los renglones en una misma operación. El estado resultante se deriva de las decisiones; no lo elige el usuario.

### 7.4 Conversación IA

Ver [04 §4](04-agente-ia.md#4-flujo-conversacional).

## 8. Datos iniciales (seeds)

| Tabla | Contenido |
|---|---|
| `configuracion_taller` | Fila única con valores por defecto |
| `subsistemas` | Taxonomía inicial (ver [04 §5.2](04-agente-ia.md#52-taxonomía-de-subsistemas)) |
| `puestos_trabajo` | Los puestos reales del taller (p. ej. 2 elevadores, 1 fosa, 1 box) |
| `horarios_habiles` | Lunes a viernes 08:00–12:00 y 14:00–18:00; sábados 08:00–12:00 |
| `usuarios` + `empleados` | Un administrador inicial (credenciales por variable de entorno en el primer arranque) |
| Demo (sólo dev) | Clientes, vehículos, OTs entregadas con historial, presupuestos en distintos estados y estado del motor en las OTs |
