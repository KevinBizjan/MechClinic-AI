# Fase 4 — Plan de Implementación con Claude Code

> **Documento interno del equipo** (Sebastian, Valentino, Kevin). No se presenta. Lo que se le muestra al cliente es `TFI.md`; la conexión entre este plan y cada requisito del TFI está en [`trazabilidad-tfi.md`](trazabilidad-tfi.md).

## 1. Hitos

| Hito | Archivo | Objetivo | Responsable | Cierra en el TFI |
|---|---|---|---|---|
| M0 | [M0-fundacion.md](M0-fundacion.md) | Monorepo, tooling, Docker de desarrollo, CI | Kevin | — (habilita todo) |
| M1 | [M1-base-de-datos.md](M1-base-de-datos.md) | Schema completo, migraciones, seeds, tests de invariantes | Kevin | Base de datos (PostgreSQL) |
| M2 | [M2-api-auth-web.md](M2-api-auth-web.md) | Esqueleto de API y web, autenticación, roles, deploy | Sebastian (Kevin: pasos manuales de P8) | **RF7** |
| M3 | [M3-clientes-vehiculos.md](M3-clientes-vehiculos.md) | Clientes, vehículos, titularidades | Valentino (al cerrar M2) | **RF1** |
| M4 | [M4-agenda.md](M4-agenda.md) | Capacidad, disponibilidad, turnos, notificaciones | Sebastian | **RF4** · Observer |
| M5 | [M5-ordenes-presupuestos.md](M5-ordenes-presupuestos.md) | OT, presupuesto con semáforo, aprobación, PDF | Valentino (+ Sebastian en PDF) | **RF2 · RF6** · Factory |
| M6 | [M6-historial.md](M6-historial.md) | Historial clínico, fotos, próximos servicios, PDF | Sebastian | **RF3** |
| M7 | [M7-agente-triaje.md](M7-agente-triaje.md) | Agente IA de triaje y pre-reserva | Kevin | **RF5** · Facade |
| M8 | [M8-agente-consulta.md](M8-agente-consulta.md) | Agente IA de consulta de historial (extra) | Kevin | — (valor agregado) |
| M9 | [M9-release.md](M9-release.md) | E2E, rendimiento, seguridad, backups, release | Valentino y Kevin | **RNF1–RNF4** |

## 2. Etapas y trabajo en paralelo

Las semanas son **indicativas** (≈ 15–20 h por persona y por semana). Ajustarlas tras cerrar M2 con la velocidad real.

> **Reparto vigente (2026-11-03):** M3 (Valentino), M4 (Sebastian), M5 (Valentino, P1 a P9), M6 (Sebastian,
> P1 a P7) y M7 (Kevin, P1 a P8) completos y en `main`. M8 (Kevin, P1 a P4) también completo: Facade de
> consulta de sólo lectura (ADR-018) con el mismo adaptador `LlmClient` que el triaje (movido a
> `asistente-ia/llm/` para compartirlo entre los dos modos), clasificación de intención + redacción acotada a
> las filas que ya autorizó el backend (nunca inventa una fecha o un km), dos pestañas en `/cliente/asistente`
> ("Tengo una falla" / "Consultar mi vehículo") y la evaluación del prompt (`eval:consulta`) contra el modelo
> real. A los seis (M3, M4, M5, M6, M7, M8) les falta la demo interna y demostrarlos en producción; a M6,
> además, probar las fotos en un dispositivo real y el almacenamiento contra Supabase Storage. M9 (release,
> Sebastian no participa): P1 (E2E), P2 (rendimiento) y P5 (datos y guion de la demo), de Valentino, y P3
> (seguridad) y P4 (operación y backups), de Kevin, completos — ver la evidencia de cada uno en
> [`M9-release.md`](M9-release.md). Sólo queda **M9-P6** (release 1.0.0): el `CHANGELOG.md` ya está, pero el
> tag, el deploy real y el smoke test en la URL pública necesitan los tres pasos manuales que siguen sin
> contratar (proyecto de Supabase, VPS y dominio — `docs/plan/README.md §6`).

