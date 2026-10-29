# M5 — Órdenes de Trabajo y Presupuestos con Semáforo

| | |
|---|---|
| **Objetivo** | Ciclo completo del ingreso: recepción → presupuesto con semáforo 🔴🟡🟢 → aprobación del cliente por renglón → reparación (con espera de repuestos) → entrega, con PDF del presupuesto y de la OT. |
| **Responsables** | Valentino (P1–P8) · Sebastian (P9: módulo de reportes, que reutiliza M6) |
| **Depende de** | M3, M4 |
| **Cierra en el TFI** | **RF2** — Órdenes de Trabajo · **RF6** — Presupuestación Asistida y Semáforo · patrón **Factory Method** · PDFKit |
| **Reglas** | `docs/requisitos/02-ordenes-trabajo.md` (OT-1 a OT-7, PR-1 a PR-5) · V-3 de `docs/requisitos/01` |
| **Decisiones previas** | #7 y #8 de [README §5](README.md#5-decisiones-de-negocio-pendientes-gates) |
| **Etapa** | C |

---

### M5-P1 · Dominio: máquinas de estado

```text
Funciones puras con tests exhaustivos de transiciones válidas e inválidas:
- modules/ordenes-trabajo/domain/ot-estados.ts: máquina de docs/03 §7.2, con ESPERA_REPUESTOS (ADR-016).
- modules/ordenes-trabajo/domain/estado-visible.ts: estadoVisibleOT de docs/requisitos/02 §2 (ADR-017), con un test por fila de la tabla.
- modules/presupuestos/domain/presupuesto-estados.ts: máquina de docs/03 §7.3 y derivarEstadoRespuesta(decisiones) (PR-2).
```

✔ Cobertura ≥ 90 % en ambos `domain/`.

---

### M5-P2 · OT: recepción y consulta · 🧭

```text
Módulo ordenes-trabajo (docs/requisitos/02 §3, OT-1; V-3 de docs/requisitos/01):
- POST /ordenes-trabajo (ADMIN): recepción desde un turno CONFIRMADO (el turno pasa a INGRESADO en la misma transacción) o sin turno. km_ingreso ≥ último km del vehículo, salvo override de un ADMIN con nota obligatoria. cliente_id = titular vigente (snapshot). Registro en ot_historial_estados. 409 si el vehículo ya tiene una OT abierta.
- GET /ordenes-trabajo (tablero, filtros por estado y mecánico, incluye estadoVisible), GET /ordenes-trabajo/:id (presupuestos, ítems e historial de estados) y PATCH para asignar mecánico y cargar diagnóstico.
- Un CLIENTE sólo ve sus OTs (ajena → 404).
Tests por regla.
```

✔ Recibir un vehículo con km menor al último como MECANICO → 422; como ADMIN con nota → 201.

---

### M5-P3 · OT: comandos y consumos reales

```text
Comandos de OT (docs/requisitos/02 OT-1, OT-3, OT-4, OT-5):
- pausar-espera-repuestos (motivo obligatorio en ot_historial_estados.nota) y reanudar.
- finalizar: cada ítem de un renglón APROBADO debe tener su ot_item; el turno pasa a COMPLETADO en la misma transacción.
- entregar: sólo ADMIN.
- cancelar: sólo desde PENDIENTE, con motivo obligatorio.
Todos con SELECT … FOR UPDATE, fila en el historial de estados y evento ot.estado_cambiado post-commit (al FINALIZAR se notifica al cliente: "tu vehículo está listo").
CRUD de ot_items mientras la OT no esté ENTREGADA (precio como snapshot; garantía en meses/km opcional).
Estado del motor (docs/requisitos/02 OT-7, docs/03 S9, ADR-020): PUT /ordenes-trabajo/:id/estado-motor (MECANICO y ADMIN) crea o reemplaza la inspección de ingreso de la OT con INSERT … ON CONFLICT (ot_id) DO UPDATE, con SELECT … FOR UPDATE sobre la OT; 422 si está ENTREGADO o CANCELADA. En packages/shared: el schema Zod del body (códigos OBD en mayúsculas, sin repetidos, hasta 20) y src/estado-motor.ts con los rangos de referencia, la escala de cada medidor (docs/wireframes/design-tokens.md §4) y evaluarLectura(). GET /ordenes-trabajo/:id devuelve estadoMotor (temperaturaRefrigerante, presionAceite y voltajeBateria, cada una con valor y enRango, más codigosObd y actualizadoEn) o null, sólo para ADMIN y MECANICO: el mapper del CLIENTE lo omite. No se agrega a los PDF ni al historial.
Tests, incluidos los extremos de cada rango (cuentan como dentro de rango).
```

