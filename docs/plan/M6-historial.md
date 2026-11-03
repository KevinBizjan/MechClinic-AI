# M6 — Historial Clínico

| | |
|---|---|
| **Objetivo** | Cronología de servicios por patente con kilometraje, trabajos, repuestos y garantías; fotos y observaciones del mecánico; próximos servicios por km/tiempo; PDF del historial. |
| **Responsable** | Sebastian |
| **Depende de** | M5 (P1 y P4 pueden empezar antes: no dependen de las OTs) |
| **Cierra en el TFI** | **RF3** — Historial Clínico y Exportación PDF |
| **Reglas** | `docs/requisitos/03-historial-clinico.md` (H-1 a H-6) |
| **Etapa** | C (P1, P4) · D (resto) |

> **Estado del hito: implementado** (P1 a P7). Lo que se verificó con tests y lo que queda para probar a mano en un
> dispositivo real está al final, en "Verificación del hito M6".

---

### M6-P1 · Adaptador de almacenamiento

```text
Implementá StorageClient (interfaz en shared/storage) con un adaptador S3 (@aws-sdk/client-s3 + @aws-sdk/s3-request-presigner) que funcione con RustFS en dev y CI (ADR-021) y con Supabase Storage en prod (ADR-019; variables S3_* de docs/01 §4): subir(buffer, key, contentType), urlFirmada(key, ttl = 5 min) y eliminar(key). Más un adaptador en memoria para tests.
Test de integración contra el RustFS del docker compose; agregá RustFS como service del CI. Validá acá lo que ADR-021 deja pendiente: URLs prefirmadas y checksums por defecto del SDK.
```