| Etapa | Semanas | Kevin | Sebastian | Valentino |
|---|---|---|---|---|
| **A · Fundación** | 1–3 | M0 → M1 → pasos manuales de M2-P8 (Supabase, VPS, dominio) | M2 completo (P1…P8: API, auth, web, sesión, usuarios, deploy) | — (arrancó M3 al cerrar M2) |
| **B · Dominio base** | 4–5 | M7-P1…P4 (spike, adaptador LLM, dominio, prompt: no dependen de otros módulos) | M4-P1…P5 (agenda backend + eventos) | M3 completo |
| **C · Operación** | 6–8 | M7-P5…P8 | M4-P6…P8 (UI agenda) → M5-P9 (PDF) → M6-P1, P4 | M5-P1…P8 |
| **D · Historial y consulta** | 9–10 | M8 | M6 (resto) | Cierre de M5 → M9-P1 (E2E) |
| **E · Release** | 11–12 | M9-P3, P4, P6 | — (no participa de M9) | M9-P1, P2, P5 |

```mermaid
flowchart LR
  M0 --> M1 --> M2
  M2 --> M3 & M4
  M3 --> M4
  M3 & M4 --> M5
  M5 --> M6
  M3 & M4 --> M7
  M6 --> M8
  M7 --> M8
  M5 & M6 & M7 --> M9
```

**Fase 5 (wireframes y mockups)** puede hacerse durante la Etapa A, que casi no tiene UI (sólo login y layouts). Los prompts de UI de M3 en adelante dicen *"seguí docs/wireframes/ si existen"*: conviene que los wireframes de un hito estén listos **antes** de sus prompts de UI. La Fase 5 está completa: hay imágenes de referencia de escritorio, tablet, móvil, acceso y administración (ver [`../wireframes/README.md`](../wireframes/README.md) y [`../wireframes/design-tokens.md`](../wireframes/design-tokens.md)); cada prompt de UI cita las suyas y su verificación pide compararlas con la pantalla implementada.

## 3. Cómo usar los prompts con Claude Code

1. **Un prompt = una unidad verificable = un commit.** No combines prompts ni le pidas "hacé todo el módulo".
2. **Sesión limpia por prompt:** `/clear` (o una sesión nueva) antes de cada prompt. `CLAUDE.md` se carga solo; los prompts citan secciones de `docs/`, así Claude lee sólo lo necesario.
3. **🧭 = usar plan mode** (`Shift+Tab` hasta "plan mode"): revisá el plan que propone y aprobalo o corregilo antes de que escriba código. Se usa en los prompts grandes o con decisiones de diseño.
4. **Antes de pasar al siguiente prompt**, hacé la verificación **✔** del prompt. `CLAUDE.md §2` ya obliga a Claude a correr `lint`, `typecheck` y `test`, así que no hace falta pedirlo.
5. **Commit:** revisá `git diff` y pedile *"commiteá con Conventional Commits"* o commiteá a mano.
6. **Si la sesión se alarga** o Claude pierde el hilo, cortá, commiteá lo que funciona y retomá en una sesión nueva: *"Continuá M4-P4: ya está X, falta Y"*.
7. **Antes de abrir el PR:** `/code-review` sobre la rama. Otro miembro del equipo revisa y aprueba.
8. **Si Claude propone desviarse de `docs/`** (otra tabla, otro patrón, otra librería), no lo aceptes en silencio: o se corrige, o se registra como ADR nuevo en `docs/06`.
9. **Nunca pegues secretos** (claves de Gemini, contraseñas de Supabase) en un prompt. Van en `.env`.

## 4. Reglas de trabajo en equipo

### Ramas y PRs
- Rama por grupo de prompts: `feat/m4-disponibilidad`, `feat/m5-presupuestos`. PR contra `main` con CI verde y 1 aprobación.
- `main` sin push directo. **No está protegida en GitHub** (el plan gratuito no ofrece protección de ramas en repos privados), así que es una regla de convención: nadie mergea un PR con el CI en rojo ni sin la aprobación de otro integrante.

