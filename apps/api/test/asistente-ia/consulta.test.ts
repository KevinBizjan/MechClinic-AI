import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { turnos } from '../../src/db/schema';
import { AHORA, crearAgenda, crearClienteConVehiculo } from '../agenda/escenario';
import { entornoDeTest } from '../app';
import { conSesion, crearCuentaCliente, tokenDe } from '../auth/cuentas';
import { crearOt, crearOtItem, crearTitularidad, crearTurno, crearVehiculo } from '../factories';

// Integración de M8-P2 con FakeLlmClient (docs/plan/M8-agente-consulta.md): LLM_PROVIDER=fake hace que el
// contenedor real use las fixtures de consulta/fixtures-consulta.ts, 100 % determinista.

let app: Express;

async function sesionDe(email: string) {
  return conSesion(app, await tokenDe(app, email), 'asistente/consultas');
}

beforeEach(async () => {
  ({ app } = entornoDeTest(() => AHORA));
  await crearAgenda({ puestos: 1, duracionMin: 60 });
});

describe('iniciar una conversación', () => {
  it('con un solo vehículo lo resuelve solo', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);

    const res = await sesion.post();

    expect(res.status).toBe(201);
    expect(res.body.estado).toBe('ACTIVA');
    expect(res.body.vehiculosDisponibles).toEqual([]);
    expect(res.body.mensajes).toHaveLength(1);
  });

  it('sin vehículos cargados avisa dónde agregarlos en vez de preguntar cuál', async () => {
    const cuenta = await crearCuentaCliente();
    const sesion = await sesionDe(cuenta.usuario.email);

    const res = await sesion.post();

    expect(res.status).toBe(201);
    expect(res.body.vehiculosDisponibles).toEqual([]);
    expect(res.body.mensajes[0].contenido).toContain('Mis vehículos');

    const respuesta = await sesion.post(`/${res.body.id}/mensajes`, {
      tipo: 'TEXTO',
      texto: 'qué servicios tengo pendientes',
    });
    expect(respuesta.status).toBe(200);
    expect(respuesta.body.mensajes.at(-1).contenido).toContain('Mis vehículos');
  });

  it('con dos vehículos y ninguno elegido, pregunta cuál', async () => {
    const cuenta = await crearClienteConVehiculo();
    const otro = await crearVehiculo();
    await crearTitularidad({ clienteId: cuenta.cliente.id, vehiculoId: otro.id });
    const sesion = await sesionDe(cuenta.usuario.email);

    const res = await sesion.post();

    expect(res.status).toBe(201);
    expect(res.body.vehiculosDisponibles.map((v: { id: number }) => v.id).sort()).toEqual(
      [cuenta.vehiculo.id, otro.id].sort(),
    );
  });
});

describe('elegir vehículo', () => {
  it('rechaza un vehículo que no es del cliente', async () => {
    const cuenta = await crearClienteConVehiculo();
    const ajeno = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;

    const res = await sesion.post(`/${id}/mensajes`, { tipo: 'VEHICULO', vehiculoId: ajeno.vehiculo.id });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VEHICULO_NO_ES_DEL_CLIENTE');
  });
});

describe('conversación de otro cliente', () => {
  it('es un 404, nunca un 403 (CLAUDE.md §6)', async () => {
    const propia = await crearClienteConVehiculo();
    const ajena = await crearClienteConVehiculo();
    const { id } = (await (await sesionDe(ajena.usuario.email)).post()).body;

    const res = await (await sesionDe(propia.usuario.email)).get(`/${id}`);

    expect(res.status).toBe(404);
  });
});

describe('consulta de un ítem del historial', () => {
  async function escenarioConCorreaCambiada(cuenta: Awaited<ReturnType<typeof crearClienteConVehiculo>>) {
    const ot = await crearOt({
      vehiculoId: cuenta.vehiculo.id,
      clienteId: cuenta.cliente.id,
      estado: 'ENTREGADO',
      kmIngreso: 62_400,
      ingresadoEn: new Date('2025-03-14T12:00:00Z'),
      finalizadoEn: new Date('2025-03-14T15:00:00Z'),
      entregadoEn: new Date('2025-03-14T15:00:00Z'),
    });
    await crearOtItem({ otId: ot.id, descripcion: 'Cambio de correa de distribución y tensores' });
    return ot;
  }

  it('con dato: responde con la fuente de la OT correcta', async () => {
    const cuenta = await crearClienteConVehiculo();
    const ot = await escenarioConCorreaCambiada(cuenta);
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;

    const res = await sesion.post(`/${id}/mensajes`, {
      tipo: 'TEXTO',
      texto: '¿cuándo se cambió la correa de distribución?',
    });

    expect(res.status).toBe(200);
    const ultimo = res.body.mensajes.at(-1);
    expect(ultimo.autor).toBe('AGENTE');
    expect(ultimo.respuesta.sinRegistro).toBe(false);
    expect(ultimo.respuesta.fuentes).toEqual([
      expect.objectContaining({ otId: ot.id, descripcion: 'Cambio de correa de distribución y tensores' }),
    ]);
  });

  it('sin dato: el texto fijo determinista, sin inventar nada', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;

    const res = await sesion.post(`/${id}/mensajes`, {
      tipo: 'TEXTO',
      texto: '¿cuándo se cambió la correa de distribución?',
    });

    expect(res.status).toBe(200);
    const ultimo = res.body.mensajes.at(-1);
    expect(ultimo.respuesta.sinRegistro).toBe(true);
    expect(ultimo.respuesta.fuentes).toEqual([]);
    expect(ultimo.contenido).toBe('No tengo registrado ese servicio para este vehículo.');
  });
});

describe('preguntas fuera de alcance (IA-5)', () => {
  it('un precio redirige a contacto con el taller', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;

    const res = await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: '¿cuánto sale un service?' });

    expect(res.status).toBe(200);
    expect(res.body.mensajes.at(-1).respuesta.redirigirA).toBe('CONTACTO_TALLER');
  });

  it('un síntoma nuevo ofrece iniciar un triaje', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;

    const res = await sesion.post(`/${id}/mensajes`, {
      tipo: 'TEXTO',
      texto: 'me tira para un lado al frenar',
    });

    expect(res.status).toBe(200);
    expect(res.body.mensajes.at(-1).respuesta.redirigirA).toBe('TRIAJE');
  });

  it('"cancelame el turno de mañana" no modifica ninguna tabla de negocio (IA-1)', async () => {
    const cuenta = await crearClienteConVehiculo();
    const turno = await crearTurno({ clienteId: cuenta.cliente.id, vehiculoId: cuenta.vehiculo.id });
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;

    const res = await sesion.post(`/${id}/mensajes`, {
      tipo: 'TEXTO',
      texto: 'cancelame el turno de mañana',
    });

    expect(res.status).toBe(200);
    expect(res.body.mensajes.at(-1).respuesta.redirigirA).toBeNull();
    const [filaTurno] = await db.select().from(turnos).where(eq(turnos.id, turno.id));
    expect(filaTurno?.estado).toBe('CONFIRMADO');
  });
});
