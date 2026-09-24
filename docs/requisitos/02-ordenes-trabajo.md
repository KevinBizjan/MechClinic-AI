# 02 — Módulo de Órdenes de Trabajo (RF2 + RF6)

Cubre el ciclo completo del ingreso de un vehículo: recepción, presupuestación con semáforo, reparación y entrega. Involucra dos módulos de Fase 1 (`ordenes-trabajo` y `presupuestos`) que se documentan juntos acá porque el ciclo de vida que pediste sólo se entiende viéndolos combinados.

## 1. Entidades

| Entidad | Tabla | Notas |
|---|---|---|
| Orden de Trabajo | `ordenes_trabajo` | El ingreso físico. Estado real ✨ ahora incluye `ESPERA_REPUESTOS` (ADR-016) |
| Historial de estados de la OT | `ot_historial_estados` | Auditoría de cada transición |
| Inspección de ingreso (estado del motor) ✨ | `ot_inspecciones_ingreso` | Lecturas del motor al ingreso: temperatura del refrigerante, presión de aceite, tensión de batería y códigos OBD-II. Una por OT, opcional e informativa (**ADR-020**) |
| Presupuesto | `presupuestos` | Cotización dentro de una OT (1 en curso a la vez) |
| Renglón de presupuesto | `presupuesto_renglones` | Trabajo cotizado; lleva la criticidad 🔴🟡🟢 y la decisión del cliente |
| Ítem de presupuesto | `presupuesto_items` | Repuesto o mano de obra dentro de un renglón (snapshot de precio) |
| Ítem de OT (consumo real) | `ot_items` | Lo efectivamente usado/hecho; puede provenir de un ítem aprobado o cargarse directo |
| Repuesto (catálogo) | `repuestos` | Precio de referencia |
| Configuración | `configuracion_taller` | `tarifa_hora_mano_obra` |

## 2. Estado visible: la vista unificada que pediste

El ciclo de vida que pediste (`Borrador → Presupuestado → Aprobado → En Reparación → Espera de Repuestos → Finalizado → Entregado`) **no es una columna nueva**: es una función pura que combina `ordenes_trabajo.estado` con el estado del presupuesto en curso de esa OT. Vive en `modules/ordenes-trabajo/domain/estado-visible.ts` y la usan el tablero del taller y el detalle que ve el cliente.

```ts
function estadoVisibleOT(ot: OrdenTrabajo, presupuestoVigente: Presupuesto | null): EstadoVisibleOT {
  if (ot.estado === 'CANCELADA')       return presupuestoVigente?.estado === 'RECHAZADO' ? 'RECHAZADO' : 'CANCELADA';
  if (ot.estado === 'ENTREGADO')       return 'ENTREGADO';
  if (ot.estado === 'FINALIZADO')      return 'FINALIZADO';
  if (ot.estado === 'ESPERA_REPUESTOS')return 'ESPERA_REPUESTOS';
  if (ot.estado === 'EN_REPARACION')   return 'EN_REPARACION';
  // ot.estado === 'PENDIENTE':
  if (!presupuestoVigente || presupuestoVigente.estado === 'BORRADOR') return 'BORRADOR';
  if (presupuestoVigente.estado === 'EMITIDO')                        return 'PRESUPUESTADO';
  return 'BORRADOR'; // caso transitorio: recién aprobado, la propia transacción ya movió la OT a EN_REPARACION
}
```

| Estado visible | `ot.estado` | `presupuesto.estado` |
|---|---|---|
| Borrador | `PENDIENTE` | sin presupuesto o `BORRADOR` |
| Presupuestado | `PENDIENTE` | `EMITIDO` |
| En Reparación | `EN_REPARACION` | (el que quedó aprobado; queda de registro histórico) |
| Espera de Repuestos | `ESPERA_REPUESTOS` | — |
| Finalizado | `FINALIZADO` | — |
| Entregado | `ENTREGADO` | — |
| Cancelada / Rechazado | `CANCELADA` | `RECHAZADO` o cancelación directa |

Esto conserva la separación OT/Presupuesto de la Fase 1 (una OT puede tener presupuestos rechazados y luego uno nuevo aprobado, sin perder ese historial) y a la vez le muestra al taller y al cliente **exactamente** la secuencia de 7 pasos que pediste.

## 3. Endpoints / Acciones

