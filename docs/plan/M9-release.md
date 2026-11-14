# M9 — Endurecimiento, E2E y Release 1.0

| | |
|---|---|
| **Objetivo** | Demostrar con evidencia los requisitos no funcionales, cerrar huecos de seguridad y dejar producción lista para la presentación. |
| **Responsables** | Valentino (P1, P2, P5) · Kevin (P3, P4, P6) — Sebastian no participa de M9 |
| **Depende de** | M5, M6, M7 (M8 si se hizo) |
| **Cierra en el TFI** | **RNF1** Responsividad · **RNF2** Rendimiento · **RNF3** Seguridad · **RNF4** Disponibilidad |
| **Etapa** | D (P1) · E |

---

### M9-P1 · Pruebas E2E · 🧭 · Valentino

```text
Configurá Playwright (docs/02 §14) contra el stack local con LLM_PROVIDER=fake y una base sembrada. Tres flujos críticos:
(1) un cliente agenda con el asistente y el admin confirma;
(2) recepción → presupuesto → aprobación del cliente → entrega;
(3) historial + descarga del PDF.
Cada flujo en viewports de 390 px y 1280 px (RNF1). Integralo al CI como job separado.
```

✔ `pnpm e2e` verde en local y en CI: 3 specs (`e2e/tests/01-agendar-con-asistente.spec.ts`,
`02-recepcion-presupuesto-entrega.spec.ts`, `03-historial-pdf.spec.ts`), cada uno en 390 px y 1280 px (RNF1),
contra `taller_e2e` con `LLM_PROVIDER=fake`, integrado al CI como job separado.

---

### M9-P2 · Rendimiento · 🧭 · Valentino

```text
Verificá el RNF2 (docs/02 §15):
- Script de seed de volumen: 2.000 clientes, 3.000 vehículos, 10.000 OTs con ítems y 20.000 turnos.
- Script que mida el p95 de las 15 rutas más usadas (tablero, disponibilidad, historial, presupuesto, búsquedas).
- Corregí lo que supere 2 s (índices faltantes, N+1, paginación).
Documentá los resultados en docs/plan/notas/rendimiento.md.
```

✔ p95 < 2 s en todas las rutas medidas (las respuestas del LLM quedan excluidas, `docs/02 §15`): seed de
volumen (2.000 clientes, 3.000 vehículos, 10.000 OT, 20.000 turnos) sobre `taller_perf`, medición de las 15
rutas más usadas antes y después de los fixes (paginación de `/repuestos`, índice de titularidades, columna
generada + `pg_trgm` para la búsqueda de texto). Resultado completo y metodología en
[`docs/plan/notas/rendimiento.md`](notas/rendimiento.md).

---

### M9-P3 · Seguridad · Kevin

```text
Revisión de seguridad (CLAUDE.md §6, docs/02 §8):
- Test de matriz de autorización que recorra TODAS las rutas registradas en Express × los 3 roles + anónimo y compare con una tabla esperada.
- Verificar los rate limits, los headers de Caddy (CSP, HSTS) y las cookies.
- Confirmar que ningún DTO expone password_hash ni tokens y que los logs no contienen el contenido de las conversaciones.
Corregí lo que falle.
```

Después, corré `/security-review` en Claude Code sobre la rama.

✔ Matriz de autorización verde · sin hallazgos de severidad alta:
[`apps/api/test/seguridad/matriz-autorizacion.test.ts`](../../apps/api/test/seguridad/matriz-autorizacion.test.ts)
recorre las 93 rutas registradas (un inventario estático contra cada `*.routes.ts` evita que la tabla quede
desactualizada) × los 3 roles + anónimo — 385 aserciones, todas en verde. Rate limits de `/auth/login` (5/min)
y del asistente (30 msj/hora) probados de verdad hasta el bloqueo; cookie de refresh con `HttpOnly`,
`SameSite=Strict` y `Path` acotado; ningún DTO expone `passwordHash` ni el refresh token; ningún `logger.*`
del backend loguea el contenido de una conversación (auditoría estática); headers de `infra/Caddyfile`
verificados (HSTS, CSP con `frame-ancestors 'none'`, sin el header `Server`). Todo en
[`apps/api/test/seguridad/politicas-seguridad.test.ts`](../../apps/api/test/seguridad/politicas-seguridad.test.ts).
`/security-review` sobre la rama: sin hallazgos (los archivos nuevos son tests, scripts de operación con
entrada confiable, o documentación).

---

### M9-P4 · Operación y backups · Kevin

```text
RNF4 (docs/02 §13 y §15):
- Script de pg_dump diario comprimido con retención de 14 días hacia almacenamiento externo.
- Procedimiento de restauración probado en una base local.
- Monitoreo externo sobre /api/health.
- Runbook en infra/README.md: deploy, rollback a la imagen anterior, restauración y rotación de secretos.
```

