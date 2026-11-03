import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { intervalosMantenimiento } from '../../src/db/schema';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import { crearIntervalo, crearRepuesto, crearSubsistema } from '../factories';

// M6-P4: CRUD ADMIN de `intervalos_mantenimiento` (docs/requisitos/03 H-5). No se borran: se desactivan.

let app: Express;
let admin: ReturnType<typeof conSesion>;

beforeEach(async () => {
  app = appDeTest();
  admin = conSesion(
    app,
    await tokenDe(app, (await crearCuentaEmpleado('ADMIN')).usuario.email),
    'intervalos-mantenimiento',
  );
});

describe('permisos', () => {
  it('sin token es 401; un MECANICO y un CLIENTE reciben 403 en todas las rutas', async () => {
    const intervalo = await crearIntervalo();
    expect((await request(app).get('/api/v1/intervalos-mantenimiento')).status).toBe(401);

    for (const sesion of [
      conSesion(
        app,
        await tokenDe(app, (await crearCuentaEmpleado('MECANICO')).usuario.email),
        'intervalos-mantenimiento',
      ),
      conSesion(
        app,
        await tokenDe(app, (await crearCuentaCliente()).usuario.email),
        'intervalos-mantenimiento',
      ),
    ]) {
      expect((await sesion.get()).status).toBe(403);
      expect((await sesion.post('', { nombre: 'x', subsistemaId: 1, intervaloKm: 1 })).status).toBe(403);
      expect((await sesion.patch(`/${intervalo.id}`, { activo: false })).status).toBe(403);
    }
  });
});

describe('POST /intervalos-mantenimiento', () => {
  it('crea con subsistema y repuesto vinculado, y devuelve ambos resueltos', async () => {
    const subsistema = await crearSubsistema({ codigo: 'MOTOR', nombre: 'Motor' });
    const repuesto = await crearRepuesto({ codigo: 'KIT-DISTRIBUCION', descripcion: 'Kit de distribución' });

    const res = await admin.post('', {
      nombre: '  Correa de distribución ',
      subsistemaId: subsistema.id,
      repuestoId: repuesto.id,
      intervaloKm: 60_000,
      intervaloMeses: 48,
    });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(Number),
      nombre: 'Correa de distribución',
      subsistema: { id: subsistema.id, codigo: 'MOTOR', nombre: 'Motor' },
      repuesto: { id: repuesto.id, codigo: 'KIT-DISTRIBUCION', descripcion: 'Kit de distribución' },
      intervaloKm: 60_000,
      intervaloMeses: 48,
      activo: true,
    });
  });

  it('acepta sólo km, sólo meses y un repuesto vacío (match aproximado)', async () => {
    const subsistema = await crearSubsistema();

    const soloKm = await admin.post('', { nombre: 'A', subsistemaId: subsistema.id, intervaloKm: 40_000 });
    const soloMeses = await admin.post('', {
      nombre: 'B',
      subsistemaId: subsistema.id,
      intervaloMeses: 24,
      repuestoId: null,
    });

    expect(soloKm.body).toMatchObject({ intervaloKm: 40_000, intervaloMeses: null, repuesto: null });
    expect(soloMeses.body).toMatchObject({ intervaloKm: null, intervaloMeses: 24, repuesto: null });
  });

  it('exige al menos km o meses, un nombre y valores positivos', async () => {
    const subsistema = await crearSubsistema();

    const sinMedida = await admin.post('', { nombre: 'A', subsistemaId: subsistema.id });
    expect(sinMedida.status).toBe(400);
    expect(JSON.stringify(sinMedida.body.details)).toContain('Completá al menos uno: km o meses.');
    expect((await admin.post('', { nombre: ' ', subsistemaId: subsistema.id, intervaloKm: 1 })).status).toBe(
      400,
    );
    expect((await admin.post('', { nombre: 'A', subsistemaId: subsistema.id, intervaloKm: 0 })).status).toBe(
      400,
    );
    expect(
      (await admin.post('', { nombre: 'A', subsistemaId: subsistema.id, intervaloMeses: -3 })).status,
    ).toBe(400);
  });

  it('un subsistema o un repuesto inexistente es 422', async () => {
    const subsistema = await crearSubsistema();

    expect((await admin.post('', { nombre: 'A', subsistemaId: 30_000, intervaloKm: 1 })).status).toBe(422);
    const repuestoInexistente = await admin.post('', {
      nombre: 'A',
      subsistemaId: subsistema.id,
      repuestoId: 999_999,
      intervaloKm: 1,
    });
    expect(repuestoInexistente.status).toBe(422);
    expect(repuestoInexistente.body.code).toBe('REFERENCIA_INVALIDA');
  });
});

