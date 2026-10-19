import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import { crearConfiguracion, crearPuesto, crearTurno, hora, rangoHoras } from '../factories';

let app: Express;
let admin: ReturnType<typeof conSesion>;

const como = async (cuenta: Promise<{ usuario: { email: string } }>) =>
  conSesion(app, await tokenDe(app, (await cuenta).usuario.email), 'puestos');

beforeEach(async () => {
  app = appDeTest();
  await crearConfiguracion();
  admin = await como(crearCuentaEmpleado('ADMIN'));
});

describe('permisos de /api/v1/puestos', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/puestos')).status).toBe(401);
  });

  it('un CLIENTE no accede a nada', async () => {
    const cliente = await como(crearCuentaCliente());

    expect((await cliente.get()).status).toBe(403);
    expect((await cliente.post('', { codigo: 'E1', nombre: 'Elevador 1', tipo: 'ELEVADOR' })).status).toBe(
      403,
    );
  });

  it('un MECANICO lee pero no crea ni edita', async () => {
    const puesto = await crearPuesto();
    const mecanico = await como(crearCuentaEmpleado('MECANICO'));

    expect((await mecanico.get()).status).toBe(200);
    expect((await mecanico.post('', { codigo: 'E1', nombre: 'Elevador 1', tipo: 'ELEVADOR' })).status).toBe(
      403,
    );
    expect((await mecanico.patch(`/${puesto.id}`, { nombre: 'Otro' })).status).toBe(403);
  });
});

describe('alta de puesto', () => {
  it('crea el puesto con el código normalizado y lo devuelve sin columnas internas', async () => {
    const res = await admin.post('', { codigo: ' box2 ', nombre: ' Box 2 ', tipo: 'BOX', orden: 4 });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ codigo: 'BOX2', nombre: 'Box 2', tipo: 'BOX', orden: 4, activo: true });
    expect(Object.keys(res.body).sort()).toEqual(
      ['activo', 'actualizadoEn', 'codigo', 'creadoEn', 'id', 'nombre', 'orden', 'tipo'].sort(),
    );
  });

  it('sin orden lo manda al final', async () => {
    await crearPuesto({ orden: 1 });
    await crearPuesto({ orden: 7 });

    expect((await admin.post('', { codigo: 'F1', nombre: 'Fosa 1', tipo: 'FOSA' })).body.orden).toBe(8);
  });

  it('el primer puesto sin orden queda en 1', async () => {
    expect((await admin.post('', { codigo: 'F1', nombre: 'Fosa 1', tipo: 'FOSA' })).body.orden).toBe(1);
  });

  it('un código repetido responde 409, aunque difiera en mayúsculas', async () => {
    await crearPuesto({ codigo: 'E1' });

    const res = await admin.post('', { codigo: 'e1', nombre: 'Otro', tipo: 'ELEVADOR' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CODIGO_EN_USO');
  });

  it.each([
    ['un código con espacios', { codigo: 'BOX 2', nombre: 'Box', tipo: 'BOX' }],
    ['un nombre vacío', { codigo: 'B1', nombre: '', tipo: 'BOX' }],
    ['un tipo desconocido', { codigo: 'B1', nombre: 'Box', tipo: 'RAMPA' }],
    ['un cuerpo vacío', {}],
  ])('rechaza %s con 400', async (_caso, cuerpo) => {
    const res = await admin.post('', cuerpo);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDACION');
  });
});

describe('listado de puestos', () => {
  it('va en orden de asignación y filtra por activo', async () => {
    await crearPuesto({ codigo: 'C', orden: 3 });
    await crearPuesto({ codigo: 'A', orden: 1 });
    await crearPuesto({ codigo: 'B', orden: 2, activo: false });

    const todos = await admin.get();
    expect(todos.body.map((p: { codigo: string }) => p.codigo)).toEqual(['A', 'B', 'C']);

    const activos = await admin.get('?activo=true');
    expect(activos.body.map((p: { codigo: string }) => p.codigo)).toEqual(['A', 'C']);

    const inactivos = await admin.get('?activo=false');
    expect(inactivos.body.map((p: { codigo: string }) => p.codigo)).toEqual(['B']);
  });

  it('un filtro inválido responde 400', async () => {
    expect((await admin.get('?activo=quizas')).status).toBe(400);
  });
});

