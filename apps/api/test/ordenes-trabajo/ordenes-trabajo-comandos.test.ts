import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { ordenesTrabajo, otHistorialEstados, otInspeccionesIngreso, turnos } from '../../src/db/schema';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import {
  crearEmpleado,
  crearItemPresupuesto,
  crearOt,
  crearOtItem,
  crearPresupuesto,
  crearRenglon,
  crearTurno,
  dia,
} from '../factories';

let app: Express;
let admin: ReturnType<typeof conSesion>;
let mecanico: ReturnType<typeof conSesion>;
let adminUsuarioId: number;
let mecanicoUsuarioId: number;

type Sesion = ReturnType<typeof conSesion>;
const sesionDe = async (email: string): Promise<Sesion> =>
  conSesion(app, await tokenDe(app, email), 'ordenes-trabajo');

beforeEach(async () => {
  app = appDeTest();
  const cuentaAdmin = await crearCuentaEmpleado('ADMIN');
  adminUsuarioId = cuentaAdmin.usuario.id;
  admin = conSesion(app, await tokenDe(app, cuentaAdmin.usuario.email), 'ordenes-trabajo');
  const cuentaMecanico = await crearCuentaEmpleado('MECANICO');
  mecanicoUsuarioId = cuentaMecanico.usuario.id;
  mecanico = conSesion(app, await tokenDe(app, cuentaMecanico.usuario.email), 'ordenes-trabajo');
});

async function guardada(id: number) {
  const [fila] = await db.select().from(ordenesTrabajo).where(eq(ordenesTrabajo.id, id));
  if (!fila) throw new Error(`No existe la OT ${id}.`);
  return fila;
}

async function turnoGuardado(id: number) {
  const [fila] = await db.select().from(turnos).where(eq(turnos.id, id));
  if (!fila) throw new Error(`No existe el turno ${id}.`);
  return fila;
}

async function historialDe(otId: number) {
  return db.select().from(otHistorialEstados).where(eq(otHistorialEstados.otId, otId));
}

describe('comandos de la OT: permisos', () => {
  it('sin token responde 401 en todos los comandos', async () => {
    const ot = await crearOt();
    for (const comando of ['pausar-espera-repuestos', 'reanudar', 'finalizar', 'entregar', 'cancelar']) {
      expect((await request(app).post(`/api/v1/ordenes-trabajo/${ot.id}/${comando}`).send({})).status).toBe(
        401,
      );
    }
  });

  it('un MECANICO no entrega ni cancela; un ADMIN no pausa, reanuda ni finaliza', async () => {
    const ot = await crearOt({ estado: 'EN_REPARACION' });

    expect((await mecanico.post(`/${ot.id}/entregar`)).status).toBe(403);
    expect((await mecanico.post(`/${ot.id}/cancelar`, { motivo: 'x' })).status).toBe(403);
    expect((await admin.post(`/${ot.id}/pausar-espera-repuestos`, { motivo: 'x' })).status).toBe(403);
    expect((await admin.post(`/${ot.id}/reanudar`)).status).toBe(403);
    expect((await admin.post(`/${ot.id}/finalizar`)).status).toBe(403);
  });

  it('un CLIENTE no ejecuta ningún comando', async () => {
    const { cliente } = await crearCuentaCliente();
    const ot = await crearOt({ clienteId: cliente.id, estado: 'EN_REPARACION' });
    const sesion = await sesionDe((await crearCuentaCliente()).usuario.email);

    for (const comando of ['pausar-espera-repuestos', 'reanudar', 'finalizar', 'entregar', 'cancelar']) {
      expect((await sesion.post(`/${ot.id}/${comando}`, { motivo: 'x' })).status).toBe(403);
    }
  });
});

