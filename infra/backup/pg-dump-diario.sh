#!/usr/bin/env bash
# M9-P4 (docs/plan/M9-release.md, docs/02 §13): dump diario comprimido de la base de producción (Supabase,
# externa) hacia el mismo bucket S3-compatible que los adjuntos (ADR-019), con retención de 14 días.
#
# Se agenda en el crontab del VPS (nunca dentro del contenedor de la API, docs/02 §13 y ADR-015: ese patrón
# es para jobs livianos y SQL idempotente, no para un pg_dump que puede tardar minutos y pesar varios MB):
#
#   0 3 * * * cd /ruta/al/repo && infra/backup/pg-dump-diario.sh >> /var/log/mechclinic-backup.log 2>&1
#
# El propio VPS no tiene el cliente de PostgreSQL instalado: se usa la imagen `postgres:17-alpine` sólo por
# sus binarios (`--rm`, no corre nada persistente), apuntando a $DATABASE_URL (la misma que usa la API).
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$AQUI"

if [ ! -f infra/.env ]; then
  echo "Falta infra/.env (copiar infra/.env.example y completar)." >&2
  exit 1
fi
set -a
# shellcheck disable=SC1091
source infra/.env
set +a

if [ -z "${DATABASE_URL:-}" ]; then
  echo "Falta DATABASE_URL en infra/.env." >&2
  exit 1
fi

FECHA="$(date +%Y-%m-%d)"
ARCHIVO="/tmp/mechclinic-backup-${FECHA}.sql.gz"

echo "[$(date -Iseconds)] Volcando la base a ${ARCHIVO}…"
docker run --rm postgres:17-alpine pg_dump --no-owner --no-privileges "$DATABASE_URL" | gzip -9 > "$ARCHIVO"

TAMANIO=$(du -h "$ARCHIVO" | cut -f1)
echo "[$(date -Iseconds)] Dump listo (${TAMANIO}). Subiendo y podando backups de más de 14 días…"

# El script de Node reusa las mismas credenciales S3_* del adjuntos (infra/.env ya las tiene) y hace la
# retención; necesita las dependencias de la API ya instaladas (`pnpm install` corrido al menos una vez).
(cd apps/api && pnpm backup:subir "$ARCHIVO")

rm -f "$ARCHIVO"
echo "[$(date -Iseconds)] Listo."
