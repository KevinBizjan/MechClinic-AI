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

✔ `pnpm e2e` verde en local y en CI.

---

### M9-P2 · Rendimiento · 🧭 · Valentino

```text
Verificá el RNF2 (docs/02 §15):
- Script de seed de volumen: 2.000 clientes, 3.000 vehículos, 10.000 OTs con ítems y 20.000 turnos.
- Script que mida el p95 de las 15 rutas más usadas (tablero, disponibilidad, historial, presupuesto, búsquedas).
- Corregí lo que supere 2 s (índices faltantes, N+1, paginación).
Documentá los resultados en docs/plan/notas/rendimiento.md.
```

✔ p95 < 2 s en todas las rutas medidas (las respuestas del LLM quedan excluidas, `docs/02 §15`).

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

✔ Matriz de autorización verde · sin hallazgos de severidad alta.

---

### M9-P4 · Operación y backups · Kevin

```text
RNF4 (docs/02 §13 y §15):
- Script de pg_dump diario comprimido con retención de 14 días hacia almacenamiento externo.
- Procedimiento de restauración probado en una base local.
- Monitoreo externo sobre /api/health.
- Runbook en infra/README.md: deploy, rollback a la imagen anterior, restauración y rotación de secretos.
```

✔ Restauración de un backup real verificada (conteo de filas igual al origen).

---

### M9-P5 · Datos y guion de la demo · Valentino

```text
Seed "presentacion" con datos realistas del taller: clientes, vehículos con historial rico, agenda de la semana con pre-reservas del asistente, OTs en todos los estados visibles (con el estado del motor cargado en casi todas y sin cargar en una) y presupuestos en distintos estados.
Completá el guion de demostración de docs/plan/trazabilidad-tfi.md §3 y verificá cada paso sobre ese seed.
```

✔ Otra persona del equipo ejecuta el guion completo sin ayuda.

---

### M9-P6 · Release · Kevin

```text
Prepará la versión 1.0.0: CHANGELOG a partir de los Conventional Commits, tag v1.0.0, deploy a producción, migraciones y seed de presentación en Supabase, y smoke test manual siguiendo el guion de la demo en la URL pública. Actualizá el estado de docs/plan/trazabilidad-tfi.md.
```

✔ Guion de demo completo en producción.

---

## Verificación del hito M9

- [ ] E2E verdes en CI, en móvil y desktop.
- [ ] Informe de rendimiento con p95 < 2 s.
- [ ] Matriz de autorización verde y `/security-review` sin hallazgos altos.
- [ ] Backup restaurado con éxito.
- [ ] Supabase protegido contra la pausa por inactividad antes de la defensa.
- [ ] Todos los requisitos del TFI en ✅ en [`trazabilidad-tfi.md`](trazabilidad-tfi.md).