describe('pausar-espera-repuestos y reanudar (MECANICO, OT-3)', () => {
  it('pausa una OT EN_REPARACION con el motivo en el historial, y reanuda de vuelta', async () => {
    const ot = await crearOt({ estado: 'EN_REPARACION' });

    const pausada = await mecanico.post(`/${ot.id}/pausar-espera-repuestos`, {
      motivo: 'Falta la correa de distribución',
    });

    expect(pausada.status).toBe(200);
    expect(pausada.body.estado).toBe('ESPERA_REPUESTOS');
    expect(pausada.body.historialEstados.at(-1)).toMatchObject({
      estadoAnterior: 'EN_REPARACION',
      estadoNuevo: 'ESPERA_REPUESTOS',
      usuarioId: mecanicoUsuarioId,
      nota: 'Falta la correa de distribución',
    });

    const reanudada = await mecanico.post(`/${ot.id}/reanudar`);
    expect(reanudada.status).toBe(200);
    expect(reanudada.body.estado).toBe('EN_REPARACION');
  });

  it('suma la fecha estimada a la nota cuando se envía', async () => {
    const ot = await crearOt({ estado: 'EN_REPARACION' });

    const res = await mecanico.post(`/${ot.id}/pausar-espera-repuestos`, {
      motivo: 'Falta el repuesto',
      fechaEstimada: '2030-02-01',
    });

    expect(res.body.historialEstados.at(-1).nota).toBe(
      'Falta el repuesto (repuesto estimado para 2030-02-01)',
    );
  });

  it('pausar sin motivo responde 400; pausar algo que no está EN_REPARACION responde 422', async () => {
    const pendiente = await crearOt();

    expect((await mecanico.post(`/${pendiente.id}/pausar-espera-repuestos`, {})).status).toBe(400);
    const res = await mecanico.post(`/${pendiente.id}/pausar-espera-repuestos`, { motivo: 'x' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('REGLA_VIOLADA');
  });

  it('reanudar algo que no está ESPERA_REPUESTOS responde 422', async () => {
    const ot = await crearOt({ estado: 'EN_REPARACION' });

    const res = await mecanico.post(`/${ot.id}/reanudar`);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('REGLA_VIOLADA');
  });
});

describe('finalizar (MECANICO, OT-4)', () => {
  it('un paso directo de ESPERA_REPUESTOS a FINALIZADO responde 422, nunca se salta EN_REPARACION', async () => {
    const ot = await crearOt({ estado: 'ESPERA_REPUESTOS' });

    const res = await mecanico.post(`/${ot.id}/finalizar`);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('REGLA_VIOLADA');
    expect((await guardada(ot.id)).estado).toBe('ESPERA_REPUESTOS');
  });

  it('finaliza una OT EN_REPARACION, con finalizadoEn y el turno en COMPLETADO', async () => {
    const turno = await crearTurno({ estado: 'INGRESADO' });
    const ot = await crearOt({ estado: 'EN_REPARACION', turnoId: turno.id });

    const res = await mecanico.post(`/${ot.id}/finalizar`);

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('FINALIZADO');
    expect(res.body.finalizadoEn).not.toBeNull();
    expect((await turnoGuardado(turno.id)).estado).toBe('COMPLETADO');
  });

  it('no se puede finalizar con un renglón aprobado que no tiene su ot_item (OT-4)', async () => {
    const ot = await crearOt({ estado: 'EN_REPARACION' });
    const mecanicoEmpleado = await crearEmpleado();
    const presupuesto = await crearPresupuesto({ otId: ot.id, mecanicoId: mecanicoEmpleado.id });
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id, decision: 'APROBADO' });
    await crearItemPresupuesto({ renglonId: renglon.id });

    const res = await mecanico.post(`/${ot.id}/finalizar`);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('ITEMS_APROBADOS_SIN_EJECUTAR');
    expect((await guardada(ot.id)).estado).toBe('EN_REPARACION');
  });

  it('finaliza si cada ítem aprobado ya tiene su ot_item cargado', async () => {
    const ot = await crearOt({ estado: 'EN_REPARACION' });
    const mecanicoEmpleado = await crearEmpleado();
    const presupuesto = await crearPresupuesto({ otId: ot.id, mecanicoId: mecanicoEmpleado.id });
    const renglon = await crearRenglon({ presupuestoId: presupuesto.id, decision: 'APROBADO' });
    const item = await crearItemPresupuesto({ renglonId: renglon.id });
    await crearOtItem({ otId: ot.id, presupuestoItemId: item.id });

    const res = await mecanico.post(`/${ot.id}/finalizar`);

    expect(res.status).toBe(200);
  });

  it('una OT sin turno finaliza sin tocar ningún turno', async () => {
    const ot = await crearOt({ estado: 'EN_REPARACION' });

    expect((await mecanico.post(`/${ot.id}/finalizar`)).status).toBe(200);
  });

  it('una OT inexistente responde 404; un id inválido, 400', async () => {
    expect((await mecanico.post('/99999/finalizar')).status).toBe(404);
    expect((await mecanico.post('/abc/finalizar')).status).toBe(400);
  });
});

