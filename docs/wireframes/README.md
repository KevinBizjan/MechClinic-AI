# Wireframes y mockups — Fase 5

Imágenes de referencia de alta fidelidad de toda la plataforma, en escritorio, tablet y móvil: son capturas del mockup interactivo, a tamaño real. Sirven para implementar el frontend (`docs/plan/`, hitos M2 en adelante) reproduciendo el diseño, no para inventarlo.

**Estado: completo.** Los 16 prompts de UI del plan tienen sus imágenes (ver "Pantalla → prompt"). Lo que no tiene imagen propia está en "Sin dibujar".

## Cómo usarlas

1. Leé [`design-tokens.md`](design-tokens.md): colores, tipografía, medidas, componentes y el tema de Tailwind 4.
2. Abrí las imágenes que cita tu prompt en `docs/plan/` y reproducí jerarquía, textos, estados y proporciones; los valores exactos (color, tipografía, medidas) salen de `design-tokens.md`. Los datos (patentes, nombres, precios) son de ejemplo.
3. Si la imagen contradice `docs/`, gana `docs/` (ver "Supuestos y diferencias con los docs"). Los controles que sólo servían para recorrer el mockup no se implementan (ver "Del mockup, no de la app").
4. Al terminar el prompt, comparé tu pantalla con la imagen: mismo tamaño de ventana, mismos estados.

## Dónde está la versión interactiva

- **Artifact de Claude Design:** <https://claude.ai/artifact/QqYs3MLMskcb4vXr3khMKu>. Es privado; hay que compartirlo desde el menú *Share* para que otras personas lo abran. El tablero "App completa (interactiva)" se abre en modo *Play*; los tableros móviles se enlazan entre sí con su barra inferior.
- **Fuentes editables:** ya no están en el árbol del repositorio. Quedan en el artifact y en el historial de git: `git show 76472b0:docs/wireframes/mockup/Main.dc.html` es la última versión (commit "fix(wireframes): corregir la URL de tipografías…"); `git ls-tree -r --name-only 76472b0 docs/wireframes/mockup` lista los 30 archivos.
- **Tipografías:** el mockup carga Bricolage Grotesque, Instrument Sans y JetBrains Mono desde Google Fonts. Las imágenes ya las muestran; en la implementación se instalan como dependencia (por ejemplo `@fontsource-variable`).

## Estructura de `img/`

| Carpeta | Qué contiene | Tamaño |
|---|---|---|
| `marco/` | El marco completo de la app por rol: menú lateral, barra superior, campana y avisos | 1440 × 900 |
| `app/` | El contenido de cada pantalla, sin menú ni barra superior, con sus variantes | 1192 × 836 |
| `estados/` | Cargando, vacío y error de cada pantalla | 1192 × 836 |
| `acceso/` | Login, registro y página 404 | 1280 × 800 |
| `dialogos/` | Recepción de vehículo (1192 × 836) y fotos del ítem en tablet (1024 × 768) | ver tabla |
| `movil/` | Todas las pantallas del cliente, y el menú, la agenda y el tablero del taller | 390 × 844 |

Nombres: `<pantalla>[-<variante>].png`. Un sufijo `-fin` es la misma pantalla desplazada hasta el final, para mostrar lo que queda debajo. Las imágenes de `app/` se colocan a la derecha del menú (248 px) y bajo la barra (64 px) de `marco/`.

## Pantalla → prompt

