import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { turnos } from '../../src/db/schema';
import { AgendaService, type DatosReserva } from '../../src/modules/agenda/agenda.service';
import { BloqueosRepository } from '../../src/modules/agenda/bloqueos.repository';
import { HorariosHabilesRepository } from '../../src/modules/agenda/horarios-habiles.repository';
import { PuestosRepository } from '../../src/modules/agenda/puestos.repository';
import { type TurnoConPuesto, TurnosRepository } from '../../src/modules/agenda/turnos.repository';
import { appDeTest, contenedorDeTest } from '../app';
import { conSesion, tokenDe } from '../auth/cuentas';
import { crearTurno, crearUsuario } from '../factories';
import { AHORA, crearAgenda, crearClienteConVehiculo, LUNES, local } from './escenario';

let app: Express;
let agenda: Awaited<ReturnType<typeof crearAgenda>>;

type Cliente = Awaited<ReturnType<typeof crearClienteConVehiculo>>;

async function sesionDe(cliente: Cliente) {
  return conSesion(app, await tokenDe(app, cliente.usuario.email), 'turnos');
}

const pedido = (cliente: Cliente, hhmm: string) => ({
  vehiculoId: cliente.vehiculo.id,
  subsistemaId: agenda.subsistema.id,
  inicio: local(LUNES, hhmm).toISOString(),
});

async function turnosActivosEn(hhmm: string) {
  const todos = await db.select().from(turnos);
  return todos.filter(
    (t) => t.rango.inicio.getTime() === local(LUNES, hhmm).getTime() && t.estado !== 'CANCELADO',
  );
}

beforeEach(() => {
  app = appDeTest({}, () => AHORA);
});

describe('dos clientes piden el mismo horario a la vez', () => {
  it('con un solo puesto, uno recibe 201 y el otro 409', async () => {
    agenda = await crearAgenda({ puestos: 1 });
    const [a, b] = [await crearClienteConVehiculo(), await crearClienteConVehiculo()];
    const [sesionA, sesionB] = [await sesionDe(a), await sesionDe(b)];

    const respuestas = await Promise.all([
      sesionA.post('', pedido(a, '09:00')),
      sesionB.post('', pedido(b, '09:00')),
    ]);

    expect(respuestas.map((r) => r.status).sort()).toEqual([201, 409]);
    const perdedora = respuestas.find((r) => r.status === 409);
    expect(perdedora?.body.code).toBe('TURNO_SUPERPUESTO');
    expect(perdedora?.body.message).toBe('El horario elegido ya no está disponible.');
    expect(await turnosActivosEn('09:00')).toHaveLength(1);
  });

  it('con dos puestos, los dos reciben 201 en puestos distintos', async () => {
    agenda = await crearAgenda({ puestos: 2 });
    const [a, b] = [await crearClienteConVehiculo(), await crearClienteConVehiculo()];
    const [sesionA, sesionB] = [await sesionDe(a), await sesionDe(b)];

    const respuestas = await Promise.all([
      sesionA.post('', pedido(a, '09:00')),
      sesionB.post('', pedido(b, '09:00')),
    ]);

    expect(respuestas.map((r) => r.status)).toEqual([201, 201]);
    const puestos = respuestas.map((r) => r.body.puesto.codigo).sort();
    expect(puestos).toEqual(['E1', 'E2']);
  });

  // Regresión: con varios pedidos en conflicto, Postgres podía abortar a algunos por deadlock (40P01) en lugar de
  // 23P01, y esos respondían 500. El lock por puesto (`bloquearPuesto`) lo evita.
  it('con 2 puestos y 8 pedidos simultáneos, exactamente 2 entran y el resto recibe 409, en varias rondas', async () => {
    agenda = await crearAgenda({ puestos: 2 });
    const clientes: Cliente[] = [];
    for (let i = 0; i < 8; i++) clientes.push(await crearClienteConVehiculo());
    const sesiones = await Promise.all(clientes.map(sesionDe));

    // Varias rondas: una sola podría pasar por azar de scheduling.
    for (const hhmm of ['08:00', '09:00', '10:00', '14:00', '15:00']) {
      const respuestas = await Promise.all(
        sesiones.map((s, i) => s.post('', pedido(clientes[i] as Cliente, hhmm))),
      );

      // El arreglo completo, no sólo la cuenta: si algo responde 500 o 429, el fallo tiene que decirlo.
      expect(respuestas.map((r) => r.status).sort()).toEqual([201, 201, 409, 409, 409, 409, 409, 409]);
      expect(await turnosActivosEn(hhmm)).toHaveLength(2);
    }
  });

  it('un horario que se ocupa no bloquea los demás: el perdedor puede pedir otro', async () => {
    agenda = await crearAgenda({ puestos: 1 });
    const [a, b] = [await crearClienteConVehiculo(), await crearClienteConVehiculo()];
    const [sesionA, sesionB] = [await sesionDe(a), await sesionDe(b)];

    await sesionA.post('', pedido(a, '09:00'));
    const choque = await sesionB.post('', pedido(b, '09:00'));
    const otro = await sesionB.post('', pedido(b, '10:00'));

    expect(choque.status).toBe(409);
    expect(otro.status).toBe(201);
  });
});

