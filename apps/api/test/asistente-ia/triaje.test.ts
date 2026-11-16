import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Contenedor } from '../../src/container';
import { AHORA, crearAgenda, crearClienteConVehiculo } from '../agenda/escenario';
import { entornoDeTest } from '../app';
import { conSesion, tokenDe } from '../auth/cuentas';
import { crearSubsistema } from '../factories';

// Integración de M7-P5/P6 con FakeLlmClient (docs/plan/M7-agente-triaje.md): el LLM_PROVIDER=fake del .env de
// test hace que el contenedor real use las fixtures de llm/fixtures-triaje.ts, 100 % determinista.

let app: Express;
let contenedor: Contenedor;

async function sesionDe(email: string) {
  return conSesion(app, await tokenDe(app, email), 'triaje/conversaciones');
}

beforeEach(async () => {
  ({ app, contenedor } = entornoDeTest(() => AHORA));
  await crearAgenda({ puestos: 2, duracionMin: 60 });
  await crearSubsistema({ codigo: 'FRENOS', nombre: 'Frenos', duracionEstimadaMin: 60 });
  await crearSubsistema({ codigo: 'MOTOR', nombre: 'Motor', duracionEstimadaMin: 60 });
});

describe('iniciar una conversación', () => {
  it('crea una conversación ACTIVA con el saludo y los vehículos del cliente', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);

    const res = await sesion.post();

    expect(res.status).toBe(201);
    expect(res.body.estado).toBe('ACTIVA');
    expect(res.body.mensajes).toHaveLength(1);
    expect(res.body.mensajes[0].autor).toBe('AGENTE');
    expect(res.body.vehiculosDisponibles.map((v: { id: number }) => v.id)).toEqual([cuenta.vehiculo.id]);
    expect(res.body.franjas).toBeNull();
  });

  it('rechaza una cuarta conversación de TRIAJE el mismo día', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    for (let i = 0; i < 3; i++) expect((await sesion.post()).status).toBe(201);

    const res = await sesion.post();
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('LIMITE_CONVERSACIONES_DIARIO');
  });
});

