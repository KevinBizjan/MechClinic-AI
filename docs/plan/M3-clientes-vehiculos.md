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

## Antes de empezar M3

M2 está en `main` (ver sus notas de implementación en [M2-api-auth-web.md](M2-api-auth-web.md)). Esta sección dice qué dejó para reutilizar y qué hay que crear o decidir antes de cada prompt, para no duplicar piezas ni pisar el registro web, que ya usa este módulo.

### Puesta en marcha

- Node **24** y pnpm **10.34.5** (`engineStrict`: con otra versión `pnpm install` falla). Con nvm-windows: `nvm install 24`, `nvm use 24` y `corepack enable pnpm`.
- `pnpm install`, `docker compose up -d`, `pnpm --filter api db:reset` y `pnpm --filter api db:seed`.
- `pnpm dev` levanta la API y la web.
- **Usuarios demo:** todos con la clave de `SEED_ADMIN_PASSWORD`.
  - El admin de `SEED_ADMIN_EMAIL`.
  - Los mecánicos `mecanico1@taller.local` y `mecanico2@taller.local`.
  - La cliente con cuenta web `lucia.fernandez@example.com`.
- `pnpm test` necesita Docker levantado: los tests de integración corren contra `taller_test`.

### Lo que ya existe y se reutiliza

| Pieza | Dónde | Para qué prompt |
|---|---|---|
| `dniSchema`, `telefonoSchema`, `nombrePersonaSchema` | `packages/shared/src/schemas/clientes.ts` | P1 los completa. El registro web usa `dniSchema`: no cambiar su comportamiento |
| `emailSchema`, `idParamsSchema`, `paginacionQuerySchema`, `paginado(item)` | `packages/shared/src/schemas/comun.ts` | P1 a P3 (búsquedas paginadas `{ data, meta }`, docs/02 §10.1) |
| `ClientesVehiculosService` (`existeClienteConDocumento`, `crearCliente`, `perfilPorUsuario`) y `ClientesRepository` | `apps/api/src/modules/clientes-vehiculos/` | P2 y P3 los extienden. `AuthService.registro` llama a `crearCliente` dentro de su transacción: si cambia la firma, actualizar el registro |
| `generarPasswordTemporal()` | `apps/api/src/shared/claves.ts` | P2: "Habilitar acceso web" |
| `UsuariosService.crearCuenta({ email, password, rol }, tx)` y `existeEmail` | `apps/api/src/modules/usuarios/usuarios.service.ts` | P2: crear el usuario CLIENTE sin tocar el repositorio de usuarios (docs/02 §4) |
| `authenticate`, `requireRole`, `actorDe`, `validate`, `RequestValidado` | `apps/api/src/shared/http/` | P2 y P3. Modelo: `modules/usuarios/usuarios.routes.ts` y `usuarios.controller.ts` |
| `Actor` con `clienteId` | `apps/api/src/shared/types.ts` | Autorización por propiedad: un CLIENTE sólo ve lo suyo; lo ajeno es 404 (CLAUDE.md §6) |
| `datosErrorPostgres` | `apps/api/src/shared/errors/postgres.ts` | Convertir un `23505` en un 409 propio del dominio, sin exponer el constraint (modelo: `REGISTRO_RECHAZADO`, `EMAIL_EN_USO`) |
| `appDeTest`, `crearCuentaEmpleado`, `crearCuentaCliente`, `login` y las factories | `apps/api/test/` | Tests de integración por regla |
| `http(ruta, { schema })`, `ErrorApi`, `aplicarErroresDeCampo` | `apps/web/src/lib/` | Hooks de P4 a P6. Modelo: `features/usuarios/api.ts` |
| `Confirmacion`, `EstadoCargando`/`Vacio`/`Error`, `CampoTexto`, `AvisoSistema` | `apps/web/src/components/` | Confirmaciones y los tres estados de datos de cada pantalla |
| `TablaEmpleados`, `PaginaUsuarios` | `apps/web/src/features/usuarios/` | Modelo de Data Table con búsqueda y paginación en la URL (P4) |
| `DialogoPasswordTemporal` | `apps/web/src/features/usuarios/components/` | P4: la temporal de "Habilitar acceso web". Moverlo a `components/` al reutilizarlo |
| `PaginaMiCuenta` (`/cliente/cuenta`) y `FormularioCambiarPassword` | `apps/web/src/features/auth/` | P6: sumar el DNI a la tarjeta de datos |
| `formatearUltimoAcceso` | `apps/web/src/lib/fechas.ts` | Fechas en la hora del taller |

