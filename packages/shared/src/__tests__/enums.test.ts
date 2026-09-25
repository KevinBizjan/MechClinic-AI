import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  AUTORES_MENSAJE,
  autorMensajeSchema,
  CRITICIDADES,
  criticidadSchema,
  DECISIONES_RENGLON,
  decisionRenglonSchema,
  ESTADOS_CONVERSACION,
  ESTADOS_OT,
  ESTADOS_PRESUPUESTO,
  ESTADOS_TURNO,
  ESTADOS_VISIBLES_OT,
  estadoConversacionSchema,
  estadoOTSchema,
  estadoPresupuestoSchema,
  estadoTurnoSchema,
  estadoVisibleOTSchema,
  ORIGENES_TURNO,
  origenTurnoSchema,
  ROLES_USUARIO,
  rolUsuarioSchema,
  SEVERIDADES,
  severidadSchema,
  TIPOS_CONVERSACION,
  TIPOS_DOCUMENTO,
  TIPOS_ITEM,
  TIPOS_PUESTO,
  tipoConversacionSchema,
  tipoDocumentoSchema,
  tipoItemSchema,
  tipoPuestoSchema,
} from '../enums';

// Nombre del enum en PostgreSQL (docs/03 §3) -> array que lo replica en shared.
const ENUMS_POR_NOMBRE_PG = {
  rol_usuario: ROLES_USUARIO,
  tipo_documento: TIPOS_DOCUMENTO,
  tipo_puesto: TIPOS_PUESTO,
  estado_turno: ESTADOS_TURNO,
  origen_turno: ORIGENES_TURNO,
  estado_conversacion: ESTADOS_CONVERSACION,
  autor_mensaje: AUTORES_MENSAJE,
  severidad_triaje: SEVERIDADES,
  estado_ot: ESTADOS_OT,
  tipo_conversacion: TIPOS_CONVERSACION,
  estado_presupuesto: ESTADOS_PRESUPUESTO,
  criticidad: CRITICIDADES,
  decision_renglon: DECISIONES_RENGLON,
  tipo_item: TIPOS_ITEM,
} as const satisfies Record<string, readonly string[]>;

const SCHEMAS = [
  [ROLES_USUARIO, rolUsuarioSchema],
  [TIPOS_DOCUMENTO, tipoDocumentoSchema],
  [TIPOS_PUESTO, tipoPuestoSchema],
  [ESTADOS_TURNO, estadoTurnoSchema],
  [ORIGENES_TURNO, origenTurnoSchema],
  [ESTADOS_CONVERSACION, estadoConversacionSchema],
  [AUTORES_MENSAJE, autorMensajeSchema],
  [SEVERIDADES, severidadSchema],
  [ESTADOS_OT, estadoOTSchema],
  [TIPOS_CONVERSACION, tipoConversacionSchema],
  [ESTADOS_PRESUPUESTO, estadoPresupuestoSchema],
  [CRITICIDADES, criticidadSchema],
  [DECISIONES_RENGLON, decisionRenglonSchema],
  [TIPOS_ITEM, tipoItemSchema],
  [ESTADOS_VISIBLES_OT, estadoVisibleOTSchema],
] as const;

const RUTA_DDL = fileURLToPath(new URL('../../../../docs/03-modelo-datos.md', import.meta.url));

// Extrae de docs/03 cada `CREATE TYPE <nombre> AS ENUM ('A', 'B', ...)`, con sus valores en orden.
function leerEnumsDelDdl(): Map<string, string[]> {
  const ddl = readFileSync(RUTA_DDL, 'utf8');
  const enums = new Map<string, string[]>();
  for (const [, nombre, lista] of ddl.matchAll(/CREATE TYPE (\w+)\s+AS ENUM \(([\s\S]*?)\);/g)) {
    if (nombre === undefined || lista === undefined) continue;
    enums.set(
      nombre,
      Array.from(lista.matchAll(/'([A-Z0-9_]+)'/g), (valor) => valor[1] ?? ''),
    );
  }
  return enums;
}

describe('enums de @taller/shared contra el DDL de docs/03', () => {
  const ddl = leerEnumsDelDdl();

  it('encuentra los enums en el documento (protege al test de quedar vacío)', () => {
    expect(ddl.size).toBeGreaterThan(0);
  });

  it.each(Object.entries(ENUMS_POR_NOMBRE_PG))(
    '%s: mismos valores y mismo orden que el DDL',
    (nombre, valores) => {
      expect(ddl.get(nombre)).toEqual([...valores]);
    },
  );

  it('todo enum del DDL tiene su array en shared', () => {
    const sinArray = [...ddl.keys()].filter((nombre) => !(nombre in ENUMS_POR_NOMBRE_PG));
    expect(sinArray).toEqual([]);
  });
});

describe('ESTADOS_VISIBLES_OT (docs/requisitos/02 §2)', () => {
  it('tiene exactamente los valores que devuelve estadoVisibleOT', () => {
    expect(ESTADOS_VISIBLES_OT).toEqual([
      'BORRADOR',
      'PRESUPUESTADO',
      'EN_REPARACION',
      'ESPERA_REPUESTOS',
      'FINALIZADO',
      'ENTREGADO',
      'CANCELADA',
      'RECHAZADO',
    ]);
  });

  it('incluye todo estado real de la OT salvo PENDIENTE, que se proyecta como BORRADOR o PRESUPUESTADO', () => {
    for (const estado of ESTADOS_OT) {
      if (estado === 'PENDIENTE') continue;
      expect(ESTADOS_VISIBLES_OT).toContain(estado);
    }
  });
});

describe.each(SCHEMAS)('schema z.enum de %j', (valores, schema) => {
  it('acepta cada valor del enum', () => {
    for (const valor of valores) {
      expect(schema.safeParse(valor).success).toBe(true);
    }
  });

  it('rechaza un valor ajeno, en minúsculas o que no sea texto', () => {
    expect(schema.safeParse('NO_EXISTE').success).toBe(false);
    expect(schema.safeParse(String(valores[0]).toLowerCase()).success).toBe(false);
    expect(schema.safeParse(42).success).toBe(false);
  });
});

describe('sin valores repetidos', () => {
  it.each(SCHEMAS)('%j', (valores) => {
    expect(new Set(valores).size).toBe(valores.length);
  });
});