describe('edición de puesto', () => {
  it('cambia los campos enviados y deja los demás', async () => {
    const puesto = await crearPuesto({ codigo: 'E1', nombre: 'Elevador 1', tipo: 'ELEVADOR', orden: 1 });

    const res = await admin.patch(`/${puesto.id}`, { nombre: 'Elevador principal', orden: 5 });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      codigo: 'E1',
      nombre: 'Elevador principal',
      tipo: 'ELEVADOR',
      orden: 5,
    });
  });

  it('un cuerpo sin campos responde 400', async () => {
    const puesto = await crearPuesto();
    expect((await admin.patch(`/${puesto.id}`, {})).status).toBe(400);
  });

  it('un puesto inexistente responde 404 y un id inválido, 400', async () => {
    expect((await admin.patch('/999', { nombre: 'X' })).status).toBe(404);
    expect((await admin.patch('/abc', { nombre: 'X' })).status).toBe(400);
    // Más que un smallint: la base lo rechazaría con un error, así que se corta antes.
    expect((await admin.patch('/40000', { nombre: 'X' })).status).toBe(400);
  });

  it('cambiar el código a uno ocupado responde 409', async () => {
    await crearPuesto({ codigo: 'E1' });
    const otro = await crearPuesto({ codigo: 'E2' });

    const res = await admin.patch(`/${otro.id}`, { codigo: 'e1' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('CODIGO_EN_USO');
  });

  it('un puesto se desactiva y se reactiva, sin borrarse', async () => {
    const puesto = await crearPuesto();

    expect((await admin.patch(`/${puesto.id}`, { activo: false })).body.activo).toBe(false);
    expect((await admin.get('?activo=true')).body).toHaveLength(0);
    expect((await admin.patch(`/${puesto.id}`, { activo: true })).body.activo).toBe(true);
    expect((await admin.get('?activo=true')).body).toHaveLength(1);
  });
});

describe('desactivar un puesto con turnos', () => {
  const rango = (inicio: string, fin: string) => ({ inicio: new Date(inicio), fin: new Date(fin) });

  it.each(['PRE_RESERVADO', 'CONFIRMADO', 'INGRESADO'] as const)(
    'un turno %s por delante lo impide con 422 y lista los turnos',
    async (estado) => {
      const puesto = await crearPuesto();
      const turno = await crearTurno({
        puestoId: puesto.id,
        rango: rangoHoras(9, 10),
        estado,
        ...(estado === 'PRE_RESERVADO' ? { expiraEn: hora(1_000_000) } : {}),
      });

      const res = await admin.patch(`/${puesto.id}`, { activo: false });

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('PUESTO_CON_TURNOS');
      expect(res.body.details).toEqual({ turnoIds: [turno.id] });
      expect((await admin.get('?activo=true')).body).toHaveLength(1);
    },
  );

  it('los turnos que ya no ocupan el puesto no lo impiden', async () => {
    const puesto = await crearPuesto();
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10), estado: 'CANCELADO' });
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(10, 11), estado: 'COMPLETADO' });
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(11, 12), estado: 'AUSENTE' });
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(12, 13), estado: 'EXPIRADO' });
    // Vencida pero todavía PRE_RESERVADO: el job no corrió, y aun así ya no ocupa el puesto.
    await crearTurno({
      puestoId: puesto.id,
      rango: rangoHoras(13, 14),
      estado: 'PRE_RESERVADO',
      expiraEn: new Date('2020-01-01T00:00:00Z'),
    });

    expect((await admin.patch(`/${puesto.id}`, { activo: false })).status).toBe(200);
  });

  it('un turno que ya terminó no lo impide', async () => {
    const puesto = await crearPuesto();
    await crearTurno({
      puestoId: puesto.id,
      rango: rango('2020-01-01T10:00:00Z', '2020-01-01T11:00:00Z'),
      estado: 'CONFIRMADO',
    });

    expect((await admin.patch(`/${puesto.id}`, { activo: false })).status).toBe(200);
  });

  it('un turno de otro puesto no lo impide', async () => {
    const puesto = await crearPuesto();
    const otro = await crearPuesto();
    await crearTurno({ puestoId: otro.id, rango: rangoHoras(9, 10) });

    expect((await admin.patch(`/${puesto.id}`, { activo: false })).status).toBe(200);
  });

  it('seguir editando un puesto ya inactivo no vuelve a chequear los turnos', async () => {
    const puesto = await crearPuesto({ activo: false });
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10) });

    const res = await admin.patch(`/${puesto.id}`, { activo: false, nombre: 'Fuera de servicio' });

    expect(res.status).toBe(200);
  });

  it('editar otros campos de un puesto con turnos sí se puede', async () => {
    const puesto = await crearPuesto();
    await crearTurno({ puestoId: puesto.id, rango: rangoHoras(9, 10) });

    expect((await admin.patch(`/${puesto.id}`, { nombre: 'Nuevo nombre' })).status).toBe(200);
  });
});