| Prompt del plan | Imágenes |
|---|---|
| M2-P4 Base de la web | `marco/marco-admin`, `marco-mecanico`, `marco-cliente`; `app/panel-taller`, `panel-cliente`; `acceso/no-encontrada`; `movil/m-menu`, `m-vehiculos`; `estados/panel-*` |
| M2-P5 Sesión en el frontend | `acceso/login`, `login-validacion`, `login-error`, `login-bloqueado`, `registro`, `registro-errores`, `registro-rechazo` |
| M2-P7 Gestión de usuarios | `app/usuarios`, `usuarios-nuevo`, `usuarios-nuevo-errores`, `usuarios-desactivar`; `estados/usuarios-*` |
| M3-P4 y M3-P5 Clientes y vehículos | `app/clientes`; `estados/clientes-*` |
| M3-P6 Vehículos del cliente | `movil/m-vehiculos`, `m-cuenta`, `m-cuenta-validacion`; `app/panel-cliente` |
| M4-P6 Configuración de la agenda | `app/config`, `config-bloqueo`; `estados/config-*` |
| M4-P7 Grilla del taller | `app/agenda`, `agenda-turno-detalle`, `agenda-turno-expirado`; `movil/m-agenda`, `m-agenda-fin`; `estados/agenda-*` |
| M4-P8 Turnos del cliente y notificaciones | `app/turnos`, `turnos-pedir-motivo`, `turnos-pedir-horario`, `turnos-pedir-confirmar`; `movil/m-turnos`, `m-turnos-fin`, `m-nuevo-turno-1` a `4`, `m-nuevo-turno-exito`, `m-avisos`; `marco/marco-notificaciones`, `marco-toast-exito`; `estados/turnos-*` |
| M5-P6 Recepción y tablero | `app/ordenes-tablero`, `ordenes-filtro-mis-ordenes`, `ordenes-detalle-resumen`, `ordenes-detalle-triaje`, `ordenes-detalle-consumos`, `ordenes-detalle-espera`; `dialogos/recepcion`, `recepcion-por-patente`, `recepcion-km-menor`, `recepcion-exito`; `movil/m-tablero`, `m-tablero-en-reparacion`, `m-tablero-espera`; `estados/ordenes-*` |
| M5-P7 Editor de presupuesto | `app/presupuesto-editor`, `presupuesto-editor-fin`, `presupuesto-borrador`, `presupuesto-error-emitir`; `estados/presupuesto-*` |
| M5-P8 Aprobación del cliente | `app/presupuesto-vista-cliente`, `presupuesto-vista-cliente-fin`, `presupuesto-respondido`; `movil/m-presupuesto`, `m-presupuesto-fin`, `m-presupuesto-completo`, `m-presupuesto-respondido`, `m-ordenes` |
| M6-P6 Historial (web) | `app/historial`, `historial-consulta`; `movil/m-historial`, `m-historial-fin`; `estados/historial-*` |
| M6-P7 Fotos e intervalos | `dialogos/fotos-tablet`, `fotos-tablet-errores`; `app/intervalos`, `intervalos-dialogo`, `intervalos-dialogo-error`; `estados/intervalos-*` |
| M7-P7 Interfaz del asistente | `app/asistente-inicio`, `asistente-horarios`, `asistente-pre-reserva`, `asistente-critico`, `asistente-derivada`; `movil/m-asistente`, `m-asistente-resumen`; `estados/asistente-*` |
| M8-P3 Interfaz de consulta | `app/historial-consulta`; `movil/m-asistente-consulta`, `m-asistente-consulta-fin` |

Todas las rutas son `docs/wireframes/img/<carpeta>/<nombre>.png`. `estados/<pantalla>-*` significa `-cargando`, `-vacio` y `-error`.

## Estados

Cada pantalla del marco tiene tres estados de datos, en `estados/`:

| Estado | Qué muestra |
|---|---|
| Cargando | Esqueleto con la forma de la pantalla |
| Vacío | Mensaje, causa y acción sugerida |
| Error | Falla del servidor con `code` y `X-Request-Id` (docs/02 §7.3), y "Reintentar" |

Los estados de negocio están en las variantes de `app/`, `dialogos/` y `movil/`:

