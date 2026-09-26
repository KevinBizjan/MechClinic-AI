# M3 — Clientes y Vehículos

| | |
|---|---|
| **Objetivo** | Alta, edición y consulta de clientes y vehículos (patente, chasis y motor), titularidad histórica y transferencias, con el cliente viendo sólo lo suyo. |
| **Responsable** | Valentino |
| **Depende de** | M2 |
| **Cierra en el TFI** | **RF1** — Gestión de Clientes y Vehículos |
| **Reglas** | `docs/requisitos/01-vehicular-clientes.md` (V-1 a V-7; **V-3** de km creciente se implementa en M5, al crear la OT) |
| **Etapa** | B |

---

### M3-P1 · Schemas compartidos

> **Ya existe desde M2-P2:**
> - `packages/shared/src/schemas/clientes.ts` con `dniSchema`, `telefonoSchema` y `nombrePersonaSchema`, que usa el registro web.
> - `schemas/comun.ts` con `emailSchema`.
> - El esqueleto de `modules/clientes-vehiculos` (`ClientesVehiculosService` y `ClientesRepository`).
>
> Acá se completan (CUIT, pasaporte, documento según tipo y DTOs); no se crean de cero.

```text
En packages/shared/src/schemas/ creá clientes.ts y vehiculos.ts según docs/requisitos/01-vehicular-clientes.md: normalización y validación de patente (V-1, formato viejo y Mercosur), año (V-7, hasta el año actual + 1), documento según tipo (DNI 7-8 dígitos, CUIT 11 dígitos con dígito verificador, pasaporte alfanumérico), teléfono y email. DTOs de request y de response, incluida la ficha técnica.
Tests unitarios de la normalización y de cada caso límite.
```

✔ `pnpm --filter @taller/shared test` verde.

---

### M3-P2 · Clientes (backend)

```text
Implementá la parte de clientes del módulo clientes-vehiculos (docs/requisitos/01 §2, reglas V-4 y V-5): repositorio, servicio, controlador y rutas para alta, edición, búsqueda paginada por documento o texto, y detalle.
Agregá POST /clientes/:id/acceso-web { email } (sólo ADMIN): crea el usuario CLIENTE vinculado a ese cliente con una contraseña temporal aleatoria (generarPasswordTemporal() de M2-P6) que se devuelve UNA sola vez (decisión #3 de docs/plan/README.md §5).
Autorización por propiedad: un CLIENTE sólo ve su propio registro (ajeno → 404). Tests de integración por regla.
```

✔ Alta con un documento duplicado → 409 · habilitar acceso web → iniciar sesión con la contraseña temporal y cambiarla.

---

### M3-P3 · Vehículos y titularidades (backend) · 🧭

```text
Parte de vehículos del mismo módulo (docs/requisitos/01, reglas V-1, V-2, V-5, V-6 y V-7):
- Alta de vehículo junto con su titularidad, en una transacción.
- Edición de la ficha, búsqueda por patente y GET /clientes/:id/vehiculos.
- GET /vehiculos/:id como ficha técnica: km actual derivado de MAX(km_ingreso), titular vigente y resumen de OTs entregadas.
- POST /vehiculos/:id/transferir: atómico y bloqueado si hay una OT abierta.
- Alta por el propio CLIENTE, con rechazo genérico si la patente ya existe con otro titular.
- Método público del servicio verificarTitularVigente(vehiculoId, clienteId), que usarán agenda, OT y el asistente IA.
Tests por regla, incluido el 404 al pedir un vehículo ajeno.
```

✔ `curl` de alta con una patente existente → 409 · transferencia → `select * from titularidades where vehiculo_id = …` muestra 2 filas con fechas contiguas.

---

### M3-P4 · Clientes (web, taller/admin)

```text
Pantallas de clientes para ADMIN (lectura para MECANICO), siguiendo docs/wireframes/ si existen: buscador "documento primero" (V-4: el botón de alta aparece sólo si la búsqueda no encontró resultados), alta y edición de cliente, ficha del cliente con sus vehículos, y botón "Habilitar acceso web" que muestra la contraseña temporal una sola vez.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/clientes.png (lista con buscador, ficha del cliente con sus vehículos y trazabilidad de titularidad). Estados de datos: estados/clientes-{cargando,vacio,error}.png. En la imagen el botón "Nuevo" está siempre visible; acá gana V-4 (aparece sólo si la búsqueda por documento no encontró resultados). Los formularios de alta y edición y "Habilitar acceso web" no tienen imagen: usá los patrones de las pantallas existentes (docs/wireframes/README.md, "Sin dibujar").
```

✔ Alta de cliente desde el navegador en menos de 1 minuto · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M3-P5 · Vehículos (web, taller/admin)

```text
Componente PatenteInput (normaliza mientras se escribe y valida con el schema compartido). Alta de vehículo desde la ficha del cliente, ficha técnica en /taller/vehiculos/:id (titular, km actual, resumen), buscador global por patente en el header del layout /taller y diálogo de transferencia de titularidad (sólo ADMIN).
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/clientes.png (tarjetas de vehículo: patente, VIN, motor, kilometraje, garantía y trazabilidad de titularidad). Estados de datos: estados/clientes-{cargando,vacio,error}.png. Los formularios de vehículo y el diálogo de transferencia de titularidad no tienen imagen (docs/wireframes/README.md, "Sin dibujar").
```

✔ Buscar `abc 123` en el header → abre la ficha de `ABC123` · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M3-P6 · Vehículos del cliente (web, cliente)

```text
En /cliente/vehiculos: "Mis vehículos" en tarjetas (mobile-first), alta propia (mostrando el rechazo genérico de V-6) y acceso a la ficha de cada vehículo. Pantalla "Mi cuenta" para cambiar la contraseña, con el formulario reutilizable de M2-P5.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). movil/m-vehiculos.png (Mis vehículos: tarjeta con patente, garantía y orden en curso, "Agregar otro vehículo" y accesos a Mis órdenes y Mi cuenta); movil/m-cuenta.png y movil/m-cuenta-validacion.png (Mi cuenta: cambio de contraseña con validación en vivo); app/panel-cliente.png (panel del cliente en escritorio); app/clientes.png (tarjetas de vehículo).
```

✔ Un cliente da de alta su auto desde el celular y lo ve en la lista · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

## Verificación del hito M3

- [ ] `ABC-123`, `abc 123` y `ABC123` terminan en la misma patente · `AB123CD` es válida · `A1` se rechaza.
- [ ] Transferir un vehículo: el nuevo titular lo ve en "Mis vehículos" y el anterior ya no.
- [ ] El cliente A pide `/api/v1/vehiculos/<id de B>` → 404.
- [ ] Un cliente con cuenta habilitada por el ADMIN inicia sesión y cambia su contraseña.
- [ ] Todo usable a 390 px.