✔ `ESPERA_REPUESTOS → FINALIZADO` directo → 422 · finalizar con un ítem aprobado sin ejecutar → 422 · `PUT /ordenes-trabajo/:id/estado-motor` con una presión de 12 bar → 400 y sobre una OT `ENTREGADO` → 422 · el `GET` de un CLIENTE no incluye `estadoMotor`.

---

### M5-P4 · Presupuesto: borrador · 🧭

```text
Módulo presupuestos (docs/requisitos/02 PR-1, PR-4, PR-5; docs/03 §4):
- Crear un borrador para una OT PENDIENTE o EN_REPARACION (409 si ya hay uno en curso).
- CRUD de renglones (descripción, subsistema, criticidad, orden) y de ítems: REPUESTO desde el catálogo o libre; MANO_OBRA con cantidad en horas y precio = tarifa vigente. precio_unitario siempre como snapshot. Todo esto sólo en BORRADOR.
- GET /presupuestos/:id devuelve los totales desde v_presupuesto_totales (montos como string).
- CRUD del catálogo de repuestos (ADMIN; se desactivan, no se borran).
Tests.
```

✔ Cambiar la tarifa en `configuracion_taller` no altera los ítems ya cargados.

---

### M5-P5 · Presupuesto: emisión y respuesta · 🧭

```text
Completá presupuestos (docs/requisitos/02 OT-2, OT-6, PR-1, PR-2, PR-3):
- POST /presupuestos/:id/emitir: cada renglón necesita criticidad y al menos 1 ítem. Fija emitido_en y valido_hasta (dias_validez_presupuesto). Desde acá es inmutable.
- POST /presupuestos/:id/anular.
- POST /presupuestos/:id/respuesta: el CLIENTE dueño, o el ADMIN (respuesta telefónica, con nota). Debe incluir una decisión por CADA renglón pendiente; el estado se deriva. En la MISMA transacción: si hay aprobados y la OT está PENDIENTE → EN_REPARACION + copia de los ítems aprobados a ot_items con presupuesto_item_id; si todo se rechaza y no hay otro presupuesto en curso → OT CANCELADA.
- Eventos presupuesto.emitido (notifica al cliente) y presupuesto.respondido (notifica al mecánico).
Tests: flujo completo y rollback si falla la copia; un presupuesto adicional durante EN_REPARACION suma ítems sin cambiar el estado de la OT.
```

✔ `curl -X PATCH` a un renglón de un presupuesto emitido → 409/422.

---

### M5-P6 · Recepción y tablero (web, taller)

```text
Pantallas del taller, siguiendo docs/wireframes/ si existen:
- Recepción desde un turno de la grilla (botón "Recibir vehículo") o sin turno (búsqueda por patente), con aviso de km menor y override de ADMIN.
- Tablero /taller/ordenes con columnas por estado visible (Borrador, Presupuestado, En reparación, Espera de repuestos, Finalizado).
- Detalle de OT: comandos según el estado, historial de estados, consumos reales y garantías, y el bloque "Estado del motor" (OT-7): tres medidores con "Dentro de rango" o "Fuera de rango" y los códigos OBD-II (o "Sin códigos"). Sin cargar, una caja punteada con "Inspección en fosa pendiente. El mecánico carga temperatura, presión de aceite, batería y códigos OBD al recibir el vehículo."; ADMIN y MECANICO, con la OT abierta, ven la acción para cargarlo o editarlo en un diálogo (tres valores y los códigos como chips). El CLIENTE no lo ve.
Pensado para tablet.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/ordenes-tablero.png (tablero por estado con filtros "Todas", "Mis órdenes" y "Con triaje IA"); app/ordenes-filtro-mis-ordenes.png (filtro "Mis órdenes" con columnas sin resultados); app/ordenes-detalle-resumen.png, app/ordenes-detalle-triaje.png, app/ordenes-detalle-consumos.png y app/ordenes-detalle-espera.png (modal de detalle con pestañas Resumen mecánico, Triaje IA y Consumos; el último muestra la espera de repuestos con su motivo); dialogos/recepcion.png y dialogos/recepcion-por-patente.png (recepción desde un turno o por patente); dialogos/recepcion-km-menor.png (aviso de km menor con confirmación del Admin); dialogos/recepcion-exito.png (orden creada); movil/m-tablero.png, movil/m-tablero-en-reparacion.png y movil/m-tablero-espera.png (tablero por estado con selector de chips). Estados de datos: estados/ordenes-{cargando,vacio,error}.png. En las imágenes el Admin puede ejecutar acciones del mecánico; acá rigen OT-1 a OT-5. El bloque "Estado del motor" está en app/ordenes-detalle-resumen.png (en rango y sin códigos), app/ordenes-detalle-consumos.png (con el código P0810) y app/ordenes-detalle-espera.png (batería fuera de rango); el estado sin cargar y el diálogo de carga no tienen imagen (docs/wireframes/README.md, "Sin dibujar"). Los medidores siguen design-tokens.md §4: fuera de rango van en tinta oscura, nunca en rojo.
```

