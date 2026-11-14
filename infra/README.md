# Deploy de producción

Dos contenedores en un VPS (docs/02 §13): **Caddy** sirve la SPA, hace de proxy de `/api/*` y saca el certificado HTTPS; la **API** migra la base, siembra lo básico y arranca. La base es **Supabase**, externa. Las imágenes las publica el CI en GHCR con cada push a `main`.

> **¿No tenés VPS ni dominio propios?** Para la presentación del TFI alcanza con la variante 100 % gratis de
> ["Deploy gratuito (Render)"](#deploy-gratuito-render-sin-vps-ni-dominio), más abajo: un solo contenedor,
> sin Caddy, con una URL `https://*.onrender.com` que da Render solo. El resto de este documento (pasos 1 a
> 5) es el deploy "de verdad" con VPS y dominio propio, para cuando el taller lo use en serio.

```
Internet ──443──▶ caddy (SPA + /api/*) ──▶ api:3000 ──TLS──▶ Supabase (Postgres 17)
```

| Archivo | Qué es |
|---|---|
| `docker-compose.prod.yml` | Los dos servicios, con healthcheck y `restart: unless-stopped` |
| `Caddyfile` | Sitio, proxy, fallback de la SPA, headers de seguridad (HSTS, CSP, `frame-ancestors 'none'`) y cache |
| `.env.example` | Plantilla de las variables del servidor: se copia a `infra/.env` |
| `../apps/api/Dockerfile` | API: bundle de esbuild sobre `node:24-slim`, usuario sin privilegios, sólo dependencias de producción |
| `../apps/web/Dockerfile` | Build de Vite copiado a una imagen `caddy:2` |

## Pasos manuales (una sola vez)

Los hace quien tiene las cuentas (Kevin, `docs/plan/README.md` §6).

### 1. Proyecto en Supabase

1. Crear el proyecto (PostgreSQL 17), en la región más cercana al VPS.
2. En *Database → Extensions*, habilitar **`citext`** y **`btree_gist`**. Las migraciones las crean con `CREATE EXTENSION IF NOT EXISTS`, pero en Supabase conviene confirmar que están disponibles antes del primer deploy.
3. No usar Supabase Auth, Storage policies, PostgREST ni RLS: la API es el único acceso a los datos (docs/01 §2).

### 2. Cadena de conexión

- Usar el **session pooler, puerto 5432** (*Connect → Session pooler*). Nunca el *transaction pooler* (6543): no soporta prepared statements ni sesiones (docs/01 §2).
- **SSL:** el driver `pg` 8 toma `sslmode=require` como `verify-full`, así que necesita el certificado de la CA de Supabase:
  1. Descargarlo desde *Database → Settings → SSL Configuration*.
  2. Guardarlo en el VPS como `infra/certs/supabase-ca.crt` (la carpeta se monta en `/app/certs` y está en `.gitignore`).
  3. `DATABASE_URL=postgres://postgres.<proyecto>:<clave>@<host-del-pooler>:5432/postgres?sslmode=verify-full&sslrootcert=/app/certs/supabase-ca.crt`
- **A validar en el primer deploy**: si la verificación falla, la alternativa (conexión cifrada sin verificar el certificado) es `?sslmode=require&uselibpqcompat=true`. Dejarlo anotado en este README si hay que usarla.

### 3. VPS

1. Docker Engine con Compose v2.
2. Firewall: abiertos sólo **80** y **443** (TCP, y 443/UDP para HTTP/3). El puerto 3000 de la API **no** se publica: sólo Caddy la ve, por la red interna.
3. Clonar el repo (sólo se usa `infra/`) y crear `infra/.env` desde `infra/.env.example`:
   - `SITIO` y `APP_URL` con el dominio.
   - `JWT_ACCESS_SECRET` con `openssl rand -hex 32`.
   - `SEED_ADMIN_EMAIL` y `SEED_ADMIN_PASSWORD` para crear el primer administrador.
   - `GEMINI_*` y `S3_*`: `env.ts` las exige en production. `S3_*` (Supabase Storage) son las claves del bucket `adjuntos` desde M6; `ORIGEN_ALMACENAMIENTO` es su origen (`https://<proyecto>.supabase.co`) y va en la CSP de Caddy para que las fotos se vean.
4. Si el repo de GHCR es privado: `docker login ghcr.io` con un token con permiso `read:packages`.

### 4. DNS

Un registro **A** (y **AAAA** si el VPS tiene IPv6) del dominio a la IP del VPS. Caddy pide el certificado de Let's Encrypt en el primer arranque; necesita que el DNS ya apunte y que el puerto 80 esté abierto.

### 5. Primer deploy

```bash
docker compose -f infra/docker-compose.prod.yml pull
docker compose -f infra/docker-compose.prod.yml up -d
docker compose -f infra/docker-compose.prod.yml ps        # api y caddy en "healthy"
docker compose -f infra/docker-compose.prod.yml logs api  # "Migraciones al día", "Administrador: creado", "API escuchando"
curl -I https://<dominio>                                  # 200, con Strict-Transport-Security
```

Después: ingresar con el admin, **cambiarle la contraseña** desde el menú de usuario, borrar `SEED_ADMIN_*` de `infra/.env` y reiniciar la API (`up -d`).

## Actualizar

Cada push a `main` publica `:latest` y `:<sha>` de las dos imágenes. En el VPS:

```bash
docker compose -f infra/docker-compose.prod.yml pull && docker compose -f infra/docker-compose.prod.yml up -d
```

Las migraciones corren solas al arrancar la API (son forward-only, CLAUDE.md §4). Para volver a una versión anterior, ver "Rollback" abajo.

## Deploy gratuito (Render, sin VPS ni dominio)

Para tener algo público y gratis para la presentación del TFI, sin contratar VPS ni dominio propio. Un único
servicio: la API (`infra/render/Dockerfile`) sirve también el build de la SPA desde el mismo origen (sin
Caddy, sin CORS, la cookie de refresh sigue `SameSite=Strict` — `apps/api/src/app.ts`, `OpcionesApp.webDistDir`).
Sigue necesitando el proyecto de Supabase (gratis) del paso 1 de arriba.

| Archivo | Qué es |
|---|---|
| `render/Dockerfile` | Build combinado: API + SPA en una sola imagen `node:24-slim` |
| `render/.env.example` | Qué variables cargar en el dashboard de Render (no es un archivo que Render lea solo) |

### 1. Crear el servicio en Render

1. Entrá a [render.com](https://render.com) → creá cuenta (con GitHub es lo más rápido; no pide tarjeta para
   el free tier).
2. **New → Web Service** → conectá el repo de GitHub.
3. **Runtime**: Docker. **Dockerfile Path**: `infra/render/Dockerfile`. **Docker Build Context**: `.` (la
   raíz del repo — importante, el Dockerfile copia de `apps/api`, `apps/web` y `packages/shared`).
4. **Instance Type**: Free.
5. **Environment**: cargá las variables de [`render/.env.example`](render/.env.example) con los valores
   reales (Supabase del paso 1, más arriba, y tu clave de Gemini). `APP_URL` la completás después del primer
   deploy, con la URL que Render te asigna.

### 2. Primer deploy

Render arranca el build solo al crear el servicio. Mirá los logs (pestaña **Logs** del servicio):

```
Migraciones al día
Administrador: creado
API escuchando
```

Con eso, entrá a la URL que te dio Render (`https://<lo que hayas elegido>.onrender.com`) y probá el login
con el admin del `SEED_ADMIN_*`. Después: cambiá la contraseña desde el menú de usuario, y en Render
borrá `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD` de las variables de entorno (un cambio de variables dispara un
redeploy solo).

### 3. Actualizar

Cada push a `main` (o a la rama que hayas conectado) dispara un redeploy automático — Render reconstruye la
imagen con el Dockerfile. Las migraciones corren solas al arrancar, igual que en el deploy con VPS.

### Lo que cambia respecto del deploy con VPS

- **Se duerme sin uso**: el free tier de Render pausa el servicio tras ~15 min sin tráfico; el primer pedido
  después tarda 30-60 s en levantar (el contenedor arranca de nuevo). Para la presentación: abrí la URL un
  par de minutos antes de empezar, así ya está despierto.
- **Sin certificado propio**: Render da HTTPS automático sobre su propio dominio (`*.onrender.com`); no hace
  falta el paso de DNS/Let's Encrypt del deploy con VPS.
- **`DATABASE_URL` sin el certificado de la CA**: sin un volumen donde montar `supabase-ca.crt` como en el
  paso 2 de más arriba, se usa `sslmode=require` (conexión cifrada, sin verificar la cadena del certificado)
  en vez de `sslmode=verify-full` — la alternativa que ya preveía ese paso.
- **Backups**: `infra/backup/pg-dump-diario.sh` asume un VPS con crontab propio; en Render no hay forma
  gratis de correr un cron fuera del propio servicio. Para la presentación no es necesario (Supabase ya
  guarda sus propios backups); si hiciera falta, un *cron job* de Render (otro servicio, también gratis con
  límites) puede correr el mismo script.
- **IP real del cliente (rate limit)**: la API usa `trust proxy` para `loopback` y redes privadas
  (`apps/api/src/app.ts`), y el proxy de Render llega desde una red privada. Verificación de una vez tras el
  primer deploy: en *Logs* de Render no debe aparecer `ERR_ERL_UNEXPECTED_X_FORWARDED_FOR` (es el aviso de
  `express-rate-limit` cuando no confía en el proxy); si aparece, todos los intentos de login se contarían
  como una sola IP y habría que ampliar el valor de `trust proxy`.

## Rollback

Cada imagen queda etiquetada con `:latest` y `:<sha>` del commit que la generó (GitHub Actions, `docs/02 §13`).
Para volver a una versión anterior:

```bash
# <sha> es el commit al que se quiere volver (lo da `git log` o la pestaña Actions de GitHub).
sed -i "s|^IMAGEN_API=.*|IMAGEN_API=ghcr.io/kevinbizjan/mechclinic-ai-api:<sha>|" infra/.env
sed -i "s|^IMAGEN_WEB=.*|IMAGEN_WEB=ghcr.io/kevinbizjan/mechclinic-ai-web:<sha>|" infra/.env
docker compose -f infra/docker-compose.prod.yml pull
docker compose -f infra/docker-compose.prod.yml up -d
```

Las migraciones son *forward-only* (`CLAUDE.md §4`): un rollback de código nunca revierte una migración ya
aplicada. Si el commit al que se vuelve es anterior a una migración que ya corrió, el rollback es sólo de
código — la base sigue con el schema nuevo, y el código viejo tiene que seguir siendo compatible hacia atrás
(es la misma regla que permite migrar con una única instancia, `docs/02 §13`). Si el rollback *tiene* que
deshacer también datos, la única vía es restaurar un backup (ver abajo) y se pierde lo escrito después.

## Backups y restauración (M9-P4, RNF4)

- **Qué se guarda**: además de los backups propios de Supabase (sin punto-en-el-tiempo en el plan gratuito),
  [`backup/pg-dump-diario.sh`](backup/pg-dump-diario.sh) hace un `pg_dump` diario comprimido (`gzip -9`) de
  la base de producción y lo sube al mismo bucket S3-compatible que los adjuntos (ADR-019), bajo el prefijo
  `backups/` — nunca se genera una URL firmada para esa clave, así que no es alcanzable desde la API pública
  aunque comparta bucket con los adjuntos. Retiene 14 días; lo que pasa esa antigüedad se poda solo.
- **Dónde corre**: en el crontab del VPS, **no** dentro del contenedor de la API (ADR-015 es para jobs
  livianos de SQL idempotente, no para un `pg_dump` que puede tardar minutos). Agendarlo una sola vez:

  ```bash
  crontab -e
  # agregar:
  0 3 * * * cd /ruta/al/repo && infra/backup/pg-dump-diario.sh >> /var/log/mechclinic-backup.log 2>&1
  ```

- **Restaurar un backup real** (del bucket, en el propio VPS o donde haga falta recuperar):

  ```bash
  # Bajar el backup del bucket (mismas credenciales S3_* de infra/.env) y restaurarlo contra DATABASE_URL:
  gunzip -c mechclinic-backup-2026-11-07.sql.gz | docker run --rm -i postgres:17-alpine psql "$DATABASE_URL"
  ```

  Es un volcado en SQL plano (`pg_dump` sin `-Fc`): se puede inspeccionar antes de aplicarlo, y `psql` sigue
  aunque alguna sentencia ya exista (por ejemplo, al restaurar sobre una base que no está totalmente vacía).

- **Probar la restauración sin tocar producción** (requisito de M9-P4: hacerlo contra una base local, nunca
  contra producción): [`backup/probar-restauracion.sh`](backup/probar-restauracion.sh), con el stack de
  desarrollo levantado (`docker compose up -d`). Vuelca la base de desarrollo (`taller` por defecto;
  `BASE_ORIGEN=taller_perf` para probarlo con el volumen de M9-P2), la restaura en una base descartable
  (`taller_restore_test`, que el script crea y borra solo) y compara el conteo de filas de cada tabla entre
  el origen y la restaurada:

  ```bash
  docker compose up -d
  infra/backup/probar-restauracion.sh
  ```

  Sale en 0 y con "OK" si cada tabla restaurada tiene exactamente las mismas filas que el origen.

## Rotación de secretos

| Secreto | Cómo rotarlo |
|---|---|
| `JWT_ACCESS_SECRET` | Generar uno nuevo (`openssl rand -hex 32`), actualizar `infra/.env` y reiniciar la API (`up -d`). Invalida todos los access tokens en vuelo (expiran solos a los 15 min) pero no las sesiones: el refresh token sigue vigente y el cliente pide uno nuevo sin pedir contraseña de nuevo. |
| Contraseña de Supabase / `DATABASE_URL` | Rotarla desde el panel de Supabase, actualizar `infra/.env` y reiniciar la API. No afecta sesiones activas. |
| `GEMINI_API_KEY` | Generar una nueva en Google AI Studio, actualizar `infra/.env`, reiniciar la API y revocar la vieja. |
| `S3_ACCESS_KEY` / `S3_SECRET_KEY` | Rotarlas desde Supabase Storage, actualizar `infra/.env` y reiniciar la API. Las URLs firmadas ya entregadas con la clave vieja siguen funcionando hasta que expiran solas (5 min, `TTL_URL_FIRMADA_SEGUNDOS`), así que no hace falta coordinar el corte. |
| Refresh tokens de todos los usuarios (sospecha de compromiso) | `UPDATE refresh_tokens SET revocado_en = now() WHERE revocado_en IS NULL;` contra `DATABASE_URL` — ya es lo que hace el propio backend ante el reuso de un token rotado (ADR-005). Todos vuelven a pedir usuario y contraseña. |

## Monitoreo externo (RNF4)

`/api/health` no necesita sesión ni toca la base (sólo confirma que el proceso de la API responde;
`/api/ready` sí consulta la base y es lo que usa el healthcheck de Docker — `docs/02 §7.7`). Para el
monitoreo de uptime que pide RNF4, dar de alta `https://<dominio>/api/health` en un servicio externo (por
ejemplo [UptimeRobot](https://uptimerobot.com), plan gratuito): monitor HTTP(S), intervalo de 5 minutos,
esperando `200` y el cuerpo `{"status":"ok"}`. Es un paso manual fuera de Claude Code (cuenta de terceros;
`docs/plan/README.md §6`) — avisa por email/Slack si el sitio deja de responder.

**En el deploy gratuito (Render + Supabase), apuntá el monitor a `/api/ready` en vez de `/api/health`.** Con el
plan gratuito, Supabase pausa el proyecto tras ~7 días sin actividad y, con la base pausada, el servicio de
Render entra en bucle de reinicios con `(ENOTFOUND) tenant/user … not found` (pasó el 2026-11-14).
`/api/ready` consulta la base, así que el monitor cada 5 minutos la mantiene activa y de paso evita que Render
duerma el servicio. Si ya está pausado: *Restore project* en el dashboard de Supabase y reiniciar el servicio.

## Probar la producción en local

Mismas imágenes, contra la base de desarrollo, en `http://localhost` (sin TLS). Con `docker compose up -d` (Postgres de desarrollo) andando:

```bash
cp infra/.env.example infra/.env
# En infra/.env:
#   SITIO=http://localhost
#   APP_URL=http://localhost
#   DATABASE_URL=postgres://postgres:postgres@host.docker.internal:5432/taller
#   JWT_ACCESS_SECRET=<32+ caracteres>
docker compose -f infra/docker-compose.prod.yml up --build -d
```

Abrir `http://localhost` e ingresar con el admin del seed. La cookie de refresh es `Secure` en production, pero los navegadores la aceptan en `localhost`. Para bajar todo: `docker compose -f infra/docker-compose.prod.yml down` (no toca los volúmenes de desarrollo).