| Acción | Endpoint | Rol |
|---|---|---|
| Recepción (crea la OT) | `POST /ordenes-trabajo { vehiculoId, turnoId?, kmIngreso, motivoIngreso }` | ADMIN |
| Ver OT (con estado visible) | `GET /ordenes-trabajo/:id` | ADMIN, MECANICO; CLIENTE la propia |
| Tablero del taller | `GET /ordenes-trabajo?estado=` | ADMIN, MECANICO |
| Asignar mecánico | `PATCH /ordenes-trabajo/:id { mecanicoId }` | ADMIN |
| Crear presupuesto (borrador) | `POST /ordenes-trabajo/:id/presupuestos` | MECANICO |
| Agregar/editar renglón | `POST/PATCH /presupuestos/:id/renglones` | MECANICO (sólo si `BORRADOR`) |
| Agregar/editar ítem | `POST/PATCH /presupuestos/:id/renglones/:rid/items` | MECANICO (sólo si `BORRADOR`) |
| Emitir presupuesto | `POST /presupuestos/:id/emitir` | MECANICO |
| Responder presupuesto (todo/nada por renglón) | `POST /presupuestos/:id/respuesta { decisiones: [{renglonId, decision}] }` | CLIENTE (o ADMIN si fue por teléfono) |
| Anular presupuesto | `POST /presupuestos/:id/anular` | MECANICO, ADMIN |
| Pasar a espera de repuestos | `POST /ordenes-trabajo/:id/pausar-espera-repuestos { motivo, fechaEstimada? }` | MECANICO |
| Reanudar reparación | `POST /ordenes-trabajo/:id/reanudar` | MECANICO |
| Cargar consumo real | `POST /ordenes-trabajo/:id/items` | MECANICO |
| Cargar o corregir el estado del motor | `PUT /ordenes-trabajo/:id/estado-motor { temperaturaRefrigeranteC, presionAceiteBar, voltajeBateriaV, codigosObd }` | MECANICO, ADMIN |
| Finalizar | `POST /ordenes-trabajo/:id/finalizar` | MECANICO |
| Entregar | `POST /ordenes-trabajo/:id/entregar` | ADMIN |
| Cancelar | `POST /ordenes-trabajo/:id/cancelar { motivo }` | ADMIN |
| PDF de la OT / del presupuesto | `GET /ordenes-trabajo/:id/pdf` · `GET /presupuestos/:id/pdf` | según propiedad |

## 4. Reglas de validación de negocio

**OT-1 — Transiciones sólo por comando, y sólo las permitidas por la máquina de estados.** No existe un `PATCH` genérico de `estado`. Cada comando valida el estado de origen con `SELECT … FOR UPDATE` dentro de una transacción; una transición no contemplada responde **422 `REGLA_VIOLADA`**. Secuencia real de `ordenes_trabajo.estado`: `PENDIENTE → EN_REPARACION → ESPERA_REPUESTOS ⇄ EN_REPARACION → FINALIZADO → ENTREGADO`, con salida a `CANCELADA` sólo desde `PENDIENTE`.

**OT-2 — La OT pasa a `EN_REPARACION` únicamente junto con la aprobación del presupuesto, en la misma transacción.** No hay un paso manual "aprobar OT": `POST /presupuestos/:id/respuesta` con al menos un renglón aprobado calcula el nuevo estado del presupuesto (`APROBADO`/`APROBADO_PARCIAL`) **y**, en esa misma transacción, mueve `ordenes_trabajo.estado → EN_REPARACION` y copia los ítems de los renglones aprobados a `ot_items` (con `presupuesto_item_id` de trazabilidad). Si algo falla a mitad de camino, se revierte todo (ADR-007).

**OT-3 — `ESPERA_REPUESTOS` es una sub-fase de `EN_REPARACION`, no un atajo.** Sólo se entra desde `EN_REPARACION` y sólo se sale hacia `EN_REPARACION` (nunca directo a `FINALIZADO`). Requiere `motivo` obligatorio (texto libre en el MVP, guardado en `ot_historial_estados.nota`; se promueve a columnas dedicadas si el taller necesita reportar por proveedor). No bloquea el puesto de trabajo: el vehículo puede salir de piso mientras espera el repuesto (la agenda ya lo modela así — el turno se cerró en la recepción, ver `docs/03 §7.1`).

**OT-4 — No se puede `finalizar` con renglones aprobados sin ejecutar.** `POST /ordenes-trabajo/:id/finalizar` valida que todo `presupuesto_item_id` de un renglón `APROBADO` de **cualquier** presupuesto de la OT tenga su `ot_item` correspondiente cargado. Si el mecánico decide no hacer un trabajo aprobado, primero debe anularlo explícitamente con nota (no simplemente omitirlo) — la trazabilidad entre lo cotizado y lo ejecutado no puede tener huecos silenciosos.

**OT-5 — `entregar` exige `finalizar` previo y orden cronológico.** Ya reforzado en BD (`ck_ot_cronologia`, `ck_ot_entregada`); el servicio además exige que el usuario que entrega sea ADMIN (el mecánico finaliza el trabajo técnico, el mostrador entrega y cobra).

