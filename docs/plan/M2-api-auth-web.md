# M2 — Esqueleto de API y web, autenticación, roles y deploy

| | |
|---|---|
| **Objetivo** | Un usuario de cualquiera de los 3 roles (ADMIN, MECANICO, CLIENTE) inicia sesión en una URL pública con HTTPS y ve sólo su sección. Recorre todas las capas: SPA → Caddy → API → PostgreSQL. |
| **Responsables** | Sebastian (API: P1–P3, P6) · Valentino (web: P4, P5, P7) · Kevin (deploy: P8) |
| **Depende de** | M1 |
| **Cierra en el TFI** | **RF7** (control de acceso y roles) · parte de RNF3 y RNF4 · arquitectura en capas |
| **Etapa** | A |

> Sebastian y Valentino pueden trabajar en paralelo desde el primer día: la web arranca con páginas placeholder y se conecta a la API cuando P2 esté mergeado.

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

### M2-P4 · Base de la web · 🧭 · Valentino

```text
Construí apps/web según docs/02 §12 y docs/01 §1: Vite + React 19 + TypeScript + Tailwind 4 + shadcn/ui (init y componentes button, input, label, card, form, dialog, dropdown-menu, sonner) + React Router 7 en modo librería + TanStack Query 5 + lucide-react.
Proxy de Vite: /api → http://localhost:3000.
Layouts por rol con navegación responsive (sidebar en desktop; menú hamburguesa o barra inferior en móvil): /cliente/*, /taller/* y /admin/*, con páginas placeholder, más una página 404.
Si existen wireframes en docs/wireframes/, seguilos para el layout y la navegación.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). marco/marco-admin.png, marco/marco-mecanico.png y marco/marco-cliente.png (menú lateral por rol y barra superior); app/panel-taller.png y app/panel-cliente.png (contenido del panel, para las páginas placeholder); acceso/no-encontrada.png (404); movil/m-menu.png (menú hamburguesa del taller y del admin); movil/m-vehiculos.png (barra inferior del cliente). Estados de datos: estados/panel-{cargando,vacio,error}.png. Ahora sólo van layout, navegación y placeholders: el contenido del panel, los contadores del menú y el asistente se completan en hitos posteriores. Son del mockup y no se implementan: el grupo "Simular" de la barra superior, el selector de rol del pie del menú y "Reiniciar simulación" (docs/wireframes/README.md). Definí una sola vez los tokens de docs/wireframes/design-tokens.md en el tema de Tailwind 4 (@theme); sin hex sueltos en componentes. Para lo que las imágenes y esa guía no cubran, preguntá antes de inventar patrones.
```

✔ `pnpm --filter web dev` → http://localhost:5173 navega entre los tres layouts · a 390 px de ancho el menú se puede usar · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M2-P5 · Sesión en el frontend · 🧭 · Valentino

```text
Implementá la sesión en apps/web (docs/02 §8 y §12):
- lib/http.ts: cliente fetch que adjunta el Bearer desde memoria (NUNCA localStorage). Ante un 401 llama a /auth/refresh una sola vez (single-flight: las requests concurrentes esperan la misma promesa) y reintenta; si el refresh falla, cierra la sesión.
- Refresh silencioso al cargar la app, antes de renderizar las rutas protegidas.
- Pantallas de login y de registro de cliente con React Hook Form + zodResolver y los schemas de @taller/shared.
- Guards de ruta por rol (cada usuario va al layout de su rol) y logout en el menú de usuario.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). acceso/login.png (ingreso); acceso/login-validacion.png (validación en vivo); acceso/login-error.png (error genérico); acceso/login-bloqueado.png (límite de intentos); acceso/registro.png (crear cuenta de cliente); acceso/registro-errores.png (validación en vivo); acceso/registro-rechazo.png (rechazo genérico si el documento ya existe). "Reiniciar simulación" del login es del mockup: no se implementa. Los errores no revelan si falla el email o la contraseña.
```

✔ Login admin → `/admin` · recargar la página mantiene la sesión · registrar un cliente nuevo → `/cliente` · logout → `/login` · en DevTools > Application **no** hay token en localStorage · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M2-P6 · Gestión de usuarios (backend) · Sebastian

```text
Implementá el módulo usuarios (docs/02 §10.2, docs/03 §5.2 S7), sólo para ADMIN: crear empleado (usuario ADMIN o MECANICO + empleados en una transacción), listar con paginación, editar los datos del empleado, desactivar y reactivar (un usuario inactivo no puede loguearse ni refrescar la sesión). Un ADMIN no puede desactivarse a sí mismo.
Tests de integración, incluido el 403 para MECANICO y CLIENTE.
```

✔ `curl` con token de mecánico a `/api/v1/usuarios` → 403 · desactivar un usuario → su login falla.

---

### M2-P7 · Gestión de usuarios (web) · Valentino

```text
Pantalla /admin/usuarios: tabla (shadcn Data Table) con búsqueda y paginación, alta de empleado en un diálogo (rol ADMIN o MECANICO), edición, y activar/desactivar con confirmación. Hooks de TanStack Query en features/usuarios/api.ts, con invalidación después de cada mutación.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/usuarios.png (tabla con búsqueda y filtro por rol; "Desactivar" deshabilitado en la propia cuenta); app/usuarios-nuevo.png (diálogo de alta y edición); app/usuarios-nuevo-errores.png (errores de validación); app/usuarios-desactivar.png (confirmación al desactivar). Estados de datos: estados/usuarios-{cargando,vacio,error}.png. La contraseña temporal que menciona el diálogo de alta no está definida en los docs: decidí cómo recibe el empleado su clave inicial antes de implementarla (docs/wireframes/README.md).
```

✔ Crear un mecánico desde la UI → iniciar sesión con él → entra a `/taller` · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M2-P8 · Contenedores y deploy del esqueleto · 🧭 · Kevin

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

- [ ] Los 3 roles inician sesión y cada uno ve sólo su layout; un CLIENTE que escribe `/admin` en la barra es redirigido.
- [ ] `curl -H "Authorization: Bearer <token de cliente>" https://<dominio>/api/v1/usuarios` → 403.
- [ ] Esqueleto en producción con HTTPS y migraciones aplicadas en Supabase.
- [ ] El CI construye las dos imágenes.
- [ ] Todo usable a 390 px.