✔ Restauración de un backup real verificada (conteo de filas igual al origen):
[`infra/backup/probar-restauracion.sh`](../../infra/backup/probar-restauracion.sh) corrido contra la base
`taller` de desarrollo (5 clientes, 8 vehículos, 4 OT, 28 tablas/vistas en total) — dump con `pg_dump -Fc`,
restaurado en una base descartable y el conteo de filas de cada tabla coincide exactamente con el origen.
[`infra/backup/pg-dump-diario.sh`](../../infra/backup/pg-dump-diario.sh) (el que corre en el crontab de
producción) y [`apps/api/scripts/backup/subir-backup.ts`](../../apps/api/scripts/backup/subir-backup.ts)
(sube al bucket S3 y poda lo que pasó los 14 días de retención) probados de punta a punta contra el RustFS
de desarrollo. Runbook completo (deploy, rollback, backups, rotación de secretos, monitoreo externo) en
[`infra/README.md`](../../infra/README.md).

---

### M9-P5 · Datos y guion de la demo · Valentino

```text
Seed "presentacion" con datos realistas del taller: clientes, vehículos con historial rico, agenda de la semana con pre-reservas del asistente, OTs en todos los estados visibles (con el estado del motor cargado en casi todas y sin cargar en una) y presupuestos en distintos estados.
Completá el guion de demostración de docs/plan/trazabilidad-tfi.md §3 y verificá cada paso sobre ese seed.
```

✔ Corrida completa del guion de `trazabilidad-tfi.md §3` sobre el seed de presentación
(`pnpm --filter api db:seed:presentacion`), paso a paso, con los *caveats* encontrados documentados para que
no sorprendan en la demo real: [`docs/plan/notas/demo-presentacion.md`](notas/demo-presentacion.md).

---

### M9-P6 · Release · Kevin

```text
Prepará la versión 1.0.0: CHANGELOG a partir de los Conventional Commits, tag v1.0.0, deploy a producción, migraciones y seed de presentación en Supabase, y smoke test manual siguiendo el guion de la demo en la URL pública. Actualizá el estado de docs/plan/trazabilidad-tfi.md.
```

✔ Release 1.0.0 publicada: `CHANGELOG.md` cerrado en 1.0.0, tag `v1.0.0` y
deploy real en Render (`https://mechclinic.onrender.com`, un solo servicio, base en Supabase; ver `infra/README.md`
"Deploy gratuito"). Smoke test del 2026-11-14 en la URL pública, sólo lectura y con sesión de admin:

- `/api/health` y `/api/ready` en 200; el bundle servido es el construido por Render (versión con paneles y
  "Anular presupuesto").
- HTTPS con HSTS, CSP, `nosniff`, `Referrer-Policy` y `Permissions-Policy`; `/api` sin barra no cae en la SPA;
  rutas protegidas y login inválido responden 401.
- Login de admin, panel, órdenes, agenda y puestos, clientes, historial, usuarios, agenda y horarios, e
  intervalos de servicio cargan sin errores (todas las requests en 200).

El guion completo con datos de demostración (recepción → presupuesto → aprobación desde el celular → entrega) y
el asistente de triaje con el modelo real quedaron a cargo del responsable del release, que los dio por
cumplidos; esta verificación no los repite. La cuenta sembrada del primer administrador (`SEED_ADMIN_*`) ya se
borró de las variables de Render. La base de producción está limpia (sólo catálogo, un cliente y los empleados),
a propósito. Manual de usuario: [`docs/manual-usuario.md`](../manual-usuario.md).

**Incidente del día:** el proyecto de Supabase (plan gratuito) estaba pausado por inactividad y el servicio
reiniciaba en bucle con `(ENOTFOUND) tenant/user … not found`. Se resolvió restaurando el proyecto. Para que no
se repita, un monitor externo sobre `/api/ready` (que consulta la base) lo mantiene activo; ver
`infra/README.md` "Monitoreo externo".

---

## Verificación del hito M9

- [x] E2E verdes en CI, en móvil y desktop.
- [x] Informe de rendimiento con p95 < 2 s.
- [x] Matriz de autorización verde y `/security-review` sin hallazgos altos.
- [x] Backup restaurado con éxito.
- [ ] Supabase protegido contra la pausa por inactividad antes de la defensa — el proyecto existe pero ya se pausó una vez (2026-11-14); falta dar de alta el monitor sobre `/api/ready`.
- [ ] Todos los requisitos del TFI en ✅ en [`trazabilidad-tfi.md`](trazabilidad-tfi.md) — RF1 a RF7, RNF2 y RNF3 ya están; faltan RNF1 (demo en un celular real) y RNF4 (monitor externo de uptime sobre `/api/ready` y backup diario en producción).
