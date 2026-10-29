import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Contenedor } from '../../src/container';
import { db } from '../../src/db/client';
import { notificaciones } from '../../src/db/schema';
import { crearClienteConVehiculo } from '../agenda/escenario';
import { entornoDeTest } from '../app';
import { conSesion, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import type { MailerEnMemoria } from '../correo';
import {
  crearConfiguracion,
  crearItemPresupuesto,
  crearOt,
  crearPresupuesto,
  crearRenglon,
} from '../factories';

// Suscriptores de presupuesto.emitido y ot.estado_cambiado (docs/plan/M5-ordenes-presupuestos.md, checklist del
// hito M5: "Mailpit: presupuesto listo al cliente y vehículo listo al finalizar").

let app: Express;
let contenedor: Contenedor;
let correos: MailerEnMemoria;

async function sesion(base: string, email: string) {
  return conSesion(app, await tokenDe(app, email), base);
}

/** Espera a que los suscriptores terminen y devuelve las notificaciones guardadas de un usuario. */
async function avisosDe(usuarioId: number) {
  await contenedor.eventos.vaciar();
  return db
    .select()
    .from(notificaciones)
    .where(eq(notificaciones.usuarioId, usuarioId))
    .orderBy(notificaciones.id);
}

beforeEach(async () => {
  ({ app, contenedor, correos } = entornoDeTest());
  await crearConfiguracion({ nombreTaller: 'Taller Rossi' });
});

describe('emitir un presupuesto avisa al cliente dueño', () => {
  it('le llega la notificación in-app y el correo, con el total y el vínculo al presupuesto', async () => {
    const cuenta = await crearClienteConVehiculo();
    const ot = await crearOt({ clienteId: cuenta.cliente.id, vehiculoId: cuenta.vehiculo.id });
    const presupuesto = await crearPresupuesto({ otId: ot.id });
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id });
    await crearItemPresupuesto({ renglonId: renglon.id, cantidad: '1.00', precioUnitario: '1000.00' });
    const mecanico = await sesion('presupuestos', (await crearCuentaEmpleado('MECANICO')).usuario.email);

    const res = await mecanico.post(`/${presupuesto.id}/emitir`);
    expect(res.status).toBe(200);

    const [aviso, ...resto] = await avisosDe(cuenta.usuario.id);
    expect(resto).toHaveLength(0);
    expect(aviso).toMatchObject({
      tipo: 'presupuesto.emitido',
      titulo: 'Presupuesto listo',
      ruta: `/cliente/presupuestos/${presupuesto.id}`,
    });
    expect(aviso?.cuerpo).toContain('$ 1.000');

    const [correo, ...otrosCorreos] = correos.para(cuenta.usuario.email);
    expect(otrosCorreos).toHaveLength(0);
    expect(correo?.asunto).toBe('Presupuesto listo');
    expect(correo?.texto).toContain('Taller Rossi');
  });
});

describe('finalizar una OT avisa al cliente dueño que el vehículo está listo', () => {
  it('le llega la notificación in-app y el correo; otras transiciones no avisan', async () => {
    const cuenta = await crearClienteConVehiculo();
    const ot = await crearOt({
      clienteId: cuenta.cliente.id,
      vehiculoId: cuenta.vehiculo.id,
      estado: 'EN_REPARACION',
    });
    const mecanico = await sesion('ordenes-trabajo', (await crearCuentaEmpleado('MECANICO')).usuario.email);

    const res = await mecanico.post(`/${ot.id}/finalizar`);
    expect(res.status).toBe(200);

    const [aviso, ...resto] = await avisosDe(cuenta.usuario.id);
    expect(resto).toHaveLength(0);
    expect(aviso).toMatchObject({
      tipo: 'ot.finalizado',
      titulo: 'Tu vehículo está listo',
      ruta: '/cliente/ordenes',
    });
    expect(correos.para(cuenta.usuario.email)).toHaveLength(1);
  });

  it('pausar por espera de repuestos no manda el aviso de "vehículo listo"', async () => {
    const cuenta = await crearClienteConVehiculo();
    const ot = await crearOt({
      clienteId: cuenta.cliente.id,
      vehiculoId: cuenta.vehiculo.id,
      estado: 'EN_REPARACION',
    });
    const mecanico = await sesion('ordenes-trabajo', (await crearCuentaEmpleado('MECANICO')).usuario.email);

    const res = await mecanico.post(`/${ot.id}/pausar-espera-repuestos`, { motivo: 'Esperando el repuesto' });
    expect(res.status).toBe(200);

    expect(await avisosDe(cuenta.usuario.id)).toHaveLength(0);
  });
});
