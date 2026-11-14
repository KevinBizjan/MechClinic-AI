# Guía de UI y tokens de diseño

Valores extraídos del mockup interactivo (sus capturas están en `img/`; ver `README.md`) para implementarlos una sola vez en el tema de Tailwind 4 de `apps/web` (docs/01: Tailwind 4, shadcn/ui, lucide-react). Si un valor de esta guía contradice las imágenes, se corrige esta guía en el mismo PR.

Los colores se listan en hexadecimal porque así están en el mockup; al implementarlos van como variables del tema, nunca como hex sueltos en los componentes.

## 1. Color

### Superficies y texto

| Token | Valor | Uso |
|---|---|---|
| `canvas` | `#F3F2EE` | Fondo de la app |
| `surface` | `#FFFFFF` | Tarjetas, paneles, modales |
| `surface-2` | `#F7F6F2` | Inputs, cabeceras de tabla, zonas secundarias |
| `column` | `#EAE8E0` | Fondo de columna del tablero |
| `line` | `#E4E2DA` | Borde de tarjetas y divisores fuertes |
| `line-soft` | `#EFEDE6` | Divisores dentro de una tarjeta |
| `line-input` | `#DAD8CF` | Borde de inputs y botones secundarios |
| `ink` | `#1A1C20` | Texto principal |
| `ink-2` | `#5E6169` | Texto secundario (cumple 4,5:1 sobre blanco) |
| `ink-3` | `#8B8F98` | Sólo decorativo o placeholder; no para texto informativo |

### Marca y acción

| Token | Valor | Uso |
|---|---|---|
| `brand` | `#2B59D9` | Botón primario, foco, selección, "Aprobar" |
| `brand-hover` | `#2249B8` | Hover del primario |
| `brand-soft` | `#E7EDFB` / `#E0E8FC` | Fondo de selección y estado "en reparación" |
| `brand-ink` | `#1F3F99` | Texto sobre `brand-soft` |

### Barra lateral (oscura)

Fondo `#14161A`, texto `#B9BDC6`, hover `#1E2127`, activo `#252932` con anillo `#313642` e icono `#8FB0FF`, etiqueta de sección `#6B707B`, tarjeta interna `#1B1E24` con borde `#262A32`. Ancho 248 px.

### IA (violeta)

Todo lo que produce o pertenece al asistente usa esta familia y el chip "IA".

| Token | Valor |
|---|---|
| `ai` | `#6D3FD9` (hover `#5B31BF`) |
| `ai-soft` | `#F0EAFD` / `#EDE6FB` / `#F6F1FF` |
| `ai-border` | `#D9CDF6` |
| `ai-ink` | `#4C2BA6` (títulos `#3B2085`, texto de burbuja `#2A1665`) |
| `ai-glint` | `#22B8CF`, sólo dentro del degradado animado |

Borde animado de las píldoras y tarjetas IA: `linear-gradient(90deg, #6D3FD9, #22B8CF, #6D3FD9)`, `background-size: 200% 100%`, animación de 3,5 s en bucle lineal.

### Semáforo de criticidad (uso exclusivo)

Estos tres colores son **sólo** para la criticidad de un renglón de presupuesto (componente `Semaforo`). Ningún estado, error, aviso ni botón los usa.

| Nivel | Sólido | Texto sobre sólido | Fondo suave | Texto sobre suave |
|---|---|---|---|---|
| Crítico | `#C62828` | `#FFFFFF` | `#FBE9E9` | `#8E1B1B` |
| Preventivo | `#F0A80D` | `#3A2A00` | `#FDF3DA` | `#6E4A00` |
| Recomendado | `#1E8E4E` | `#FFFFFF` | `#E2F4EA` | `#14683A` |

Textos del semáforo para el cliente: Crítico "Riesgo de seguridad vial. Conviene hacerlo ya." · Preventivo "Desgaste intermedio. Resolver a corto o mediano plazo." · Recomendado "Mantenimiento o confort. Se puede postergar."

### Estados de orden de trabajo (`EstadoBadge`)

| Estado visible | Fondo | Texto | Punto |
|---|---|---|---|
| Borrador | `#ECEAE3` | `#4A4D55` | `#8B8F98` |
| Presupuestado | `#DDEFF7` | `#0B5F85` | `#1B8FBF` |
| En reparación | `#E0E8FC` | `#2249B8` | `#2B59D9` |
| Espera de repuestos | `#EFE6DB` | `#6B4E2F` | `#9A7448` |
| Finalizado | `#D8F0F1` | `#0A6169` | `#12909A` |
| Entregado | `#14161A` | `#FFFFFF` | `#14161A` |

### Estados de turno (agenda)

