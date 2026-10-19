import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Contenedor } from '../../src/container';
import { db } from '../../src/db/client';
import { clientes, notificaciones, usuarios } from '../../src/db/schema';
import { AHORA, crearAgenda, crearClienteConVehiculo, LUNES, local } from '../agenda/escenario';
import { entornoDeTest } from '../app';
import { conSesion, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import type { MailerEnMemoria } from '../correo';
import { crearCliente, crearTitularidad, crearTurno, crearVehiculo } from '../factories';

let ahora = AHORA;
let app: Express;
let contenedor: Contenedor;
let correos: MailerEnMemoria;
let agenda: Awaited<ReturnType<typeof crearAgenda>>;
let admin: { usuario: { id: number; email: string }; turnos: ReturnType<typeof conSesion> };

const APP_URL = 'http://localhost:5173';
const iso = (hhmm: string, fecha = LUNES) => local(fecha, hhmm).toISOString();

async function sesion(email: string) {
  return conSesion(app, await tokenDe(app, email), 'turnos');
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

async function totalDeNotificaciones() {
  await contenedor.eventos.vaciar();
  return (await db.select().from(notificaciones)).length;
}

beforeEach(async () => {
  ahora = AHORA;
  ({ app, contenedor, correos } = entornoDeTest(() => ahora));
  agenda = await crearAgenda({ puestos: 2, duracionMin: 60 });
  const cuenta = await crearCuentaEmpleado('ADMIN');
  admin = { usuario: cuenta.usuario, turnos: await sesion(cuenta.usuario.email) };
});

const pedido = (c: { vehiculo: { id: number } }, hhmm = '09:00') => ({
  vehiculoId: c.vehiculo.id,
  subsistemaId: agenda.subsistema.id,
  inicio: iso(hhmm),
});

describe('una pre-reserva avisa a los administradores', () => {
  it('cada ADMIN activo recibe la notificación y un correo; el resto, nada', async () => {
    const otroAdmin = await crearCuentaEmpleado('ADMIN');
    const inactivo = await crearCuentaEmpleado('ADMIN', { activo: false });
    const mecanico = await crearCuentaEmpleado('MECANICO');
    const cliente = await crearClienteConVehiculo();

    const res = await (await sesion(cliente.usuario.email)).post('', pedido(cliente));
    expect(res.status).toBe(201);

    for (const destinatario of [admin.usuario, otroAdmin.usuario]) {
      const [aviso, ...resto] = await avisosDe(destinatario.id);
      expect(resto).toHaveLength(0);
      expect(aviso).toMatchObject({
        tipo: 'turno.prereservado',
        titulo: 'Nueva pre-reserva',
        ruta: '/taller/agenda',
        leidaEn: null,
      });
      expect(aviso?.cuerpo).toContain('lun 7/1 a las 09:00');
      expect(aviso?.cuerpo).toContain(cliente.vehiculo.patente);
      expect(aviso?.cuerpo).toContain('puesto E1');
    }
    expect(await avisosDe(inactivo.usuario.id)).toHaveLength(0);
    expect(await avisosDe(mecanico.usuario.id)).toHaveLength(0);
    expect(await avisosDe(cliente.usuario.id)).toHaveLength(0);

    expect(correos.enviados.map((c) => c.para).sort()).toEqual(
      [admin.usuario.email, otroAdmin.usuario.email].sort(),
    );
    const correo = correos.para(admin.usuario.email)[0];
    expect(correo?.asunto).toBe('Nueva pre-reserva');
    expect(correo?.texto).toContain(`Ver en la app: ${APP_URL}/taller/agenda`);
    expect(correo?.texto).toContain('Taller de prueba');
  });

  it('una pre-reserva del asistente incluye la severidad', async () => {
    const cliente = await crearClienteConVehiculo();
    const turno = await crearTurno({
      clienteId: cliente.cliente.id,
      vehiculoId: cliente.vehiculo.id,
      puestoId: agenda.puestos[0]?.id,
      rango: { inicio: local(LUNES, '10:00'), fin: local(LUNES, '11:00') },
    });

    contenedor.eventos.publicar({ tipo: 'turno.prereservado', turnoId: turno.id, severidad: 'ALTA' });

    const [aviso] = await avisosDe(admin.usuario.id);
    expect(aviso?.titulo).toBe('Nueva pre-reserva del asistente');
    expect(aviso?.cuerpo).toContain('Severidad ALTA');
  });
});

describe('un turno de mostrador avisa al cliente que está confirmado', () => {
  it('con cuenta web: notificación y correo a su cuenta', async () => {
    const cliente = await crearClienteConVehiculo();

    const res = await admin.turnos.post('', { ...pedido(cliente), clienteId: cliente.cliente.id });
    expect(res.body.estado).toBe('CONFIRMADO');

    const [aviso] = await avisosDe(cliente.usuario.id);
    expect(aviso).toMatchObject({
      tipo: 'turno.confirmado',
      titulo: 'Turno confirmado',
      ruta: '/cliente/turnos',
    });
    expect(aviso?.cuerpo).toContain('lun 7/1 a las 09:00');
    expect(correos.para(cliente.usuario.email)).toHaveLength(1);
    // Es un turno ya confirmado: los administradores no tienen nada que confirmar.
    expect(await avisosDe(admin.usuario.id)).toHaveLength(0);
  });
});

describe('confirmar una pre-reserva avisa al cliente', () => {
  async function preReserva() {
    const cliente = await crearClienteConVehiculo();
    const res = await (await sesion(cliente.usuario.email)).post('', pedido(cliente));
    await contenedor.eventos.vaciar();
    return { cliente, id: res.body.id as number };
  }

  it('crea la notificación con el horario y manda el correo con el vínculo', async () => {
    const { cliente, id } = await preReserva();
    correos.enviados.length = 0;

    expect((await admin.turnos.post(`/${id}/confirmar`)).status).toBe(200);

    const [aviso] = await avisosDe(cliente.usuario.id);
    expect(aviso).toMatchObject({ tipo: 'turno.confirmado', titulo: 'Turno confirmado' });
    expect(aviso?.cuerpo).toContain('Te esperamos en Taller de prueba');
    const [correo] = correos.para(cliente.usuario.email);
    expect(correo?.asunto).toBe('Turno confirmado');
    expect(correo?.texto).toContain(`Ver en la app: ${APP_URL}/cliente/turnos`);
  });

  it('el correo va a la dirección de contacto del cliente, si la tiene, y no a la de su cuenta', async () => {
    const { cliente, id } = await preReserva();
    await db
      .update(clientes)
      .set({ email: 'contacto@cliente.test' })
      .where(eq(clientes.id, cliente.cliente.id));
    correos.enviados.length = 0;

    await admin.turnos.post(`/${id}/confirmar`);
    await contenedor.eventos.vaciar();

    expect(correos.enviados.map((c) => c.para)).toEqual(['contacto@cliente.test']);
    // La notificación in-app igual va a su cuenta.
    expect(await avisosDe(cliente.usuario.id)).toHaveLength(1);
  });
});

describe('cancelar avisa al cliente', () => {
  it('cancelado por el taller: lleva el motivo', async () => {
    const cliente = await crearClienteConVehiculo();
    const { body } = await admin.turnos.post('', { ...pedido(cliente), clienteId: cliente.cliente.id });
    await contenedor.eventos.vaciar();
    correos.enviados.length = 0;

    const res = await admin.turnos.post(`/${body.id}/cancelar`, { motivo: 'Falta de personal' });
    expect(res.status).toBe(200);

    const avisos = await avisosDe(cliente.usuario.id);
    const cancelado = avisos.find((a) => a.tipo === 'turno.cancelado');
    expect(cancelado?.titulo).toBe('Turno cancelado');
    expect(cancelado?.cuerpo).toContain('El taller canceló tu turno');
    expect(cancelado?.cuerpo).toContain('Motivo: Falta de personal.');
    expect(correos.para(cliente.usuario.email)).toHaveLength(1);
  });

  it('cancelado por el taller sin motivo: no inventa uno', async () => {
    const cliente = await crearClienteConVehiculo();
    const { body } = await admin.turnos.post('', { ...pedido(cliente), clienteId: cliente.cliente.id });

    await admin.turnos.post(`/${body.id}/cancelar`);

    const cancelado = (await avisosDe(cliente.usuario.id)).find((a) => a.tipo === 'turno.cancelado');
    expect(cancelado?.cuerpo).not.toContain('Motivo');
  });

  it('cancelado por el propio cliente: se lo confirma', async () => {
    const cliente = await crearClienteConVehiculo();
    const suyo = await sesion(cliente.usuario.email);
    const { body } = await suyo.post('', pedido(cliente));

    expect((await suyo.post(`/${body.id}/cancelar`)).status).toBe(200);

    const cancelado = (await avisosDe(cliente.usuario.id)).find((a) => a.tipo === 'turno.cancelado');
    expect(cancelado?.cuerpo).toContain('Cancelaste tu turno');
  });

  it('un motivo de más de 300 caracteres se rechaza', async () => {
    const cliente = await crearClienteConVehiculo();
    const { body } = await admin.turnos.post('', { ...pedido(cliente), clienteId: cliente.cliente.id });

    expect((await admin.turnos.post(`/${body.id}/cancelar`, { motivo: 'x'.repeat(301) })).status).toBe(400);
  });
});

describe('reprogramar avisa al cliente', () => {
  it('con el horario nuevo', async () => {
    const cliente = await crearClienteConVehiculo();
    const { body } = await admin.turnos.post('', { ...pedido(cliente), clienteId: cliente.cliente.id });

    expect((await admin.turnos.post(`/${body.id}/reprogramar`, { inicio: iso('14:00') })).status).toBe(200);

    const reprogramado = (await avisosDe(cliente.usuario.id)).find((a) => a.tipo === 'turno.reprogramado');
    expect(reprogramado?.titulo).toBe('Turno reprogramado');
    expect(reprogramado?.cuerpo).toContain('lun 7/1 a las 14:00');
  });
});

describe('clientes que no se pueden avisar por todos los canales', () => {
  async function clienteDeMostrador(email: string | null) {
    const cliente = await crearCliente({ email });
    const vehiculo = await crearVehiculo();
    await crearTitularidad({ clienteId: cliente.id, vehiculoId: vehiculo.id });
    return { cliente, vehiculo };
  }

  it('sin cuenta web pero con email: sólo el correo', async () => {
    const { cliente, vehiculo } = await clienteDeMostrador('mostrador@cliente.test');

    await admin.turnos.post('', {
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso('09:00'),
      clienteId: cliente.id,
    });

    expect(await totalDeNotificaciones()).toBe(0);
    expect(correos.enviados.map((c) => c.para)).toEqual(['mostrador@cliente.test']);
  });

  it('sin cuenta web ni email: no hay a quién avisar y la operación sale bien', async () => {
    const { cliente, vehiculo } = await clienteDeMostrador(null);

    const res = await admin.turnos.post('', {
      vehiculoId: vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: iso('09:00'),
      clienteId: cliente.id,
    });

    expect(res.status).toBe(201);
    expect(await totalDeNotificaciones()).toBe(0);
    expect(correos.enviados).toHaveLength(0);
  });

  it('con cuenta web desactivada: no se le crea la notificación', async () => {
    const cliente = await crearClienteConVehiculo();
    await db.update(usuarios).set({ activo: false }).where(eq(usuarios.id, cliente.usuario.id));

    await admin.turnos.post('', { ...pedido(cliente), clienteId: cliente.cliente.id });

    expect(await totalDeNotificaciones()).toBe(0);
  });
});

describe('las fallas de los avisos no rompen la operación', () => {
  it('con el SMTP caído, el turno se crea y la notificación in-app igual se guarda', async () => {
    correos.falla = new Error('connect ECONNREFUSED');
    const cliente = await crearClienteConVehiculo();

    const res = await (await sesion(cliente.usuario.email)).post('', pedido(cliente));

    expect(res.status).toBe(201);
    expect(await avisosDe(admin.usuario.id)).toHaveLength(1);
    expect(correos.enviados).toHaveLength(0);
  });

  it('un turno que ya no existe cuando el suscriptor lo lee se loguea y no afecta a nadie', async () => {
    contenedor.eventos.publicar({ tipo: 'turno.confirmado', turnoId: 99_999 });

    await expect(contenedor.eventos.vaciar()).resolves.toBeUndefined();
    expect(await totalDeNotificaciones()).toBe(0);
  });
});

describe('un evento sólo sale si la operación se confirmó', () => {
  it('un horario ocupado (409) no avisa a nadie', async () => {
    const a = await crearClienteConVehiculo();
    const b = await crearClienteConVehiculo();
    // Con 2 puestos se llenan los dos antes de que el tercero choque.
    await admin.turnos.post('', { ...pedido(a), clienteId: a.cliente.id });
    await admin.turnos.post('', { ...pedido(b), clienteId: b.cliente.id });
    const c = await crearClienteConVehiculo();
    await contenedor.eventos.vaciar();
    const antes = await totalDeNotificaciones();
    const correosAntes = correos.enviados.length;

    const res = await admin.turnos.post('', { ...pedido(c), clienteId: c.cliente.id });

    expect(res.status).toBe(409);
    expect(await totalDeNotificaciones()).toBe(antes);
    expect(correos.enviados).toHaveLength(correosAntes);
  });

  it('una transición inválida (422) no avisa a nadie', async () => {
    const cliente = await crearClienteConVehiculo();
    const { body } = await admin.turnos.post('', { ...pedido(cliente), clienteId: cliente.cliente.id });
    await contenedor.eventos.vaciar();
    const antes = await totalDeNotificaciones();
    const correosAntes = correos.enviados.length;

    expect((await admin.turnos.post(`/${body.id}/confirmar`)).status).toBe(422);

    expect(await totalDeNotificaciones()).toBe(antes);
    expect(correos.enviados).toHaveLength(correosAntes);
  });

  it('una cancelación fuera de plazo (422) del cliente no avisa a nadie', async () => {
    const cliente = await crearClienteConVehiculo();
    const suyo = await sesion(cliente.usuario.email);
    const { body } = await suyo.post('', pedido(cliente));
    await contenedor.eventos.vaciar();
    ahora = local(LUNES, '08:30');
    const antes = await totalDeNotificaciones();

    expect((await suyo.post(`/${body.id}/cancelar`)).status).toBe(422);

    expect(await totalDeNotificaciones()).toBe(antes);
  });

  it('una reprogramación a un horario que no se ofrece (409) no avisa a nadie', async () => {
    const cliente = await crearClienteConVehiculo();
    const { body } = await admin.turnos.post('', { ...pedido(cliente), clienteId: cliente.cliente.id });
    await contenedor.eventos.vaciar();
    const antes = await totalDeNotificaciones();

    expect((await admin.turnos.post(`/${body.id}/reprogramar`, { inicio: iso('09:15') })).status).toBe(409);

    expect(await totalDeNotificaciones()).toBe(antes);
  });

  it('un turno ajeno que un cliente intenta cancelar (404) no avisa a nadie', async () => {
    const yo = await crearClienteConVehiculo();
    const ajeno = await crearTurno({
      puestoId: agenda.puestos[0]?.id,
      rango: { inicio: local(LUNES, '09:00'), fin: local(LUNES, '10:00') },
    });

    expect((await (await sesion(yo.usuario.email)).post(`/${ajeno.id}/cancelar`)).status).toBe(404);

    expect(await totalDeNotificaciones()).toBe(0);
  });
});
