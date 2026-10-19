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

- [x] Tests unitarios de disponibilidad verdes con cobertura ≥ 90 % en `domain/`.
      _Cobertura de 100 % (sentencias, ramas, funciones y líneas) en los cinco archivos de
      `apps/api/src/modules/agenda/domain` (`vitest --coverage`)._
- [x] Reservar el mismo hueco en dos pestañas con un solo puesto → una recibe "ese horario ya no está disponible".
      _`apps/api/test/agenda/reservas-concurrentes.test.ts`: con un solo puesto uno recibe 201 y el otro 409
      `TURNO_SUPERPUESTO`, y con 2 puestos y 8 pedidos simultáneos entran exactamente 2, en varias rondas. La web
      muestra el mensaje de la API y deja elegir otro horario (`agenda-taller.test.tsx` y `turnos-cliente.test.tsx`)._
- [x] Con un feriado cargado, ese día no ofrece horarios.
      _`apps/api/test/agenda/disponibilidad.test.ts` ("un feriado cargado deja el día sin horarios")._
- [x] Una pre-reserva con `expira_en` en el pasado (`UPDATE` manual) pasa a `EXPIRADO` en ≤ 5 min y el hueco vuelve a ofrecerse.
      _El job `expirar-prereservas` corre cada 5 minutos (`apps/api/test/jobs/jobs.test.ts`, incluido "libera el
      puesto: el hueco vuelve a poder reservarse"), y además cada lectura de la agenda expira las vencidas antes
      de calcular (`apps/api/test/agenda/turnos.test.ts`)._
- [x] Mailpit recibe los emails de turno pre-reservado y confirmado.
      _Comprobado a mano contra el Mailpit del `docker compose`: la pre-reserva avisa a los administradores y
      confirmar avisa al cliente. En automático, con el mailer en memoria
      (`apps/api/test/notificaciones/avisos-de-turnos.test.ts`)._
- [x] Las pantallas se ven como las imágenes de referencia, en escritorio, en tablet (1024 px) y en móvil (390 px).
      _Comparadas una por una contra `app/config*.png`, `app/agenda*.png`, `app/turnos*.png`, `movil/m-agenda*`,
      `m-turnos*`, `m-nuevo-turno-*`, `m-avisos` y `marco/marco-notificaciones.png`, manejando Edge con
      `playwright-core` desde fuera del repo (no hay Playwright instalado en el proyecto). Sin desborde horizontal
      a 390 px y con áreas táctiles de 44 px. Las diferencias deliberadas están en
      `docs/wireframes/README.md`._
- [x] Verificación en un clon limpio.
      _Clon nuevo de la rama, `pnpm install --frozen-lockfile` y `pnpm lint && pnpm typecheck && pnpm test`: pasan
      los 247 tests de `shared`, los 262 de `web` y los 847 de `api`; el de `api` recrea `taller_test` desde las
      migraciones en cada corrida. No se corrió `docker compose down -v` ni `db:reset` para no borrar la base de
      desarrollo del equipo. En ese clon, la primera corrida en frío de `web` falló un test por el tiempo de espera de
      `findBy*` (1 s); se subió a 3 s en el setup y no volvió a pasar._

> **Estado del hito: implementado** (P1 a P8, rama `feat/m4-disponibilidad`). Falta mergear a `main`, la
> revisión de otra persona y la demo interna de 10 minutos.

### Notas de implementación

Lo que difiere del texto de los prompts, o se sumó, y por qué:

- **`Rango`, `serializarRango` y `parsearRango` viven en `shared/time` (P1):** salieron de
  `db/schema/custom-types.ts`, que ahora los reexporta, para que el cálculo de disponibilidad no dependa del
  esquema de la base.
- **Bloqueos por horas o por días enteros, con vista previa y baja (P3, P6):** el plan sólo pedía crear y
  listar. La pantalla (`app/config-bloqueo.png`) muestra los turnos que quedarían adentro antes de confirmar,
  así que se sumó `POST /bloqueos/vista-previa`, y `DELETE /bloqueos/:id` y `DELETE /horarios-habiles/:id` para
  poder corregir. Un bloqueo no mueve ni cancela turnos: quedan en su lugar y el taller los reprograma.
- **Un puesto con turnos por delante no se desactiva (P3):** `422 PUESTO_CON_TURNOS`, para no dejar turnos
  huérfanos sobre un puesto que ya no ofrece horarios.
- **Ids de tablas `smallint` con tope (P4):** puestos, subsistemas y horarios son `smallint`; un id mayor a
  32767 en la URL o el cuerpo hacía fallar a Postgres con un 500. Los schemas lo acotan (`idSmallint*`).
- **Endpoints sumados (P4, P5):** `GET /subsistemas` y `GET /turnos/:id` (los pide el pedido del cliente y el
  panel del turno), `POST /notificaciones/leer-todas` (la campana) y un motivo opcional al cancelar, que le
  llega al cliente en el aviso.
- **Expiración perezosa (P4):** además del job, toda lectura o comando de la agenda expira primero las
  pre-reservas vencidas. En los comandos corre fuera de la transacción: dentro, un rechazo la deshacía.
- **Lock consultivo por puesto en cada reserva (P5):** sin él, dos `INSERT` en conflicto bajo el `EXCLUDE`
  podían terminar en deadlock (`40P01`) y devolver un 500 en vez del 409. Cada intento va en un savepoint. Ver
  docs/02 §7.4.
- **Evento `turno.reprogramado` y envío de avisos fire-and-forget (P5):** el evento se sumó para avisar al
  cliente; los suscriptores nunca tumban la operación y los tests esperan los avisos pendientes.
- **`MAIL_FROM` opcional y jobs con `node-cron` (P5):** docs/01 y los `.env.example` lo reflejan; los jobs
  arrancan con la API salvo en test.
- **`puestoId` preferido en `POST /turnos` (P7):** para que un clic en un hueco de la grilla reserve ese puesto
  y no el primero libre. Sólo lo respeta el mostrador, y si no está libre entra otro.
- **Pantallas con diferencias respecto de las imágenes (P7, P8):** la sección "Pre-reservas por confirmar"
  (no "del asistente"), los horarios del cliente sin puesto (docs/03 §6) y el botón del asistente omitido hasta
  M7-P7, entre otras. Están todas en `docs/wireframes/README.md`.

### Pendientes y decisiones abiertas

- **Aviso al crear un bloqueo:** la vista previa dice que los turnos afectados se reprograman o cancelan desde
  la agenda para avisar a cada cliente; no hay un evento propio del bloqueo que avise solo.
- **"Pre-reserva creada" para el cliente:** `movil/m-avisos.png` la muestra, pero docs/02 §7.4 sólo avisa a los
  administradores. Hoy el cliente recibe los avisos de confirmación, cancelación y reprogramación.
- **Tope de pre-reservas activas por cliente:** no existe; un cliente puede pedir varias a la vez.
- **Contadores del menú y tarjeta "Puestos en piso":** esperan a las órdenes de trabajo (M5).
- **M7:** cada mensaje de una conversación tiene que actualizar `conversaciones_ia.actualizado_en`, que es lo que
  mira el job `abandonar-conversaciones`. `/taller/asistente` sigue sin hito.
- **Botón "Pedir turno con el asistente" del paso 2:** se suma con M7-P7.