✔ Recibir un vehículo desde la grilla → aparece en la columna "Borrador" · cargar el estado del motor de una OT y verlo en el detalle · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M5-P7 · Editor de presupuesto (web, taller) · 🧭

```text
Editor de presupuesto dentro del detalle de la OT:
- Renglones expandibles con descripción, subsistema y criticidad. Componente Semaforo: círculo de color + texto, accesible y apto para daltonismo.
- Ítems: buscador de repuestos del catálogo o ítem libre; mano de obra en horas con la tarifa vigente precargada.
- Totales por criticidad, por tipo y general: vista previa local; al guardar se muestran los del backend.
- Panel lateral reservado para el informe de triaje del agente IA (se completa en M7-P6; por ahora un placeholder).
- Botón Emitir con la validación de PR-3.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/presupuesto-borrador.png (borrador editable: criticidad por renglón, cantidades editables y "Emitir presupuesto"); app/presupuesto-error-emitir.png (renglón sin criticidad: no se puede emitir); app/presupuesto-editor.png y app/presupuesto-editor-fin.png (presupuesto emitido e inmutable, con totales por criticidad; el segundo es lo que queda debajo). Estados de datos: estados/presupuesto-{cargando,vacio,error}.png. Recordá que el semáforo es de uso exclusivo para la criticidad. La tarjeta "Triaje del asistente" es sólo informativa: el asistente no propone ítems ni criticidad. Las pestañas "Editor del mecánico" y "Vista del cliente" y el enlace "Reiniciar simulación" son del mockup: en la app cada rol ve su vista.
```

✔ Armar un presupuesto de 3 renglones (🔴🟡🟢) y emitirlo · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M5-P8 · Aprobación del cliente (web)

```text
- /cliente/presupuestos/:id (mobile-first): presupuesto emitido agrupado por criticidad (🔴 primero), con una explicación breve de cada color, total por grupo y general, toggle aprobar/rechazar por renglón, resumen "vas a aprobar $X" y confirmación final (envío único, PR-2).
- ADMIN: registrar la respuesta telefónica desde el detalle de la OT, con nota obligatoria.
- /cliente/ordenes: lista de OTs y presupuestos del cliente.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/presupuesto-vista-cliente.png y app/presupuesto-vista-cliente-fin.png (aprobar o rechazar por renglón, total aprobado en vivo y "Confirmar respuesta" sólo cuando todo está respondido); app/presupuesto-respondido.png (presupuesto respondido); movil/m-presupuesto.png y movil/m-presupuesto-fin.png (sin responder: resumen fijo al pie con "Respondé 5 más"); movil/m-presupuesto-completo.png (todo respondido, con la confirmación habilitada); movil/m-presupuesto-respondido.png (respuesta enviada); movil/m-ordenes.png (/cliente/ordenes). Las pestañas "Editor del mecánico" y "Vista del cliente" y "Reiniciar simulación" son del mockup. La respuesta telefónica del ADMIN (con nota obligatoria) no tiene imagen (docs/wireframes/README.md, "Sin dibujar").
```

✔ Desde el celular, el cliente aprueba 2 de 3 renglones → en el tablero la OT pasa a "En reparación" · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M5-P9 · Módulo de reportes (Factory) y PDFs · 🧭 · Sebastian

```text
Módulo reportes (docs/02 §9.4):
- Clase base ReportePdf con Template Method: encabezado con datos del taller, cuerpo abstracto, pie con numeración y fecha.
- ReporteFactory.crear(tipo).
- PresupuestoSemaforoPdf: renglones agrupados por criticidad con círculos vectoriales de color + etiqueta, ítems y totales.
- OrdenTrabajoPdf: datos del ingreso, trabajos realizados y garantías.
Streaming con Content-Type application/pdf. GET /presupuestos/:id/pdf y GET /ordenes-trabajo/:id/pdf con autorización por propiedad. Botones de descarga en las UIs del taller y del cliente.
Tests: la respuesta empieza con %PDF- y un documento ajeno da 404.
```

