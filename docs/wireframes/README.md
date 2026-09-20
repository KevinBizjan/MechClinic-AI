# Wireframes y mockups — Fase 5

Mockup interactivo de alta fidelidad de la plataforma. Es una maqueta navegable: los datos son de ejemplo y no hay backend. Sirve para validar el flujo, la jerarquía visual y los estados de cada pantalla antes de implementar el frontend (`docs/plan/`, hitos M2 en adelante).

## Dónde verlo

- **Versión interactiva:** artifact de Claude Design, <https://claude.ai/artifact/QqYs3MLMskcb4vXr3khMKu>. Es privado; hay que compartirlo desde el menú *Share* para que otras personas lo abran. El tablero "App completa (interactiva)" se abre en modo *Play*.
- **Fuentes versionadas:** [`mockup/`](mockup/). Cada `*.dc.html` es una pantalla y `canvas.json` es el índice del lienzo. Son componentes del formato de Claude Design (`<x-dc>`, `<sc-if>`, `<sc-for>`, `<dc-import>`) y no se abren directo en un navegador: necesitan el runtime del lienzo, que la carpeta no incluye. Sirven para versionar el diseño y para restaurarlo o retomarlo publicándolos en un lienzo de Claude Design.

## Pantallas

| Archivo | Pantalla | Módulo y requisito | Roles |
|---|---|---|---|
| `Main.dc.html` | Marco de la app: menú lateral, barra superior, simulador de rol y de estado | RF7 | Todos |
| `Panel.dc.html` | Panel del taller / Mi panel | Transversal | Admin, Mecánico, Cliente |
| `Agenda.dc.html` | Agenda por puesto, pre-reservas del asistente | RF4 | Admin, Mecánico |
| `Ordenes.dc.html` | Tablero de órdenes y modal de detalle | RF2 | Admin, Mecánico |
| `Presupuesto.dc.html` | Editor con semáforo y vista del cliente | RF6 | Todos |
| `Clientes.dc.html` | Clientes, vehículos y titularidad | RF1 | Admin |
| `Historial.dc.html` | Cronología, próximos servicios y consulta al historial | RF3 | Todos |
| `Asistente.dc.html` | Triaje de fallas y pre-reserva | RF5 | Todos |

## Estados representados

El selector **Simular** de la barra superior aplica un estado de datos a la pantalla activa:

| Estado | Qué muestra |
|---|---|
| Normal | Datos de ejemplo |
| Cargando | Esqueleto con la forma de cada pantalla |
| Vacío | Mensaje, causa y acción sugerida |
| Error | Falla del servidor con `code` y `X-Request-Id` (docs/02 §7.3), y "Reintentar" |

Además, cada pantalla tiene sus propios estados de negocio:

| Pantalla | Estados |
|---|---|
| Agenda | `PRE_RESERVADO`, `CONFIRMADO`, `INGRESADO`, `COMPLETADO`, `EXPIRADO`, bloqueo y día sin turnos |
| Órdenes | Borrador, Presupuestado, En reparación, Espera de repuestos, Finalizado, Entregado; columna vacía; filtro sin resultados; botones deshabilitados según rol |
| Presupuesto | Borrador, Emitido (inmutable), Aprobado, Aprobado parcial, Rechazado; renglón sin criticidad (error al emitir); confirmar deshabilitado hasta responder todo |
| Asistente | Ficha incompleta, completa y pre-reservada; caso crítico con aviso fijo; derivada por límite de 12 mensajes; entrada bloqueada mientras responde; no disponible (`LLM_NO_DISPONIBLE`) |
| Historial | Garantía vigente y vencida; respuesta con fuente; "sin registro"; redirección a triaje o al taller |
| Clientes | Búsqueda sin resultados |

## Decisiones de diseño

- **Color:** rojo, amarillo y verde se usan solo para la criticidad del presupuesto (docs/03). Los estados de orden usan gris, azul, celeste, marrón y verde azulado. La severidad del triaje usa una escala violeta y los errores usan tinta oscura, para no confundirse con el semáforo.
- **IA:** todo lo que produce el asistente va en violeta con borde animado y el chip "IA". El asistente nunca propone ítems ni criticidad (docs/04, IA-1 y PR-3).
- **Tipografía:** Bricolage Grotesque (títulos), Instrument Sans (texto) y JetBrains Mono (patentes y montos).
- **Iconos:** SVG de trazo con estilo Lucide, incluidos en el markup. El formato del lienzo no admite librerías externas, así que no se usó React, Tailwind ni Lucide como paquetes.

## Supuestos y diferencias con los docs

- Patentes, clientes, kilometrajes, precios y la tarifa de mano de obra son inventados. El teléfono del taller queda como `[TELÉFONO DEL TALLER]`.
- "Estado del motor" en el detalle de la orden (temperatura, presión de aceite, batería y códigos OBD) no está en los requisitos. Se planteó como inspección de ingreso cargada por el mecánico y necesita definirse antes de implementarla.
- En el mockup el Admin puede ejecutar las acciones del mecánico (finalizar, pasar a espera de repuestos). Los docs (docs/requisitos/02, OT-1 a OT-5) las asignan solo al Mecánico; la entrega sí es solo del Admin.

## Pendiente

- Pantalla de configuración: puestos, horarios hábiles, bloqueos y catálogo de repuestos.
- Versión móvil de 390 px para el cliente (RNF1); las pantallas actuales están diseñadas para escritorio.
