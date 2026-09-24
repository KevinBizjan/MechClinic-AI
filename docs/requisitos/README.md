# Fase 3 — Especificación Funcional y Módulos

> Detalla **entidades, endpoints y reglas de negocio** por módulo. Se apoya en la arquitectura de `docs/01–06` (Fase 1) y la extiende donde hacía falta: los cambios de modelo quedan como ADRs nuevos en [`../06-decisiones-arquitectura.md`](../06-decisiones-arquitectura.md) (ADR-016 a ADR-019; el ADR-020 lo sumó la Fase 5) y el DDL correspondiente ya está incorporado a [`../03-modelo-datos.md`](../03-modelo-datos.md).

## Índice

| Doc | Módulo | RF |
|---|---|---|
| [01](01-vehicular-clientes.md) | Vehicular & Clientes | RF1 |
| [02](02-ordenes-trabajo.md) | Órdenes de Trabajo (incluye presupuestación) | RF2, RF6 |
| [03](03-historial-clinico.md) | Historial Clínico | RF3 |
| [04](04-agente-ia-casos-uso.md) | Agente de IA — casos de uso | RF5 |

## Reconciliación con la arquitectura de Fase 1

El prompt de esta fase pedía cosas puntuales que **no calzaban tal cual** con lo ya construido. En vez de forzarlas, resolví cada choque y lo dejo explícito acá:

### 1. Ciclo de vida de la OT vs. presupuesto como entidad separada

Pediste: `Borrador → Presupuestado → Aprobado → En Reparación → Espera de Repuestos → Finalizado → Entregado`.

Lo ya construido (ADR-007/008, Fase 1) separa **OT** (el ingreso físico del vehículo) de **Presupuesto** (la cotización), porque un ingreso puede tener presupuestos rechazados, reemplazados o ampliaciones — meterlo todo en un solo estado de la OT pierde esa historia y viola la 3FN (un mismo hecho, "cuánto se cotizó y qué decidió el cliente", terminaría duplicado o forzado dentro del estado de la OT).

**Resolución:** mantengo `ot` y `presupuesto` separados, y agrego una función derivada — **estado visible** — que combina ambos exactamente en la secuencia que pediste. No se almacena (ADR-009): se calcula. Ver [02 §2](02-ordenes-trabajo.md#2-estado-visible-la-vista-unificada-que-pediste). Además, tu estado **"Espera de Repuestos" no existía** en el modelo de Fase 1 — lo agregué como valor nuevo del enum `estado_ot` (**ADR-016**) porque es una sub-fase real y útil de `EN_REPARACION`, no algo derivable.

### 2. El agente de IA respondiendo historial y sugiriendo revisiones

Pediste que el agente conteste *"¿cuándo se cambió la correa de distribución?"* y sugiera revisiones por modelo/km. La Fase 1 (`docs/04`) sólo definió un agente de **triaje** (interpreta síntomas → pre-reserva) y dejó esto explícitamente en *"Evolución (fuera del MVP)"*.

**Resolución:** lo traigo al alcance ahora, pero como un **segundo modo del agente, de sólo lectura** (`AgenteConsultaFacade`), separado del de triaje — nunca el mismo componente que puede escribir turnos también contesta preguntas libres sobre datos. Ver [04](04-agente-ia-casos-uso.md). Esto requirió: una columna discriminadora en `conversaciones_ia` y una tabla nueva `intervalos_mantenimiento` (**ADR-018**).

### 3. Fotos y observaciones del historial

No había almacenamiento de archivos en el stack de Fase 1 (deliberado: no hacía falta hasta ahora). Se agrega una tabla `ot_item_adjuntos` que guarda sólo la referencia (`storage_key`); el archivo va a un bucket S3-compatible (**ADR-019**, ver [01 §addendum](../01-stack-tecnologico.md)).

### 4. Decisiones abiertas de la Fase 1 que esta fase resuelve

`docs/05-planificacion-inicial.md §6` dejó 10 preguntas de negocio pendientes. Esta fase responde:

| # | Pregunta | Resuelta en |
|---|---|---|
| 4 | Historial con dueño anterior | [03 §4 regla H4](03-historial-clinico.md) |
| 5 | Rechazo total del presupuesto | [02 §4 regla OT-6](02-ordenes-trabajo.md) |
| 9 | Km menor al último registrado | [01 §3 regla V-3](01-vehicular-clientes.md) |
| 10 | Tarifa de mano de obra | [02 §4 regla PR-4](02-ordenes-trabajo.md) |

Las preguntas 1, 2, 3, 6, 7, 8 (agenda, vinculación de cuentas, cancelación con anticipación, garantías por defecto, aprobación telefónica) **siguen abiertas** — son de agenda/turnos y de presupuestos, no las tocó este pedido; se resuelven cuando se detalle esos módulos en profundidad o antes de implementarlos.

### 5. Estado del motor en el detalle de la OT (surgió en la Fase 5)

El diseño del detalle de la OT (`docs/wireframes/`) mostraba lecturas del motor —temperatura, presión de aceite, batería y códigos OBD-II— que ningún requisito definía. **Resolución:** se incorporan como una inspección de ingreso opcional e informativa (`ot_inspecciones_ingreso`), sin tocar la máquina de estados ni el presupuesto. Ver [02 §4 regla OT-7](02-ordenes-trabajo.md) y **ADR-020**.

## Convención de estas fichas

Cada módulo lista: **Entidades** (con su tabla en `docs/03`, marcando ✨ lo nuevo de esta fase), **Endpoints/Acciones**, y **Reglas de validación de negocio** con un id corto (`V-1`, `OT-1`, `H-1`, `IA-1`) para poder referenciarlas desde el código (`// ver docs/requisitos/02 OT-3`) y desde los tests.
