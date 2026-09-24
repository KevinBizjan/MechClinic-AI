# Wireframes y mockups — Fase 5

Mockup interactivo de alta fidelidad de la plataforma, en escritorio, tablet y móvil. Es una maqueta navegable: los datos son de ejemplo y no hay backend. Sirve para validar el flujo, la jerarquía visual y los estados de cada pantalla antes de implementar el frontend (`docs/plan/`, hitos M2 en adelante).

**Estado: completo.** Los 16 prompts de UI del plan tienen su pantalla (ver "Pantalla → hito"). Lo que no tiene tablero propio está en "Sin dibujar".

## Dónde verlo

- **Versión interactiva:** artifact de Claude Design, <https://claude.ai/artifact/QqYs3MLMskcb4vXr3khMKu>. Es privado; hay que compartirlo desde el menú *Share* para que otras personas lo abran. El tablero "App completa (interactiva)" se abre en modo *Play*; los tableros móviles se enlazan entre sí con su barra inferior.
- **Fuentes versionadas:** [`mockup/`](mockup/). Cada `*.dc.html` es una pantalla y `canvas.json` es el índice del lienzo. Son componentes del formato de Claude Design (`<x-dc>`, `<sc-if>`, `<sc-for>`, `<dc-import>`) y no se abren directo en un navegador: necesitan el runtime del lienzo, que la carpeta no incluye. Sirven para versionar el diseño y para restaurarlo o retomarlo publicándolos en un lienzo de Claude Design.
- **Guía de implementación:** [`design-tokens.md`](design-tokens.md) reúne los colores, la tipografía, los componentes, los patrones móviles y el tema de Tailwind 4 extraídos del mockup. Es lo que usa Claude Code para implementar la UI.

## Pantallas

### Dentro de la app (marco `Main`, 1192 × 836 px)

| Archivo | Pantalla | Módulo y requisito | Roles |
|---|---|---|---|
| `Main.dc.html` | Marco: menú lateral por rol, barra superior, campana con panel de notificaciones, simuladores de rol y de estado | RF7 | Todos |
| `Panel.dc.html` | Panel del taller / Mi panel | Transversal | Admin, Mecánico, Cliente |
| `Agenda.dc.html` | Agenda por puesto, pre-reservas del asistente | RF4 | Admin, Mecánico |
| `Ordenes.dc.html` | Tablero de órdenes y modal de detalle | RF2 | Admin, Mecánico |
| `Presupuesto.dc.html` | Editor con semáforo y vista del cliente | RF6 | Todos |
| `Clientes.dc.html` | Clientes, vehículos y titularidad | RF1 | Admin |
| `Historial.dc.html` | Cronología, próximos servicios y consulta al historial | RF3 | Todos |
| `Asistente.dc.html` | Triaje de fallas y pre-reserva | RF5 | Todos |
| `Config.dc.html` | Agenda y horarios: puestos, horarios hábiles, bloqueos y parámetros del taller | RF4 | Admin |
| `Usuarios.dc.html` | Empleados: alta, edición, activar y desactivar | RF7 | Admin |
| `Intervalos.dc.html` | Intervalos de mantenimiento por km o meses | RF3 | Admin |
| `Turnos.dc.html` | Mis turnos y pedido de turno en cuatro pasos | RF4 | Cliente |

### Independientes

| Archivo | Pantalla | Tamaño |
|---|---|---|
| `Login.dc.html` | Ingreso | 1280 × 800 |
| `Registro.dc.html` | Registro de cliente | 1280 × 800 |
| `NoEncontrada.dc.html` | Página 404 | 1280 × 800 |
| `Recepcion.dc.html` | Diálogo "Recibir vehículo" | 1192 × 836 |
| `Fotos.dc.html` | Fotos y observaciones por ítem de la orden (tablet) | 1024 × 768 |

### Móvil (390 × 844 px)

