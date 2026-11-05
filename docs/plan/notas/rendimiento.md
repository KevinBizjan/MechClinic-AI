# Rendimiento (M9-P2 / RNF2)

Verificación del RNF2 (`docs/02-arquitectura-sistema.md §15`): p95 < 2 s en las 15 rutas más usadas (tablero,
disponibilidad, historial, presupuesto, búsquedas), con los defectos nombrados por la tarea corregidos
(índices faltantes, paginación). Las respuestas del LLM quedan fuera del RNF2 por excepción explícita; ninguna
de las 15 rutas medidas depende del LLM.

## Metodología

- **Volumen sembrado**: 2.000 clientes, 3.000 vehículos, ~800 repuestos adicionales, 10.000 OTs con 1-5 ítems
  cada una, ~500 presupuestos de muestra (2-4 renglones, 1-3 ítems) y 20.000 turnos — generados por
  `pnpm --filter api db:seed:volumen` (`apps/api/src/db/seeds/volumen/`), con un generador determinístico
  (xorshift32, semilla fija) para que "antes" y "después" midan exactamente el mismo dataset. Se suma al seed
  base + demo habituales (`db:seed`).
- **Base dedicada `taller_perf`**: separada de `taller` (desarrollo), `taller_test` (la trunca la suite de
  integración) y `taller_e2e` (la resetea Playwright con conteos específicos) — insertar 35.000+ filas ahí
  hubiera sido invasivo. Se crea en `infra/postgres/init/01-crear-taller-test.sql`, igual que las otras dos.
- **Medición**: `pnpm --filter api perf:medir` (`apps/api/scripts/perf/`) levanta la API real como proceso
  hijo contra `taller_perf`, hace login real por rol (ADMIN del seed base, MECANICO y CLIENTE del seed de
  volumen) y mide cada una de las 15 rutas: 5 muestras de warm-up descartadas + 40 medidas, **secuenciales**
  (no concurrentes, para medir la ruta y no la contención del pool entre rutas), con pacing fijo de ~4 req/seg
  — bajo el rate limit general de 300 req/min/IP (`apps/api/src/shared/http/rate-limit.ts`): un 429 durante la
  medición se trata como bug del script, nunca como resultado válido. p95 = percentil 95 (método del rango
  más cercano) sobre las 40 muestras ordenadas.
- **Runbook para repetirlo** (no corre en CI — verificación manual, 🧭, igual que M9-P3/P4):
  ```bash
  # una vez, si el volumen de Docker no tiene taller_perf todavía:
  docker exec mechclinic-postgres-1 psql -U postgres -c "CREATE DATABASE taller_perf;"

  DATABASE_URL=postgres://postgres:postgres@localhost:5433/taller_perf pnpm --filter api db:reset
  DATABASE_URL=postgres://postgres:postgres@localhost:5433/taller_perf pnpm --filter api db:seed
  DATABASE_URL=postgres://postgres:postgres@localhost:5433/taller_perf pnpm --filter api db:seed:volumen
  DATABASE_URL=postgres://postgres:postgres@localhost:5433/taller_perf pnpm --filter api perf:medir
  ```

## Resultado "antes" (schema sin los fixes de este hito)

| Ruta | Rol | p50 (ms) | p95 (ms) | ¿> 2000ms? |
|---|---|---|---|---|
| Tablero de OTs | admin | 20 | 27 | no |
| Detalle de OT | admin | 14 | 17 | no |
| Ítems de la OT | mecanico | 13 | 15 | no |
| Disponibilidad | cliente | 23 | 27 | no |
| Listado de turnos | admin | 53 | 76 | no |
| Detalle de turno | admin | 17 | 21 | no |
| Historial clínico | cliente | 22 | 29 | no |
| Próximos servicios | cliente | 21 | 25 | no |
| Detalle de presupuesto | mecanico | 14 | 20 | no |
| Buscar vehículo por patente (control) | admin | 13 | 17 | no |
| Buscar clientes | admin | 12 | 15 | no |
| Buscar repuestos | admin | 10 | 13 | no |
| Subsistemas (control) | mecanico | 7 | 9 | no |
| Vehículos del cliente | admin | 8 | 10 | no |
| Notificaciones | mecanico | 10 | 13 | no |

