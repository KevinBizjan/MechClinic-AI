# M4 — Agenda y Gestión de Capacidad

| | |
|---|---|
| **Objetivo** | Turnos con límite real de capacidad: puestos × horario hábil − bloqueos. Sin sobreturnos, ni siquiera con reservas simultáneas. Incluye el camino "pedir turno sin asistente" y la infraestructura de eventos y notificaciones (Observer). |
| **Responsable** | Sebastian |
| **Depende de** | M2, y M3 para `verificarTitularVigente` (P1–P3 pueden empezar antes) |
| **Cierra en el TFI** | **RF4** — Gestión de Turnos y Capacidad · patrón **Observer** |
| **Decisiones previas** | #1, #2 y #6 de [README §5](README.md#5-decisiones-de-negocio-pendientes-gates) |
| **Etapa** | B (backend) · C (UI) |

---

### M4-P1 · Helpers de tiempo

```text
Implementá apps/api/src/shared/time/ (docs/02 §7.5) con date-fns y @date-fns/tz: convertir fecha local + hora del taller a instante UTC, inicio y fin del día local, día ISO de la semana, iterar los días de un rango, redondear a la granularidad, y parsear/serializar tstzrange '[)'. La zona horaria sale de configuracion_taller.
Tests con fechas fijas, incluidos los límites de medianoche.
```

✔ `pnpm --filter api test shared/time` verde.

---

### M4-P2 · Cálculo de disponibilidad · 🧭

```text
Implementá la función pura calcularFranjasDisponibles en modules/agenda/domain/disponibilidad.ts, siguiendo el algoritmo de docs/03-modelo-datos.md §6. No accede a la BD: recibe horarios, bloqueos, turnos activos, puestos, duración, granularidad, anticipación mínima, horizonte y "ahora".
Tests unitarios exhaustivos: turno cortado (un turno no puede cruzar el corte del mediodía), bloqueo global (feriado), bloqueo de un solo puesto, puestos ocupados, anticipación mínima, horizonte, una duración que no entra en ninguna ventana y una duración que no es múltiplo de la granularidad.
```

✔ Cobertura ≥ 90 % en `modules/agenda/domain/`.

---

### M4-P3 · Configuración de la agenda (backend)

```text
Endpoints para ADMIN (docs/02 §10.2):
- CRUD de puestos (se desactivan, no se borran).
- Horarios hábiles, validando que no se solapen franjas del mismo día (S8).
- Bloqueos globales o por puesto; al crear uno, la respuesta incluye los turnos activos afectados para reprogramarlos.
- GET/PATCH /configuracion en el módulo catalogo.
Tests de integración.
```

✔ Una franja solapada → 422 · un bloqueo sobre un turno existente → la respuesta lo lista.

---

### M4-P4 · Turnos y reserva · 🧭

```text
En el módulo agenda implementá (docs/03 §6 y §7.1, docs/02 §7.4):
- expirarPreReservasVencidas() como UPDATE idempotente, ejecutado al inicio del cálculo de disponibilidad y de cada reserva.
- GET /disponibilidad?desde&hasta&subsistemaId (la duración sale del subsistema).
- Servicio reservarTurno(): recorre los puestos libres en orden, inserta, ante 23P01 prueba el siguiente y, si no queda ninguno, responde 409 TURNO_SUPERPUESTO. Lo usan el mostrador (CONFIRMADO), la web del cliente (PRE_RESERVADO con expira_en, origen WEB_CLIENTE) y más adelante el asistente IA.
- POST /turnos (ADMIN mostrador o CLIENTE "sin asistente") y GET /turnos por rango y estado (un CLIENTE sólo ve los propios).
- Comandos confirmar, cancelar (el cliente sólo hasta anticipacion_minima_min antes del inicio), reprogramar y marcar-ausente, con la máquina de estados pura en domain/turno-estados.ts y SELECT … FOR UPDATE.
- El vehículo debe ser del cliente (verificarTitularVigente de clientes-vehiculos).
Tests: 2 clientes reservan el mismo hueco con 1 puesto → uno 201 y otro 409; con 2 puestos → ambos 201 en puestos distintos.
```

✔ Test de concurrencia verde · `curl` de dos reservas en paralelo contra un único puesto → una da 409.

---

### M4-P5 · Eventos, notificaciones y jobs

