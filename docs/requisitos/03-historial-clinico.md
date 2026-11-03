# 03 — Módulo Historial Clínico (RF3)

Módulo `historial`, de **sólo lectura** sobre datos que producen otros módulos (OTs entregadas), más dos agregados nuevos de esta fase: adjuntos y servicios recurrentes.

## 1. Entidades

| Entidad | Tabla/vista | Notas |
|---|---|---|
| Cronología de servicios | vista `v_historial_clinico` | Ya definida en Fase 1; sólo OTs `ENTREGADO` |
| Observaciones mecánicas | `ot_items.descripcion` / `ordenes_trabajo.diagnostico` | Ya existente; se edita mientras la OT está abierta |
| Adjunto (foto) ✨ | `ot_item_adjuntos` (**nueva**, ADR-019) | Referencia a un archivo en almacenamiento de objetos |
| Intervalo de mantenimiento ✨ | `intervalos_mantenimiento` (**nueva**, ADR-018) | Catálogo: cada cuánto (km/meses) corresponde un servicio |
| Nota de corrección ✨ | `ot_notas_correccion` (**nueva**) | Corrección post-entrega que se agrega sin sobrescribir el original (regla H-3); DDL en `docs/03` §3 sección 9 |

### DDL nuevo (ya incorporado a `docs/03-modelo-datos.md`)

```sql
CREATE TABLE intervalos_mantenimiento (
  id                smallint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  subsistema_id     smallint NOT NULL REFERENCES subsistemas(id),
  repuesto_id       bigint   REFERENCES repuestos(id),  -- vínculo exacto si corresponde a una pieza del catálogo
  nombre            text     NOT NULL,                  -- "Correa de distribución"
  intervalo_km      integer  CHECK (intervalo_km > 0),
  intervalo_meses   smallint CHECK (intervalo_meses > 0),
  activo            boolean  NOT NULL DEFAULT true,
  CONSTRAINT ck_intervalo_al_menos_uno CHECK (intervalo_km IS NOT NULL OR intervalo_meses IS NOT NULL)
);

CREATE TABLE ot_item_adjuntos (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  ot_item_id      bigint      NOT NULL REFERENCES ot_items(id),
  tipo            text        NOT NULL CHECK (tipo IN ('FOTO_ANTES','FOTO_DESPUES','FOTO_PIEZA','OTRO')),
  storage_key     text        NOT NULL,   -- ruta en el bucket, no el archivo
  content_type    text        NOT NULL CHECK (content_type IN ('image/jpeg','image/png','image/webp')),
  tamanio_bytes   integer     NOT NULL CHECK (tamanio_bytes > 0 AND tamanio_bytes <= 5242880),  -- 5 MB
  descripcion     text,
  subido_por      bigint      NOT NULL REFERENCES usuarios(id),
  creado_en       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_ot_item_adjuntos_item ON ot_item_adjuntos (ot_item_id);
```

**Por qué no se guarda la foto en la base:** un `bytea` de fotos en PostgreSQL infla los backups, la conexión y la memoria del pool sin necesidad. Se sube a un bucket S3-compatible (Supabase Storage: mismo proveedor que la BD, cero infraestructura nueva) y la tabla sólo guarda la referencia — ver el addendum de stack en `docs/01-stack-tecnologico.md`.

## 2. Endpoints / Acciones

| Acción | Endpoint | Rol |
|---|---|---|
| Cronología de un vehículo | `GET /vehiculos/:id/historial` | ADMIN, MECANICO; CLIENTE el propio |
| PDF del historial | `GET /vehiculos/:id/historial.pdf` | ídem |
| Próximos servicios (calculado) | `GET /vehiculos/:id/proximos-servicios` | ídem |
| Editar observaciones de un ítem (mientras la OT está abierta) | `PATCH /ordenes-trabajo/:otId/items/:itemId` | ADMIN, MECANICO |
| Subir foto a un ítem | `POST /ordenes-trabajo/:otId/items/:itemId/adjuntos` (multipart) | ADMIN, MECANICO |
| Listar/ver fotos de un ítem | `GET /ordenes-trabajo/:otId/items/:itemId/adjuntos` | según propiedad |
| Agregar nota de corrección post-entrega | `POST /ordenes-trabajo/:otId/items/:itemId/notas-correccion` | ADMIN |
| Ítems de una OT, con sus fotos contadas (para la pantalla de fotos) | `GET /ordenes-trabajo/:otId/items` | según propiedad |
| Catálogo de intervalos | `GET/POST/PATCH /intervalos-mantenimiento` | ADMIN |

