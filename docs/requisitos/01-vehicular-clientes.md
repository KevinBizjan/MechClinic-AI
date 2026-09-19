# 01 — Módulo Vehicular & Clientes (RF1)

Módulo `clientes-vehiculos`. Base para todo lo demás: agenda, triaje, OTs e historial referencian `cliente_id`/`vehiculo_id` de acá.

## 1. Entidades

| Entidad | Tabla | Notas |
|---|---|---|
| Cliente | `clientes` | Persona física o jurídica; puede o no tener cuenta web (`usuario_id` nullable) |
| Vehículo | `vehiculos` | Identidad propia: patente única, VIN opcional único |
| Titularidad | `titularidades` | Relación 1:N histórica cliente↔vehículo (un cliente, muchos vehículos; un vehículo, un titular vigente) |
| Usuario | `usuarios` | Credenciales; el registro web de un cliente crea `usuarios` + `clientes` en una transacción |

La relación pedida ("asociación 1:N cliente-vehículo") es, en rigor, **N:N en el tiempo**: un cliente tiene muchos vehículos, y un vehículo puede cambiar de dueño sin perder su historial. Por eso `titularidades` es una tabla propia y no una FK directa en `vehiculos` — de lo contrario, transferir un vehículo borraría a qué cliente pertenecieron los servicios anteriores.

## 2. Endpoints / Acciones

| Acción | Endpoint | Rol |
|---|---|---|
| Alta de cliente | `POST /clientes` | ADMIN |
| Editar cliente | `PATCH /clientes/:id` | ADMIN |
| Buscar/listar clientes | `GET /clientes?documento=&q=` | ADMIN, MECANICO |
| Ver un cliente | `GET /clientes/:id` | ADMIN, MECANICO; CLIENTE sólo el propio |
| Vehículos de un cliente | `GET /clientes/:id/vehiculos` | ADMIN, MECANICO; CLIENTE sólo el propio |
| Alta de vehículo (nuevo, con titular) | `POST /vehiculos` | ADMIN; CLIENTE (autoservicio, ver V-6) |
| Editar ficha técnica | `PATCH /vehiculos/:id` | ADMIN |
| **Ficha técnica por patente** | `GET /vehiculos?patente=ABC123` | ADMIN, MECANICO; CLIENTE sólo si es titular |
| Ficha técnica por id (con titular, km actual, resumen) | `GET /vehiculos/:id` | ídem |
| Transferir titularidad | `POST /vehiculos/:id/transferir { clienteId, desde }` | ADMIN |
| Registro de cliente (self-service) | `POST /auth/registro` | público (crea `usuarios` + `clientes`) |

`GET /vehiculos/:id` es la "ficha técnica": patente, VIN, marca, modelo, año, titular vigente, **km actual** (derivado: `MAX(ordenes_trabajo.km_ingreso)` del vehículo, o `null` si nunca ingresó), y un resumen de historial (cuenta de OTs entregadas + fecha de la última). El detalle cronológico completo vive en el módulo de Historial Clínico ([03](03-historial-clinico.md)).

## 3. Reglas de validación de negocio

**V-1 — Patente única y normalizada.** La patente se normaliza a mayúsculas sin espacios ni guiones antes de cualquier validación o guardado, y debe matchear uno de los formatos argentinos vigentes (`^[A-Z]{3}[0-9]{3}$` viejo, o `^[A-Z]{2}[0-9]{3}[A-Z]{2}$` Mercosur). Dos vehículos no pueden compartir patente (`vehiculos.patente UNIQUE`, ya en `docs/03`). Si se intenta dar de alta una patente existente, el alta falla con 409 y el mensaje sugiere buscarla en vez de crearla de nuevo.

**V-2 — Un titular vigente por vehículo, sin huecos manuales.** Transferir un vehículo es **una sola operación transaccional** (`POST /vehiculos/:id/transferir`), nunca "cerrar titularidad" + "abrir titularidad" como dos llamadas: cierra la titularidad vigente (`hasta = fecha de transferencia`) y abre la nueva (`desde` = esa misma fecha) en la misma transacción. La BD refuerza esto con `EXCLUDE` sobre `(vehiculo_id, daterange(desde,hasta))` — dos titularidades del mismo vehículo no pueden solaparse. Rechazado si `desde` de la transferencia es anterior a la fecha de una OT ya registrada con el titular actual (no se reescribe el pasado).

**V-3 — Kilometraje creciente en cada ingreso (resuelve decisión abierta #9 de `docs/05`).** Al crear una OT (`km_ingreso`), el valor debe ser `>=` al último `km_ingreso` registrado para ese vehículo. Excepción explícita: si el km es menor (cambio de tablero, tablero con reset), sólo un **ADMIN** puede confirmar el ingreso igual, con una **nota obligatoria** (`ordenes_trabajo.observaciones`) que quede visible en el historial clínico. Un MECANICO nunca puede saltear esta validación. *(Regla de servicio, no de BD — depende de una consulta cruzada; ver `docs/03 §5.2 S5`.)*

**V-4 — Documento único por cliente activo.** `(tipo_documento, nro_documento)` es único (`uq_clientes_documento`). Antes de un alta manual en mostrador, el flujo de UI **obliga** a buscar por documento primero — el alta directa sin buscar sólo está habilitada si la búsqueda no encontró resultados, para evitar duplicados por apuro.

**V-5 — Un cliente con titularidad vigente u OT abierta no se elimina.** No existe `DELETE /clientes/:id`. Un cliente se **desactiva** (`activo = false`, columna a agregar en `PATCH .../desactivar` si se necesitara ocultarlo de búsquedas); un vehículo con titular activo o con una OT en `PENDIENTE`/`EN_REPARACION`/`ESPERA_REPUESTOS`/`FINALIZADO` no puede transferirse a otro titular hasta que la OT se cierre (`ENTREGADO` o `CANCELADA`), para que no cambie el responsable de pagar en medio de una reparación.

**V-6 — Alta de vehículo por el propio cliente (autoservicio) requiere validación adicional.** Un `CLIENTE` puede dar de alta un vehículo propio (para pedir un turno), pero si la patente **ya existe** en el sistema con otro titular, la alta se rechaza de forma **genérica** ("esa patente ya está registrada; contactate con el taller") — nunca se le informa a quién pertenece. Sólo un ADMIN puede resolver ese conflicto (típicamente una transferencia real).

**V-7 — Año del vehículo dentro de rango razonable.** `anio >= 1950` (constraint de BD) y `anio <= año_actual + 1` (validado en el schema Zod, porque depende del reloj — no es un `CHECK` estático). Marca y modelo son obligatorios y no vacíos tras `trim`.

## 4. Notas de implementación

- El *mapper* de `GET /vehiculos/:id` nunca expone datos del titular **anterior** salvo a ADMIN/MECANICO (ver regla H-4 del módulo de Historial, [03](03-historial-clinico.md)).
- `buscarPorPatente` es el método más usado del repositorio (agenda, triaje, recepción); lleva índice único (`UNIQUE` ya cumple esa función) y la normalización de patente vive en **un solo lugar** del schema Zod compartido, para que backend, frontend y el agente IA normalicen igual.
