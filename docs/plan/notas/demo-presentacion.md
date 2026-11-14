# M9-P5 — Verificación del guion de demostración

Corrida completa del guion de `docs/plan/trazabilidad-tfi.md §3` en local, paso a paso, sobre el seed de
presentación (`pnpm --filter api db:seed:presentacion`, después de `db:reset` + `db:seed`). Objetivo: que
otra persona del equipo pueda ejecutar el guion sin ayuda (criterio de éxito de M9-P5).

Fecha de la corrida: 2026-11-06. Entorno: stack local (`apps/api` + `apps/web` en procesos separados,
`LLM_PROVIDER=fake`), base `taller` de desarrollo.

## Resultado por paso

| # | Paso | Resultado |
|---|---|---|
| 1 | Login de los 3 roles con menú distinto | ✅ Admin ve Recepción/Agenda/OTs/Presupuestos/Clientes/Historial + Administración; Mecánico ve el mismo set sin Clientes ni Administración; Cliente ve una SPA mobile-first con bottom nav (Vehículos/Asistente/Turnos/Presupuestos/Historial) acotada a sus propios vehículos. |
| 2 | Buscar cliente por DNI, abrir vehículo por patente | ✅ DNI `27222002` (Martín Gómez) → Toyota Corolla `PQR215`, ficha técnica completa (chasis, motor, trazabilidad de titularidad). |
| 3 | Triaje "me chilla al frenar y vibra el volante" → FRENOS, pre-reserva | ✅ Fixture `/fren/i` matchea primero (MEDIA, 80 % confianza) y el agente repregunta "¿desde cuándo te pasa?" sin ofrecer horarios todavía; con la respuesta ("desde hace una semana") la ficha queda lista, ofrece horarios reales y crea la pre-reserva (`PRE_RESERVADO`, origen `AGENTE_IA`). Un caso crítico (paso 4) agenda sin repreguntar. |
| 4 | Caso crítico "el pedal se va al fondo" → aviso de no circular | ✅ Fixture crítica dispara el aviso determinista ("AVISO DEL SISTEMA... no circular... grúa") en tinta oscura (no semáforo), independiente de la respuesta del LLM — confirma que la red de contención corre en código (CLAUDE.md §6). El aviso se repite en cada turno mientras la severidad acumulada siga en `CRITICA` (nunca baja), consistente con la regla de "ratchet" de severidad. |
| 5 | Agenda: pre-reserva con informe del agente, sobreturno rechazado, confirmar turno | ✅ El detalle de la pre-reserva muestra subsistema/severidad/confianza/origen "Asistente IA". Al llenar los 4 puestos de un horario con turnos de 120 min, el selector de "Nuevo turno" deja de ofrecer los horarios que requerirían sobreturno (pasa de 5 opciones a 1) — la capacidad real se calcula siempre, nunca se ofrece un horario sin puesto libre. Turno confirmado con aviso al cliente. |
| 6 | Recepción del vehículo desde el turno → aparece en el tablero | ✅ OT creada en estado `BORRADOR` al recibir. **Caveat:** la recepción "Desde un turno" sólo lista turnos confirmados *de hoy*; si la corrida se hace fuera del horario comercial o en otro día que el de la pre-reserva, hay que usar "Sin turno (por patente)" — la OT se crea igual, pero sin el enlace al triaje (ver pestaña "Triaje IA" vacía). Para que el mecánico vea el informe del agente en la OT, conviene correr los pasos 3→6 el mismo día y dentro del horario del taller, o reprogramar el turno a "hoy" antes de recibir. |
| 7 | Presupuesto 3 renglones 🔴🟡🟢, totales automáticos, emitir, PDF | ✅ Semáforo con copy contextual por criticidad ("Riesgo de seguridad vial...", "Desgaste intermedio...", "Mantenimiento o confort..."), ítems de catálogo (búsqueda ILIKE+trgm) y de mano de obra, totales calculados en el servidor ($95.000 + $25.000 + $18.000 = $138.000). `Emitir` lo vuelve inmutable. PDF descarga 200 OK. |
| 8 | Cliente aprueba 🔴🟡 y rechaza 🟢 desde el celular | ✅ UI mobile por renglón con Aprobar/Rechazar independientes, confirmación agregada ("Vas a aprobar $120.000 de $138.000") y envío único. |
| 9 | OT pasa sola a "En reparación" → finalizar → entregar | ✅ Al confirmar la respuesta del cliente, la OT transiciona sola a `EN_REPARACION` (visible en el historial de estados con timestamp). Mecánico finaliza, Admin entrega. |
| 10 | Historial clínico con el servicio nuevo, garantías, PDF | ✅ La cronología muestra el service nuevo con sólo los ítems aprobados (el renglón rechazado no aparece), "Próximos servicios" recalculado, PDF 200 OK. |
| 11 | Repetir un paso en celular y tablet | ✅ Verificado con el flujo de cliente (triaje + historial) a 375×812 y 768×1024: el layout de cliente es el mismo mobile-first en ambos tamaños (bottom nav), sin scroll horizontal ni roturas. |
| 12 | Candado HTTPS, informe de rendimiento, panel de uptime | ⬜ No demostrable en este entorno local. El informe de rendimiento es el entregable de M9-P2 (`docs/plan/notas/rendimiento.md`, en la rama `test/m9-p2-rendimiento`, PR #23 sin mergear). El candado HTTPS y el panel de uptime dependen del deploy y de M9-P4 (Kevin), todavía no implementado. |

## Hallazgos no bloqueantes

- **Vínculo OT↔turno sensible a la fecha:** el flujo de "Recepción de vehículo → Desde un turno" sólo
  lista los turnos confirmados del día en curso. Si se ensaya el guion fuera de horario o en varios días,
  conviene reprogramar el turno a "hoy" (si la agenda tiene lugar) antes del paso 6, o aceptar que la
  pestaña "Triaje IA" de la OT quede vacía. No es un bug: es la semántica esperada de "turnos confirmados
  de hoy", simplemente hay que tenerlo en cuenta al armar el cronograma de la demo en vivo.
- **Sobreturno rechazado:** el seed no deja, por sí solo, los 4 puestos completos en la misma franja
  horaria (el mix de turnos confirmados/pre-reservas está distribuido a propósito para no violar
  `ex_turno_sin_superposicion`). Para mostrar en vivo el paso de "intentar un sobreturno y ver el
  rechazo", el presentador arma el lleno de puestos en el momento (como se hizo acá: confirmar 2-3 turnos
  de 120 min en el mismo horario) y después muestra cómo el selector dinámicamente deja de ofrecer esa
  franja. El mecanismo en sí (filtrado de horarios por capacidad real, antes de poder siquiera elegir uno
  inexistente) ya es, en los hechos, una garantía más fuerte que "ofrecer y rechazar después".

## Conclusión

Los 11 primeros pasos del guion corren de punta a punta contra el seed de presentación sin intervención
manual en la base de datos. El paso 12 queda pendiente de M9-P3/P4 y del deploy, tal como ya señala la
tabla de la sección 1 de `trazabilidad-tfi.md`.