describe('entregar (ADMIN, OT-5)', () => {
  it('entrega una OT FINALIZADO, con entregadoEn', async () => {
    // `entregar` sella `entregadoEn` con el reloj real (`new Date()`): a diferencia de otros tests, estas
    // fechas no pueden ser el 2030 fijo de `dia()`, o quedarían después de ese "ahora" real (ck_ot_cronologia).
    const ot = await crearOt({
      estado: 'FINALIZADO',
      ingresadoEn: new Date(Date.now() - 2000),
      finalizadoEn: new Date(Date.now() - 1000),
    });

    const res = await admin.post(`/${ot.id}/entregar`);

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('ENTREGADO');
    expect(res.body.entregadoEn).not.toBeNull();
  });

  it.each(['PENDIENTE', 'EN_REPARACION', 'ESPERA_REPUESTOS'] as const)(
    'no se puede entregar una OT %s',
    async (estado) => {
      const ot = await crearOt({ estado });

      const res = await admin.post(`/${ot.id}/entregar`);

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('REGLA_VIOLADA');
    },
  );
});

describe('cancelar (ADMIN)', () => {
  it('cancela una OT PENDIENTE con el motivo en el historial', async () => {
    const ot = await crearOt();

    const res = await admin.post(`/${ot.id}/cancelar`, { motivo: 'El cliente desistió' });

    expect(res.status).toBe(200);
    expect(res.body.estado).toBe('CANCELADA');
    expect(res.body.historialEstados.at(-1)).toMatchObject({
      estadoNuevo: 'CANCELADA',
      usuarioId: adminUsuarioId,
      nota: 'El cliente desistió',
    });
  });

  it('cancelar una OT que viene de un turno INGRESADO cancela también el turno', async () => {
    const turno = await crearTurno({ estado: 'INGRESADO' });
    const ot = await crearOt({ turnoId: turno.id });

    const res = await admin.post(`/${ot.id}/cancelar`, { motivo: 'El cliente desistió' });

    expect(res.status).toBe(200);
    expect((await turnoGuardado(turno.id)).estado).toBe('CANCELADO');
  });

  it('cancelar sin motivo responde 400', async () => {
    const ot = await crearOt();

    expect((await admin.post(`/${ot.id}/cancelar`, {})).status).toBe(400);
  });

  it('sólo se cancela desde PENDIENTE', async () => {
    const ot = await crearOt({ estado: 'EN_REPARACION' });

    const res = await admin.post(`/${ot.id}/cancelar`, { motivo: 'x' });

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('REGLA_VIOLADA');
  });
});

describe('historial de estados', () => {
  it('cada transición queda registrada, en orden, con su usuario', async () => {
    const ot = await crearOt({ estado: 'EN_REPARACION' });

    await mecanico.post(`/${ot.id}/pausar-espera-repuestos`, { motivo: 'Falta repuesto' });
    await mecanico.post(`/${ot.id}/reanudar`);
    await mecanico.post(`/${ot.id}/finalizar`);
    await admin.post(`/${ot.id}/entregar`);

    const historial = await historialDe(ot.id);
    expect(historial.map((h) => h.estadoNuevo)).toEqual([
      'ESPERA_REPUESTOS',
      'EN_REPARACION',
      'FINALIZADO',
      'ENTREGADO',
    ]);
  });
});

