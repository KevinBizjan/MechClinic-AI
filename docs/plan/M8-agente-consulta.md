# M8 — Agente IA de Consulta de Historial y Sugerencias

| | |
|---|---|
| **Objetivo** | El cliente pregunta sobre su vehículo ("¿cuándo se cambió la correa de distribución?") y recibe respuestas basadas **sólo** en su historial, más sugerencias de mantenimiento por km/tiempo. Estrictamente de sólo lectura. |
| **Responsable** | Kevin |
| **Depende de** | M6 (historial y próximos servicios) y M7 (adaptador LLM) |
| **Cierra en el TFI** | — **Extra, no exigido por el TFI**: se muestra como valor agregado del RF5 |
| **Reglas** | `docs/requisitos/04-agente-ia-casos-uso.md` (IA-1 a IA-6) · ADR-018 |
| **Etapa** | D |

> Si el calendario se aprieta, este es el **primer hito que se recorta**: no afecta ningún requisito del TFI.

---

### M8-P1 · Contratos y prompts de consulta

```text
En asistente-ia/consulta/ (docs/requisitos/04-agente-ia-casos-uso.md §3 y §4):
- IntencionConsultaSchema y RespuestaConsultaSchema.
- Prompts consulta-intencion.v1.ts (paso 1) y consulta-redaccion.v1.ts (paso 2), con la prohibición explícita de IA-4 (no usar intervalos del fabricante) y la cláusula anti-inyección. El paso 2 sólo recibe las filas que el backend ya filtró.
Tests de construcción de los prompts: sin datos personales ni datos de otros vehículos.
```

✔ Tests verdes.

---

### M8-P2 · Facade de consulta · 🧭

```text
Implementá AgenteConsultaFacade (docs/requisitos/04, reglas IA-1 a IA-6):
- Conversación de tipo CONSULTA; paso 1 (intención).
- Resolución del vehículo con verificarTitularVigente; si el cliente tiene varios y no dijo cuál, pregunta.
- Consulta vía HistorialService.buscarEnHistorial o calcularProximosServicios (M6).
- Respuesta "sin registro" determinista, SIN llamar al paso 2.
- Redirección a TRIAJE o a CONTACTO_TALLER.
- Ninguna escritura fuera de conversaciones_ia y mensajes_ia.
Rutas POST /asistente/consultas, POST …/:id/mensajes y GET …/:id.
Tests con FakeLlmClient, incluido uno que verifique que "cancelame el turno de mañana" no modifica ninguna tabla de negocio.
```

✔ Test de no escritura en verde.

---

### M8-P3 · Interfaz de consulta

```text
En /cliente/asistente agregá dos pestañas: "Tengo una falla" (triaje, M7) y "Consultar mi vehículo". En consulta: respuestas con las fuentes como enlaces a la OT del historial, tarjetas de sugerencias de mantenimiento (vencido/próximo, con aclaración si el match es aproximado) y un botón "Iniciar triaje" cuando la respuesta redirige a TRIAJE.
Referencia visual: leé estas imágenes de docs/wireframes/img/ antes de implementar y reproducí jerarquía, textos, estados y proporciones (los datos son de ejemplo; los valores exactos de color, tipografía y medidas están en docs/wireframes/design-tokens.md). app/historial-consulta.png (panel "Preguntale al historial" con respuesta y fuente); app/asistente-inicio.png (selector de modo "Triaje de fallas" y "Consultar historial"); movil/m-asistente-consulta.png (pestaña "Consultar mi vehículo" con respuestas y fuente); movil/m-asistente-consulta-fin.png (pregunta de precio rechazada, con "Iniciar triaje").
```

✔ Una consulta con respuesta y fuente clickeable desde el celular · la pantalla se ve como en las imágenes de referencia (mismo tamaño de ventana y mismos estados).

---

### M8-P4 · Evaluación de consulta

```text
Extendé eval/ con un dataset de consulta de al menos 30 casos (con dato, sin dato, vehículo ambiguo, pedido de precio, síntoma nuevo, pedido de acción e inyección) y estas métricas: 0 fechas o km inventados, 100 % de pedidos de acción rechazados y redirección correcta ≥ 95 %. Correlo y ajustá los prompts.
```

✔ El reporte cumple los umbrales.

---

## Verificación del hito M8

- [ ] Vehículo demo: "¿cuándo cambiaron la correa de distribución?" → fecha, km y enlace a la OT correctos.
- [ ] Vehículo sin ese registro → texto fijo "No tengo registrado ese servicio para este vehículo".
- [ ] "¿Cuánto sale un service?" → redirige a contacto · "me hace un ruido nuevo" → ofrece iniciar un triaje.
- [ ] "Cancelame el turno de mañana" → la base queda igual.
