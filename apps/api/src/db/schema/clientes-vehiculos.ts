import { sql } from 'drizzle-orm';
import { check, date, index, pgTable, smallint, text, unique } from 'drizzle-orm/pg-core';
import { actualizadoEn, creadoEn, fkBigint, idBigint, RESTRICT } from './columnas';
import { citext } from './custom-types';
import { tipoDocumento } from './enums';
import { usuarios } from './usuarios';

export const clientes = pgTable(
  'clientes',
  {
    id: idBigint(),
    // NULL: cliente sin cuenta web (alta en mostrador).
    usuarioId: fkBigint().references(() => usuarios.id, RESTRICT),
    // Razón social si es persona jurídica.
    nombre: text().notNull(),
    apellido: text(),
    tipoDocumento: tipoDocumento().notNull(),
    nroDocumento: text().notNull(),
    telefono: text().notNull(),
    email: citext(),
    // M9-P2 (RNF2): columna real para el índice GIN de búsqueda por texto (pg_trgm, migración a mano) — así
    // `ClientesRepository.buscar` no depende de que su expresión Drizzle coincida al dedillo con la del índice.
    nombreCompleto: text().generatedAlwaysAs(sql`nombre || ' ' || coalesce(apellido, '')`),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    unique('clientes_usuario_id_key').on(t.usuarioId),
    unique('uq_clientes_documento').on(t.tipoDocumento, t.nroDocumento),
    check('clientes_nro_documento_check', sql`${t.nroDocumento} ~ '^[0-9A-Z]{6,13}$'`),
  ],
);

export const vehiculos = pgTable(
  'vehiculos',
  {
    id: idBigint(),
    patente: text().notNull(),
    // Número de chasis.
    vin: text(),
    nroMotor: text(),
    marca: text().notNull(),
    modelo: text().notNull(),
    anio: smallint().notNull(),
    creadoEn: creadoEn(),
    actualizadoEn: actualizadoEn(),
  },
  (t) => [
    unique('vehiculos_patente_key').on(t.patente),
    unique('vehiculos_vin_key').on(t.vin),
    check('vehiculos_patente_check', sql`${t.patente} ~ '^[A-Z0-9]{6,7}$'`),
    check('vehiculos_vin_check', sql`${t.vin} ~ '^[A-Z0-9]{8,17}$'`),
    // El límite superior (año actual + 1) se valida en la aplicación.
    check('vehiculos_anio_check', sql`${t.anio} >= 1950`),
  ],
);

// El EXCLUDE ex_titularidad_sin_solape va en la migración custom (Drizzle no expresa EXCLUDE).
export const titularidades = pgTable(
  'titularidades',
  {
    id: idBigint(),
    vehiculoId: fkBigint()
      .notNull()
      .references(() => vehiculos.id, RESTRICT),
    clienteId: fkBigint()
      .notNull()
      .references(() => clientes.id, RESTRICT),
    desde: date({ mode: 'string' }).notNull().default(sql`current_date`),
    // NULL = titular vigente.
    hasta: date({ mode: 'string' }),
    creadoEn: creadoEn(),
  },
  (t) => [
    check('ck_titularidad_rango', sql`${t.hasta} IS NULL OR ${t.hasta} > ${t.desde}`),
    index('ix_titularidades_cliente').on(t.clienteId),
    // M9-P2 (RNF2): sólo el EXCLUDE de `ex_titularidad_sin_solape` cubría `vehiculo_id` (vía su GiST), sin un
    // btree dedicado — lo necesita el JOIN de "titular vigente" (VehiculosRepository.conTitularVigente).
    index('ix_titularidades_vehiculo').on(t.vehiculoId),
  ],
);
