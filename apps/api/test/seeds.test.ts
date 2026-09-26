import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { count, eq, sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { db } from '../src/db/client';
import {
  clientes,
  configuracionTaller,
  empleados,
  horariosHabiles,
  intervalosMantenimiento,
  ordenesTrabajo,
  otInspeccionesIngreso,
  otItems,
  puestosTrabajo,
  repuestos,
  subsistemas,
  usuarios,
  vehiculos,
} from '../src/db/schema';
import { asegurarAdmin, sembrarBase, sembrarDemo } from '../src/db/seeds';
import { SUBSISTEMAS } from '../src/db/seeds/subsistemas';

const contar = async (tabla: PgTable): Promise<number> =>
  (await db.select({ n: count() }).from(tabla))[0]?.n ?? 0;
const claveAleatoria = () => randomBytes(12).toString('hex');

const TABLAS = [
  configuracionTaller,
  subsistemas,
  puestosTrabajo,
  horariosHabiles,
  repuestos,
  intervalosMantenimiento,
  usuarios,
  empleados,
  clientes,
  vehiculos,
  ordenesTrabajo,
  otItems,
  otInspeccionesIngreso,
];
const conteos = () => Promise.all(TABLAS.map(contar));

describe('seed base', () => {
  it('carga la configuración, la taxonomía, los puestos, los horarios y el catálogo', async () => {
    await db.transaction(sembrarBase);

    expect(await db.select().from(configuracionTaller)).toMatchObject([
      { id: 1, tarifaHoraManoObra: '25000.00', zonaHoraria: 'America/Argentina/Buenos_Aires' },
    ]);
    expect(await contar(subsistemas)).toBe(SUBSISTEMAS.length);
    expect(
      await db.select({ tipo: puestosTrabajo.tipo }).from(puestosTrabajo).orderBy(puestosTrabajo.orden),
    ).toEqual([{ tipo: 'ELEVADOR' }, { tipo: 'ELEVADOR' }, { tipo: 'FOSA' }, { tipo: 'BOX' }]);
    // Lunes a viernes con turno cortado (2 franjas) y sábado de mañana: 5 × 2 + 1.
    expect(await contar(horariosHabiles)).toBe(11);
    expect(await contar(intervalosMantenimiento)).toBe(8);
  });

  it('define los intervalos que pide el plan, con la correa vinculada al kit de distribución', async () => {
    await db.transaction(sembrarBase);

    const intervalos = await db
      .select({
        nombre: intervalosMantenimiento.nombre,
        km: intervalosMantenimiento.intervaloKm,
        meses: intervalosMantenimiento.intervaloMeses,
        repuesto: repuestos.codigo,
      })
      .from(intervalosMantenimiento)
      .leftJoin(repuestos, eq(repuestos.id, intervalosMantenimiento.repuestoId));

    expect(intervalos).toEqual(
      expect.arrayContaining([
        { nombre: 'Service de aceite y filtro de aceite', km: 10_000, meses: 12, repuesto: null },
        { nombre: 'Correa de distribución', km: 60_000, meses: 48, repuesto: 'KIT-DISTRIBUCION' },
        { nombre: 'Líquido de frenos', km: null, meses: 24, repuesto: 'LIQ-FRENOS' },
      ]),
    );
  });

  it('es idempotente: correrlo de nuevo no duplica nada', async () => {
    await db.transaction(sembrarBase);
    const antes = await conteos();

    await db.transaction(sembrarBase);

    expect(await conteos()).toEqual(antes);
  });

  it('no pisa los ajustes que el taller hizo sobre los datos sembrados', async () => {
    await db.transaction(sembrarBase);
    await db.update(subsistemas).set({ duracionEstimadaMin: 45 }).where(eq(subsistemas.codigo, 'FRENOS'));
    await db.update(configuracionTaller).set({ tarifaHoraManoObra: '30000.00' });

    await db.transaction(sembrarBase);

    expect(
      await db
        .select({ min: subsistemas.duracionEstimadaMin })
        .from(subsistemas)
        .where(eq(subsistemas.codigo, 'FRENOS')),
    ).toEqual([{ min: 45 }]);
    expect(
      await db.select({ tarifa: configuracionTaller.tarifaHoraManoObra }).from(configuracionTaller),
    ).toEqual([{ tarifa: '30000.00' }]);
  });
});

describe('administrador inicial', () => {
  it('crea el usuario ADMIN y su perfil con la clave hasheada con bcrypt de costo 12', async () => {
    const password = claveAleatoria();

    expect(await db.transaction((tx) => asegurarAdmin(tx, { email: 'admin@taller.test', password }))).toBe(
      true,
    );

    const [admin] = await db.select().from(usuarios);
    expect(admin).toMatchObject({ email: 'admin@taller.test', rol: 'ADMIN', activo: true });
    expect(bcrypt.getRounds(admin?.passwordHash ?? '')).toBe(12);
    expect(await bcrypt.compare(password, admin?.passwordHash ?? '')).toBe(true);
    expect(await contar(empleados)).toBe(1);
  });

  it('no lo vuelve a crear ni cambia su clave, sin distinguir mayúsculas en el email', async () => {
    const original = claveAleatoria();
    await db.transaction((tx) => asegurarAdmin(tx, { email: 'Admin@Taller.Test', password: original }));

    const creado = await db.transaction((tx) =>
      asegurarAdmin(tx, { email: 'admin@taller.test', password: claveAleatoria() }),
    );

    expect(creado).toBe(false);
    const [admin] = await db.select().from(usuarios);
    expect(await contar(usuarios)).toBe(1);
    expect(await bcrypt.compare(original, admin?.passwordHash ?? '')).toBe(true);
  });

  it('sin credenciales acepta que ya haya un administrador y falla si no lo hay', async () => {
    await expect(db.transaction((tx) => asegurarAdmin(tx))).rejects.toThrow('SEED_ADMIN_EMAIL');

    await db.transaction((tx) =>
      asegurarAdmin(tx, { email: 'admin@taller.test', password: claveAleatoria() }),
    );
    expect(await db.transaction((tx) => asegurarAdmin(tx))).toBe(false);
  });

  it('rechaza una clave corta y un email inválido sin crear nada', async () => {
    await expect(
      db.transaction((tx) => asegurarAdmin(tx, { email: 'admin@taller.test', password: 'a'.repeat(3) })),
    ).rejects.toThrow('al menos 8');
    await expect(
      db.transaction((tx) => asegurarAdmin(tx, { email: 'no-es-un-email', password: claveAleatoria() })),
    ).rejects.toThrow();

    expect(await contar(usuarios)).toBe(0);
  });
});

describe('datos demo', () => {
  const clave = claveAleatoria();
  const prepararBase = async () => {
    await db.transaction(sembrarBase);
    await db.transaction((tx) =>
      asegurarAdmin(tx, { email: 'admin@taller.test', password: claveAleatoria() }),
    );
  };

  it('exige el seed base y un administrador', async () => {
    await expect(db.transaction((tx) => sembrarDemo(tx, clave))).rejects.toThrow('administrador');
  });

  it('carga 5 clientes, 8 vehículos, 2 mecánicos y 3 OT entregadas de un mismo vehículo', async () => {
    await prepararBase();

    expect(await db.transaction((tx) => sembrarDemo(tx, clave))).toBe(true);

    expect(await contar(clientes)).toBe(5);
    expect(await contar(vehiculos)).toBe(8);
    expect((await db.select().from(usuarios).where(eq(usuarios.rol, 'MECANICO'))).length).toBe(2);
    const ots = await db.select().from(ordenesTrabajo).orderBy(ordenesTrabajo.ingresadoEn);
    expect(ots.map((ot) => ot.estado)).toEqual(['ENTREGADO', 'ENTREGADO', 'ENTREGADO']);
    expect(new Set(ots.map((ot) => ot.vehiculoId)).size).toBe(1);
    // S5: el kilometraje nunca baja de una OT a la siguiente.
    expect(ots.map((ot) => ot.kmIngreso)).toEqual([...ots.map((ot) => ot.kmIngreso)].sort((a, b) => a - b));
  });

  it('cada OT tiene su estado del motor y solo una registra el código P0810', async () => {
    await prepararBase();
    await db.transaction((tx) => sembrarDemo(tx, clave));

    const inspecciones = await db.select().from(otInspeccionesIngreso);

    expect(inspecciones).toHaveLength(3);
    expect(inspecciones.filter((i) => i.codigosObd.includes('P0810'))).toHaveLength(1);
  });

  it('incluye una OT con el kit de distribución, el mismo repuesto del intervalo de la correa', async () => {
    await prepararBase();
    await db.transaction((tx) => sembrarDemo(tx, clave));

    const [kit] = await db
      .select({ id: repuestos.id })
      .from(repuestos)
      .where(eq(repuestos.codigo, 'KIT-DISTRIBUCION'));
    const instalados = await db
      .select()
      .from(otItems)
      .where(eq(otItems.repuestoId, kit?.id ?? 0));
    const [correa] = await db
      .select()
      .from(intervalosMantenimiento)
      .where(eq(intervalosMantenimiento.repuestoId, kit?.id ?? 0));

    expect(instalados).toHaveLength(1);
    expect(correa?.nombre).toBe('Correa de distribución');
  });

  it('la persona jurídica no tiene apellido y el cliente con cuenta web está vinculado a su usuario', async () => {
    await prepararBase();
    await db.transaction((tx) => sembrarDemo(tx, clave));

    const [empresa] = await db.select().from(clientes).where(eq(clientes.tipoDocumento, 'CUIT'));
    const [conCuenta] = await db
      .select({ rol: usuarios.rol })
      .from(clientes)
      .innerJoin(usuarios, eq(usuarios.id, clientes.usuarioId));

    expect(empresa).toMatchObject({ apellido: null });
    expect(conCuenta).toEqual({ rol: 'CLIENTE' });
  });

  it('los usuarios demo comparten la clave indicada', async () => {
    await prepararBase();
    await db.transaction((tx) => sembrarDemo(tx, clave));

    const [mecanico] = await db.select().from(usuarios).where(eq(usuarios.email, 'mecanico1@taller.local'));

    expect(await bcrypt.compare(clave, mecanico?.passwordHash ?? '')).toBe(true);
  });

  it('alimenta el historial clínico con la garantía de los repuestos instalados', async () => {
    await prepararBase();
    await db.transaction((tx) => sembrarDemo(tx, clave));

    const { rows } = await db.execute<{ n: string }>(sql`
      SELECT count(*) AS n FROM v_historial_clinico WHERE garantia_vence_el IS NOT NULL`);

    expect(rows).toEqual([{ n: '3' }]);
  });

  it('es idempotente: correrlo de nuevo no duplica nada', async () => {
    await prepararBase();
    await db.transaction((tx) => sembrarDemo(tx, clave));
    const antes = await conteos();

    expect(await db.transaction((tx) => sembrarDemo(tx, clave))).toBe(false);

    expect(await conteos()).toEqual(antes);
  });
});
