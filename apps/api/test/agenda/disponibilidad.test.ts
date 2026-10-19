import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { bloqueosAgenda, configuracionTaller, turnos } from '../../src/db/schema';
import { finDelDia, inicioDelDia } from '../../src/shared/time';
import { appDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import { crearPuesto, crearSubsistema, crearTurno, crearUsuario } from '../factories';
import { AHORA, crearAgenda, DOMINGO, LUNES, local, MARTES, ZONA } from './escenario';

let ahora = AHORA;
let app: Express;
let agenda: Awaited<ReturnType<typeof crearAgenda>>;
let consultar: (consulta: string) => request.Test;

const MANANA_DE_60 = ['08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00'];
const TARDE_DE_60 = ['14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00'];

const formatoHora = new Intl.DateTimeFormat('en-GB', {
  timeZone: ZONA,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const horas = (franjas: { inicio: string }[]) => franjas.map((f) => formatoHora.format(new Date(f.inicio)));

async function conectarComo(rol: 'ADMIN' | 'MECANICO' | 'CLIENTE') {
  const cuenta = rol === 'CLIENTE' ? await crearCuentaCliente() : await crearCuentaEmpleado(rol);
  const sesion = conSesion(app, await tokenDe(app, cuenta.usuario.email), 'disponibilidad');
  return (consulta: string) => sesion.get(consulta);
}

beforeEach(async () => {
  ahora = AHORA;
  app = appDeTest({}, () => ahora);
  agenda = await crearAgenda({ puestos: 1, duracionMin: 60 });
  consultar = await conectarComo('ADMIN');
});

const dia = (fecha = LUNES, extra = '') => `?desde=${fecha}&subsistemaId=${agenda.subsistema.id}${extra}`;

describe('GET /api/v1/disponibilidad', () => {
  it('sin token responde 401', async () => {
    expect((await request(app).get(`/api/v1/disponibilidad${dia()}`)).status).toBe(401);
  });

  it.each(['ADMIN', 'MECANICO', 'CLIENTE'] as const)('un %s consulta los horarios', async (rol) => {
    const res = await (await conectarComo(rol))(dia());

    expect(res.status).toBe(200);
    expect(horas(res.body)).toEqual([...MANANA_DE_60, ...TARDE_DE_60]);
  });

  it('ofrece un inicio cada media hora con la duración del subsistema y sin mostrar el puesto', async () => {
    const res = await consultar(dia());

    expect(res.body[0]).toEqual({
      inicio: '2030-01-07T11:00:00.000Z',
      fin: '2030-01-07T12:00:00.000Z',
      puestosLibres: 1,
    });
  });

  it('la duración sale del subsistema: uno de 2 horas ofrece menos horarios', async () => {
    const largo = await crearSubsistema({ duracionEstimadaMin: 120 });

    const res = await consultar(`?desde=${LUNES}&subsistemaId=${largo.id}`);

    expect(horas(res.body)).toEqual([
      '08:00',
      '08:30',
      '09:00',
      '09:30',
      '10:00',
      '14:00',
      '14:30',
      '15:00',
      '15:30',
      '16:00',
    ]);
    expect(res.body[0].fin).toBe('2030-01-07T13:00:00.000Z');
  });

  it('una duración que no es múltiplo de la granularidad se redondea hacia arriba', async () => {
    const raro = await crearSubsistema({ duracionEstimadaMin: 45 });

    const res = await consultar(`?desde=${LUNES}&subsistemaId=${raro.id}`);

    expect(res.body[0].fin).toBe('2030-01-07T12:00:00.000Z');
  });

  it('cuenta los puestos libres de cada horario', async () => {
    await crearPuesto({ codigo: 'E2', orden: 2 });
    await crearTurno({
      puestoId: agenda.puestos[0]?.id,
      rango: { inicio: local(LUNES, '09:00'), fin: local(LUNES, '10:00') },
    });

    const res = await consultar(dia());

    const porHora = Object.fromEntries(
      res.body.map((f: { inicio: string; puestosLibres: number }) => [
        formatoHora.format(new Date(f.inicio)),
        f.puestosLibres,
      ]),
    );
    expect(porHora['08:00']).toBe(2);
    expect(porHora['09:00']).toBe(1);
    expect(porHora['10:00']).toBe(2);
  });

  it('un turno activo ocupa el puesto; uno cancelado, no', async () => {
    const puestoId = agenda.puestos[0]?.id;
    await crearTurno({ puestoId, rango: { inicio: local(LUNES, '09:00'), fin: local(LUNES, '10:00') } });
    await crearTurno({
      puestoId,
      rango: { inicio: local(LUNES, '14:00'), fin: local(LUNES, '15:00') },
      estado: 'CANCELADO',
    });

    const res = await consultar(dia());

    expect(horas(res.body)).not.toContain('09:00');
    expect(horas(res.body)).not.toContain('08:30');
    expect(horas(res.body)).toContain('14:00');
  });

  it('un feriado cargado deja el día sin horarios', async () => {
    const usuario = await crearUsuario();
    await db.insert(bloqueosAgenda).values({
      rango: { inicio: inicioDelDia(LUNES, ZONA), fin: finDelDia(LUNES, ZONA) },
      motivo: 'Feriado',
      creadoPor: usuario.id,
    });

    expect((await consultar(dia())).body).toEqual([]);
    expect(horas((await consultar(dia(MARTES))).body)).toEqual([...MANANA_DE_60, ...TARDE_DE_60]);
  });

  it('una pre-reserva vencida vuelve a ofrecer el horario y queda EXPIRADO', async () => {
    const vencida = await crearTurno({
      puestoId: agenda.puestos[0]?.id,
      rango: { inicio: local(LUNES, '09:00'), fin: local(LUNES, '10:00') },
      estado: 'PRE_RESERVADO',
      expiraEn: new Date(AHORA.getTime() - 60_000),
    });

    const res = await consultar(dia());

    expect(horas(res.body)).toContain('09:00');
    const [guardado] = await db.select().from(turnos).where(eq(turnos.id, vencida.id));
    expect(guardado?.estado).toBe('EXPIRADO');
  });

  it('una pre-reserva vigente sigue ocupando el horario', async () => {
    await crearTurno({
      puestoId: agenda.puestos[0]?.id,
      rango: { inicio: local(LUNES, '09:00'), fin: local(LUNES, '10:00') },
      estado: 'PRE_RESERVADO',
      expiraEn: new Date(AHORA.getTime() + 60_000),
    });

    expect(horas((await consultar(dia())).body)).not.toContain('09:00');
  });

  it('respeta la anticipación mínima respecto de ahora', async () => {
    ahora = local(LUNES, '08:10');

    // 08:10 + 2 h = 10:10 → el primer inicio de la grilla es 10:30.
    expect(horas((await consultar(dia())).body)[0]).toBe('10:30');
  });

  it('respeta el horizonte de la agenda', async () => {
    await db.update(configuracionTaller).set({ horizonteAgendaDias: 2 }).where(eq(configuracionTaller.id, 1));
    // Hoy es el viernes 4: con 2 días el último ofrecido es el domingo 6, así que el lunes 7 ya no.
    expect((await consultar(dia())).body).toEqual([]);

    await db.update(configuracionTaller).set({ horizonteAgendaDias: 3 }).where(eq(configuracionTaller.id, 1));
    expect((await consultar(dia())).body).not.toEqual([]);
  });

  it('usa la granularidad configurada', async () => {
    await db
      .update(configuracionTaller)
      .set({ granularidadTurnoMin: 60 })
      .where(eq(configuracionTaller.id, 1));

    expect(horas((await consultar(dia())).body)).toEqual([
      '08:00',
      '09:00',
      '10:00',
      '11:00',
      '14:00',
      '15:00',
      '16:00',
      '17:00',
    ]);
  });

  it('un rango de varios días va en orden y salta los días cerrados', async () => {
    const res = await consultar(`?desde=2030-01-04&hasta=${LUNES}&subsistemaId=${agenda.subsistema.id}`);

    // Viernes 4 (ya pasado el horario de hoy: ahora es 09:00 + 2 h), sábado y domingo cerrados, lunes 7.
    const inicios = res.body.map((f: { inicio: string }) => Date.parse(f.inicio));
    expect(inicios).toEqual([...inicios].sort((a, b) => a - b));
    expect(new Set(res.body.map((f: { inicio: string }) => f.inicio.slice(0, 10)))).toEqual(
      new Set(['2030-01-04', LUNES]),
    );
  });

  it('un día cerrado no ofrece nada', async () => {
    expect((await consultar(dia(DOMINGO))).body).toEqual([]);
  });

  it('un subsistema inexistente o desactivado responde 404', async () => {
    const inactivo = await crearSubsistema({ activo: false });

    expect((await consultar(`?desde=${LUNES}&subsistemaId=999`)).status).toBe(404);
    expect((await consultar(`?desde=${LUNES}&subsistemaId=${inactivo.id}`)).status).toBe(404);
  });

  it.each([
    ['sin subsistema', `?desde=${LUNES}`],
    ['sin fecha de inicio', '?subsistemaId=1'],
    ['con un subsistema fuera del rango de la base', `?desde=${LUNES}&subsistemaId=40000`],
    ['con una fecha inválida', '?desde=ayer&subsistemaId=1'],
    ['con el último día antes del primero', `?desde=${MARTES}&hasta=${LUNES}&subsistemaId=1`],
    ['de más de 62 días', `?desde=${LUNES}&hasta=2030-04-01&subsistemaId=1`],
  ])('rechaza una consulta %s con 400', async (_caso, consulta) => {
    const res = await consultar(consulta);

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDACION');
  });
});
