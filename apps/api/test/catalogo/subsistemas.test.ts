import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import { crearSubsistema } from '../factories';

let app: Express;

const como = async (cuenta: Promise<{ usuario: { email: string } }>) =>
  conSesion(app, await tokenDe(app, (await cuenta).usuario.email), 'subsistemas');

beforeEach(() => {
  app = appDeTest();
});

describe('GET /api/v1/subsistemas', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get('/api/v1/subsistemas')).status).toBe(401);
  });

  it.each(['ADMIN', 'MECANICO'] as const)('un %s lista los subsistemas activos por nombre', async (rol) => {
    await crearSubsistema({ nombre: 'Suspensión', duracionEstimadaMin: 120, descripcion: 'Golpes' });
    await crearSubsistema({ nombre: 'Frenos', duracionEstimadaMin: 90, descripcion: 'Ruidos al frenar' });
    await crearSubsistema({ nombre: 'Escape', activo: false });

    const res = await (await como(crearCuentaEmpleado(rol))).get();

    expect(res.status).toBe(200);
    expect(res.body.map((s: { nombre: string }) => s.nombre)).toEqual(['Frenos', 'Suspensión']);
    expect(res.body[0]).toEqual({
      id: expect.any(Number),
      codigo: expect.stringMatching(/^SUBSISTEMA_/),
      nombre: 'Frenos',
      descripcion: 'Ruidos al frenar',
      duracionEstimadaMin: 90,
    });
  });

  it('un CLIENTE también la ve: es lo que elige al pedir un turno', async () => {
    await crearSubsistema({ nombre: 'Frenos' });

    const res = await (await como(crearCuentaCliente())).get();

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });

  it('sin subsistemas devuelve una lista vacía', async () => {
    expect((await (await como(crearCuentaCliente())).get()).body).toEqual([]);
  });
});
