# M2 — Esqueleto de API y web, autenticación, roles y deploy

| | |
|---|---|
| **Objetivo** | Un usuario de cualquiera de los 3 roles (ADMIN, MECANICO, CLIENTE) inicia sesión en una URL pública con HTTPS y ve sólo su sección. Recorre todas las capas: SPA → Caddy → API → PostgreSQL. |
| **Responsable** | Sebastian (P1–P8; Kevin aporta los pasos manuales de P8) |
| **Depende de** | M1 |
| **Cierra en el TFI** | **RF7** (control de acceso y roles) · parte de RNF3 y RNF4 · arquitectura en capas |
| **Decisiones previas** | #3 y #11 de [README §5](README.md#5-decisiones-de-negocio-pendientes-gates) |
| **Etapa** | A |

> Lo hace una sola persona, en orden de P1 a P8. M3 arranca cuando M2 esté mergeado (ver [README §2](README.md#2-etapas-y-trabajo-en-paralelo)).

---

### M2-P1 · Esqueleto de la API · 🧭 · Sebastian

```text
Construí el esqueleto de apps/api según docs/02-arquitectura-sistema.md §6 y §7 (7.1, 7.2, 7.3 y 7.7): Express 5, main.ts, app.ts, container.ts (composition root manual, sin framework de DI), pino + pino-http con requestId (header X-Request-Id) y redact, helmet, express.json con límite de 100kb, GET /api/health y GET /api/ready (SELECT 1).
shared/errors: AppError y subclases, y errorHandler con el formato { status, code, message, details } y el mapeo de SQLSTATE de la tabla §7.3.
shared/http/validate.ts: middleware que valida params, query y body con schemas Zod y deja los datos parseados y tipados.
Tests: errorHandler (cada SQLSTATE → status/code), validate (400 con details), health y ready.
```

✔ `pnpm --filter api dev` · `curl -i localhost:3000/api/ready` → 200 con `X-Request-Id` · `curl localhost:3000/api/nada` → 404 con el formato de error estándar.

---

### M2-P2 · Autenticación (backend) · 🧭 · Sebastian

```text
Implementá el módulo auth (docs/02 §8 y ADR-005), con los schemas en packages/shared/src/schemas/auth.ts:
- POST /api/v1/auth/login: bcrypt; access JWT HS256 de 15 min con jose (claims sub, rol, clienteId?, empleadoId?); refresh opaco de 32 bytes guardado como SHA-256 en refresh_tokens; cookie httpOnly, Secure en producción, SameSite=Strict, Path=/api/v1/auth. Rate limit de 5 intentos/min por IP+email.
- POST /auth/refresh con rotación (reemplazado_por) y detección de reuso (revoca todas las sesiones del usuario).
- POST /auth/logout, GET /auth/me y POST /auth/cambiar-password (pide la actual).
- POST /auth/registro: crea usuario (rol CLIENTE) + cliente en una transacción. Si el documento ya existe como cliente de mostrador, NO vincular: rechazar con un mensaje genérico (decisión #3 de docs/plan/README.md §5).
```

✔ `curl` de login con el admin del seed → `accessToken` + `Set-Cookie` con `HttpOnly` · usar dos veces la misma cookie de refresh → la segunda da 401 y también queda revocada la sesión nueva.

---

### M2-P3 · Guards y tests de autenticación · Sebastian

```text
Implementá authenticate (valida el Bearer y arma el Actor de src/shared/types.ts) y requireRole(...roles) en shared/http. Protegé /auth/me y /auth/cambiar-password.
Tests de integración: login correcto e incorrecto, usuario inactivo, refresh con rotación, reuso detectado, logout, registro atómico (si falla el cliente no queda el usuario), documento duplicado rechazado, requireRole → 403 con el rol equivocado y 6 intentos fallidos → 429.
```

✔ `pnpm --filter api test` verde.

---

### M2-P4 · Base de la web · 🧭 · Sebastian

```text
Construí apps/web según docs/02 §12 y docs/01 §1: Vite + React 19 + TypeScript + Tailwind 4 + shadcn/ui (init y componentes button, input, label, card, form, dialog, dropdown-menu, sonner) + React Router 7 en modo librería + TanStack Query 5 + lucide-react.
Proxy de Vite: /api → http://localhost:3000.
Layouts por rol con navegación responsive (sidebar en desktop; menú hamburguesa o barra inferior en móvil): /cliente/*, /taller/* y /admin/*, con páginas placeholder, más una página 404.
Si existen wireframes en docs/wireframes/, seguilos para el layout y la navegación.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). marco/marco-admin.png, marco/marco-mecanico.png y marco/marco-cliente.png (menú lateral por rol y barra superior); app/panel-taller.png y app/panel-cliente.png (contenido del panel, para las páginas placeholder); acceso/no-encontrada.png (404); movil/m-menu.png (menú hamburguesa del taller y del admin); movil/m-vehiculos.png (barra inferior del cliente). Estados de datos: estados/panel-{cargando,vacio,error}.png. Ahora sólo van layout, navegación y placeholders: el contenido del panel, los contadores del menú y el asistente se completan en hitos posteriores. Son del mockup y no se implementan: el grupo "Simular" de la barra superior, el selector de rol del pie del menú y "Reiniciar simulación" (docs/wireframes/README.md). Definí una sola vez los tokens de docs/wireframes/design-tokens.md en el tema de Tailwind 4 (@theme); sin hex sueltos en componentes. Para lo que las imágenes y esa guía no cubran, preguntá antes de inventar patrones.
```

✔ `pnpm --filter web dev` → http://localhost:5173 navega entre los tres layouts · a 390 px de ancho el menú se puede usar · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M2-P5 · Sesión en el frontend · 🧭 · Sebastian

```text
Implementá la sesión en apps/web (docs/02 §8 y §12):
- lib/http.ts: cliente fetch que adjunta el Bearer desde memoria (NUNCA localStorage). Ante un 401 llama a /auth/refresh una sola vez (single-flight: las requests concurrentes esperan la misma promesa) y reintenta; si el refresh falla, cierra la sesión.
- Refresh silencioso al cargar la app, antes de renderizar las rutas protegidas.
- Pantallas de login y de registro de cliente con React Hook Form + zodResolver y los schemas de @taller/shared.
- Guards de ruta por rol (cada usuario va al layout de su rol) y, en el menú de usuario de todos los roles, "Cambiar contraseña" (diálogo con la contraseña actual, la nueva y su repetición, con validación en vivo; usa POST /auth/cambiar-password) y logout. El formulario es un componente reutilizable: M3-P6 lo usa en "Mi cuenta".
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). acceso/login.png (ingreso); acceso/login-validacion.png (validación en vivo); acceso/login-error.png (error genérico); acceso/login-bloqueado.png (límite de intentos); acceso/registro.png (crear cuenta de cliente); acceso/registro-errores.png (validación en vivo); acceso/registro-rechazo.png (rechazo genérico si el documento ya existe). "Reiniciar simulación" del login es del mockup: no se implementa. Los errores no revelan si falla el email o la contraseña. Cambiar contraseña: movil/m-cuenta.png y movil/m-cuenta-validacion.png muestran el formulario; en taller y admin va dentro de un diálogo, sin imagen propia.
```

✔ Login admin → `/admin` · recargar la página mantiene la sesión · registrar un cliente nuevo → `/cliente` · logout → `/login` · en DevTools > Application **no** hay token en localStorage · "Cambiar contraseña" con la actual incorrecta muestra el error y con la correcta permite ingresar después con la nueva · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M2-P6 · Gestión de usuarios (backend) · Sebastian

```text
Implementá el módulo usuarios (docs/02 §10.2, docs/03 §5.2 S7), sólo para ADMIN: crear empleado (usuario ADMIN o MECANICO + empleados en una transacción), listar con paginación, editar los datos del empleado, desactivar y reactivar (un usuario inactivo no puede loguearse ni refrescar la sesión). Un ADMIN no puede desactivarse a sí mismo.
Contraseña inicial (decisión #11 de docs/plan/README.md §5): al crear un empleado, el sistema genera una contraseña temporal aleatoria con generarPasswordTemporal() (crypto.randomInt, 12 caracteres de un alfabeto sin caracteres ambiguos como 0/O/1/l/I; queda en shared/ para que M3-P2 la reutilice), guarda sólo su hash bcrypt y la devuelve UNA sola vez en la respuesta del alta (passwordTemporal); no se puede volver a consultar y no se loguea. No hay cambio obligatorio en el primer ingreso: el empleado la cambia cuando quiere con POST /auth/cambiar-password. POST /usuarios/:id/restablecer-password (sólo ADMIN y no sobre la propia cuenta) genera otra temporal, la devuelve una sola vez y revoca todos los refresh tokens del usuario.
Tests de integración, incluido el 403 para MECANICO y CLIENTE, que el login funcione con la temporal, que ningún GET devuelva la contraseña ni su hash, y que tras restablecer la anterior deje de servir y se cierren las sesiones abiertas.
```

✔ `curl` con token de mecánico a `/api/v1/usuarios` → 403 · desactivar un usuario → su login falla · crear un empleado devuelve `passwordTemporal` una sola vez y con ella se puede iniciar sesión.

---

### M2-P7 · Gestión de usuarios (web) · Sebastian

```text
Pantalla /admin/usuarios: tabla (shadcn Data Table) con búsqueda y paginación, alta de empleado en un diálogo (rol ADMIN o MECANICO), edición, y activar/desactivar con confirmación. Hooks de TanStack Query en features/usuarios/api.ts, con invalidación después de cada mutación.
Al crear un empleado (o restablecer su contraseña) se abre un diálogo con la contraseña temporal —en tipografía mono y con botón Copiar— y el aviso de que se muestra una sola vez (decisión #11); al cerrarlo no se puede volver a ver. El diálogo de edición suma "Restablecer contraseña" (con confirmación; no disponible en la propia cuenta).
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/usuarios.png (tabla con búsqueda y filtro por rol; "Desactivar" deshabilitado en la propia cuenta); app/usuarios-nuevo.png (diálogo de alta y edición); app/usuarios-nuevo-errores.png (errores de validación); app/usuarios-desactivar.png (confirmación al desactivar). Estados de datos: estados/usuarios-{cargando,vacio,error}.png. El texto del diálogo de alta cambia: no hay cambio obligatorio en el primer ingreso, así que reemplazá "El empleado la cambia en su primer ingreso." por "El empleado puede cambiarla desde su menú de usuario." El diálogo que muestra la contraseña temporal y el botón "Restablecer contraseña" no tienen imagen (docs/wireframes/README.md, "Sin dibujar").
```

✔ Crear un mecánico desde la UI → se muestra su contraseña temporal una sola vez → iniciar sesión con ella → entra a `/taller` · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M2-P8 · Contenedores y deploy del esqueleto · 🧭 · Sebastian

> Pasos manuales previos: proyecto en Supabase (verificar `citext` y `btree_gist`), VPS y dominio.

```text
Implementá el despliegue de docs/02 §13:
- apps/api/Dockerfile multi-stage sobre node:24-slim, con usuario no root y un entrypoint que corre las migraciones y después arranca.
- apps/web/Dockerfile: build de Vite y copia del dist a una imagen caddy:2.
- infra/Caddyfile: sirve la SPA (fallback a index.html), proxy de /api/* a api:3000 y headers de seguridad (HSTS, CSP estricta, frame-ancestors 'none').
- infra/docker-compose.prod.yml con api y caddy, restart unless-stopped y healthchecks.
- CI: construir ambas imágenes y publicarlas en GHCR sólo en main.
- infra/README.md con los pasos manuales: proyecto Supabase, extensiones, cadena de conexión (session pooler, puerto 5432, sslmode=require), variables de entorno en el servidor, DNS y primer deploy.
Primero dejalo andando localmente con `docker compose -f infra/docker-compose.prod.yml up --build` en http://localhost.
```

✔ En local, login en http://localhost (mismo origen, sin CORS) · en el VPS, `https://<dominio>` con candado y `curl -I` muestra `Strict-Transport-Security`.

---

## Verificación del hito M2

- [x] Los 3 roles inician sesión y cada uno ve sólo su layout; un CLIENTE que escribe `/admin` en la barra es redirigido. _Verificado el 2026-09-27 en el navegador, contra la API real, y cubierto por los tests de guards de `apps/web`._
- [x] `curl -H "Authorization: Bearer <token de cliente>" …/api/v1/usuarios` → 403. _Verificado el 2026-09-27 contra las imágenes de producción en `http://localhost`, a través de Caddy. En el dominio real queda para el primer deploy._
- [ ] Esqueleto en producción con HTTPS y migraciones aplicadas en Supabase. _Pendiente: necesita los pasos manuales de Kevin (Supabase, VPS y dominio, `infra/README.md`). En local, las imágenes de producción migran, siembran y quedan `healthy`._
- [x] El CI construye las dos imágenes. _Las construyó en el PR #9 y, con el merge a `main` (2026-09-27), publicó `ghcr.io/kevinbizjan/mechclinic-ai-api` y `-web` con los tags `latest` y el sha._
- [x] Todo usable a 390 px. _Verificado con capturas a 390 × 844: menú móvil, barra inferior del cliente, Mi cuenta y usuarios (la tabla se desplaza dentro de su tarjeta)._

> **Estado del hito: implementado y en `main`** (PR #9, P1 a P8; M2 lo hizo completo Sebastian, ver README §2). Para cerrarlo falta:
> - El primer deploy en el VPS con Supabase (pasos manuales de Kevin, `infra/README.md`).
> - La demo interna de 10 minutos.
> - RF7 queda 🟡 en la trazabilidad hasta que se demuestre en producción.
>
> **GitGuardian** marcó en el PR #9 cuatro literales de fixtures de test: dos secretos JWT y dos contraseñas temporales de ejemplo. Son valores inventados, así que no hay nada real que rotar, y desde el commit `0c6f5f0` se generan al correr. Quien tenga acceso al panel de GitGuardian tiene que marcarlos como *false positive / test credential*.

### Notas de implementación

Lo que difiere del texto de los prompts, y por qué:

- **P2 y P3 en dos commits del mismo diseño:** P2 son los endpoints públicos con sus tests y P3 los guards, `me` y `cambiar-password`, porque CLAUDE.md §5 pide código y test juntos.
- **Módulos que dependen de usuarios, sin ciclos:**
  - El registro necesitó un esqueleto de `clientes-vehiculos` (`ClientesVehiculosService.crearCliente`), que M3 extiende; M3-P1 lo aclara.
  - Desactivar un usuario o restablecer su contraseña cierra sus sesiones a través de la interfaz `CierreDeSesiones`, que implementa `SesionesService` de auth. Así la dependencia sigue siendo `auth → usuarios`.
- **Reglas agregadas a la API:**
  - La contraseña nueva tiene que ser distinta de la actual (el checklist de `movil/m-cuenta-validacion.png`); la exigen la web y la API.
  - Un ADMIN no puede cambiar su propio rol ni restablecer su propia contraseña; ya no podía desactivarse a sí mismo.
- **Rate limit general** de 300 req/min por IP (docs/02 §8), además del de login.
- **Mi cuenta del cliente adelantada** (`/cliente/cuenta`), mínima, para que en el celular se pueda cerrar sesión antes de M3-P6. M3-P6 suma el DNI.
- **Cierre de sesión:** no recuerda la página. Quien ingresa después en el mismo equipo empieza en su inicio y no en la última pantalla del anterior.
- **Rutas:** `docs/02 §12.1` define el mapa completo de rutas por rol. `/taller/asistente` figura en el menú de las imágenes pero **no tiene hito asignado**: hay que decidir qué muestra antes de M7.
- **UI:** los controles de la barra superior (buscador, asistente, campana) y los contadores del menú se agregan en su hito, no antes. Las decisiones de UX que las imágenes no cubrían están en `docs/wireframes/README.md`.
- **shadcn/ui:** el CLI no resuelve el alias `@/lib/utils` porque TypeScript 7 eliminó `baseUrl`, e instala el paquete ajeno `cn`. `biome.json` prohíbe importarlo (`noRestrictedImports`). Al agregar componentes con el CLI: `pnpm remove cn` y revisar los imports.
- **Build de la API:** es un bundle de esbuild en lugar de `tsc` (docs/02 §13). Las fuentes de la web no se incrustan como `data:`, para respetar `font-src 'self'` de la CSP.