### Lo que hay que crear o decidir antes de cada prompt

1. **P1:**
   - Completar el documento según el tipo en `clientes.ts`: CUIT con dígito verificador y pasaporte, con un schema discriminado por `tipoDocumento`.
   - Crear `vehiculos.ts`: patente V-1 (una sola normalización para la API, la web y el asistente) y año V-7.
2. **P2:**
   - `POST /clientes/:id/acceso-web` vive en `clientes-vehiculos`. En una transacción crea la cuenta con `usuariosService.crearCuenta(…, tx)` y guarda `clientes.usuario_id` con su propio repositorio.
   - Si el email ya tiene usuario, responde 409 `EMAIL_EN_USO`.
   - La temporal se devuelve una sola vez, con `Cache-Control: no-store`, como en `usuarios.controller.ts`.
3. **P2 y V-5, "desactivar cliente":** `clientes` **no tiene** columna `activo`. docs/requisitos/01 la plantea sólo "si se necesitara". Si se decide sumarla, es una migración nueva: seguir el protocolo del README §4 (avisar al equipo) y actualizar docs/03 en el mismo PR.
4. **Rutas que faltan definir** en `apps/web/src/app/router.tsx` y en la tabla de docs/02 §12.1:
   - `/taller/clientes/:id`: la ficha del cliente de P4.
   - `/cliente/vehiculos/:id`: la ficha que abre el cliente en P6.
   - `/taller/vehiculos/:id` ya está en la tabla y falta crearla en el router (P5).
   - Hoy `/taller/clientes` y `/cliente/vehiculos` son placeholders: `MisVehiculosPendiente` conserva el acceso a "Mi cuenta", que la pantalla real de P6 tiene que mantener (`movil/m-vehiculos.png`).
5. **Menú y permisos:** "Clientes y vehículos" sólo aparece en el menú del ADMIN (design-tokens §6). El MECANICO tiene lectura por la API (`requireRole('ADMIN', 'MECANICO')` en los GET) pero no esa entrada del menú.
6. **P5, componentes nuevos** en `apps/web/src/components/`:
   - `PatenteInput`: normaliza mientras se escribe con el schema de P1.
   - `PatenteBadge`: el estilo de patente de design-tokens §4.
7. **P5, buscador global por patente:** va en el espacio reservado a la derecha de la barra superior de `apps/web/src/app/layouts/MarcoApp.tsx`, sólo para ADMIN y MECANICO.
8. **P6:** para el DNI en Mi cuenta hace falta que el CLIENTE pueda leer su propio registro (`GET /clientes/:id` con su `clienteId`, docs/requisitos/01 §2).

### Cuidados

- **shadcn:** al agregar componentes con el CLI, el CLI reescribe `cn` desde el paquete npm `cn` y lo instala, porque TypeScript 7 no tiene `baseUrl` para resolver `@/lib/utils`. `pnpm lint` lo rechaza (`noRestrictedImports`). Hay que correr `pnpm remove cn` y cambiar el import a `@/lib/utils`. Si el CLI pregunta si pisa `button.tsx`, responder que no: está adaptado a los tokens.
- **Tests de la web:** Radix necesita el polyfill de `ResizeObserver` y `matchMedia`, que ya está en `apps/web/src/test/setup.ts`. `renderizarEn(ruta, { sesion })` y `simularApi` (`apps/web/src/test/`) arman la sesión y la API falsa.
- **Textos:** los de error y de validación salen de las imágenes. Rojo, amarillo y verde sólo para la criticidad (CLAUDE.md §7).
- **Migraciones:** no hacen falta para M3, salvo la decisión del punto 3.
- **Pendiente fuera de M3:** `/taller/asistente` está en el menú pero sin hito (docs/02 §12.1). Se decide antes de M7.

---

### M3-P1 · Schemas compartidos

> Lo que ya existe de este prompt está en "Antes de empezar M3": acá se **completa**, no se crea de cero.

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

