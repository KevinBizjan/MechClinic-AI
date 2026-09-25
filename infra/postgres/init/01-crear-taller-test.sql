-- Base para los tests de integración (docs/02 §14). La de desarrollo, `taller`, la crea la imagen a partir de
-- POSTGRES_DB. Este script corre sólo al inicializar un volumen vacío: para recrear todo, `docker compose down -v`.
-- Es .sql y no .sh a propósito: un script de shell montado en el contenedor se rompe si Git lo deja con CRLF.
CREATE DATABASE taller_test;