describe('GET /intervalos-mantenimiento', () => {
  it('lista ordenados por nombre y filtra por activo, subsistema y texto', async () => {
    const motor = await crearSubsistema({ codigo: 'MOTOR' });
    const frenos = await crearSubsistema({ codigo: 'FRENOS' });
    await crearIntervalo({ nombre: 'Correa de distribución', subsistemaId: motor.id });
    await crearIntervalo({ nombre: 'Bujías 100% iridio', subsistemaId: motor.id });
    await crearIntervalo({ nombre: 'Líquido de frenos', subsistemaId: frenos.id, activo: false });

    const todos = await admin.get();
    expect(todos.body.map((i: { nombre: string }) => i.nombre)).toEqual([
      'Bujías 100% iridio',
      'Correa de distribución',
      'Líquido de frenos',
    ]);
    expect((await admin.get('?activo=true')).body).toHaveLength(2);
    expect((await admin.get('?activo=false')).body.map((i: { nombre: string }) => i.nombre)).toEqual([
      'Líquido de frenos',
    ]);
    expect((await admin.get(`?subsistemaId=${frenos.id}`)).body).toHaveLength(1);
    expect((await admin.get('?q=correa')).body).toHaveLength(1);
    // El comodín de LIKE se busca literal.
    expect((await admin.get('?q=100%25')).body).toHaveLength(1);
    expect((await admin.get('?q=%25')).body).toHaveLength(1);
  });
});

describe('PATCH /intervalos-mantenimiento/:id', () => {
  it('edita campos sueltos y desactiva sin borrar', async () => {
    const intervalo = await crearIntervalo({ nombre: 'Viejo', intervaloKm: 10_000, intervaloMeses: 12 });
    const otro = await crearSubsistema({ codigo: 'OTRO' });

    const res = await admin.patch(`/${intervalo.id}`, {
      nombre: 'Nuevo',
      subsistemaId: otro.id,
      activo: false,
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      nombre: 'Nuevo',
      subsistema: { codigo: 'OTRO' },
      intervaloKm: 10_000,
      activo: false,
    });
    expect(
      await db.select().from(intervalosMantenimiento).where(eq(intervalosMantenimiento.id, intervalo.id)),
    ).toHaveLength(1);
  });

  it('puede quitar km mientras quede meses, pero no dejar los dos vacíos', async () => {
    const intervalo = await crearIntervalo({ intervaloKm: 10_000, intervaloMeses: 12 });

    const sinKm = await admin.patch(`/${intervalo.id}`, { intervaloKm: null });
    expect(sinKm.status).toBe(200);
    expect(sinKm.body).toMatchObject({ intervaloKm: null, intervaloMeses: 12 });

    const sinNada = await admin.patch(`/${intervalo.id}`, { intervaloMeses: null });
    expect(sinNada.status).toBe(422);
    expect(sinNada.body.message).toBe('Completá al menos uno: km o meses.');
  });

  it('desvincula el repuesto con null', async () => {
    const repuesto = await crearRepuesto();
    const intervalo = await crearIntervalo({ repuestoId: repuesto.id });

    const res = await admin.patch(`/${intervalo.id}`, { repuestoId: null });

    expect(res.body.repuesto).toBeNull();
  });

  it('un intervalo inexistente es 404, un cuerpo vacío 400, y un id fuera de smallint 400', async () => {
    expect((await admin.patch('/9999', { activo: false })).status).toBe(404);
    const intervalo = await crearIntervalo();
    expect((await admin.patch(`/${intervalo.id}`, {})).status).toBe(400);
    expect((await admin.patch('/99999999', { activo: false })).status).toBe(400);
  });
});
