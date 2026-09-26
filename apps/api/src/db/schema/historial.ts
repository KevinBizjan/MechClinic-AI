import { sql } from 'drizzle-orm';
import { boolean, check, index, integer, pgTable, smallint, text } from 'drizzle-orm/pg-core';
import { repuestos, subsistemas } from './catalogo';
import { creadoEn, fkBigint, idBigint, idSmall, RESTRICT } from './columnas';
import { otItems } from './ot-items';
import { usuarios } from './usuarios';

// Fotos de un ítem de OT. Solo la referencia: el archivo vive en almacenamiento de objetos (ADR-019).
export const otItemAdjuntos = pgTable(
  'ot_item_adjuntos',
  {
    id: idBigint(),
    otItemId: fkBigint()
      .notNull()
      .references(() => otItems.id, RESTRICT),
    tipo: text().notNull(),
    storageKey: text().notNull(),
    contentType: text().notNull(),
    tamanioBytes: integer().notNull(),
    descripcion: text(),
    subidoPor: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    creadoEn: creadoEn(),
  },
  (t) => [
    check(
      'ot_item_adjuntos_tipo_check',
      sql`${t.tipo} IN ('FOTO_ANTES', 'FOTO_DESPUES', 'FOTO_PIEZA', 'OTRO')`,
    ),
    check(
      'ot_item_adjuntos_content_type_check',
      sql`${t.contentType} IN ('image/jpeg', 'image/png', 'image/webp')`,
    ),
    // Máximo 5 MB.
    check(
      'ot_item_adjuntos_tamanio_bytes_check',
      sql`${t.tamanioBytes} > 0 AND ${t.tamanioBytes} <= 5242880`,
    ),
    index('ix_ot_item_adjuntos_item').on(t.otItemId),
    index('ix_ot_item_adjuntos_subido_por').on(t.subidoPor),
  ],
);

// Correcciones posteriores a la entrega: se agregan, nunca se sobrescribe el registro original (requisitos/03 H-3).
export const otNotasCorreccion = pgTable(
  'ot_notas_correccion',
  {
    id: idBigint(),
    otItemId: fkBigint()
      .notNull()
      .references(() => otItems.id, RESTRICT),
    texto: text().notNull(),
    creadoPor: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    creadoEn: creadoEn(),
  },
  (t) => [
    check('ot_notas_correccion_texto_check', sql`char_length(${t.texto}) BETWEEN 1 AND 2000`),
    index('ix_ot_notas_correccion_item').on(t.otItemId),
    index('ix_ot_notas_correccion_creado_por').on(t.creadoPor),
  ],
);

// Servicios recurrentes por km o tiempo; alimenta los próximos servicios y el modo sugerencia del agente.
export const intervalosMantenimiento = pgTable(
  'intervalos_mantenimiento',
  {
    id: idSmall(),
    subsistemaId: smallint()
      .notNull()
      .references(() => subsistemas.id, RESTRICT),
    // Vínculo exacto si corresponde a una pieza del catálogo.
    repuestoId: fkBigint().references(() => repuestos.id, RESTRICT),
    nombre: text().notNull(),
    intervaloKm: integer(),
    intervaloMeses: smallint(),
    activo: boolean().notNull().default(true),
  },
  (t) => [
    check('intervalos_mantenimiento_intervalo_km_check', sql`${t.intervaloKm} > 0`),
    check('intervalos_mantenimiento_intervalo_meses_check', sql`${t.intervaloMeses} > 0`),
    check('ck_intervalo_al_menos_uno', sql`${t.intervaloKm} IS NOT NULL OR ${t.intervaloMeses} IS NOT NULL`),
    index('ix_intervalos_subsistema').on(t.subsistemaId),
    index('ix_intervalos_repuesto').on(t.repuestoId),
  ],
);