```text
Implementá el EventBus tipado de docs/02 §9.3 en shared/events: publica post-commit y registra los errores de los suscriptores sin romper la operación.
Módulo notificaciones: suscriptores que crean filas en notificaciones y envían email con Nodemailer (Mailpit en dev) para turno.prereservado (a los ADMIN), turno.confirmado y turno.cancelado (al cliente). GET /notificaciones y POST /notificaciones/:id/leer.
Los 3 jobs de docs/02 §7.8 con node-cron en src/jobs/ (expirar pre-reservas, vencer presupuestos, abandonar conversaciones), arrancados desde main.ts excepto con NODE_ENV=test.
Tests del SQL de cada job y del bus (un evento no se publica si la transacción hizo rollback).
```

✔ Confirmar un turno → el email llega a http://localhost:8025.

---

### M4-P6 · Configuración de la agenda (web, admin)

```text
Pantallas /admin/agenda: puestos (lista, alta, activar/desactivar, orden), horarios hábiles por día de la semana (varias franjas por día), bloqueos (calendario simple y alta global o por puesto, mostrando los turnos afectados) y parámetros de configuracion_taller.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/config.png (puestos con activar y desactivar, horarios por día con varias franjas, bloqueos y parámetros del taller); app/config-bloqueo.png (el bloqueo muestra los turnos afectados antes de confirmar). Estados de datos: estados/config-{cargando,vacio,error}.png.
```

✔ Cargar un feriado desde la UI · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M4-P7 · Grilla del taller · 🧭

```text
Vista /taller/agenda (ver docs/01 §2, "Agenda sin librería de calendario pesada"): grilla del día con CSS Grid (filas = franjas de la granularidad configurada, columnas = puestos activos), turnos como bloques coloreados por estado, bloqueos sombreados, navegación por día y selector de fecha.
Clic en un hueco libre → alta de turno de mostrador (buscando cliente y vehículo). Clic en un turno → panel con los datos y las acciones (confirmar, cancelar, reprogramar, ausente).
En móvil, lista por puesto en lugar de grilla. Seguí docs/wireframes/ si existen.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/agenda.png (grilla por puesto, franja no hábil y pre-reservas del asistente por confirmar); app/agenda-turno-detalle.png (panel de detalle de una pre-reserva); app/agenda-turno-expirado.png (estado Expirado); movil/m-agenda.png y movil/m-agenda-fin.png (lista por puesto en lugar de grilla). Estados de datos: estados/agenda-{cargando,vacio,error}.png.
```

✔ Grilla legible en tablet (1024 px) y lista en móvil (390 px) · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M4-P8 · Turnos del cliente (web)

```text
- /cliente/turnos: "Mis turnos" (próximos y pasados, con EstadoBadge) y cancelación según la regla.
- /cliente/turnos/nuevo, "Pedir turno sin asistente": vehículo → motivo y subsistema (catálogo) → horarios disponibles como botones → confirmar (queda PRE_RESERVADO).
- Campana de notificaciones en el header de los tres layouts (polling cada 60 s con TanStack Query).
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/turnos.png (próximos y anteriores, con el paso 1 del pedido); app/turnos-pedir-motivo.png, app/turnos-pedir-horario.png y app/turnos-pedir-confirmar.png (pasos 2, 3 y 4 del pedido de turno); movil/m-turnos.png y movil/m-turnos-fin.png (mis turnos); movil/m-nuevo-turno-1.png a movil/m-nuevo-turno-4.png (pedido en cuatro pasos); movil/m-nuevo-turno-exito.png (turno solicitado); movil/m-avisos.png (notificaciones); marco/marco-notificaciones.png y marco/marco-toast-exito.png (campana de notificaciones y aviso de confirmación). Estados de datos: estados/turnos-{cargando,vacio,error}.png.
```

✔ Un cliente pide un turno desde el celular → aparece como pre-reserva en la grilla del taller → el admin lo confirma → el cliente ve la notificación · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

## Verificación del hito M4

- [ ] Tests unitarios de disponibilidad verdes con cobertura ≥ 90 % en `domain/`.
- [ ] Reservar el mismo hueco en dos pestañas con un solo puesto → una recibe "ese horario ya no está disponible".
- [ ] Con un feriado cargado, ese día no ofrece horarios.
- [ ] Una pre-reserva con `expira_en` en el pasado (`UPDATE` manual) pasa a `EXPIRADO` en ≤ 5 min y el hueco vuelve a ofrecerse.
- [ ] Mailpit recibe los emails de turno pre-reservado y confirmado.
