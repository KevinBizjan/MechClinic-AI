import type { Express } from 'express';
import type { Test } from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { crearClienteConVehiculo } from '../agenda/escenario';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import {
  crearConfiguracion,
  crearItemPresupuesto,
  crearOt,
  crearOtItem,
  crearPresupuesto,
  crearRenglon,
} from '../factories';

// GET /presupuestos/:id/pdf y GET /ordenes-trabajo/:id/pdf (M5-P9, docs/02 §9.4): streaming de
// application/pdf, con la misma autorización por propiedad que ya validan los `GET` de detalle (CLAUDE.md §6).
// Estos tests verifican el contrato HTTP (status, Content-Type, magic bytes); el contenido del PDF en sí
// (texto, orden de las criticidades) lo cubren los tests unitarios de `reporte-pdf.test.ts`.

let app: Express;

type Sesion = ReturnType<typeof conSesion>;
const sesionDe = async (base: string, email: string): Promise<Sesion> =>
  conSesion(app, await tokenDe(app, email), base);

beforeEach(async () => {
  app = appDeTest();
  await crearConfiguracion();
});

/** Lee la respuesta como buffer crudo: sin esto, un Content-Type sin parser registrado (`application/pdf`) deja
 * `res.body`/`res.text` vacíos. */
const comoBuffer = (peticion: Test): Test =>
  peticion.buffer(true).parse((res, callback) => {
    const partes: Buffer[] = [];
    res.on('data', (parte: Buffer) => partes.push(parte));
    res.on('end', () => callback(null, Buffer.concat(partes)));
  });

describe('GET /api/v1/presupuestos/:id/pdf', () => {
  async function escenario() {
    const cuenta = await crearClienteConVehiculo();
    const ot = await crearOt({ vehiculoId: cuenta.vehiculo.id, clienteId: cuenta.cliente.id });
    const presupuesto = await crearPresupuesto({
      otId: ot.id,
      estado: 'EMITIDO',
      emitidoEn: new Date(),
      validoHasta: '2030-01-17',
    });
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id, criticidad: 'ROJO' });
    await crearItemPresupuesto({ renglonId: renglon.id, cantidad: '2.00', precioUnitario: '500.00' });
    return { cuenta, ot, presupuesto };
  }

  it.each(['ADMIN', 'MECANICO'] as const)('%s puede descargar el PDF', async (rol) => {
    const { presupuesto } = await escenario();
    const sesion = await sesionDe('presupuestos', (await crearCuentaEmpleado(rol)).usuario.email);

    const res = await comoBuffer(sesion.get(`/${presupuesto.id}/pdf`));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect((res.body as Buffer).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('el CLIENTE dueño puede descargar el PDF', async () => {
    const { cuenta, presupuesto } = await escenario();
    const sesion = await sesionDe('presupuestos', cuenta.usuario.email);

    const res = await comoBuffer(sesion.get(`/${presupuesto.id}/pdf`));

    expect(res.status).toBe(200);
    expect((res.body as Buffer).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('un CLIENTE ajeno recibe 404, igual que uno inexistente (CLAUDE.md §6)', async () => {
    const { presupuesto } = await escenario();
    const sesion = await sesionDe('presupuestos', (await crearCuentaCliente()).usuario.email);

    expect((await sesion.get(`/${presupuesto.id}/pdf`)).status).toBe(404);
  });

  it('un presupuesto inexistente responde 404', async () => {
    const sesion = await sesionDe('presupuestos', (await crearCuentaEmpleado('ADMIN')).usuario.email);

    expect((await sesion.get('/99999/pdf')).status).toBe(404);
  });
});

describe('GET /api/v1/ordenes-trabajo/:id/pdf', () => {
  async function escenario() {
    const cuenta = await crearClienteConVehiculo();
    const ot = await crearOt({ vehiculoId: cuenta.vehiculo.id, clienteId: cuenta.cliente.id });
    await crearOtItem({
      otId: ot.id,
      cantidad: '1.00',
      precioUnitario: '38400.00',
      garantiaMeses: 6,
      garantiaKm: 10_000,
    });
    return { cuenta, ot };
  }

  it.each(['ADMIN', 'MECANICO'] as const)('%s puede descargar el PDF', async (rol) => {
    const { ot } = await escenario();
    const sesion = await sesionDe('ordenes-trabajo', (await crearCuentaEmpleado(rol)).usuario.email);

    const res = await comoBuffer(sesion.get(`/${ot.id}/pdf`));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect((res.body as Buffer).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('el CLIENTE dueño puede descargar el PDF', async () => {
    const { cuenta, ot } = await escenario();
    const sesion = await sesionDe('ordenes-trabajo', cuenta.usuario.email);

    const res = await comoBuffer(sesion.get(`/${ot.id}/pdf`));

    expect(res.status).toBe(200);
    expect((res.body as Buffer).subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });

  it('un CLIENTE ajeno recibe 404, igual que uno inexistente (CLAUDE.md §6)', async () => {
    const { ot } = await escenario();
    const sesion = await sesionDe('ordenes-trabajo', (await crearCuentaCliente()).usuario.email);

    expect((await sesion.get(`/${ot.id}/pdf`)).status).toBe(404);
  });

  it('una OT inexistente responde 404', async () => {
    const sesion = await sesionDe('ordenes-trabajo', (await crearCuentaEmpleado('ADMIN')).usuario.email);

    expect((await sesion.get('/99999/pdf')).status).toBe(404);
  });
});