✔ Subir un archivo al bucket `adjuntos` y verlo en la consola de RustFS (http://localhost:9001/rustfs/console/).

---

### M6-P2 · Adjuntos y notas de corrección

```text
Endpoints de docs/requisitos/03 §2 con las reglas H-2, H-3 y H-6:
- POST adjuntos: multer en memoria, sólo jpeg/png/webp, ≤ 5 MB, máximo 10 por ítem, sólo si la OT no está ENTREGADA. Se valida ANTES de subir al bucket.
- GET adjuntos: devuelve URLs prefirmadas, con autorización por propiedad.
- PATCH de las observaciones del ítem (OT abierta).
- POST notas-correccion (sólo ADMIN, sólo OT ENTREGADA) sobre la tabla ot_notas_correccion.
Tests por regla.
```

✔ Una foto de 6 MB → rechazo · un `.pdf` → rechazo · la 11.ª foto → rechazo.

---

### M6-P3 · Servicio de historial · 🧭

```text
Módulo historial (docs/requisitos/03 H-1 y H-4; docs/03 §4):
- GET /vehiculos/:id/historial: cronología de OTs ENTREGADAS con fecha, km, diagnóstico, trabajos por subsistema, repuestos, garantías (vigente/vencida contra hoy y el km actual), adjuntos y notas de corrección.
- Mapper por rol: para un CLIENTE se omite el responsable de las OTs anteriores a su titularidad (H-4).
- Método público buscarEnHistorial(vehiculoId, { subsistemaId?, texto?, repuestoId? }), que usará el asistente de consulta (M8).
Tests, incluido el caso de una transferencia.
```

✔ El vehículo demo del seed devuelve sus 3 servicios en orden cronológico.

---

### M6-P4 · Próximos servicios e intervalos

```text
Función pura calcularProximosServicios en modules/historial/domain/ (docs/requisitos/03 §3 y H-5): match exacto por repuesto_id o heurístico por subsistema + texto (exacto = false), proyección de km y fecha, y vencido por lo que ocurra primero. Endpoint GET /vehiculos/:id/proximos-servicios. CRUD ADMIN de intervalos_mantenimiento.
Tests unitarios: exacto, heurístico, nunca registrado, vencido por km, vencido por tiempo y sin intervalo configurado.
```

✔ Con el km actual por encima del intervalo, el servicio aparece como `vencido: true`.

---

### M6-P5 · PDF del historial

```text
Agregá HistorialClinicoPdf a la ReporteFactory de M5-P9: datos del vehículo, cronología de servicios con km, trabajos y garantías, y sección de próximos servicios. GET /vehiculos/:id/historial.pdf con la misma autorización y el mismo filtro H-4 que el endpoint JSON. Test.
```

✔ El PDF del vehículo demo lista los 3 servicios.

---

### M6-P6 · Historial (web)

```text
Pantalla de historial clínico en /taller/vehiculos/:id/historial y /cliente/vehiculos/:id/historial, siguiendo docs/wireframes/ si existen: línea de tiempo por OT con km y fecha, trabajos agrupados por subsistema, badges de garantía vigente/vencida, galería de fotos con lightbox, notas de corrección junto al original, tarjeta "Próximos servicios" (vencidos primero, con aclaración cuando el match es aproximado) y botón para descargar el PDF.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/historial.png (cabecera del vehículo, cronología de servicios expandible con garantía vigente y vencida, y próximos servicios); movil/m-historial.png y movil/m-historial-fin.png (historial en móvil). Estados de datos: estados/historial-{cargando,vacio,error}.png. La imagen agrupa por orden; además agrupá por subsistema como pide este prompt. El panel "Preguntale al historial" de la imagen se agrega en M8-P3.
```

✔ Navegable y legible a 390 px · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M6-P7 · Carga de fotos e intervalos (web)

```text
- Detalle de OT (taller): por cada ítem, subir fotos (input con accept="image/*" y capture para usar la cámara de la tablet, vista previa, tipo antes/después/pieza, barra de progreso y errores claros de tamaño/tipo) y editar observaciones mientras la OT está abierta.
- /admin/catalogo/intervalos: CRUD de intervalos de mantenimiento con selector de subsistema y de repuesto.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). dialogos/fotos-tablet.png (tablet 1024 × 768: observaciones, fotos, cámara o galería, tipo de foto y progreso de subida); dialogos/fotos-tablet-errores.png (error de tamaño con reintento); app/intervalos.png (catálogo de intervalos en /admin/catalogo/intervalos); app/intervalos-dialogo.png (alta y edición: sólo km, sólo meses o ambos); app/intervalos-dialogo-error.png (errores: nombre obligatorio y "Completá al menos uno: km o meses"). Estados de datos: estados/intervalos-{cargando,vacio,error}.png.
```

✔ Sacar una foto con la cámara de un celular o tablet y verla en el historial después de entregar la OT · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

## Verificación del hito M6

- [x] El vehículo demo muestra sus servicios en orden cronológico, con km y garantías.
      _`test/historial/historial-demo.test.ts` carga el seed demo real: 3 servicios (74.800, 61.500 y 48.200 km), la
      garantía del embrague vigente y la del kit de distribución vencida. La cronología sale de la más reciente a la
      más antigua, como en `app/historial.png`._
- [x] Después de ENTREGAR, editar observaciones → 409; una nota de corrección del ADMIN aparece junto a la original.
      _`test/ordenes-trabajo/ot-items.test.ts` ("después de ENTREGAR responde 409", notas de corrección) y
      `test/historial/historial.test.ts` (la nota sale junto al ítem, que no cambia)._
- [x] Transferir el vehículo a otro cliente: el nuevo titular ve el historial técnico completo, **sin** el nombre del
      dueño anterior.
      _`historial.test.ts` ("el nuevo titular ve el historial técnico completo sin el nombre del dueño anterior",
      también para el PDF, y "después de transferir con el endpoint real" con `POST /vehiculos/:id/transferir`) e
      `historial-demo.test.ts` (Lucía y Diego Benítez, la transferencia del seed)._
- [x] La URL de una foto deja de funcionar a los 5 minutos.
      _La URL firmada lleva `X-Amz-Expires=300` y `test/storage/s3-storage.test.ts` comprueba contra el RustFS real
      que una URL firmada con 1 s de vida responde 403 pasado ese tiempo. No se esperaron los 5 minutos completos._
- [x] El PDF del historial se descarga desde la vista del cliente.
      _`GET /vehiculos/:id/historial.pdf` con la sesión de un CLIENTE (`historial.test.ts`), y el botón "Exportar PDF" de
      la pantalla (`features/historial/__tests__/historial.test.tsx`)._
- [ ] Probado a mano en un dispositivo real: sacar una foto con la cámara de un celular o una tablet, verla en el
      historial después de entregar la OT, y comparar cada pantalla con las imágenes de referencia (mismo tamaño de
      ventana y mismos estados). _Los tests cubren el comportamiento (`capture="environment"`, vista previa,
      progreso, errores, 390 px) pero nadie abrió todavía la app en un navegador para esta comparación: queda para
      la demo interna._

### Lo que agregó esta pasada (P1 a P7)

- **P1** — `StorageClient` en `apps/api/src/shared/storage/` con el adaptador S3 (`@aws-sdk/client-s3` y
  `s3-request-presigner`) y uno en memoria para los tests. El contenedor usa S3 si están las cinco variables `S3_*`
  y la memoria sólo si no hay ninguna (con una advertencia en el log); `env.ts` ya las exigía en production.
  Validado contra el RustFS del compose (`test/storage/s3-storage.test.ts`): URLs firmadas, vencimiento, una firma
  no sirve para otra clave, eliminar es idempotente y un archivo de 5 MB. En el CI, RustFS se levanta con el mismo
  `docker-compose.yml` (`docker compose up -d --wait rustfs` y `rustfs-init`).
- **P2** — `OtItemsService` (módulo `ordenes-trabajo`, porque `ot_item_adjuntos` y `ot_notas_correccion` cuelgan de
  `ot_items`): `POST/GET …/items/:itemId/adjuntos`, `PATCH …/items/:itemId` y `POST …/notas-correccion`, más
  `GET /ordenes-trabajo/:id/items`. Multer en memoria con `fileFilter` y tope de 5 MB; además de lo que declara el
  cliente se mira el tipo real por los primeros bytes (un PDF renombrado a `.jpg` se rechaza). Las reglas H-2, H-3 y
  H-6 corren antes de la llamada al bucket, bajo `SELECT … FOR UPDATE` de la OT: 12 subidas simultáneas dejan
  exactamente 10. Códigos: 413 `ARCHIVO_DEMASIADO_GRANDE`, 415 `TIPO_ARCHIVO_NO_PERMITIDO`, 422 `LIMITE_ADJUNTOS`,
  409 `OT_ENTREGADA` / `OT_CANCELADA` / `OT_NO_ENTREGADA`.
- **P3** — Módulo `historial` (`HistorialService`): `GET /vehiculos/:id/historial` y `buscarEnHistorial(vehiculoId,
  { subsistemaId?, texto?, repuestoId? })` para M8. La regla H-4 vive en el servicio, no en el controlador, así el
  JSON y el PDF muestran lo mismo.
- **P4** — `calcularProximosServicios` (función pura en `historial/domain/`, con `garantias.ts` y `texto.ts`),
  `GET /vehiculos/:id/proximos-servicios` y el CRUD ADMIN `/intervalos-mantenimiento` (módulo `catalogo`).
- **P5** — `HistorialClinicoPdf` en la `ReporteFactory` y `GET /vehiculos/:id/historial.pdf`.
- **P6** — `/taller/vehiculos/:id/historial`, `/taller/historial` (buscar por patente), `/cliente/historial` y
  `/cliente/vehiculos/:id/historial`; la ficha del vehículo suma el botón "Historial clínico".
- **P7** — Pantalla de fotos y observaciones por ítem (`FotosDelItem`), que se abre desde la pestaña Consumos del
  detalle de la OT (que ahora lista los ítems), y `/admin/catalogo/intervalos`.

### Decisiones y simplificaciones de esta pasada

- **Los adjuntos y las notas viven en `ordenes-trabajo`, no en `historial`.** `historial` es de sólo lectura (docs/02
  §5) y lee por la API pública de `ordenes-trabajo`, `clientes-vehiculos` y `catalogo`. La cronología se arma con
  las OTs `ENTREGADO` (H-1), no con la vista `v_historial_clinico`: la vista no trae el id del ítem ni el
  subsistema, que hacen falta para colgar las fotos y las notas. La garantía se calcula con la misma cuenta que la
  vista (`entregado_en + meses`, `km_ingreso + garantia_km`, lo que ocurra primero).
- **"Observaciones del ítem" es `ot_items.descripcion`** (docs/requisitos/03 §1): no hay otra columna.
- **H-4 se resuelve por igualdad con el snapshot de `ordenes_trabajo.cliente_id`**: un CLIENTE ve el responsable sólo
  de las OTs que son suyas. Es más estricto que comparar fechas de titularidad y no filtra nada si una OT quedó
  abierta durante una transferencia. En la pantalla del cliente, además, el texto es "realizado por el taller"
  (`movil/m-historial.png`).
- **Las fotos de una OT entregada las ve el titular vigente del vehículo**, aunque la OT sea de un dueño anterior
  (H-4). El dueño anterior conserva el acceso a las suyas, como ya pasaba con `GET /ordenes-trabajo/:id`.
- **`GET /ordenes-trabajo/:id/items` es nuevo** (docs/02 §10.2 lo listaba, pero M5-P3 no llegó a implementarlo: los
  `ot_items` sólo se crean al aprobar un presupuesto). Sigue **sin existir** un endpoint para cargar un consumo
  directo ni para fijar su garantía (decisión #7 de `README.md` §5): hoy las garantías sólo llegan por el seed.
  Es un hueco de M5-P3, no de este hito, y conviene cerrarlo antes de la demo para que la tarjeta de garantías del
  historial no dependa de datos sembrados.
- **El tipo de una foto se elige antes de subirla y no se puede cambiar después** (no hay `PATCH` de adjuntos).
  La pantalla ofrece "Subir" por foto en vez de subir al elegirla, para no guardar una foto con el tipo equivocado.
- **Checksums del SDK de S3**: `requestChecksumCalculation` y `responseChecksumValidation` en `WHEN_REQUIRED`. Desde
  el SDK 3.729 manda un CRC32 por defecto que no todos los S3 compatibles aceptan. Contra RustFS 1.0.0 funcionan
  tanto el valor por defecto como `WHEN_REQUIRED` (se probó); se dejó `WHEN_REQUIRED` para no depender de eso en
  Supabase Storage, **contra el que todavía no se probó** (variables `S3_*` de producción).
- **CSP de Caddy**: las fotos se ven con una URL firmada del bucket (otro origen), así que `img-src` suma
  `ORIGEN_ALMACENAMIENTO` (variable nueva en `infra/.env.example` y en el compose de producción). Sin ella, las fotos
  se bloquean en producción.
- **De `app/historial.png` no se implementó**: el panel "Preguntale al historial" (M8-P3), la fila "En presupuesto
  abierto" de la tarjeta de próximos servicios (ningún requisito la define) y los controles "Ver datos de ejemplo".
  Los trabajos se agrupan por subsistema dentro de cada orden, como pide M6-P6.
- **Ayudas de tiempo**: `sumarMeses` y `diferenciaEnDias` se sumaron a `shared/time`; las fechas del PDF se leen
  en la zona del taller, no en la del servidor.