| Estado | Fondo | Texto | Borde |
|---|---|---|---|
| Pre-reservado | `#F0EAFD` | `#4C2BA6` | 1,5 px punteado `#6D3FD9` |
| Confirmado | `#E0E8FC` | `#1F3F99` | `#B9C9F5` |
| Ingresado | `#2B59D9` | `#FFFFFF` | `#2249B8` |
| Completado | `#E9E7DF` | `#4A4D55` | `#D5D2C6` |
| Expirado | `#F3F2EE` | `#5E6169` | 1,5 px punteado `#B5B2A6` |
| Bloqueo | `#D9D6CB` | `#3A3D45` | `#C2BEB0` |

### Otros

- **Severidad del triaje:** 4 barras; llenas `#6D3FD9`, vacías `#E6E1F1`. En "Crítica" las barras llenas pasan a `#3B2085` y la etiqueta va en chip `#14161A` con texto blanco. No usa el semáforo.
- **Errores y avisos del sistema:** tinta oscura `#14161A` con icono blanco de triángulo. No usan rojo.
- **Garantía:** vigente `#D8F0F1` / `#0A6169`; vencida `#ECEAE3` / `#4A4D55`.
- **Fuera del horario hábil (grilla de la agenda):** fondo `surface-2` con rayas diagonales de `line` a 135° (2 px cada 9 px), utilidad `franja-no-habil` en `globals.css`.
- **Interruptor apagado:** `#C9C6BB` (el mismo gris del borde punteado de los estados vacíos); encendido usa `brand`. Es un control de 44 × 24 con un área táctil de 44 px de alto (`app/config.png`).

## 2. Tipografía

| Rol | Fuente | Uso |
|---|---|---|
| Display | Bricolage Grotesque 500 a 700 | Títulos de página (20 a 24 px), de tarjeta (16 a 17 px), valor de KPI (34 px) |
| Texto | Instrument Sans 400 a 700 | Cuerpo a 14 px; secundarios 12,5 a 13,5 px |
| Mono | JetBrains Mono 400 a 600 | Patentes, montos, códigos, horas |

Micro-etiquetas: 11 a 12 px, mayúsculas, `letter-spacing` .07 a .09 em, peso 700, color `ink-2`.

## 3. Forma, sombra y espacio

| Elemento | Valor |
|---|---|
| Radio de tarjeta | 16 px (paneles grandes 20 a 22 px; modal 22 px) |
| Radio de botón e input | 12 px (compactos 10 px) |
| Radio de píldora | 999 px |
| Radio de patente | 7 px |
| Sombra de tarjeta | `0 1px 2px rgba(20,22,26,.04)` |
| Hover con elevación | `0 14px 28px -12px rgba(20,22,26,.3)` y `translateY(-2px)` |
| Hover del primario | `0 6px 16px -6px rgba(43,89,217,.6)` |
| Modal | `0 30px 80px -20px rgba(0,0,0,.6)` |
| Toast | `0 18px 40px -12px rgba(0,0,0,.5)` |
| Relleno de página | 22 a 26 px vertical, 28 px horizontal |
| Separación entre bloques | 16 px (14 a 18 px según densidad) |
| Barra superior | 64 px de alto |

## 4. Patrones de componente

