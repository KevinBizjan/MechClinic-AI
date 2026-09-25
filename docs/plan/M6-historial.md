# M6 — Historial Clínico

| | |
|---|---|
| **Objetivo** | Cronología de servicios por patente con kilometraje, trabajos, repuestos y garantías; fotos y observaciones del mecánico; próximos servicios por km/tiempo; PDF del historial. |
| **Responsable** | Sebastian |
| **Depende de** | M5 (P1 y P4 pueden empezar antes: no dependen de las OTs) |
| **Cierra en el TFI** | **RF3** — Historial Clínico y Exportación PDF |
| **Reglas** | `docs/requisitos/03-historial-clinico.md` (H-1 a H-6) |
| **Etapa** | C (P1, P4) · D (resto) |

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

- [ ] El vehículo demo muestra sus servicios en orden cronológico, con km y garantías.
- [ ] Después de ENTREGAR, editar observaciones → 409; una nota de corrección del ADMIN aparece junto a la original.
- [ ] Transferir el vehículo a otro cliente: el nuevo titular ve el historial técnico completo, **sin** el nombre del dueño anterior.
- [ ] La URL de una foto deja de funcionar a los 5 minutos.
- [ ] El PDF del historial se descarga desde la vista del cliente.
