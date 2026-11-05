-- Base para los tests de integración (docs/02 §14). La de desarrollo, `taller`, la crea la imagen a partir de
-- POSTGRES_DB. Este script corre sólo al inicializar un volumen vacío: para recrear todo, `docker compose down -v`.
-- Es .sql y no .sh a propósito: un script de shell montado en el contenedor se rompe si Git lo deja con CRLF.
CREATE DATABASE taller_test;
-- Base para los E2E de Playwright (M9-P1, docs/plan/M9-release.md): separada de `taller_test` para no pisar la
-- suite de integración de vitest, que la trunca por test.
CREATE DATABASE taller_e2e;
-- Base para el seed de volumen y la medición de p95 (M9-P2, docs/plan/notas/rendimiento.md): separada de
-- taller_test/taller_e2e porque inserta 35.000+ filas y ninguna de esas suites espera ese volumen ni lo trunca.
CREATE DATABASE taller_perf;