| Patrón | Especificación | Componente sugerido |
|---|---|---|
| Patente | Mono 600, `letter-spacing` .06 em, borde 1,5 px `ink`, radio 7 px, fondo blanco | `PatenteBadge` (nuevo) |
| Botón primario | `brand`, texto blanco, alto 40 a 44 px | shadcn `Button` |
| Botón secundario | Blanco, borde `line-input`, hover `#F3F2EE` | shadcn `Button` (outline) |
| Botón fantasma | Transparente, texto `ink-2`, hover `#ECEAE3` | shadcn `Button` (ghost) |
| Botón IA | `ai`, texto blanco | variante `ai` de `Button` |
| Control segmentado | Contenedor `#E7E5DD` radio 12; opción activa blanca con sombra leve | shadcn `Tabs` o `ToggleGroup` |
| Chip IA | Píldora `ai-soft` con icono de destellos y texto "IA" o "Triaje" | `AiChip` (nuevo) |
| Semáforo | Punto sólido, etiqueta en mayúsculas, cabecera de renglón con fondo suave | `Semaforo` (docs/02) |
| Estado de OT | Píldora con fondo y texto de la tabla de estados | `EstadoBadge` (docs/02) |
| Monto | Mono, `$ ` y separador de miles es-AR, viaja como string decimal | `Money` (docs/02) |
| Tarjeta de KPI | Icono en cuadro de 36 px, valor de 34 px, etiqueta y detalle | `KpiCard` (nuevo) |
| Cargando | Bloques `sk` con destello de 1,4 s, misma forma que el contenido, `aria-busy` | shadcn `Skeleton` |
| Vacío | Icono en cuadro de 88 px con borde punteado, título, texto y una acción | `EmptyState` (nuevo) |
| Error | Tarjeta con icono oscuro, título, texto, `code · X-Request-Id` en mono y "Reintentar" | `ErrorState` (nuevo) |
| Toast | Fondo `#14161A`, icono circular; azul si es éxito y blanco con triángulo si es error | `sonner` (docs/01) |
| Modal de detalle | 1000 × 724 px, radio 22, cabecera, dos columnas, pie con acciones | shadcn `Dialog` |
| Panel lateral | 352 px, sombra a la izquierda, entra con desplazamiento de 24 px | shadcn `Sheet` |
| Burbuja de chat | Asistente `#EDE6FB` con texto `#2A1665`; cliente `#14161A` con texto blanco; radio 16 con una esquina de 4 px | `ChatBubble` (nuevo) |
| Medidor de lectura | Tarjeta blanca de radio 14 con borde `line` y relleno de 10 × 4 px. Anillo SVG de 64 px (radio 24, trazo 6, extremos redondeados, arranca a las 12 h) sobre `#E7E5DD`, con el valor en mono 13 px 600 y la unidad de 9,5 px al centro; debajo, la etiqueta de 11 px 600 y el estado de 10,5 px `ink-2`. Dentro de rango el trazo es `brand`; fuera de rango es `ink`, nunca rojo, amarillo ni verde. El relleno, orientativo, es (valor − mín) / (máx − mín) sobre la escala: refrigerante 0 a 150 °C, presión 0 a 6 bar, batería 9 a 15 V | `MedidorLectura` (nuevo) |
| Código OBD-II | Etiqueta mono 12 px 600, fondo `#14161A`, texto blanco, radio 7 y relleno 3 × 8 px; sin códigos, una etiqueta "Sin códigos" | `CodigoObd` (nuevo) |
| Estado del motor sin cargar | Caja de radio 14 con borde punteado de 1,5 px `#C9C6BB`, relleno de 16 px y texto centrado de 13 px `ink-2` | Parte de la ficha de la OT |

### Interacción

- **Hover:** cambia fondo o borde en 150 ms. Las tarjetas clicables se elevan 2 px.
- **Activo:** `translateY(1px) scale(.985)`.
- **Foco visible:** contorno de 2 px `brand` con separación de 2 px (`ai` en las pantallas del asistente).
- **Deshabilitado:** opacidad .45 a .55 y cursor `not-allowed`; siempre con el motivo a la vista (texto o tooltip).

### Accesibilidad

Elementos interactivos reales (`button`, `a`, `input` con `label`); `aria-label` en botones de solo icono; `role="tablist"` en controles segmentados; `role="status"` en toasts y cargas; `role="alert"` en errores. Áreas táctiles de al menos 44 px en móvil.

## 5. Iconos

Todos existen en `lucide-react`. Nombres usados en las imágenes:

`layout-dashboard` · `calendar` · `clipboard-list` · `file-text` · `users` · `history` · `sparkles` · `wrench` · `search` · `bell` · `plus` · `x` · `check` · `chevron-right` · `send` · `clock` · `download` · `triangle-alert` · `hourglass` · `shield-check` · `car`

## 6. Navegación por rol

Menú lateral fijo de 248 px, con contador en Agenda y Órdenes y chip "IA" en el asistente.

| Rol | Entradas |
|---|---|
| Admin | Panel · Agenda y puestos · Órdenes de trabajo · Presupuestos · Clientes y vehículos · Historial clínico · Asistente IA · grupo Administración: Agenda y horarios · Usuarios · Intervalos de servicio |
| Mecánico | Panel · Agenda y puestos · Órdenes de trabajo · Presupuestos · Historial clínico · Asistente IA |
| Cliente | Mi panel · Mis vehículos · Mis turnos · Mis presupuestos · Mi historial clínico · Asistente IA |

El plan (`docs/plan/M2-api-auth-web.md`, M2-P4) define tres layouts por ruta (`/cliente/*`, `/taller/*`, `/admin/*`). Las imágenes usan un solo marco con menú según rol. Se implementa un único componente de marco parametrizado por rol y las rutas del plan.

## 7. Tema de Tailwind 4

Punto de partida para `apps/web` (el nombre de cada variable genera su utilidad, por ejemplo `bg-canvas` o `text-ink-2`):

