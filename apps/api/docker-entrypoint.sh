#!/bin/sh
# Arranque del contenedor de la API (docs/02 §13): migraciones forward-only, seed idempotente y servidor.
# Hay una sola instancia, así que migrar al arrancar es seguro. Si algo falla, el contenedor no levanta.
set -e

node --enable-source-maps dist/migrate.js
# Catálogo base y, en el primer deploy, el admin inicial (SEED_ADMIN_*). En production nunca carga la demo.
node --enable-source-maps dist/seed.js

# exec: node queda como PID 1 y recibe el SIGTERM de `docker stop` (main.ts cierra el servidor y el pool).
exec node --enable-source-maps dist/main.js