// El EXCLUDE es la garantía final: acá se simula la carrera que lo dispara, con una lectura de disponibilidad
// que quedó vieja porque otro se llevó el hueco justo después de calcularla.
class TurnosRepositoryConLecturaVieja extends TurnosRepository {
  override async activosQueSePisan(): Promise<TurnoConPuesto[]> {
    return [];
  }
}

function servicioConLecturaVieja() {
  const contenedor = contenedorDeTest(() => AHORA);
  return new AgendaService(
    db,
    new PuestosRepository(db),
    new HorariosHabilesRepository(db),
    new BloqueosRepository(db),
    new TurnosRepositoryConLecturaVieja(db),
    contenedor.catalogoService,
    contenedor.clientesVehiculosService,
    contenedor.eventos,
    () => AHORA,
  );
}

describe('cuando el EXCLUDE rechaza el primer puesto (23P01)', () => {
  async function datosDeReserva(): Promise<DatosReserva> {
    const cliente = await crearClienteConVehiculo();
    return {
      clienteId: cliente.cliente.id,
      vehiculoId: cliente.vehiculo.id,
      subsistemaId: agenda.subsistema.id,
      inicio: local(LUNES, '09:00'),
      motivo: null,
      origen: 'MOSTRADOR',
      creadoPor: (await crearUsuario()).id,
    };
  }
  const ocuparE1 = () =>
    crearTurno({
      puestoId: agenda.puestos[0]?.id,
      rango: { inicio: local(LUNES, '09:00'), fin: local(LUNES, '10:00') },
    });

  it('prueba el puesto siguiente y reserva ahí', async () => {
    agenda = await crearAgenda({ puestos: 2 });
    await ocuparE1();

    const turno = await servicioConLecturaVieja().reservarTurno(await datosDeReserva());

    expect(turno.puesto.codigo).toBe('E2');
    expect(await turnosActivosEn('09:00')).toHaveLength(2);
  });

  it('sin otro puesto libre responde 409 TURNO_SUPERPUESTO', async () => {
    agenda = await crearAgenda({ puestos: 1 });
    await ocuparE1();

    await expect(servicioConLecturaVieja().reservarTurno(await datosDeReserva())).rejects.toMatchObject({
      status: 409,
      code: 'TURNO_SUPERPUESTO',
    });
    expect(await turnosActivosEn('09:00')).toHaveLength(1);
  });

  it('dentro de una transacción ajena, el rechazo no la aborta: sigue sirviendo y se puede confirmar', async () => {
    agenda = await crearAgenda({ puestos: 2 });
    await ocuparE1();
    const datos = await datosDeReserva();

    const creado = await db.transaction(async (tx) => {
      const turno = await servicioConLecturaVieja().reservarTurno(datos, tx);
      // Si el 23P01 hubiera abortado la transacción, esta consulta fallaría.
      const [releido] = await tx.select().from(turnos).where(eq(turnos.id, turno.turno.id));
      expect(releido?.puestoId).toBe(agenda.puestos[1]?.id);
      return turno;
    });

    expect(creado.puesto.codigo).toBe('E2');
    expect(await turnosActivosEn('09:00')).toHaveLength(2);
  });

  it('dentro de una transacción ajena que se revierte, la reserva no queda', async () => {
    agenda = await crearAgenda({ puestos: 2 });
    await ocuparE1();
    const datos = await datosDeReserva();

    await expect(
      db.transaction(async (tx) => {
        await servicioConLecturaVieja().reservarTurno(datos, tx);
        throw new Error('algo falló después de reservar');
      }),
    ).rejects.toThrow('algo falló');

    expect(await turnosActivosEn('09:00')).toHaveLength(1);
  });
});