| Archivo | Pantalla | Layout |
|---|---|---|
| `MVehiculos.dc.html` | Mis vehículos | Cliente |
| `MCuenta.dc.html` | Mi cuenta y cambio de contraseña | Cliente |
| `MNotificaciones.dc.html` | Avisos | Cliente |
| `MAsistente.dc.html` | Asistente con pestañas "Tengo una falla" y "Consultar mi vehículo" | Cliente |
| `MTurnos.dc.html` | Mis turnos | Cliente |
| `MNuevoTurno.dc.html` | Pedir turno en cuatro pasos | Cliente |
| `MPresupuesto.dc.html` | Aprobación del presupuesto por renglón | Cliente |
| `MOrdenes.dc.html` | Mis órdenes | Cliente |
| `MHistorial.dc.html` | Historial clínico | Cliente |
| `MMenu.dc.html` | Menú hamburguesa del taller y del admin | Taller y admin |
| `MAgenda.dc.html` | Agenda como lista por puesto | Taller y admin |
| `MTablero.dc.html` | Tablero de órdenes con selector de estado | Taller y admin |

## Pantalla → hito del plan

Los prompts de UI de `docs/plan/` apuntan a la pantalla que corresponde. Los valores visuales están en [`design-tokens.md`](design-tokens.md).

| Prompt del plan | Pantallas del mockup |
|---|---|
| M2-P4 Base de la web | `Main`, `Panel`, `NoEncontrada`; móvil: `MMenu`, `MVehiculos` |
| M2-P5 Sesión en el frontend | `Login`, `Registro` |
| M2-P7 Gestión de usuarios | `Usuarios` |
| M3-P4 y M3-P5 Clientes y vehículos | `Clientes` |
| M3-P6 Vehículos del cliente | `MVehiculos`, `MCuenta`, `Panel` (vista cliente) |
| M4-P6 Configuración de la agenda | `Config` |
| M4-P7 Grilla del taller | `Agenda`; móvil: `MAgenda` |
| M4-P8 Turnos del cliente y notificaciones | `Turnos`, `MTurnos`, `MNuevoTurno`, `MNotificaciones` y el panel de la campana en `Main` |
| M5-P6 Recepción y tablero | `Ordenes`, `Recepcion`; móvil: `MTablero` |
| M5-P7 Editor de presupuesto | `Presupuesto` (vista Editor) |
| M5-P8 Aprobación del cliente | `Presupuesto` (vista Cliente), `MPresupuesto`, `MOrdenes` |
| M6-P6 Historial (web) | `Historial`, `MHistorial` |
| M6-P7 Fotos e intervalos | `Fotos`, `Intervalos` |
| M7-P7 Interfaz del asistente | `Asistente`, `MAsistente` |
| M8-P3 Interfaz de consulta | `Historial` (panel "Preguntale al historial"), `MAsistente` (pestaña "Consultar mi vehículo") |

## Estados representados

El selector **Simular** de la barra superior aplica un estado de datos a la pantalla activa del marco (incluidas `Config`, `Usuarios`, `Intervalos` y `Turnos`):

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
| Config | Puesto activo e inactivo; día cerrado; bloqueo con vista previa de turnos afectados; cambios sin guardar; tarifa inválida |
| Usuarios | Activo e inactivo; desactivar propia cuenta deshabilitado; email duplicado o inválido; confirmación; sin resultados |
| Intervalos | Activo e inactivo; error si faltan km y meses; números inválidos |
| Turnos y `MNuevoTurno` | `PRE_RESERVADO` con cuenta regresiva, `CONFIRMADO`, cancelado; validación por paso; éxito |
| Login y registro | Validación en vivo; error genérico; límite de intentos; "Ingresando…"; éxito; rechazo genérico si el documento ya existe |
| Recepción | Km menor al último con confirmación del Admin; patente no encontrada; éxito con la OT creada |
| Fotos | Subiendo con progreso, subida, error de tamaño con reintento |
| Notificaciones | Leída y sin leer; marcar todas como leídas |
| Móvil | Cuenta con validación en vivo; asistente paso a paso y consulta con fuente; tablero vacío por estado; presupuesto respondido o rechazado por completo; agenda con turnos libres, expirados y pre-reservas |