- [x] `ABC-123`, `abc 123` y `ABC123` terminan en la misma patente · `AB123CD` es válida · `A1` se rechaza.
      _Tests unitarios de `patenteSchema` (`packages/shared/src/__tests__/vehiculos.test.ts`)._
- [x] Transferir un vehículo: el nuevo titular lo ve en "Mis vehículos" y el anterior ya no.
      _`apps/api/test/clientes-vehiculos/vehiculos.test.ts` ("es atómica..."): transfiere y lee
      `GET /clientes/:id/vehiculos` de ambos titulares; la web sólo muestra ese mismo endpoint, ya probado
      aparte a nivel de componente (no hay navegador real para un end-to-end del flujo completo, ver nota de
      390 px)._
- [x] El cliente A pide `/api/v1/vehiculos/<id de B>` → 404.
      _Backend y web (`apps/web/src/features/vehiculos/__tests__/mis-vehiculos.test.tsx`)._
- [x] Un cliente con cuenta habilitada por el ADMIN inicia sesión y cambia su contraseña.
      _Habilitar + ingresar: `apps/api/test/clientes-vehiculos/clientes.test.ts`. El cambio de contraseña en
      sí es la misma mecánica para cualquier rol, ya cubierta en `apps/api/test/auth/sesion.test.ts`._
- [ ] Todo usable a 390 px.
      _Diseño mobile-first y clases responsive revisadas a mano, reutilizando los patrones ya verificados en
      M2 (`MarcoApp`, `BarraInferiorCliente`); no se pudo confirmar en un navegador real porque no hay
      Playwright/`chromium-cli` instalado (es trabajo de M9). Pendiente una pasada visual antes de la demo._

> **Estado del hito: implementado** (P1 a P6, rama `Valen`). Falta mergear a `main`, la demo interna de 10
> minutos y la pasada visual a 390 px mencionada arriba.

### Notas de implementación

Lo que difiere del texto de los prompts, y por qué:

- **Buscador de clientes (P4):** el plan proponía `documento` y `q` como filtros independientes (combinados
  con AND). La pantalla de referencia (`app/clientes.png`) tiene un solo buscador, así que se consolidó en
  un único parámetro `q` (OR entre documento, nombre, apellido y email) — dos parámetros no tienen sentido
  para una sola caja de texto.
- **`vehiculoAltaSchema.clienteId` opcional, no dos schemas (P3/P5):** la idea original era un
  `vehiculoAltaPropioSchema` separado para el autoservicio del cliente. Al compartir `POST /vehiculos` entre
  ADMIN y CLIENTE, un segundo schema hubiera significado dos rutas (o un `validate` condicional) que rompen
  el patrón de dos handlers por ruta ya usado en el resto del repo. Quedó un solo schema con `clienteId`
  opcional; el servicio lo ignora si lo manda un CLIENTE y usa siempre `actor.clienteId` (V-6, CLAUDE.md §6).
- **`anioSchema` con `z.coerce.number()` (P5):** un `<input type="number">` del formulario manda string, no
  número; sin la coerción, el alta o la edición de un vehículo por la web no validaba nunca.
- **`historialTitularidad` en la ficha técnica (P5, no estaba en el diseño de P3):** P3 sólo devolvía el
  titular vigente. `docs/requisitos/01 §4` pide que `GET /vehiculos/:id` exponga también el titular anterior
  a ADMIN/MECANICO (nunca a un CLIENTE) — se sumó `TitularidadesRepository.historialDe` y el filtrado por rol
  en el servicio al construir la pantalla de P5 y notar que faltaba.
- **`siVacioAusente` (`packages/shared/src/schemas/comun.ts`, P4):** `apellido`, `email`, `vin` y `nroMotor`
  son opcionales en el schema, pero un `CampoTexto` sin tocar manda `''`, no `undefined` — `.optional()` sólo
  trata `undefined`/`null` como ausente. Sin el fix, dar de alta una persona jurídica (sin apellido) desde el
  navegador fallaba siempre; se encontró escribiendo los tests de la pantalla, no en el diseño.
- **Ficha técnica del vehículo compartida entre `/taller/vehiculos/:id` y `/cliente/vehiculos/:id` (P6):** un
  solo componente (`PaginaFichaVehiculo`), que oculta "Transferir", "Editar" y el nombre del titular cuando
  el actor es CLIENTE, en vez de duplicar la pantalla para el cliente.
