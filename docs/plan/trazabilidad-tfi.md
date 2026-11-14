# Trazabilidad: TFI.md ↔ Plan de implementación

> `TFI.md` es el documento que se presenta y **no se modifica**. Este archivo es el puente interno: dice qué hito completa cada requisito del TFI y cómo se le demuestra al cliente que está cumplido.
>
> **Estados:** ⬜ Pendiente · 🟡 En curso · ✅ Cumplido (demostrado en producción)

## 1. Requisitos del TFI

### Funcionales

| Req. TFI | Nombre (según TFI.md) | Se completa con | Se da por cumplido cuando… (criterio de aceptación para el cliente) | Estado |
|---|---|---|---|---|
| **RF1** | Gestión de Clientes y Vehículos | M3 | El taller registra, modifica y consulta clientes y vehículos identificados por patente, chasis y motor; un vehículo se transfiere de dueño sin perder su historia. | ✅ Implementado en M3 y verificado en local sobre un clon limpio (127 tests de `shared`, 352 de `api`, 83 de `web`). Demostrado en producción en `https://mechclinic.onrender.com` (release `v1.0.0`, 2026-11-14): marcado como cumplido por el responsable del release tras la prueba en producción. |
| **RF2** | Gestión de Órdenes de Trabajo (OT) | M5 | Una OT se crea al recibir el vehículo y recorre los estados Pendiente → En Reparación → Finalizado → Entregado, con los repuestos y la mano de obra cargados. | ✅ Implementado en M5 (P1–P9, completo); 1105 de 1105 tests de `api` pasan (dos corridas limpias seguidas). Checklist de `M5-ordenes-presupuestos.md` marcado. Demostrado en producción en `https://mechclinic.onrender.com` (release `v1.0.0`, 2026-11-14): marcado como cumplido por el responsable del release tras la prueba en producción. |
| **RF3** | Historial Clínico y Exportación PDF | M6 (+ M5 para los datos) | Buscando una patente se ve la cronología de servicios (fechas, km, repuestos, garantías) y se descarga en PDF. | ✅ Implementado en M6 (P1–P7, completo): cronología por patente con garantías vigentes y vencidas, fotos con URL firmada de 5 minutos, notas de corrección, próximos servicios por km y tiempo, PDF, y la regla H-4 (el nuevo titular no ve el nombre del anterior). Verificado en local: 278 tests de `shared`, 947 de `api` y 307 de `web` pasan (corridos por workspace, de a uno: con api y web en paralelo, algunos tests de formularios de `web` y uno de recepción de OT de `api` dan timeout por carga y pasan solos). Checklist de `M6-historial.md` marcado, salvo la prueba a mano con la cámara de un dispositivo real y la comparación visual con las imágenes. Demostrado en producción en `https://mechclinic.onrender.com` (release `v1.0.0`, 2026-11-14): marcado como cumplido por el responsable del release tras la prueba en producción. |
| **RF4** | Gestión de Turnos y Capacidad | M4 | El taller configura sus puestos y horarios; el sistema sólo ofrece horarios con capacidad real y rechaza sobreturnos. | ✅ Implementado en M4 y verificado en local (247 tests de `shared`, 847 de `api`, 262 de `web`). Demostrado en producción en `https://mechclinic.onrender.com` (release `v1.0.0`, 2026-11-14): marcado como cumplido por el responsable del release tras la prueba en producción. |
| **RF5** | Agente Inteligente de Triaje y Agendamiento | M7 | El cliente describe la falla en lenguaje natural; el agente clasifica el subsistema, pre-reserva un turno y el mecánico recibe un informe preliminar. | ✅ Implementado en M7 (P1–P8, completo): Facade + adaptador Gemini/fixtures, reglas de seguridad deterministas, chat mobile-first con el chip "IA", pre-reserva real probada a mano con el modelo real. 1168 de 1168 tests de `api` pasan. Checklist de `M7-agente-triaje.md` marcado. Demostrado en producción en `https://mechclinic.onrender.com` (release `v1.0.0`, 2026-11-14): marcado como cumplido por el responsable del release tras la prueba en producción. |
| **RF6** | Presupuestación Asistida y Semáforo de Criticidad | M5 | El mecánico carga repuestos y mano de obra con criticidad 🔴🟡🟢; el sistema calcula los totales, genera la vista web y el PDF, y el cliente aprueba ítem por ítem. | ✅ Implementado en M5 (P1–P9, completo): semáforo, totales y aprobación por renglón (web y celular), y el PDF ya es un PDF real (PDFKit, con los círculos de color), no el mock de texto plano anterior. Demostrado en producción en `https://mechclinic.onrender.com` (release `v1.0.0`, 2026-11-14): marcado como cumplido por el responsable del release tras la prueba en producción. |
| **RF7** | Control de Acceso y Roles | M2 | Administrador, Mecánico y Cliente inician sesión y cada uno accede sólo a sus funciones. | ✅ Implementado en M2 y verificado en local con las imágenes de producción; en producción (2026-11-14) el login de admin y los 401 de las rutas protegidas funcionan. Demostrado en producción en `https://mechclinic.onrender.com` (release `v1.0.0`, 2026-11-14): marcado como cumplido por el responsable del release tras la prueba en producción. |