| Pantalla | Estados con imagen |
|---|---|
| Agenda | Turno pre-reservado con detalle y turno expirado; bloqueo; día sin turnos (`estados/agenda-vacio`) |
| Órdenes | Las cinco columnas del tablero, detalle por estado, espera de repuestos con motivo, filtro sin resultados y estado del motor (en rango y fuera de rango, con y sin códigos OBD) |
| Presupuesto | Emitido (inmutable), borrador, renglón sin criticidad con aviso de error, vista del cliente y respondido |
| Asistente | Inicio, ficha completa con horarios, pre-reserva, caso crítico con aviso fijo, derivada por límite de 12 mensajes y no disponible (`estados/asistente-error`) |
| Historial | Cronología con garantía vigente y vencida, y consulta con fuente |
| Config | Puestos activos, días cerrados y bloqueo con vista previa de turnos afectados (un puesto inactivo sólo se ve en el mockup interactivo) |
| Usuarios e Intervalos | Diálogos con errores de validación y confirmación al desactivar |
| Turnos | Próximos con pre-reserva y confirmado, y el pedido en cuatro pasos |
| Acceso | Validación, error genérico, límite de intentos y rechazo genérico si el documento ya existe |
| Recepción | Desde un turno, por patente, km menor con confirmación del Admin y éxito |
| Fotos | Subida completa, en progreso y con error de tamaño |
| Avisos | Notificaciones sin leer (`marco/marco-notificaciones`) y confirmación con aviso (`marco/marco-toast-exito`) |

## Del mockup, no de la app

Las imágenes incluyen controles que existían sólo para recorrer el mockup. No se implementan: en la app el estado sale de los datos y el rol, de la sesión.

| Control | Dónde aparece |
|---|---|
| Grupo "Simular" (Normal, Cargando, Vacío, Error) | Barra superior de `marco/` |
| Selector de rol (Admin, Mecánico, Cliente) | Pie del menú lateral de `marco/` |
| "Reiniciar simulación" | `acceso/login*` y `app/presupuesto-*` |
| Pestañas "Editor del mecánico" y "Vista del cliente" | `app/presupuesto-*`: en la app cada rol ve su vista |
| Botón "Ver datos de ejemplo" | `estados/*-vacio`: en la app el estado vacío sólo ofrece su acción real |

## Decisiones de diseño

- **Color:** rojo, amarillo y verde se usan solo para la criticidad del presupuesto (docs/03). Los estados de orden usan gris, azul, celeste, marrón y verde azulado. La severidad del triaje usa una escala violeta y los errores usan tinta oscura, para no confundirse con el semáforo.
- **IA:** todo lo que produce el asistente va en violeta con borde animado y el chip "IA". El asistente nunca propone ítems ni criticidad (docs/04, IA-1 y PR-3).
- **Tipografía:** Bricolage Grotesque (títulos), Instrument Sans (texto) y JetBrains Mono (patentes y montos).
- **Iconos:** trazo con estilo Lucide; en la implementación se usa `lucide-react` (nombres en `design-tokens.md` §5).
- **Móvil:** el cliente es mobile-first (docs/02 §12), con barra inferior de cinco entradas; taller y admin usan menú hamburguesa. Los patrones están en `design-tokens.md` §8.

## Supuestos y diferencias con los docs