### Protocolo de migraciones (crítico con 3 personas en paralelo)
- **M1 crea el schema completo** del `docs/03`, así que los hitos siguientes casi no necesitan migraciones nuevas. Es a propósito: los journals de Drizzle de ramas paralelas generan conflictos.
- Si alguien necesita una migración: **avisa al equipo**, hace `git pull --rebase` de `main`, genera, y la mergea lo antes posible. Nadie genera otra hasta que esa entra en `main`.
- Si dos ramas generaron migraciones igual, el segundo en mergear **borra la suya** (todavía no llegó a `main`, `CLAUDE.md §4` lo permite), rebasea y regenera.
- Mismo cuidado con `packages/shared/src/enums.ts`.

### Definición de "hito cerrado"
- [ ] Todos los prompts del hito verificados y mergeados.
- [ ] **Verificación del hito** (al final de cada archivo) hecha sobre un **clon limpio**: `docker compose down -v && docker compose up -d && pnpm --filter api db:reset && pnpm --filter api db:seed && pnpm test`.
- [ ] Demo interna de 10 minutos al resto del equipo.
- [ ] Estado actualizado en [`trazabilidad-tfi.md`](trazabilidad-tfi.md).

## 5. Decisiones de negocio pendientes (gates)

Estas preguntas siguen abiertas: las de `docs/05 §6` y las que surgieron después, numeradas desde la 11. Cada una tiene un **valor por defecto** que los prompts ya asumen. Si el taller decide otra cosa, avisar **antes** de empezar el hito indicado.

| # | Decisión | Antes de | Valor por defecto asumido |
|---|---|---|---|
| 3 | Vincular una cuenta web con un cliente de mostrador | M2-P2 | El registro web con un documento ya existente se rechaza con un mensaje genérico. El ADMIN habilita el acceso desde la ficha del cliente (contraseña temporal que se entrega en mostrador; el cliente la cambia en "Mi cuenta"). |
| 11 | Contraseña inicial y restablecimiento de un empleado (surgió en la Fase 5) | M2-P6 | El sistema genera una contraseña temporal aleatoria que se devuelve UNA sola vez al ADMIN y se entrega en persona. Sin cambio obligatorio en el primer ingreso: el empleado la cambia cuando quiera desde su menú de usuario. Si se pierde, el ADMIN la restablece (otra temporal, y se cierran las sesiones del usuario). |
| 1 | ¿El turno ocupa el puesto sólo durante el bloque estimado o durante toda la estadía? | M4 | Sólo el bloque estimado. |
| 2 | Confirmación de pre-reservas | M4 | En el MVP, toda pre-reserva (agente o web) la confirma un ADMIN. |
| 6 | Cancelación por el cliente y ausencias | M4 | El cliente cancela hasta `anticipacion_minima_min` antes del inicio. Sin penalización: sólo se registra `AUSENTE`. |
| 7 | Garantías por defecto | M5 | El mecánico carga meses/km opcionales por ítem al registrar el consumo real; sin valores automáticos. |
| 8 | Aprobación telefónica | M5 | El ADMIN registra la respuesta en nombre del cliente con nota obligatoria; queda `respondido_por`. |

## 6. Pasos manuales (fuera de Claude Code)

| Cuándo | Quién | Paso |
|---|---|---|
| Antes de M0-P5 | Kevin | Crear el repo privado en GitHub e invitar a Sebastian y Valentino. La protección de `main` no está disponible en repos privados del plan gratuito (ver §4). |
| Antes de M2-P8 | Kevin | Crear el proyecto en Supabase (verificar `citext` y `btree_gist`), contratar VPS y dominio, crear el bucket en Supabase Storage. |
| Antes de M7-P1 | Kevin | Obtener la clave de la API de Gemini (una de desarrollo y otra de producción). |
| Durante M7-P8 | Equipo | Validar con el mecánico del taller las etiquetas del dataset de evaluación. |
| Antes de la defensa | Kevin | Evitar la pausa de Supabase (plan pago o actividad programada) y probar la restauración de un backup. |