describe('PUT /ordenes-trabajo/:id/estado-motor (ADMIN, MECANICO; OT-7)', () => {
  const LECTURA = {
    temperaturaRefrigeranteC: 90,
    presionAceiteBar: 3.5,
    voltajeBateriaV: 12.6,
    codigosObd: [],
  };

  it('un CLIENTE no puede cargarlo', async () => {
    const { cliente } = await crearCuentaCliente();
    const ot = await crearOt({ clienteId: cliente.id });
    const sesion = await sesionDe((await crearCuentaCliente()).usuario.email);

    expect((await sesion.put(`/${ot.id}/estado-motor`, LECTURA)).status).toBe(403);
  });

  it('el MECANICO la crea y el ADMIN la corrige (ON CONFLICT DO UPDATE)', async () => {
    const ot = await crearOt();

    const creada = await mecanico.put(`/${ot.id}/estado-motor`, LECTURA);
    expect(creada.status).toBe(200);
    expect(creada.body).toMatchObject({
      temperaturaRefrigerante: { valor: 90, enRango: true },
      presionAceite: { valor: 3.5, enRango: true },
      voltajeBateria: { valor: 12.6, enRango: true },
      codigosObd: [],
    });

    const corregida = await admin.put(`/${ot.id}/estado-motor`, { ...LECTURA, voltajeBateriaV: 11.0 });
    expect(corregida.status).toBe(200);
    expect(corregida.body.voltajeBateria).toEqual({ valor: 11, enRango: false });
    expect((await db.select().from(otInspeccionesIngreso)).length).toBe(1);
  });

  it('una presión de 12 bar responde 400 (fuera del rango físico, no del operativo)', async () => {
    const ot = await crearOt();

    const res = await mecanico.put(`/${ot.id}/estado-motor`, { ...LECTURA, presionAceiteBar: 12 });

    expect(res.status).toBe(400);
  });

  it('un voltaje fuera del rango operativo se acepta: sólo queda enRango=false', async () => {
    const ot = await crearOt();

    const res = await mecanico.put(`/${ot.id}/estado-motor`, { ...LECTURA, voltajeBateriaV: 10 });

    expect(res.status).toBe(200);
    expect(res.body.voltajeBateria).toEqual({ valor: 10, enRango: false });
  });

  it('un código OBD repetido responde 400', async () => {
    const ot = await crearOt();

    const res = await mecanico.put(`/${ot.id}/estado-motor`, { ...LECTURA, codigosObd: ['P0810', 'p0810'] });

    expect(res.status).toBe(400);
  });

  it.each(['ENTREGADO', 'CANCELADA'] as const)(
    'no se puede modificar el estado del motor de una OT %s',
    async (estado) => {
      const fechas =
        estado === 'ENTREGADO' ? { ingresadoEn: dia(1), finalizadoEn: dia(2), entregadoEn: dia(3) } : {};
      const ot = await crearOt({ estado, ...fechas });

      const res = await mecanico.put(`/${ot.id}/estado-motor`, LECTURA);

      expect(res.status).toBe(422);
      expect(res.body.code).toBe('REGLA_VIOLADA');
    },
  );

  it('una OT inexistente responde 404', async () => {
    expect((await mecanico.put('/99999/estado-motor', LECTURA)).status).toBe(404);
  });
});

describe('GET /ordenes-trabajo/:id: estadoMotor sólo para ADMIN y MECANICO', () => {
  it('el GET de un CLIENTE no incluye estadoMotor, aunque esté cargado', async () => {
    const { usuario, cliente } = await crearCuentaCliente();
    const ot = await crearOt({ clienteId: cliente.id });
    await admin.put(`/${ot.id}/estado-motor`, {
      temperaturaRefrigeranteC: 90,
      presionAceiteBar: 3.5,
      voltajeBateriaV: 12.6,
      codigosObd: [],
    });
    const sesion = await sesionDe(usuario.email);

    const res = await sesion.get(`/${ot.id}`);

    expect(res.status).toBe(200);
    expect('estadoMotor' in res.body).toBe(false);
  });

  it('el ADMIN y el MECANICO ven null si no se cargó, y la lectura si se cargó', async () => {
    const sinCargar = await crearOt();
    const conCarga = await crearOt();
    await admin.put(`/${conCarga.id}/estado-motor`, {
      temperaturaRefrigeranteC: 90,
      presionAceiteBar: 3.5,
      voltajeBateriaV: 12.6,
      codigosObd: ['P0810'],
    });

    expect((await admin.get(`/${sinCargar.id}`)).body.estadoMotor).toBeNull();
    expect((await mecanico.get(`/${conCarga.id}`)).body.estadoMotor).toMatchObject({
      codigosObd: ['P0810'],
    });
  });
});