Ya acá, con el schema sin tocar, las 15 rutas cumplen p95 < 2s: los volúmenes que pide la tarea (2.000-20.000
filas) son chicos para Postgres, y el código ya evitaba sistemáticamente el N+1 (batching con `inArray` +
`Map` + `Promise.all` en `ordenes-trabajo.service.ts`, `ot-items.service.ts`, `presupuestos.service.ts`). Eso
no exime de corregir lo que la tarea nombra explícitamente — paginación e índices — así que se corrigió igual.

## Diagnóstico

Dos defectos reales confirmados por lectura de código antes de medir, más `EXPLAIN ANALYZE` sobre las dos
queries más sensibles al volumen para decidir qué más ameritaba cambio:

1. **`GET /repuestos` sin paginación** (`packages/shared/src/schemas/catalogo.ts`,
   `RepuestosRepository.listar`): devolvía el catálogo completo sin `LIMIT`. Con el catálogo ampliado a ~800
   filas para esta medición ya era un defecto real, no sólo teórico.
2. **Búsqueda de texto sin índice** (`ClientesRepository.buscar`, `RepuestosRepository.listar`): `ILIKE
   '%...%'` con comodín inicial sobre `clientes` (documento, nombre+apellido, email) y `repuestos`
   (código, descripción), sin `pg_trgm`/GIN.
3. **`titularidades.vehiculo_id` sin índice btree propio**: sólo lo cubría parcialmente el GiST del `EXCLUDE
   ex_titularidad_sin_solape`, usado por el JOIN de "titular vigente" (`VehiculosRepository.conTitularVigente`).

`EXPLAIN ANALYZE` de las dos queries candidatas a corrección condicional (Grupo B del plan), bajo las 20.000
turnos / 10.000 OTs sembradas:

```
-- TurnosRepository.buscar: filtra por upper(rango)/lower(rango) (funciones, no operadores de rango)
EXPLAIN ANALYZE SELECT * FROM turnos
  WHERE upper(rango) > (now() - interval '7 days') AND lower(rango) < (now() + interval '7 days')
  ORDER BY lower(rango) DESC, id DESC LIMIT 20;
->  Seq Scan on turnos (actual time=8.795..8.796 rows=0 loops=1)
      Filter: upper(rango) > ... AND lower(rango) < ...
      Rows Removed by Filter: 20000
Execution Time: 9.000 ms
```
Confirma el defecto sospechado: `upper()`/`lower()` como funciones sobre la columna no usan el GiST de
`ix_turnos_rango` (que sólo sabe aprovechar los operadores de rango nativos, `&&`/`<<`/etc.), así que el plan
hace un Seq Scan completo de las 20.000 filas. **No se corrigió**: con esta cardinalidad el Seq Scan tarda 9ms,
muy lejos de los 2000ms del RNF2 — es un defecto real que vale la pena anotar para un volumen mucho mayor,
pero reescribir el filtro sin evidencia de que haga falta sería la limpieza especulativa que la tarea pide
evitar explícitamente ("Corregí lo que supere 2 s").

```
-- Tablero de OTs: filtro por estado (parcial) + orden por ingresado_en
EXPLAIN ANALYZE SELECT * FROM ordenes_trabajo
  WHERE estado IN ('PENDIENTE','EN_REPARACION','ESPERA_REPUESTOS','FINALIZADO')
  ORDER BY ingresado_en DESC, id DESC LIMIT 20;
->  Index Scan using ux_ot_vehiculo_abierta on ordenes_trabajo (actual time=0.039..0.677 rows=765 loops=1)
Execution Time: 0.905 ms
```
El índice parcial único `ux_ot_vehiculo_abierta` (a lo sumo una OT abierta por vehículo) ya resuelve el filtro
de forma eficiente — 0,9ms. **No hace falta** el índice compuesto `(estado, ingresado_en)` que el plan había
dejado como candidato condicional.