**Cómo responde cada regla** (M6): archivo de más de 5 MB → 413 `ARCHIVO_DEMASIADO_GRANDE`; tipo que no es JPEG, PNG ni WebP, por lo que declara o por sus primeros bytes → 415 `TIPO_ARCHIVO_NO_PERMITIDO`; la 11.ª foto de un ítem → 422 `LIMITE_ADJUNTOS`; OT entregada o cancelada → 409 `OT_ENTREGADA` / `OT_CANCELADA`; nota de corrección sobre una OT todavía abierta → 409 `OT_NO_ENTREGADA`. Las URLs de las fotos son firmadas y duran 5 minutos. `GET /vehiculos/:id/historial` devuelve las OT de la más reciente a la más antigua; se arma desde las OT `ENTREGADO` (H-1) y no desde la vista `v_historial_clinico`, que no trae el id del ítem ni el subsistema que hacen falta para las fotos y las notas.

## 3. Cálculo de "próximos servicios" (servicios recurrentes por km/tiempo)

Función pura `calcularProximosServicios(vehiculoId)` en `modules/historial/domain/`:

```
Para cada intervalo activo en intervalos_mantenimiento:
  1. Buscar el ot_item más reciente del vehículo (vía OTs ENTREGADO) que matchee el intervalo:
     - si el intervalo tiene repuesto_id: match exacto por ot_items.repuesto_id (preciso).
     - si no: match heurístico por subsistema_id + similitud de texto sobre ot_items.descripcion
       (se marca `exacto: false` en la respuesta, para que la UI lo aclare).
  2. Si no hay ningún match: "nunca registrado" — no se puede proyectar próximo km/fecha.
  3. Si hay match: proximoKm = ultimoKm + intervalo_km (si aplica);
                   proximaFecha = ultimaFecha + intervalo_meses (si aplica).
  4. vencido = (kmActualVehiculo >= proximoKm) OR (hoy >= proximaFecha)  — lo que ocurra primero.
```

Este cálculo es **el mismo** que usa el modo "sugerencias" del agente de IA ([04](04-agente-ia-casos-uso.md)) y también se expone como endpoint plano para que la UI lo muestre sin pasar por el chat.

## 4. Reglas de validación de negocio

**H-1 — El historial clínico sólo muestra OTs `ENTREGADO`.** Una reparación en curso no es "historial", es la ficha activa de la OT (módulo 02). La vista `v_historial_clinico` ya filtra por eso (Fase 1); esta regla es de negocio, no sólo de consulta: el frontend nunca debe mezclar ambas listas.

**H-2 — Adjuntos y observaciones sólo se cargan mientras la OT está abierta.** `POST .../adjuntos` y `PATCH .../items/:id` se rechazan (409) si `ordenes_trabajo.estado` ya es `ENTREGADO`. Antes de eso (`PENDIENTE` a `FINALIZADO`) se puede seguir documentando el trabajo. Máximo 10 adjuntos por `ot_item`, validado en el servicio (no en BD, para no necesitar un trigger de conteo por una regla que puede cambiar).

**H-3 — Inmutabilidad post-entrega: corrección por adición, nunca por sobrescritura.** Una vez `ENTREGADO`, ni las observaciones ni los adjuntos de sus ítems se editan o borran — es el registro clínico que ve el cliente y que respalda una garantía. Si aparece un error, se agrega una **nota de corrección** nueva (`POST .../notas-correccion`, sólo ADMIN) que referencia el ítem original; el historial muestra ambas, nunca reemplaza la primera.

**H-4 — Historial completo para el nuevo titular, sin datos del titular anterior (resuelve decisión abierta #4 de `docs/05`).** Cuando un vehículo cambia de dueño, el nuevo titular (rol CLIENTE) ve el historial técnico **completo** (trabajos, repuestos, kilometrajes, garantías) — es información del vehículo, no del dueño. Lo que **no** ve es a nombre de quién estaba antes cada OT: el *mapper* de historial para rol CLIENTE omite `ordenes_trabajo.cliente_id`/nombre del responsable en filas anteriores a su propia titularidad. ADMIN y MECANICO sí ven el dato completo (lo necesitan operativamente).

**H-5 — Las sugerencias de "próximo servicio" nunca inventan un intervalo.** Si un ítem no tiene fila activa en `intervalos_mantenimiento`, no aparece en `/proximos-servicios` — no se estima "a ojo". Cargar la tabla de intervalos es responsabilidad del ADMIN (pantalla de catálogo); es lo mismo que rige para el agente de IA en su modo de sugerencias ([04 IA-4](04-agente-ia-casos-uso.md)).

**H-6 — Tipo y tamaño de archivo restringidos en el borde, antes de llegar al bucket.** Sólo `image/jpeg`, `image/png`, `image/webp`; máximo 5 MB por archivo (`multer` con `fileFilter` + `limits`, más el `CHECK` de la tabla como segunda barrera). Un archivo rechazado nunca llega a subirse al storage — se valida antes de la llamada al SDK del bucket, para no gastar cuota en algo que se va a descartar.