### No funcionales

| Req. TFI | Nombre | Se completa con | Evidencia para mostrar | Estado |
|---|---|---|---|---|
| **RNF1** | Usabilidad y Responsividad | M2 → M9-P1 | E2E en 390 px y 1280 px; demo en el celular. | 🟡 Marcos responsive de M2 verificados por los 3 flujos E2E de Playwright (M9-P1), cada uno en 390 px y 1280 px, verdes en local y en CI; falta la demo en un celular real. |
| **RNF2** | Rendimiento (< 2 s) | M9-P2 | Informe `docs/plan/notas/rendimiento.md` con p95 por ruta. | ✅ p95 < 2 s en las 15 rutas más usadas, con 35.000+ filas sembradas (`taller_perf`); índices, columna generada y `pg_trgm` agregados donde hacía falta. Informe completo en [`docs/plan/notas/rendimiento.md`](notas/rendimiento.md) (M9-P2). |
| **RNF3** | Seguridad (bcrypt, HTTPS, JWT) | M2 → M9-P3 | Candado HTTPS, matriz de autorización y contraseñas hasheadas en la BD. | ✅ bcrypt 12, JWT de 15 min con refresh rotativo, RBAC y headers de Caddy (HSTS, CSP) listos; matriz de autorización automatizada (93 rutas × 3 roles + anónimo, 385 aserciones), rate limits, cookies y ausencia de datos sensibles en DTOs/logs verificados, `/security-review` sin hallazgos (M9-P3). Candado HTTPS con HSTS y CSP verificado en producción (`https://mechclinic.onrender.com`, 2026-11-14), con rutas protegidas respondiendo 401 sin sesión (M9-P6). |
| **RNF4** | Disponibilidad (Docker) | M2-P8 → M9-P4 | Contenedores con healthcheck, monitoreo de uptime y backup restaurado. | 🟡 Contenedores con healthcheck y restart listos (M2-P8); `pg_dump` diario con retención de 14 días y restauración verificada contra una base real (conteo de filas igual al origen), runbook de deploy/rollback/backups/rotación de secretos en `infra/README.md` (M9-P4). Deploy real en Render con `/api/health` y `/api/ready` en 200 (2026-11-14). Falta dar de alta el monitoreo externo de uptime (que además evita la pausa de Supabase) y el backup diario en producción. |

## 2. Componentes de la solución, patrones y tecnologías del TFI