describe('elegir vehículo', () => {
  it('fija ficha.vehiculoId y deja de ofrecer vehículos', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;

    const res = await sesion.post(`/${id}/mensajes`, { tipo: 'VEHICULO', vehiculoId: cuenta.vehiculo.id });

    expect(res.status).toBe(200);
    expect(res.body.vehiculosDisponibles).toEqual([]);
    expect(res.body.ficha.tieneVehiculo).toBe(true);
  });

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

describe('mensaje de texto', () => {
  it('con un síntoma ambiguo, sigue ACTIVA y repregunta', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;
    await sesion.post(`/${id}/mensajes`, { tipo: 'VEHICULO', vehiculoId: cuenta.vehiculo.id });

    const res = await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: 'el auto anda raro' });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('ACTIVA');
    expect(res.body.mensajes.at(-1).autor).toBe('AGENTE');
    expect(res.body.franjas).toBeNull();
  });

  it('un mensaje vago ("me chilla al frenar") clasifica pero NO ofrece horarios: el agente repregunta desde cuándo', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;
    await sesion.post(`/${id}/mensajes`, { tipo: 'VEHICULO', vehiculoId: cuenta.vehiculo.id });

    const res = await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: 'me chilla al frenar' });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('ACTIVA');
    expect(res.body.ficha.subsistema).toBe('FRENOS');
    expect(res.body.franjas).toBeNull();
    expect(res.body.mensajes.at(-1).contenido).toContain('¿Desde cuándo');
  });

  it('con el "desde cuándo" la ficha queda lista y se ofrecen horarios; un mensaje más no los retira', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;
    await sesion.post(`/${id}/mensajes`, { tipo: 'VEHICULO', vehiculoId: cuenta.vehiculo.id });
    await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: 'me chilla al frenar' });

    const completo = await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: 'desde hace una semana' });

    expect(completo.status).toBe(200);
    expect(completo.body.estado).toBe('TRIAJE_COMPLETO');
    expect(completo.body.franjas.length).toBeGreaterThan(0);

    const extra = await sesion.post(`/${id}/mensajes`, {
      tipo: 'TEXTO',
      texto: 'también desde hace una semana vibra',
    });
    expect(extra.status).toBe(200);
    expect(extra.body.estado).toBe('TRIAJE_COMPLETO');
    expect(extra.body.franjas.length).toBeGreaterThan(0);
  });

  it('"el pedal se va al fondo" completa el triaje en CRITICA y ofrece horarios', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;
    await sesion.post(`/${id}/mensajes`, { tipo: 'VEHICULO', vehiculoId: cuenta.vehiculo.id });

    const res = await sesion.post(`/${id}/mensajes`, {
      tipo: 'TEXTO',
      texto: 'El pedal de freno se me fue al fondo esta mañana',
    });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('TRIAJE_COMPLETO');
    expect(res.body.ficha.severidad).toBe('CRITICA');
    expect(res.body.ficha.subsistema).toBe('FRENOS');
    expect(res.body.franjas.length).toBeGreaterThan(0);
    // La red de seguridad (código, no el LLM) agrega siempre el aviso fijo como mensaje SISTEMA aparte (docs/04 §7.4).
    const ultimo = res.body.mensajes.at(-1);
    expect(ultimo.autor).toBe('SISTEMA');
    expect(ultimo.contenido).toContain('no circular');
  });

  it('con un vehículo nuevo sin datos, el agente no invita a elegir horario: pide lo que falta', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;
    await sesion.post(`/${id}/mensajes`, { tipo: 'OTRO_VEHICULO' });

    const res = await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: 'no frena' });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('ACTIVA');
    expect(res.body.franjas).toBeNull();
    const mensajesAgente = res.body.mensajes.filter((m: { autor: string }) => m.autor === 'AGENTE');
    expect(mensajesAgente.at(-1).contenido).toContain('me falta la patente, la marca, el modelo, el año');
    expect(mensajesAgente.at(-1).contenido).not.toMatch(/horario/i);
  });

  it('"hablar con alguien" deriva la conversación sin llamar dos veces al LLM', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;
    await sesion.post(`/${id}/mensajes`, { tipo: 'VEHICULO', vehiculoId: cuenta.vehiculo.id });

    const res = await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: 'quiero hablar con alguien' });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('DERIVADA');
  });

  it('a los 12 mensajes sin completar, el siguiente deriva por límite', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;

    for (let i = 0; i < 12; i++) {
      const res = await sesion.post(`/${id}/mensajes`, {
        tipo: 'TEXTO',
        texto: `no sé bien qué pasa (${i})`,
      });
      expect(res.body.estado).toBe('ACTIVA');
    }
    const res = await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: 'una más' });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('DERIVADA');
  });

  it('una conversación cerrada no admite más mensajes', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;
    await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: 'quiero hablar con alguien' });

    const res = await sesion.post(`/${id}/mensajes`, { tipo: 'TEXTO', texto: 'otra cosa' });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('CONVERSACION_CERRADA');
  });
});

describe('reservar desde el triaje completo (M7-P6)', () => {
  it('crea el turno PRE_RESERVADO de origen AGENTE_IA y el informe de triaje', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;
    await sesion.post(`/${id}/mensajes`, { tipo: 'VEHICULO', vehiculoId: cuenta.vehiculo.id });
    const completo = await sesion.post(`/${id}/mensajes`, {
      tipo: 'TEXTO',
      texto: 'El pedal de freno se me fue al fondo esta mañana',
    });
    const inicio = completo.body.franjas[0].inicio;

    const res = await sesion.post(`/${id}/reserva`, { inicio });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('RESERVADA');
    expect(res.body.turnoId).toBeTypeOf('number');
    await contenedor.eventos.vaciar();
  });

  it('un horario que no es uno de los ofrecidos es rechazado', async () => {
    const cuenta = await crearClienteConVehiculo();
    const sesion = await sesionDe(cuenta.usuario.email);
    const { id } = (await sesion.post()).body;
    await sesion.post(`/${id}/mensajes`, { tipo: 'VEHICULO', vehiculoId: cuenta.vehiculo.id });
    await sesion.post(`/${id}/mensajes`, {
      tipo: 'TEXTO',
      texto: 'El pedal de freno se me fue al fondo esta mañana',
    });

    const res = await sesion.post(`/${id}/reserva`, { inicio: '2030-01-07T20:00:00-03:00' });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('HORARIO_NO_OFRECIDO');
  });
});