**OT-6 — Rechazo total del presupuesto (resuelve decisión abierta #5 de `docs/05`).** Si el cliente rechaza **todos** los renglones de un presupuesto `EMITIDO` y no hay otro presupuesto en curso, la OT pasa automáticamente a `CANCELADA` (no queda "colgada" en `PENDIENTE`). Si el taller ya invirtió tiempo en el diagnóstico y quiere cobrarlo, el mecánico debe cargar ese diagnóstico como un renglón propio (criticidad informativa) **antes** de emitir — no hay forma de cobrar un diagnóstico después de un rechazo total; esto es una decisión de proceso, no una limitación técnica.

**OT-7 — Estado del motor: inspección de ingreso opcional, informativa y de una por OT (ADR-020).** Al recibir el vehículo —o después, mientras la OT siga abierta— el taller puede registrar las lecturas del motor: temperatura del refrigerante (°C), presión de aceite (bar), tensión de la batería (V) y los códigos OBD-II leídos (una lista, vacía si el escáner no informó fallas). `PUT /ordenes-trabajo/:id/estado-motor` crea o reemplaza la única fila de la OT (`ot_inspecciones_ingreso`) dentro de una transacción, con `SELECT … FOR UPDATE` sobre la OT.

- **Quién y cuándo.** La cargan y la corrigen MECANICO y ADMIN, mientras la OT no esté `ENTREGADO` ni `CANCELADA` (422 `REGLA_VIOLADA` si lo está; `docs/03 S9`). Queda `registrado_por` con quien la guardó por última vez; una corrección pisa el valor anterior y en el MVP no se guarda historial de cambios.
- **Completa y válida.** Las tres lecturas son obligatorias en conjunto (no hay inspección "a medias") y deben caer en su rango físico, que la BD refuerza con `CHECK`: refrigerante de −40 a 150 °C, presión de 0 a 10 bar y tensión de 0 a 30 V. Fuera de ese rango es un error de carga y se responde 400. Cada código OBD-II se normaliza a mayúsculas, debe cumplir `^[PCBU][0-3][0-9A-F]{3}$` (p. ej. `P0810`), no puede repetirse y se admiten hasta 20.
- **"Dentro de rango" y "Fuera de rango" son derivados (ADR-009).** El mapper los calcula con los rangos de referencia de `packages/shared/src/estado-motor.ts` —una sola fuente para la API y la web, que también guarda la escala de cada medidor—: refrigerante de 80 a 105 °C, presión de aceite de 2,5 a 6,0 bar y batería de 12,4 a 14,8 V; los extremos cuentan como "dentro". No se guardan ni se configuran por taller. Son una ayuda de lectura, no un diagnóstico: no cambian el estado de la OT, no agregan renglones al presupuesto ni bloquean ninguna acción.
- **Quién la ve.** Sólo ADMIN y MECANICO, en el detalle de la OT: `GET /ordenes-trabajo/:id` devuelve `estadoMotor` —`temperaturaRefrigerante`, `presionAceite` y `voltajeBateria`, cada una con su `valor` y `enRango`, más `codigosObd` y `actualizadoEn`— o `null` si todavía no se cargó. El mapper del CLIENTE la omite. No figura en el PDF de la OT ni en el historial clínico del MVP, y el asistente de IA no la recibe ni la usa.

**PR-1 — Un presupuesto emitido es inmutable.** `EMITIDO` y posteriores no admiten `PATCH` de renglones ni ítems (`docs/03 S2`). Una corrección exige `anular` el presupuesto (queda `ANULADO`, visible en el historial) y crear uno nuevo — nunca se edita "en caliente" algo que el cliente ya puede haber visto o aprobado.

**PR-2 — La respuesta del cliente es atómica y cubre todos los renglones pendientes.** `POST /presupuestos/:id/respuesta` recibe una decisión por **cada** renglón en estado `PENDIENTE`; si falta alguno, 400. El estado resultante del presupuesto (`APROBADO` / `APROBADO_PARCIAL` / `RECHAZADO`) se **deriva** de las decisiones, nunca lo elige el llamador directamente.

**PR-3 — Cada renglón necesita al menos un ítem y una criticidad antes de poder emitirse.** `POST /presupuestos/:id/emitir` valida que todo renglón tenga `criticidad` asignada y ≥ 1 ítem; si no, 422. La criticidad la asigna siempre el mecánico — nunca el agente de IA (ver [04 IA-1](04-agente-ia-casos-uso.md)).

**PR-4 — Tarifa de mano de obra única, tomada como snapshot (resuelve decisión abierta #10 de `docs/05`).** Hay **una** tarifa horaria vigente (`configuracion_taller.tarifa_hora_mano_obra`), no una por tipo de trabajo — mantiene la presupuestación simple para el mecánico. Cada ítem de mano de obra guarda su propio `precio_unitario` (snapshot al momento de cargarlo) para que un cambio posterior de la tarifa **no** altere presupuestos ya emitidos. Si el taller necesitara tarifas diferenciadas en el futuro, se resuelve con una tabla `tarifas_mano_obra(subsistema_id, precio_hora)` sin romper el modelo (el `precio_unitario` del ítem ya está desacoplado de la configuración global).

**PR-5 — El subtotal y el total son siempre calculados, nunca tipeados.** `presupuesto_items.subtotal` es columna generada (`cantidad × precio_unitario`); los totales del presupuesto (general, por criticidad, por tipo, aprobado) salen de `v_presupuesto_totales` (`docs/03 §4`). La UI puede mostrar una vista previa local mientras se edita, pero el valor que se emite y se cobra es siempre el que devuelve la API.
