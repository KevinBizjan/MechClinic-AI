#!/usr/bin/env bash
# M9-P4: prueba de restauración real contra el Postgres de desarrollo (docker compose up -d), sin tocar la
# base de origen. Vuelca $BASE_ORIGEN (por defecto "taller"), la restaura en una base nueva y descartable, y
# compara el conteo de filas de cada tabla entre origen y restaurada. Se puede correr las veces que haga
# falta: la base de destino se borra al principio y al final.
set -euo pipefail

AQUI="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$AQUI"

BASE_ORIGEN="${BASE_ORIGEN:-taller}"
BASE_DESTINO="taller_restore_test"
DUMP="/tmp/mechclinic-restore-test.dump"

echo "[$(date -Iseconds)] Volcando '${BASE_ORIGEN}' (formato custom, para pg_restore)…"
docker compose exec -T postgres pg_dump -U postgres -d "$BASE_ORIGEN" -Fc -f "$DUMP"

echo "[$(date -Iseconds)] Recreando '${BASE_DESTINO}'…"
docker compose exec -T postgres psql -U postgres -d postgres -c "DROP DATABASE IF EXISTS ${BASE_DESTINO};"
docker compose exec -T postgres psql -U postgres -d postgres -c "CREATE DATABASE ${BASE_DESTINO};"

echo "[$(date -Iseconds)] Restaurando…"
docker compose exec -T postgres pg_restore -U postgres -d "$BASE_DESTINO" "$DUMP"

echo "[$(date -Iseconds)] Comparando el conteo de filas de cada tabla…"
CONTAR() {
  docker compose exec -T postgres psql -U postgres -d "$1" -t -A -c \
    "SELECT string_agg(table_name || '=' || (xpath('/row/c/text()', query_to_xml(format('SELECT count(*) AS c FROM %I.%I', table_schema, table_name), false, true, '')))[1]::text, ',' ORDER BY table_name) FROM information_schema.tables WHERE table_schema = 'public';"
}

ORIGEN="$(CONTAR "$BASE_ORIGEN")"
RESTAURADA="$(CONTAR "$BASE_DESTINO")"

docker compose exec -T postgres psql -U postgres -d postgres -c "DROP DATABASE IF EXISTS ${BASE_DESTINO};" > /dev/null
rm -f "$DUMP"

if [ "$ORIGEN" = "$RESTAURADA" ]; then
  echo "[$(date -Iseconds)] OK: el conteo de filas de la restauración coincide con el origen."
  echo "$ORIGEN" | tr ',' '\n'
  exit 0
fi

echo "[$(date -Iseconds)] FALLÓ: el conteo de filas no coincide." >&2
echo "Origen:      $ORIGEN" >&2
echo "Restaurada:  $RESTAURADA" >&2
exit 1
