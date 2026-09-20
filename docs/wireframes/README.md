# Wireframes y mockups — Fase 5

Mockup interactivo de alta fidelidad de la plataforma. Es una maqueta navegable: los datos son de ejemplo y no hay backend. Sirve para validar el flujo, la jerarquía visual y los estados de cada pantalla antes de implementar el frontend (`docs/plan/`, hitos M2 en adelante).

## Dónde verlo

- **Versión interactiva:** artifact de Claude Design, <https://claude.ai/artifact/QqYs3MLMskcb4vXr3khMKu>. Es privado; hay que compartirlo desde el menú *Share* para que otras personas lo abran. El tablero "App completa (interactiva)" se abre en modo *Play*.
- **Fuentes versionadas:** [`mockup/`](mockup/). Cada `*.dc.html` es una pantalla y `canvas.json` es el índice del lienzo. Son componentes del formato de Claude Design (`<x-dc>`, `<sc-if>`, `<sc-for>`, `<dc-import>`) y no se abren directo en un navegador: necesitan el runtime del lienzo, que la carpeta no incluye. Sirven para versionar el diseño y para restaurarlo o retomarlo publicándolos en un lienzo de Claude Design.

- **Guía de implementación:** [`design-tokens.md`](design-tokens.md) reúne los colores, la tipografía, los componentes y el tema de Tailwind 4 extraídos del mockup. Es lo que usa Claude Code para implementar la UI.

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

## Pantalla → hito del plan

Los prompts de UI de `docs/plan/` apuntan a la pantalla que corresponde. Los valores visuales están en [`design-tokens.md`](design-tokens.md).

| Pantalla del mockup | Prompts del plan |
|---|---|
| `Main` (marco y menú por rol) y `Panel` | M2-P4 |
| `Clientes` | M3-P4, M3-P5 y M3-P6 |
| `Agenda` | M4-P7 |
| `Ordenes` | M5-P6 |
| `Presupuesto` (vista Editor) | M5-P7 |
| `Presupuesto` (vista Cliente) | M5-P8 |
| `Historial` | M6-P6 y M8-P3 (panel "Preguntale al historial") |
| `Asistente` | M7-P7 |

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
- En el mockup el Admin puede ejecutar las acciones del mecánico (finalizar, pasar a espera de repuestos). Los docs (docs/requisitos/02, OT-1 a OT-5) las asignan solo al Mecánico; la entrega sí es solo del Admin. **Gana `docs/`.**
- En `Clientes` el botón "Nuevo" está siempre visible. El plan (M3-P4, regla V-4) lo muestra solo cuando la búsqueda por documento no encontró resultados. **Gana el plan.**
- El mockup usa un solo marco con menú según rol; el plan define tres layouts por ruta (`/cliente/*`, `/taller/*`, `/admin/*`). Se implementa un único componente de marco parametrizado por rol (ver `design-tokens.md` §6).
- `Historial` agrupa los trabajos por orden; M6-P6 pide además agruparlos por subsistema.

## Pendiente

Sin estos diseños, el `CLAUDE.md` indica seguir `design-tokens.md` y preguntar ante decisiones de UX no cubiertas (`design-tokens.md` §8 lista todo lo que falta). Conviene tenerlos antes de sus prompts:

| Falta | Antes de |
|---|---|
| Versión móvil de 390 px (menú, agenda como lista por puesto, tablero, presupuesto) | M2-P4 |
| Configuración de la agenda: puestos, horarios hábiles, bloqueos y parámetros del taller | M4-P6 |
| Turnos del cliente | M4-P8 |
| Login, registro y gestión de usuarios | M2-P5 y M2-P7 |
| Carga de fotos e intervalos de mantenimiento | M6-P7 |

## Capturas

Las capturas exportadas desde el lienzo van en `docs/wireframes/img/`, con el nombre de la pantalla (`ordenes.png`). Claude Code las lee como imagen y suelen ser más fieles que el HTML.