✔ El PDF abre con los círculos de color y los totales coinciden con la pantalla.

---

## Verificación del hito M5

- [x] Recorrido completo: no se hizo a mano en el navegador el camino feliz turno → … → entregar completo, pero
      `ordenes-trabajo-comandos.test.ts` y `presupuestos.test.ts` lo cubren tramo por tramo contra una base real
      (recepción, presupuesto con 🔴🟡🟢, emitir, aprobar/rechazar por renglón, copia a `ot_items`, espera de
      repuestos, reanudar, finalizar, entregar). Sí se verificó en el navegador `/cliente/ordenes` (M5-P8) con
      datos de la demo y el redirect de "Mis presupuestos".
- [x] Rechazo total de un presupuesto → OT `CANCELADA`.
      _`respuesta.test.ts`: "rechazar todo, sin otro presupuesto en curso, cancela la OT PENDIENTE (OT-6)"._
- [x] `select estado_anterior, estado_nuevo, usuario_id from ot_historial_estados where ot_id = …` muestra cada
      transición con su usuario. _Cubierto en `ordenes-trabajo-comandos.test.ts` para cada comando._
- [x] Mailpit: "presupuesto listo" al cliente y "vehículo listo" al finalizar.
      _No estaba implementado — se agregó `AvisosDeOts` (suscrito a `presupuesto.emitido` y `ot.estado_cambiado`
      → `FINALIZADO`), mismo patrón que `AvisosDeTurnos` de M4. Test de integración con el mailer en memoria:
      `test/notificaciones/avisos-de-ots.test.ts`._
- [x] PDFs de presupuesto y de OT descargables por el cliente dueño; otro cliente recibe 404.
      _El PDF era un mock de texto plano (`%PDF-1.4 mock`); ahora es un PDF real con PDFKit, con los círculos de
      color del semáforo. `reporte-pdf.test.ts` (7 tests, con `pdf-parse` para leer el texto real) + el 404 por
      propiedad ya estaba cubierto en `reportes.test.ts`._

> **Estado del hito: implementado** (P1 a P9). Falta la demo interna de 10 minutos al equipo y demostrarlo en
> producción (`docs/plan/trazabilidad-tfi.md`).

### Lo que agregó esta pasada, más allá de lo ya mergeado

- **`/cliente/ordenes`** (3er punto de M5-P8, que había quedado afuera): `GET /ordenes-trabajo` ahora acepta
  también a CLIENTE — el servicio filtra por `clienteId` del actor, igual que ya hacía `listarTurnos` en M4; no
  hubo que tocar el esquema de la query ni agregar un endpoint nuevo. Pantalla nueva `PaginaMisOrdenes.tsx`
  (`movil/m-ordenes.png`).
- **PDFKit real (M5-P9)**: se agregó `pdfkit` como dependencia; `ReportePdf`, `PresupuestoSemaforoPdf` y
  `OrdenTrabajoPdf` ahora dibujan con PDFKit en vez de escribir texto plano. El semáforo son círculos
  vectoriales de color (CLAUDE.md §7, uso exclusivo de 🔴🟡🟢).
- **`AvisosDeOts`**: nuevo suscriptor de notificaciones, ver arriba.
- **Bug de verificación encontrado y corregido, no relacionado con lo anterior**: `OrdenesTrabajoService` fijaba
  `finalizado_en`/`entregado_en` con `new Date()` (reloj de Node) mientras `ingresado_en` quedaba en el
  `default now()` de la columna (reloj de Postgres). Con los dos relojes desincronizados — algo que pasa de
  verdad entre el contenedor de Docker y el host, no es hipotético — `ck_ot_cronologia` podía rechazar un
  `finalizar()` legítimo; se vio como un test que fallaba de forma intermitente (`ordenes-trabajo-comandos.test.ts`,
  "finalizar"), antes sólo bajo carga. Se agregó el `reloj` inyectado por constructor (mismo patrón que
  `AgendaService`/`PresupuestosService`) y ahora `crear()` también fija `ingresadoEn` con ese reloj. Antes del fix,
  2 a 4 de cada 5 corridas de ese archivo fallaban; después, 61/61 archivos y 1105/1105 tests pasaron dos
  corridas completas seguidas.

### Pendiente (fuera de esta pasada)

- **"Mi panel" del cliente** (`app/panel-cliente.png`): sigue siendo el estado vacío de M3-P6. El panel completo
  mezcla esta OT (M5) con "Próximos servicios" (M6) y el asistente (M7), que no existen todavía — no se construyó
  una versión parcial para no mostrar una pantalla a medio hacer.