`entregadasDeVehiculo` (historial clínico, sin `LIMIT`) y las 4 queries secuenciales de `calcularFranjas`
(disponibilidad) tampoco se tocaron: lo primero es una decisión de producto (historial completo, H-1) y lo
segundo es una limitación real de Postgres (un cliente de conexión no corre queries en paralelo, documentado
en el propio código) — ninguna de las dos está entre los defectos que la tarea nombra, y ninguna mostró p95
alto.

## Correcciones aplicadas

| Corrección | Archivos |
|---|---|
| Paginar `GET /repuestos` (`{data,meta}`, igual que el resto de la API) | `packages/shared/src/schemas/catalogo.ts`, `apps/api/src/modules/catalogo/repuestos.{repository,controller}.ts`, `apps/api/src/modules/catalogo/catalogo.service.ts`, `apps/web/src/features/catalogo/api.ts` |
| Índice btree `ix_titularidades_vehiculo` | `apps/api/src/db/schema/clientes-vehiculos.ts`, migración `0005_titularidades_indice_vehiculo.sql` |
| Columna generada `clientes.nombre_completo` (soporte del índice de abajo) | `apps/api/src/db/schema/clientes-vehiculos.ts`, migración `0006_clientes_nombre_completo.sql`, `apps/api/src/modules/clientes-vehiculos/clientes.repository.ts` |
| `pg_trgm` + 5 índices GIN (`clientes`: nombre completo, documento, email · `repuestos`: código, descripción) | migración a mano `0007_busqueda_texto_pg_trgm.sql` (Drizzle no modela `gin_trgm_ops` en esta versión — mismo criterio que el `EXCLUDE` de `0002_restricciones_y_triggers_parte_1.sql`) |

Todas actualizadas en `docs/03-modelo-datos.md` (DDL normativo) en el mismo cambio; `pnpm --filter api
db:verify-ddl` confirma que el documento y las migraciones aplicadas coinciden (488 objetos comparados, sin
diferencias).

## Resultado "después" (mismo volumen, schema con las migraciones 0005-0007 aplicadas)

| Ruta | Rol | p50 (ms) | p95 (ms) | ¿> 2000ms? |
|---|---|---|---|---|
| Tablero de OTs | admin | 23 | 30 | no |
| Detalle de OT | admin | 13 | 17 | no |
| Ítems de la OT | mecanico | 12 | 21 | no |
| Disponibilidad | cliente | 23 | 29 | no |
| Listado de turnos | admin | 55 | 68 | no |
| Detalle de turno | admin | 16 | 20 | no |
| Historial clínico | cliente | 21 | 28 | no |
| Próximos servicios | cliente | 21 | 27 | no |
| Detalle de presupuesto | mecanico | 13 | 20 | no |
| Buscar vehículo por patente (control) | admin | 12 | 16 | no |
| Buscar clientes | admin | 12 | 22 | no |
| Buscar repuestos | admin | 9 | 11 | no |
| Subsistemas (control) | mecanico | 6 | 10 | no |
| Vehículos del cliente | admin | 9 | 11 | no |
| Notificaciones | mecanico | 10 | 12 | no |

Los valores entre "antes" y "después" son prácticamente iguales porque ninguna de las 15 rutas estaba cerca
del límite con este volumen — el objetivo de este hito no era bajar un número que ya estaba bien, sino dejar
corregidos los defectos reales que la tarea nombra (paginación, índices) y el método (seed de volumen +
medición reproducible) documentado para cuando el volumen real lo justifique.

## Veredicto

✔ **p95 < 2 s en las 15 rutas medidas**, antes y después de los fixes (RNF2, `docs/02 §15`). La excepción del
LLM no aplica a ninguna de las 15: todas son rutas de datos (tablero, agenda, historial, presupuesto,
catálogo), no el asistente de triaje/consulta.