- Patentes, clientes, kilometrajes, precios y la tarifa de mano de obra son inventados. El teléfono del taller queda como `[TELÉFONO DEL TALLER]`.
- "Estado del motor" en el detalle de la orden es ahora un requisito (docs/requisitos/02, OT-7, y ADR-020). El mockup marcaba "Fuera de rango" con presión menor a 2,5 bar o batería menor a 12,4 V y nunca con el refrigerante; el requisito fija rangos de referencia para las tres lecturas (refrigerante de 80 a 105 °C, presión de 2,5 a 6,0 bar y batería de 12,4 a 14,8 V).
- En las imágenes del tablero el Admin puede ejecutar las acciones del mecánico (finalizar, pasar a espera de repuestos). Los docs (docs/requisitos/02, OT-1 a OT-5) las asignan solo al Mecánico; la entrega sí es solo del Admin. **Gana `docs/`.**
- En `app/clientes.png` el botón "Nuevo" está siempre visible. El plan (M3-P4, regla V-4) lo muestra solo cuando la búsqueda por documento no encontró resultados. **Gana el plan.**
- Las imágenes usan un solo marco con menú según rol; el plan define tres layouts por ruta (`/cliente/*`, `/taller/*`, `/admin/*`). Se implementa un único componente de marco parametrizado por rol (ver `design-tokens.md` §6).
- `app/historial.png` agrupa los trabajos por orden; M6-P6 pide además agruparlos por subsistema. Su panel "Preguntale al historial" es de M8-P3, no de M6-P6.
- El alta de empleado (`app/usuarios-nuevo.png`) genera una contraseña temporal que se muestra una sola vez (decisión #11 de docs/plan/README.md §5). La imagen dice que el empleado la cambia "en su primer ingreso", pero no hay cambio obligatorio: el texto pasa a "El empleado puede cambiarla desde su menú de usuario." **Gana el plan.**
- Rutas que los docs no definían y las imágenes daban por supuestas (`/cliente/cuenta`, `/taller/ordenes/:id` y `/taller/clientes`): quedaron definidas en el mapa de rutas de docs/02 §12.1 (M2-P4).
- **Barra superior (M2-P4):** sólo título y subtítulo. El buscador de patente (M3-P5), la campana (M4-P8) y "Preguntale a MechClinic" (M7) se agregan en su hito; hasta entonces no se muestran controles que no funcionan. Por lo mismo, la tarjeta "Puestos en piso" del pie del menú y los contadores del menú esperan a los datos de M4 y M5.
- **Inicio del cliente en móvil (M2-P4):** en el celular es "Mis vehículos" (`/cliente/vehiculos`), la primera pestaña de la barra inferior; en escritorio, "Mi panel" (`/cliente`), que por debajo de 1024 px redirige a Mis vehículos.
- El menú móvil de taller y admin sigue `movil/m-menu.png`: sin "Panel" (el logo lleva al inicio) y sin el título de la primera sección.
- **Mi cuenta del cliente (M2-P5):** se adelantó una versión mínima de `movil/m-cuenta.png` (nombre, email, cambio de contraseña y "Cerrar sesión") para que en el celular se pueda cerrar sesión antes de M3-P6. Hasta entonces se llega desde el placeholder de Mis vehículos; M3-P6 suma el DNI y el acceso desde la lista de vehículos.
- **Usuarios (M2-P7):**
  - La contraseña temporal se muestra en un diálogo propio: mono de 20 px, botón "Copiar", aviso de que se ve una sola vez y "Listo".
  - "Restablecer contraseña" va al pie del diálogo de edición, con confirmación, y no aparece en la propia cuenta, igual que el cambio de rol.
  - Reactivar también pide confirmación.
  - Si una búsqueda no encuentra nada, la tabla lo dice en una fila: el vacío de `estados/usuarios-vacio.png` es sólo para cuando no hay otros empleados.
  - A 390 px la tabla se desplaza dentro de su tarjeta.
- **Menú de usuario (M2-P5, sin imagen):** la tarjeta del pie del menú abre un menú con "Cambiar contraseña" (diálogo con el formulario de `movil/m-cuenta.png`) y "Cerrar sesión"; el del cliente suma "Mi cuenta".
- `app/config.png`, `usuarios.png` e `intervalos.png` cuelgan de un grupo "Administración" del menú; el plan las ubica en `/admin/agenda`, `/admin/usuarios` y `/admin/catalogo/intervalos`.
- Los textos de error de acceso son siempre genéricos: no revelan si falla el email o la contraseña, ni si un documento ya existe.
- En la agenda, los turnos angostos truncan el texto con puntos suspensivos; el detalle completo está en el panel del turno (`app/agenda-turno-detalle.png`).
- **Agenda del taller (M4-P7):**
  - La sección de pre-reservas se llama "Pre-reservas por confirmar" y no "del asistente" como en `app/agenda.png`: ahí también caen las que el cliente pide por la web (M4-P8). Sólo las del asistente llevan el borde animado, el violeta y el chip de la IA; las otras, el estilo común.
  - "Capacidad usada del día" es lo reservado (pre-reservado, confirmado, ingresado y completado) sobre las horas hábiles de los puestos activos menos los bloqueos (docs/03 §6).
  - La grilla no dibuja los turnos cancelados ni los ausentes: ya no ocupan el puesto y la leyenda no los lista. Un expirado que quedó debajo de un turno nuevo tampoco.
  - El estado vacío no repite "Nuevo turno" (la barra del día sigue arriba, con ese botón y los atajos para ir a otro día) y no lleva "Ver datos de ejemplo".
  - El panel del turno suma el cliente y "Reprogramar". La nota del asistente todavía no trae severidad ni confianza: llegan con el informe del triaje (M7). El texto "el cliente fue notificado" del turno expirado se omite porque el vencimiento no envía ningún aviso.
  - Un clic en un hueco libre reserva ese puesto si sigue libre (`puestoId` en `POST /turnos`); si no, entra el primero libre.
  - Una tablet de 1024 px muestra entero un día de hasta 10 horas; con más horas la grilla se desplaza dentro de su tarjeta. Los contadores del menú y la tarjeta "Puestos en piso" siguen esperando.
  - En el celular el selector de fecha es un ícono que abre el calendario del teléfono, y el aviso de pre-reservas sólo usa el violeta si todas son del asistente.
- **Turnos del cliente y avisos (M4-P8):**
  - Los horarios del pedido muestran el día y el rango ("Lun 19/10 · 14:30 a 16:30"), no el puesto que dibujan `app/turnos-pedir-horario.png` y `movil/m-nuevo-turno-3.png`: al cliente no se le dice qué puesto le toca antes de reservar (docs/03 §6). El puesto sí aparece una vez pedido ("Puesto E1") porque ya es suyo.
  - Se ofrecen los horarios de las próximas dos semanas, de a seis, con "Ver más horarios".
  - El botón "Pedir turno con el asistente" del paso 2 llega con M7-P7: hasta entonces no se muestran controles que no funcionan.
  - Si ya pasó el plazo para cancelar (la anticipación mínima de la configuración), el turno no ofrece "Cancelar turno" y dice a qué teléfono llamar. La regla la decide la API.
  - La nota de una pre-reserva distingue quién la creó: "Creada por el asistente" o "Pedida por vos".
  - El estado vacío de turnos no lleva "Ver datos de ejemplo" y no menciona al asistente hasta M7. El pedido sigue a su lado.
  - La campana abre un panel con los cinco avisos más nuevos y "Ver todos los avisos" (`/avisos`); en el celular lleva directo a esa pantalla. Un aviso con destino lo marca como leído y va a su pantalla.
  - La cabecera de Turnos dice "Turnos", como en `movil/m-turnos.png`; el título "Mis turnos" queda dentro de la pantalla, en el celular.

## Sin dibujar

Estas pantallas no tienen imagen propia y se resuelven con los patrones de las pantallas existentes (`design-tokens.md` §9). Ante una decisión de UX no cubierta, el `CLAUDE.md` indica preguntar antes de decidir.

| Falta | Prompt del plan |
|---|---|
| Formularios de alta y edición de cliente y de vehículo | M3-P4 y M3-P5 |
| Diálogo de transferencia de titularidad (sólo ADMIN) | M3-P5 |
| "Habilitar acceso web": contraseña temporal que se muestra una sola vez | M3-P4 |
| Respuesta telefónica del ADMIN al presupuesto, con nota obligatoria | M5-P8 |
| Nota de corrección posterior a la entrega | M6-P6 y M6-P7 |
| Editor de presupuesto y detalle de orden en móvil | M5-P6 y M5-P7 |
| Estado del motor sin cargar (existe en el mockup interactivo, no en las imágenes) y diálogo para cargarlo o editarlo | M5-P6 |
| Contraseña temporal de un empleado, que se muestra una sola vez (alta y restablecimiento), y botón "Restablecer contraseña" | M2-P7 |
| ABM de repuestos del catálogo: el menú de `design-tokens.md` §6 no lo trae, así que no hay pantalla en el MVP; el ADMIN los gestiona por la API (`GET/POST/PATCH /repuestos`) o el seed | — |
| Cambiar contraseña de taller y admin (diálogo con el formulario de `movil/m-cuenta.png`) | M2-P5 |