## Decisiones de diseño

- **Color:** rojo, amarillo y verde se usan solo para la criticidad del presupuesto (docs/03). Los estados de orden usan gris, azul, celeste, marrón y verde azulado. La severidad del triaje usa una escala violeta y los errores usan tinta oscura, para no confundirse con el semáforo.
- **IA:** todo lo que produce el asistente va en violeta con borde animado y el chip "IA". El asistente nunca propone ítems ni criticidad (docs/04, IA-1 y PR-3).
- **Tipografía:** Bricolage Grotesque (títulos), Instrument Sans (texto) y JetBrains Mono (patentes y montos).
- **Iconos:** SVG de trazo con estilo Lucide, incluidos en el markup. El formato del lienzo no admite librerías externas, así que no se usó React, Tailwind ni Lucide como paquetes.
- **Móvil:** el cliente es mobile-first (docs/02 §12), con barra inferior de cinco entradas; taller y admin usan menú hamburguesa. Los patrones están en `design-tokens.md` §8.

## Supuestos y diferencias con los docs

- Patentes, clientes, kilometrajes, precios y la tarifa de mano de obra son inventados. El teléfono del taller queda como `[TELÉFONO DEL TALLER]`.
- "Estado del motor" en el detalle de la orden (temperatura, presión de aceite, batería y códigos OBD) no está en los requisitos. Se planteó como inspección de ingreso cargada por el mecánico y necesita definirse antes de implementarla.
- En el mockup el Admin puede ejecutar las acciones del mecánico (finalizar, pasar a espera de repuestos). Los docs (docs/requisitos/02, OT-1 a OT-5) las asignan solo al Mecánico; la entrega sí es solo del Admin. **Gana `docs/`.**
- En `Clientes` el botón "Nuevo" está siempre visible. El plan (M3-P4, regla V-4) lo muestra solo cuando la búsqueda por documento no encontró resultados. **Gana el plan.**
- El mockup usa un solo marco con menú según rol; el plan define tres layouts por ruta (`/cliente/*`, `/taller/*`, `/admin/*`). Se implementa un único componente de marco parametrizado por rol (ver `design-tokens.md` §6).
- `Historial` agrupa los trabajos por orden; M6-P6 pide además agruparlos por subsistema.
- Rutas que los docs no definen y el mockup da por supuestas: `/cliente/cuenta` (Mi cuenta), `/taller/ordenes/:id` (detalle) y `/taller/clientes`. Hay que definirlas antes de implementarlas.
- `Config`, `Usuarios` e `Intervalos` cuelgan de un grupo "Administración" del menú; el plan las ubica en `/admin/agenda`, `/admin/usuarios` y `/admin/catalogo/intervalos`.
- El texto de los errores de acceso es siempre genérico: no revela si falla el email o la contraseña, ni si un documento ya existe.

## Sin dibujar

Estas pantallas no tienen tablero propio y se resuelven con los patrones de las pantallas existentes (`design-tokens.md` §9). Ante una decisión de UX no cubierta, el `CLAUDE.md` indica preguntar antes de decidir.

| Falta | Prompt del plan |
|---|---|
| Formularios de alta y edición de cliente y de vehículo | M3-P4 y M3-P5 |
| Diálogo de transferencia de titularidad (sólo ADMIN) | M3-P5 |
| "Habilitar acceso web": contraseña temporal que se muestra una sola vez | M3-P4 |
| Respuesta telefónica del ADMIN al presupuesto, con nota obligatoria | M5-P8 |
| Nota de corrección posterior a la entrega | M6-P6 y M6-P7 |
| Editor de presupuesto y detalle de orden en móvil | M5-P6 y M5-P7 |

## Capturas

Las capturas exportadas desde el lienzo van en `docs/wireframes/img/`, con el nombre de la pantalla (`ordenes.png`). Claude Code las lee como imagen y suelen ser más fieles que el HTML.
