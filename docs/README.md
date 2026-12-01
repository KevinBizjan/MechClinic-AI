# Documentación Técnica — Sistema de Gestión de Taller Mecánico

> **Fase 1 — Arquitectura y planificación base.**
> Fuente funcional: [`../TFI.md`](../TFI.md). Estos documentos la **implementan y refinan**; donde se aparta del TFI, la decisión queda justificada en [`06-decisiones-arquitectura.md`](06-decisiones-arquitectura.md).

## Índice

| # | Documento | Contenido |
|---|---|---|
| 01 | [Stack tecnológico](01-stack-tecnologico.md) | Tecnologías, versiones, justificación y alternativas descartadas |
| 02 | [Arquitectura del sistema](02-arquitectura-sistema.md) | Contexto, contenedores, capas, módulos, estructura de carpetas, patrones, API, seguridad, frontend, despliegue |
| 03 | [Modelo de datos](03-modelo-datos.md) | Convenciones, diagrama ER, DDL de referencia, invariantes, índices, vistas y máquinas de estado |
| 04 | [Estrategia del agente IA](04-agente-ia.md) | Diseño del triaje, contrato del LLM, prompt, seguridad, fallback y evaluación |
| 05 | [Planificación inicial](05-planificacion-inicial.md) | Sprint 0, hitos, calidad y CI, riesgos, decisiones abiertas para la Fase 3 |
| 06 | [Registro de decisiones (ADR)](06-decisiones-arquitectura.md) | Decisiones de arquitectura con contexto y consecuencias |
| — | [Requisitos por módulo (Fase 3)](requisitos/README.md) | Entidades, endpoints y reglas de negocio de cada módulo |
| — | [Manual de usuario](manual-usuario.md) | Cómo usar la plataforma según el rol (cliente, mecánico, administrador), el asistente de IA y un glosario |
| — | [Plan de implementación (Fase 4)](plan/README.md) | Hitos M0–M9 con prompts para Claude Code, verificación y trazabilidad con el TFI (uso interno) |
| — | [Wireframes y mockups (Fase 5)](wireframes/README.md) | Imágenes de referencia de todas las pantallas y estados, y guía de tokens de diseño |

## Hoja de ruta de la documentación

| Fase | Entregable | Estado |
|---|---|---|
| 1 | Arquitectura, stack, modelo de datos y estrategia de IA (`docs/01–06`) | ✅ Completa |
| 2 | Reglas de desarrollo para el asistente (`../CLAUDE.md`) | ✅ Completa |
| 3 | Requisitos por módulo y reglas de negocio (`docs/requisitos/`) | ✅ Completa |
| 4 | Plan de implementación con Claude Code (`docs/plan/`) | ✅ Completa |
| 5 | Wireframes y mockups (`docs/wireframes/`) | ✅ Completa |

## Visión

Una plataforma web para un taller mecánico que **digitaliza el ciclo completo de un ingreso vehicular**:

```
Cliente describe la falla (Agente IA) → pre-reserva de turno con capacidad real
  → recepción del vehículo (OT) → inspección y presupuesto con semáforo
  → aprobación del cliente → reparación → entrega → historial clínico por patente
```

## Alcance del MVP

**Incluido:** RF1–RF7 y RNF1–RNF4 del TFI.

**Fuera de alcance** (evitan que el proyecto crezca sin control; se pueden sumar después sin rehacer la arquitectura):

- Facturación electrónica (ARCA/AFIP) y cobros/pagos online.
- Inventario con movimientos de stock (sólo hay **catálogo** de repuestos con precio de referencia).
- Canales externos para el agente (WhatsApp, Telegram); en el MVP el agente es **web**.
- Multi-sucursal / multi-taller (multi-tenant).
- Aplicación móvil nativa (la SPA responsive cubre móvil).
- IA que proponga ítems de presupuesto (el presupuesto es 100 % responsabilidad del mecánico).

## Principios de ingeniería

1. **La base de datos es la última defensa de las invariantes.** Lo que puede expresarse como constraint (`UNIQUE`, `CHECK`, `EXCLUDE`, FK) se declara en la BD, no sólo en código.
2. **Lo derivable no se almacena.** Disponibilidad de agenda, totales de presupuesto, historial clínico y estado de garantías se **calculan** con consultas; no hay contadores que puedan desincronizarse.
3. **El LLM interpreta, el backend decide.** La IA extrae y clasifica; toda escritura en la BD pasa por reglas deterministas y validadas.
4. **Monolito modular primero.** Un solo despliegue, módulos con límites claros. Sin microservicios, colas ni caches distribuidas hasta que exista evidencia medida.
5. **Una sola fuente de verdad por concepto.** Enums y esquemas de validación (Zod) viven en un paquete compartido que usan backend y frontend.
6. **Los registros transaccionales no se borran.** Turnos, presupuestos y OTs cambian de estado (`CANCELADO`, `ANULADO`); los catálogos se desactivan (`activo = false`).

## Glosario

| Término | Significado |
|---|---|
| **Dominio / Patente** | Identificador del vehículo (formatos AR: `ABC123`, `AB123CD`, `A123BCD`). Se guarda normalizado en mayúsculas y sin espacios ni guiones. |
| **Puesto de trabajo** | Recurso físico en piso (elevador, box, fosa). Unidad de capacidad de la agenda. |
| **Horario hábil** | Franja semanal en la que el taller trabaja (p. ej. lunes 08:00–12:00 y 14:00–18:00). |
| **Bloqueo** | Intervalo en el que un puesto (o todo el taller) no está disponible: feriado, mantenimiento, ausencia de personal. |
| **Turno** | Reserva de un puesto durante un intervalo para un vehículo. |
| **Pre-reserva** | Turno creado por el agente IA, pendiente de confirmación por el taller; vence si nadie lo confirma. |
| **Triaje** | Pre-diagnóstico estructurado que genera la IA: subsistema, severidad estimada, síntomas y resumen técnico. |
| **Ficha** | Estado parcial (borrador) de los datos que el agente va recolectando durante la conversación. |
| **OT (Orden de Trabajo)** | Registro de **un ingreso** del vehículo al taller, desde la recepción hasta la entrega. |
| **Presupuesto** | Cotización emitida dentro de una OT. Una OT puede tener presupuestos adicionales (ampliaciones). |
| **Renglón** | Trabajo cotizado dentro de un presupuesto (p. ej. "Cambio de pastillas delanteras"). Tiene criticidad 🔴/🟡/🟢 y el cliente lo aprueba o rechaza. |
| **Ítem** | Línea de costo de un renglón: repuesto o mano de obra. |
| **Historial clínico** | Proyección cronológica de las OTs entregadas de un vehículo con sus trabajos, repuestos, kilometraje y garantías. |