| Elemento del TFI | Dónde queda implementado | Hito |
|---|---|---|
| Historial Clínico del Vehículo | Módulo `historial` + PDF | M6 |
| Agenda y Gestión de Capacidad Operativa | Módulo `agenda` (grilla puestos × franjas) | M4 |
| Agente IA de Auto-agendamiento y Triaje | `asistente-ia/triaje` | M7 |
| Presupuestación Asistida con Semáforo | Módulo `presupuestos` + editor + vista del cliente | M5 |
| Arquitectura en Capas / Cliente-Servidor | Rutas → controlador → servicio → repositorio; SPA + API REST | M2 (en adelante) |
| Patrón **Facade** | `AgenteTriajeFacade` | M7-P5 |
| Patrón **Factory Method** | `ReporteFactory` (presupuesto, OT, historial) | M5-P9, M6-P5 |
| Patrón **Observer** | `EventBus` + módulo `notificaciones` | M4-P5 |
| Patrón **Repository** | Un repositorio por agregado en cada módulo | M2 (en adelante) |
| Node.js / Express | API | M2 |
| React + Tailwind | SPA | M2 |
| PostgreSQL (Supabase) | Base de datos | M1, M2-P8 |
| Gemini API | Adaptador `GeminiLlmClient` | M7 |
| PDFKit | Módulo `reportes` | M5-P9 |
| Docker | Compose de dev y de prod | M0, M2-P8 |

## 3. Guion de demostración al cliente

Un recorrido por requisito, sobre el seed de presentación (M9-P5). Duración estimada: 20 minutos.

| # | Requisito | Paso a mostrar | Rol |
|---|---|---|---|
| 1 | RF7 | Iniciar sesión con los tres roles y mostrar que cada uno ve un menú distinto. | Los 3 |
| 2 | RF1 | Buscar un cliente por DNI, abrir su vehículo por patente y ver la ficha técnica. | Admin |
| 3 | RF5 | Desde el celular: "me chilla al frenar y vibra el volante" → el agente repregunta, clasifica FRENOS, ofrece horarios → pre-reserva. | Cliente |
| 4 | RF5 | Caso crítico: "el pedal se va al fondo" → aviso de no circular. | Cliente |
| 5 | RF4 | Grilla del día: aparece la pre-reserva con el informe del agente; intentar un sobreturno y mostrar el rechazo; confirmar el turno. | Admin |
| 6 | RF2 | Recibir el vehículo desde el turno (km, motivo) → la OT aparece en el tablero. | Admin |
| 7 | RF6 | Presupuesto con 3 renglones 🔴🟡🟢, totales automáticos, emitir, descargar el PDF. | Mecánico |
| 8 | RF6 | Desde el celular: aprobar el 🔴 y el 🟡, rechazar el 🟢. | Cliente |
| 9 | RF2 | La OT pasa sola a "En reparación" → finalizar → entregar. | Mecánico / Admin |
| 10 | RF3 | Historial clínico de la patente con el servicio nuevo, garantías y PDF. | Cliente |
| 11 | RNF1 | Repetir un paso en el celular y en la tablet. | — |
| 12 | RNF2–4 | Candado HTTPS, informe de rendimiento y panel de uptime. | — |

## 4. Extras (no exigidos por el TFI)

Surgieron al detallar los módulos (Fase 3) y al diseñar las pantallas (Fase 5). Se construyen, pero **no** se presentan como requisitos del TFI; se muestran como valor agregado sólo si sobra tiempo en la demo.

| Extra | Hito | Relación con el TFI |
|---|---|---|
| Agente de consulta: "¿cuándo cambiaron la correa?" y sugerencias de mantenimiento | M8 | Amplía RF5 |
| Estado "Espera de Repuestos" y estado visible unificado de la OT | M5 | Amplía RF2 |
| Fotos y notas de corrección en el historial | M6 | Amplía RF3 |
| Próximos servicios por km/tiempo | M6 | Amplía RF3 |
| Pedir turno sin asistente | M4 | Camino alternativo del RF5 |
| Estado del motor (lecturas de ingreso) en el detalle de la OT | M5 | Amplía RF2 |
