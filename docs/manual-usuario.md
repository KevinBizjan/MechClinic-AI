# Manual de usuario — MechClinic AI

Guía para usar la plataforma del taller, según tu rol: **Cliente**, **Mecánico** o **Administrador**. Está escrita
a partir de las pantallas reales de la aplicación; los nombres de botones y menús van entre comillas tal como se
ven.

- [1. Para empezar](#1-para-empezar)
- [2. Cliente](#2-cliente)
- [3. Mecánico](#3-mecánico)
- [4. Administrador](#4-administrador)
- [5. El asistente de IA](#5-el-asistente-de-ia)
- [6. Glosario](#6-glosario)
- [7. Preguntas frecuentes](#7-preguntas-frecuentes)

---

## 1. Para empezar

### Entrar

1. Abrí la dirección del taller en el navegador (celular o computadora).
2. En **Ingresar**, escribí tu email y tu contraseña, y tocá **Ingresar**.
3. Cada rol entra a su propia pantalla de inicio y ve un menú distinto. Nadie ve lo que no le corresponde.

La sesión se mantiene sola mientras uses la aplicación. Para salir, usá **Cerrar sesión** en el menú de tu usuario
(abajo a la izquierda en la computadora, o en el menú del celular).

### Crear una cuenta (clientes)

Si todavía no tenés cuenta, tocá **Crear cuenta** en la pantalla de ingreso y completá nombre, apellido, DNI, email,
teléfono y una contraseña de al menos 8 caracteres. Si el taller ya te cargó como cliente, también puede
habilitarte el acceso web él mismo (te da una contraseña temporal para el primer ingreso).

### Cambiar tu contraseña

Entrá a **Mi cuenta** (en el celular, desde **Mis vehículos**; en la computadora, desde el menú de tu usuario abajo a
la izquierda) y usá **Cambiar contraseña**. Si el taller te dio una contraseña temporal, cambiala en tu primer ingreso.

### Avisos

La campana de arriba a la derecha muestra tus avisos: turno confirmado, vehículo listo, presupuesto para revisar,
etc. Los no leídos aparecen con un número.

### En el celular y en la computadora

- **Cliente:** está pensado para el celular. Abajo hay una barra con *Vehículos, Asistente, Turnos, Presupuestos* e
  *Historial*. En la computadora tenés el menú lateral completo, con **Mi panel** como inicio.
- **Mecánico y administrador:** se usan principalmente en la computadora o la tablet, con el menú lateral.

---

## 2. Cliente

### Mi panel (computadora)

Es el resumen de tu situación:

- **La orden en curso** de tu vehículo, con sus seis pasos (*Borrador, Presupuestado, En reparación, Espera de
  repuestos, Finalizado, Entregado*). Si hay un presupuesto esperando tu respuesta, aparece **Revisar presupuesto**.
- Si no hay orden en curso, tu **próximo turno**.
- **Próximos servicios** de tu vehículo (por ejemplo "Faltan 3.900 km" para la correa de distribución). Ver
  [Intervalos de servicio](#intervalos-de-servicio).
- Una invitación al **asistente de IA**.

En el celular, el inicio es **Mis vehículos**.

### Mis vehículos

Desde **Mis vehículos** podés:

- Ver tus vehículos y abrir la ficha de cada uno (datos técnicos, historial de órdenes).
- **Agregar vehículo**: patente, marca, modelo y demás datos. La patente se normaliza sola (mayúsculas, sin espacios
  ni guiones).
- Editar los datos de un vehículo propio.

Necesitás tener al menos un vehículo cargado para pedir turno, usar el asistente o consultar el historial.

### Pedir un turno

Hay dos caminos:

1. **Con el asistente** (recomendado si tenés una falla): ver [el asistente de IA](#5-el-asistente-de-ia).
2. **Sin asistente**: en **Mis turnos** tocá **Pedir turno** y seguí los pasos: *¿Para qué vehículo?* → elegí uno de
   los **horarios disponibles** (solo se ofrecen horarios con un puesto del taller realmente libre) → *Revisá y
   confirmá*.

Tu turno queda **pre-reservado** hasta que el taller lo confirme; si nadie lo confirma en el plazo configurado, la
pre-reserva se libera sola. Cuando se confirma, te llega un aviso.

### Mis turnos

- **Próximos**: turnos pre-reservados, confirmados o ya ingresados.
- **Anteriores**: completados, cancelados, ausentes o vencidos.
- Para cancelar un turno, abrilo y elegí cancelar; se te pide confirmación. Solo se puede cancelar con la
  anticipación mínima que configuró el taller.

### Mis presupuestos (y Mis órdenes)

**Mis presupuestos** te lleva a la lista de tus órdenes; cada una muestra su estado y, si tiene presupuesto
vigente, **Ver presupuesto**.

El presupuesto se divide en **renglones**, cada uno con su **semáforo** (ver [Glosario](#6-glosario)):

- 🔴 **Crítico:** riesgo de seguridad vial. Conviene hacerlo ya.
- 🟡 **Preventivo:** desgaste intermedio. Resolver a corto o mediano plazo.
- 🟢 **Recomendado:** mantenimiento o confort. Se puede postergar.

Para responder:

1. Por cada renglón elegí **Aprobar** o **Rechazar**. Podés aprobar solo lo que quieras.
2. Revisá el resumen ("Vas a aprobar $… de $…").
3. Enviá tu respuesta. **Se envía una sola vez** y no se puede corregir después: revisá antes de confirmar.

También podés descargar el presupuesto en **PDF**. Mientras vos no respondas, el taller no avanza con la
reparación; al responder, la orden pasa sola a *En reparación*.

### Mi historial clínico

Es la cronología de todos los servicios de tu vehículo: fechas, kilometraje, repuestos usados, fotos y **garantías
vigentes y vencidas**. Podés descargarlo en **PDF**. Solo ves el historial de tus propios vehículos.

---

## 3. Mecánico

Tu menú: **Panel, Agenda y puestos, Órdenes de trabajo, Presupuestos, Historial clínico**.

### Panel

Resumen del taller en tiempo real:

- **Pre-reservas por confirmar**, con cuánto falta para que venza la próxima, y cuántas vienen del asistente.
- **Órdenes abiertas** en el tablero y cuántas esperan repuestos.
- **Presupuestos esperando al cliente.**
- **Finalizados para entregar.**
- **En el taller ahora:** las últimas órdenes con su estado; tocá una para ir al tablero.
- **Triaje del asistente:** el informe del último cliente que usó la IA (síntoma, subsistema, severidad estimada y
  confianza). Es **orientativo**: el diagnóstico final siempre lo hacés vos. La pre-reserva la confirma el
  administrador.
- **Presupuestos emitidos, esperando respuesta:** el total, dividido por criticidad.

### Agenda y puestos

Muestra los turnos del día por puesto (elevadores, fosa, box) y la capacidad usada. Podés cambiar de día con los
atajos de arriba. Las pre-reservas por confirmar aparecen destacadas; las del asistente van con el color violeta de
la IA.

### Órdenes de trabajo

El **tablero** tiene una columna por estado. Tocá una tarjeta para abrir el **detalle** de la orden:

- Datos del vehículo, titular, kilometraje y motivo de ingreso.
- **Estado del motor** al ingresar (inspección de ingreso).
- **Triaje IA:** el informe preliminar del asistente, si la orden viene de una pre-reserva suya.
- **Consumos:** repuestos y mano de obra realmente usados, con **fotos** y observaciones por ítem.
- El historial de cambios de estado.

Acciones según el estado:

| Acción | Cuándo |
|---|---|
| **Crear presupuesto** / **Ver presupuesto** | Al inicio, para armar el presupuesto de la orden. |
| **Pasar a espera de repuestos** | Si falta un repuesto; se pide un motivo. |
| **Reanudar reparación** | Cuando llegó el repuesto. |
| **Finalizar orden** | Terminado el trabajo. Todo renglón aprobado debe tener su consumo cargado. |

La **entrega** y la **recepción** del vehículo las hace el administrador.

### Armar un presupuesto

1. En el detalle de la orden, **Crear presupuesto**.
2. Agregá **renglones** (cada uno es un trabajo, por ejemplo "Cambio de pastillas y discos de freno delanteros") y
   asignale a cada uno su **criticidad** 🔴🟡🟢.
3. Dentro de cada renglón agregá **ítems**: repuestos (del catálogo) y mano de obra. Los totales se calculan solos.
4. Cuando todos los renglones tienen criticidad y al menos un ítem, tocá **Emitir**. Desde ese momento **es
   inmutable** y el cliente puede responderlo.
5. Podés descargar el **PDF**.

Si hay que corregir algo ya emitido, usá **Anular presupuesto** (pide confirmación) y creá uno nuevo desde la orden.
El presupuesto anulado queda en el historial.

### Presupuestos

La entrada **Presupuestos** del menú te lleva al tablero de órdenes: se entra a cada presupuesto desde su orden.

### Historial clínico

Escribí la **patente** y tocá **Ver historial** para ver la cronología completa del vehículo, las notas de
corrección y descargar el **PDF**. Si cambió de dueño, el nuevo titular no ve el nombre del anterior.

---

## 4. Administrador

Tenés todo lo del mecánico más la recepción, la gestión de clientes y la configuración. Tu menú tiene dos secciones:
**Recepción** y **Administración**.

### Recepción de vehículo

En **Órdenes de trabajo**, tocá **Recepción de vehículo**:

- **Desde un turno:** elegí uno de los *turnos confirmados de hoy*. La orden queda enlazada al triaje del asistente,
  si lo había.
- **Sin turno (por patente):** escribí la patente, el **kilometraje de ingreso** y el **motivo de ingreso**.

Tocá **Recibir vehículo**. La orden aparece en el tablero. Cargá también el **estado del motor** al ingreso.

### Confirmar pre-reservas

En el **Panel** (tarjeta de triaje) o en **Agenda y puestos**, las pre-reservas aparecen con **Confirmar**. Al
confirmar, el cliente recibe un aviso. Si nadie la confirma, vence sola. También podés **cancelar**, **reprogramar** o
marcar **ausente** un turno desde la agenda, y crear uno nuevo con **Nuevo turno**.

### Entregar y cobrar

Con la orden *Finalizada*, en su detalle tocá **Entregar vehículo**. También podés **Cancelar orden** si todavía no
empezó (se pide un motivo).

### Respuesta telefónica a un presupuesto

Si el cliente responde por teléfono, en el presupuesto emitido usá **Registrar respuesta telefónica**: cargás la
decisión de cada renglón y una **nota obligatoria**.

### Clientes y vehículos

- Buscá un cliente por nombre o DNI; **Nuevo cliente** para darlo de alta.
- En su ficha: editar datos, **Habilitar acceso web** (se le entrega una **contraseña temporal que se muestra una sola
  vez**: anotala o pasásela en el momento), y ver sus vehículos.
- En la ficha de un vehículo: datos técnicos, historial de órdenes y **Trazabilidad de titularidad**. Solo vos podés
  **transferir** un vehículo a otro dueño; el historial se conserva.
- El buscador por patente de arriba lleva directo a la ficha.

### Usuarios (empleados)

En **Administración → Usuarios**:

- **Nuevo empleado:** nombre, email y rol (*Administrador* o *Mecánico*). Se genera una **contraseña temporal que se
  muestra una sola vez**.
- **Editar**, **Desactivar** (no se borran: se desactivan) y restablecer la contraseña de un empleado.
- Podés filtrar por rol y buscar por nombre o email. La columna *Último acceso* ayuda a detectar cuentas sin uso.

### Agenda y horarios

En **Administración → Agenda y horarios** configurás:

- **Puestos de trabajo:** elevadores, fosa, box. No se borran, se desactivan. Cada puesto es una capacidad real: el
  sistema nunca ofrece ni acepta dos turnos en el mismo puesto a la misma hora.
- **Horarios hábiles:** franjas por día de la semana (puede haber varias por día; el domingo, cerrado).
- **Bloqueos:** feriados, mantenimiento o ausencias.
- **Parámetros del taller:** nombre, tarifa por hora de mano de obra, teléfono de contacto, zona horaria, intervalo
  entre turnos, anticipación mínima (que también es el plazo para cancelar), horizonte de la agenda, vencimiento de
  las pre-reservas y validez de los presupuestos. Tocá **Guardar cambios**.

### Intervalos de servicio

En **Administración → Intervalos de servicio** cargás las reglas de mantenimiento del taller. Ver
[Intervalos de servicio](#intervalos-de-servicio) en el glosario. Con **Nuevo intervalo** definís: el servicio, su
subsistema, cada cuántos **km** y/o cada cuántos **meses** se repite, y opcionalmente el **repuesto vinculado**.

---

## 5. El asistente de IA

Está en el menú del cliente como **Asistente IA** y tiene dos modos:

### "Tengo una falla" (triaje)

1. Contale al asistente qué le pasa a tu vehículo, con tus palabras ("me chilla al frenar").
2. Si hace falta, te pregunta más detalles (por ejemplo *desde cuándo* te pasa). No te ofrece horarios hasta tener
   lo necesario, salvo que el caso sea crítico.
3. Cuando tiene la información, te muestra **horarios disponibles**. Elegí uno y se crea una **pre-reserva**.
4. El taller la confirma y te avisa.

Importante:

- Si lo que describís es un **riesgo de seguridad** (por ejemplo "no frena" o "huele a nafta"), el sistema te
  muestra un **aviso de no circular** aunque la IA no lo haya detectado. Ese aviso lo genera el propio sistema.
- El asistente **no da precios, no diagnostica de forma definitiva y no cambia tus turnos ni órdenes**. El
  diagnóstico final siempre lo hace el mecánico.
- Podés elegir tú el horario sin el asistente con **Pedir turno sin asistente**.

### "Consultar mi vehículo"

Es un modo de **solo lectura**: le preguntás por el historial de tu vehículo ("¿cuándo se cambió la correa de
distribución?", "¿qué servicios tengo pendientes?") y responde únicamente con lo registrado por el taller. Si tenés
varios vehículos, primero te pide elegir sobre cuál; si no tenés ninguno, te manda a **Mis vehículos**. Tiene un
límite de mensajes por conversación.

Todo lo que genera el asistente se reconoce por el color violeta y el chip **IA**.

---

## 6. Glosario

**Pre-reserva.** Turno pedido pero todavía no confirmado por el taller. Reserva el puesto un tiempo y vence sola.

**Estados del turno.** Pre-reservado → Confirmado → Ingresado → Completado; o Cancelado, Ausente, Expirado.

**Orden de trabajo (OT).** El trabajo sobre un vehículo, desde que ingresa hasta que se entrega. Estados visibles:
*Borrador → Presupuestado → En reparación ↔ Espera de repuestos → Finalizado → Entregado* (también *Cancelada* y
*Rechazado*).

**Semáforo de criticidad.** 🔴 Crítico (seguridad vial), 🟡 Preventivo (desgaste intermedio), 🟢 Recomendado
(mantenimiento o confort). **Estos tres colores se usan únicamente para la criticidad de los presupuestos**; los
estados y avisos del sistema nunca usan rojo, amarillo ni verde.

**Renglón.** Un trabajo dentro de un presupuesto, con su criticidad y sus ítems (repuestos y mano de obra).

**Presupuesto emitido.** Un presupuesto ya enviado al cliente; no se puede editar. Se corrige anulándolo y creando
uno nuevo.

**Historial clínico.** Cronología de servicios de un vehículo, identificado por su patente, con repuestos, km, fotos
y garantías. Se conserva aunque el vehículo cambie de dueño.

### Intervalos de servicio

Son las reglas de mantenimiento que carga el taller: **cada cuántos kilómetros y/o meses** se hace un servicio
("Bujías, cada 40.000 km", "Correa de distribución, cada 60.000 km o 48 meses", "Líquido de frenos, cada 24
meses"). Con el último servicio registrado de un vehículo y su kilometraje, el sistema calcula cuánto falta y arma
la tarjeta **Próximos servicios** del historial y del panel del cliente; también las respuestas del asistente de
consulta.

Cada intervalo puede vincularse a un **repuesto** del catálogo: así el servicio se reconoce de forma exacta. Sin
vínculo, el sistema relaciona por subsistema y texto (coincidencia aproximada). **Sin intervalos cargados no hay
sugerencias**, y el asistente nunca usa cifras de fabricante que el taller no haya confirmado.

---

## 7. Preguntas frecuentes

**No puedo pedir turno / el asistente me pide un vehículo.** Cargalo primero en **Mis vehículos**.

**Me equivoqué en la respuesta a un presupuesto.** La respuesta se envía una sola vez y no se puede corregir desde
la aplicación. Comunicate cuanto antes con el taller para ver cómo seguir.

**Mi turno dice "pre-reservado".** Está esperando que el taller lo confirme. Te llega un aviso cuando se confirma;
si no se confirma a tiempo, se libera solo y podés pedir otro.

**No veo "Próximos servicios".** El taller todavía no cargó intervalos para tu vehículo, o no hay un servicio
registrado para calcularlos.

**Olvidé mi contraseña.** Pedile al taller que te restablezca el acceso: te dan una contraseña temporal para entrar
y cambiarla.

**La primera vez tarda en cargar.** Si nadie usó el sistema por un rato, el servidor puede tardar hasta un minuto en
despertar. Esperá y reintentá.

**¿Quién ve mis datos?** Cada cliente ve únicamente sus propios vehículos, turnos, presupuestos, órdenes e historial.
La IA nunca recibe tus datos personales (nombre, documento, teléfono, email): solo el texto de la conversación y los
datos técnicos del vehículo.