```css
@theme {
  --font-display: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif;
  --font-sans: "Instrument Sans", ui-sans-serif, system-ui, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, monospace;

  --color-canvas: #f3f2ee;
  --color-surface: #ffffff;
  --color-surface-2: #f7f6f2;
  --color-line: #e4e2da;
  --color-line-input: #dad8cf;
  --color-ink: #1a1c20;
  --color-ink-2: #5e6169;

  --color-brand: #2b59d9;
  --color-brand-hover: #2249b8;
  --color-brand-soft: #e7edfb;

  --color-ai: #6d3fd9;
  --color-ai-soft: #f0eafd;
  --color-ai-ink: #4c2ba6;

  --color-semaforo-rojo: #c62828;
  --color-semaforo-rojo-soft: #fbe9e9;
  --color-semaforo-amarillo: #f0a80d;
  --color-semaforo-amarillo-soft: #fdf3da;
  --color-semaforo-verde: #1e8e4e;
  --color-semaforo-verde-soft: #e2f4ea;

  --radius-card: 1rem;
  --radius-control: 0.75rem;
}
```

Para shadcn/ui, mapear `--primary` a `brand`, `--background` a `canvas`, `--card` a `surface`, `--border` a `line` y `--ring` a `brand`.

## 8. Móvil (390 px) y pantallas de acceso

| Elemento | Especificación |
|---|---|
| Marco móvil | 390 × 844 px. Cabecera de 56 px, contenido con scroll y relleno de 16 px, barra inferior de 68 px en el layout del cliente |
| Cabecera | Logo de 34 px o botón atrás de 44 px, título en Bricolage de 18 px y campana de 44 px |
| Barra inferior (cliente) | Vehículos, Asistente, Turnos, Presupuestos e Historial. Icono de 22 px sobre una píldora de 52 × 30 px (la activa usa `brand-soft`) y etiqueta de 11 px |
| Menú del taller y del admin | Botón hamburguesa de 44 px que abre un panel oscuro de 316 px sobre un fondo atenuado, con usuario, entradas y "Cerrar sesión" |
| Áreas táctiles | 44 px como mínimo; botones de acción de 48 a 56 px; campos de 48 a 50 px con texto de 16 px para que el teléfono no haga zoom |
| Acción flotante | 56 px de alto, radio 18, esquina inferior derecha (Nuevo turno, Recepción) |
| Resumen fijo al pie | Tarjeta con sombra hacia arriba con el total a aprobar y el botón de confirmar |
| Selector de estado | Chips de 44 px con contador y desplazamiento horizontal (tablero de órdenes) |
| Asistente | Pestañas "Tengo una falla" y "Consultar mi vehículo"; entrada de 50 px sobre la barra inferior; descargo siempre visible |
| Agenda | Lista por puesto en lugar de grilla; cada turno es una fila con su rango horario |
| Tablet (taller) | 1024 × 768 px; por ejemplo la carga de fotos con cámara |
| Acceso | Login y registro con un panel de marca oscuro de 520 px y el formulario a la derecha; errores en tinta oscura, nunca en rojo |
| Diálogos | 520 a 780 px, radio 22, sombra de modal, cabecera, campos y pie con Cancelar y la acción principal; las confirmaciones usan `alertdialog` |

Imágenes de referencia: `img/movil/` (390 × 844), `img/acceso/` (1280 × 800) y `img/dialogos/`; los nombres están en `README.md`.

## 9. Sin dibujar

Estas pantallas no tienen imagen propia. Se resuelven con los patrones de arriba y los diálogos de `app/usuarios-nuevo.png`, `app/intervalos-dialogo.png` y `dialogos/recepcion.png`; ante una decisión de UX no cubierta, se pregunta antes de decidir.

| Falta | Prompt del plan |
|---|---|
| Formularios de alta y edición de cliente y de vehículo | M3-P4 y M3-P5 |
| Diálogo de transferencia de titularidad (sólo ADMIN) | M3-P5 |
| "Habilitar acceso web": contraseña temporal que se muestra una sola vez | M3-P4 |
| Respuesta telefónica del ADMIN al presupuesto, con nota obligatoria | M5-P8 |
| Nota de corrección posterior a la entrega (ADMIN) | M6-P6 y M6-P7 |
| Editor de presupuesto y detalle de orden en móvil (el taller trabaja en tablet o escritorio) | M5-P6 y M5-P7 |
| Estado del motor sin cargar (existe en el mockup interactivo, no en las imágenes) y diálogo para cargarlo o editarlo | M5-P6 |
| Contraseña temporal de un empleado, que se muestra una sola vez (alta y restablecimiento), y botón "Restablecer contraseña" | M2-P7 |
| Cambiar contraseña de taller y admin (diálogo con el formulario de `movil/m-cuenta.png`) | M2-P5 |
