import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import { PDFParse } from 'pdf-parse';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Contenedor } from '../../src/container';
import { db } from '../../src/db/client';
import { clientes, otItemAdjuntos, otNotasCorreccion } from '../../src/db/schema';
import { entornoDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import {
  crearCliente,
  crearConfiguracion,
  crearIntervalo,
  crearOt,
  crearOtItem,
  crearRepuesto,
  crearSubsistema,
  crearTitularidad,
  crearVehiculo,
} from '../factories';

// M6-P3 a P5: historial clínico, próximos servicios y PDF (docs/requisitos/03 H-1, H-4 y H-5).

// "Hoy" del taller: OT2 ya venció por fecha (20/09/2024) y OT3 sigue vigente.
const HOY = new Date('2024-10-01T15:00:00Z');

let app: Express;
let contenedor: Contenedor;
let admin: ReturnType<typeof conSesion>;
let mecanico: ReturnType<typeof conSesion>;

beforeEach(async () => {
  const entorno = entornoDeTest(() => HOY);
  app = entorno.app;
  contenedor = entorno.contenedor;
  await crearConfiguracion();
  admin = conSesion(app, await tokenDe(app, (await crearCuentaEmpleado('ADMIN')).usuario.email), 'vehiculos');
  mecanico = conSesion(
    app,
    await tokenDe(app, (await crearCuentaEmpleado('MECANICO')).usuario.email),
    'vehiculos',
  );
});

const instante = (fecha: string) => new Date(`${fecha}T15:00:00Z`);

/**
 * El vehículo de la transferencia: tres OT entregadas (la primera con el titular anterior), una OT abierta que
 * sólo suma kilometraje, y un nuevo titular con cuenta web. Fechas de entrega: 14/11/2022, 20/09/2023 y 06/06/2024.
 */
async function escenario() {
  const mantenimiento = await crearSubsistema({ codigo: 'MANTENIMIENTO', nombre: 'Mantenimiento' });
  const motor = await crearSubsistema({ codigo: 'MOTOR', nombre: 'Motor' });
  const transmision = await crearSubsistema({ codigo: 'TRANSMISION', nombre: 'Transmisión' });
  const kit = await crearRepuesto({ codigo: 'KIT-DISTRIBUCION', descripcion: 'Kit de distribución' });

  const anterior = await crearCliente({ nombre: 'Diego', apellido: 'Benítez' });
  const nuevo = await crearCuentaCliente();
  const vehiculo = await crearVehiculo({
    patente: 'HJK482',
    marca: 'Volkswagen',
    modelo: 'Gol Trend',
    anio: 2014,
  });
  await crearTitularidad({
    vehiculoId: vehiculo.id,
    clienteId: anterior.id,
    desde: '2019-03-01',
    hasta: '2023-05-10',
  });
  await crearTitularidad({ vehiculoId: vehiculo.id, clienteId: nuevo.cliente.id, desde: '2023-05-10' });

  const entregada = (clienteId: number, km: number, ingreso: string, entrega: string) =>
    crearOt({
      vehiculoId: vehiculo.id,
      clienteId,
      estado: 'ENTREGADO',
      kmIngreso: km,
      motivoIngreso: `Ingreso a ${km} km`,
      diagnostico: `Diagnóstico a ${km} km`,
      ingresadoEn: instante(ingreso),
      finalizadoEn: instante(entrega),
      entregadoEn: instante(entrega),
    });

  const ot1 = await entregada(anterior.id, 48_200, '2022-11-14', '2022-11-14');
  const ot2 = await entregada(nuevo.cliente.id, 61_500, '2023-09-18', '2023-09-20');
  const ot3 = await entregada(nuevo.cliente.id, 74_800, '2024-06-03', '2024-06-06');
  const abierta = await crearOt({
    vehiculoId: vehiculo.id,
    clienteId: nuevo.cliente.id,
    estado: 'EN_REPARACION',
    kmIngreso: 80_000,
    ingresadoEn: instante('2024-09-30'),
  });
  await crearOtItem({
    otId: abierta.id,
    subsistemaId: motor.id,
    descripcion: 'Trabajo en curso: no es historial',
  });

  const aceite = await crearOtItem({
    otId: ot1.id,
    subsistemaId: mantenimiento.id,
    descripcion: 'Filtro de aceite',
  });
  const manoDeObra = await crearOtItem({
    otId: ot1.id,
    subsistemaId: mantenimiento.id,
    descripcion: 'Mano de obra del service',
  });
  const distribucion = await crearOtItem({
    otId: ot2.id,
    subsistemaId: motor.id,
    tipo: 'REPUESTO',
    repuestoId: kit.id,
    descripcion: 'Kit de distribución',
    garantiaMeses: 12,
    garantiaKm: 20_000,
  });
  const embrague = await crearOtItem({
    otId: ot3.id,
    subsistemaId: transmision.id,
    descripcion: 'Kit de embrague',
    garantiaMeses: 12,
    garantiaKm: 20_000,
  });

  return {
    subsistemas: { mantenimiento, motor, transmision },
    kit,
    anterior,
    nuevo,
    vehiculo,
    ots: { ot1, ot2, ot3, abierta },
    items: { aceite, manoDeObra, distribucion, embrague },
  };
}

const sesionDe = async (email: string) => conSesion(app, await tokenDe(app, email), 'vehiculos');

describe('GET /vehiculos/:id/historial', () => {
  it('ADMIN: cronología de las OT entregadas, de la más reciente a la más antigua, con km y datos del vehículo', async () => {
    const { vehiculo, ots } = await escenario();

    const res = await admin.get(`/${vehiculo.id}/historial`);

    expect(res.status).toBe(200);
    expect(res.body.vehiculo).toMatchObject({
      patente: 'HJK482',
      marca: 'Volkswagen',
      modelo: 'Gol Trend',
      anio: 2014,
    });
    expect(res.body.titular).toMatchObject({ nombre: expect.any(String) });
    // El km actual incluye la OT abierta (docs/03 §4); la OT abierta no es historial (H-1).
    expect(res.body.kmActual).toBe(80_000);
    expect(res.body.servicios.map((s: { otId: number }) => s.otId)).toEqual([
      ots.ot3.id,
      ots.ot2.id,
      ots.ot1.id,
    ]);
    expect(res.body.servicios.map((s: { kmIngreso: number }) => s.kmIngreso)).toEqual([
      74_800, 61_500, 48_200,
    ]);
    expect(res.body.servicios[0]).toMatchObject({
      entregadoEn: '2024-06-06T15:00:00.000Z',
      motivoIngreso: 'Ingreso a 74800 km',
      diagnostico: 'Diagnóstico a 74800 km',
    });
  });

  it('agrupa los trabajos por subsistema, con repuestos y cantidades', async () => {
    const { vehiculo, ots } = await escenario();

    const res = await mecanico.get(`/${vehiculo.id}/historial`);
    const primero = res.body.servicios.find((s: { otId: number }) => s.otId === ots.ot1.id);

    expect(primero.trabajos).toHaveLength(1);
    expect(primero.trabajos[0].subsistema).toMatchObject({
      codigo: 'MANTENIMIENTO',
      nombre: 'Mantenimiento',
    });
    expect(primero.trabajos[0].items.map((i: { descripcion: string }) => i.descripcion)).toEqual([
      'Filtro de aceite',
      'Mano de obra del service',
    ]);
    expect(primero.trabajos[0].items[0]).toMatchObject({
      tipo: 'MANO_OBRA',
      cantidad: '1.00',
      garantia: null,
    });
  });

  it('evalúa la garantía contra hoy y el km actual: vencida por fecha, vigente, y sin garantía', async () => {
    const { vehiculo, ots } = await escenario();

    const res = await admin.get(`/${vehiculo.id}/historial`);
    const porOt = (id: number) => res.body.servicios.find((s: { otId: number }) => s.otId === id);

    // OT2: entregada el 20/09/2023 con 12 meses → vence el 20/09/2024, antes de "hoy" (01/10/2024).
    expect(porOt(ots.ot2.id).trabajos[0].items[0].garantia).toEqual({
      meses: 12,
      km: 20_000,
      venceEl: '2024-09-20',
      venceKm: 81_500,
      estado: 'VENCIDA',
    });
    expect(porOt(ots.ot2.id).garantia).toEqual({ estado: 'VENCIDA', venceEl: '2024-09-20' });
    // OT3: vence el 06/06/2025 y a los 94.800 km; el vehículo va por los 80.000.
    expect(porOt(ots.ot3.id).garantia).toEqual({ estado: 'VIGENTE', venceEl: '2025-06-06' });
    expect(porOt(ots.ot1.id).garantia).toBeNull();
  });

  it('una garantía vigente por fecha vence igual si el vehículo pasó su límite de km', async () => {
    const { vehiculo, ots } = await escenario();
    await crearOt({
      vehiculoId: vehiculo.id,
      clienteId: ots.ot3.clienteId,
      kmIngreso: 95_000,
      estado: 'CANCELADA',
    });

    const res = await admin.get(`/${vehiculo.id}/historial`);

    expect(res.body.kmActual).toBe(95_000);
    const ot3 = res.body.servicios.find((s: { otId: number }) => s.otId === ots.ot3.id);
    expect(ot3.garantia.estado).toBe('VENCIDA');
  });

  it('incluye las fotos con URL firmada y las notas de corrección junto al original (H-3)', async () => {
    const { vehiculo, items } = await escenario();
    const subidor = (await crearCuentaEmpleado('MECANICO')).usuario.id;
    await db.insert(otItemAdjuntos).values({
      otItemId: items.embrague.id,
      tipo: 'FOTO_PIEZA',
      storageKey: 'ot/1/items/1/foto.jpg',
      contentType: 'image/jpeg',
      tamanioBytes: 123,
      subidoPor: subidor,
    });
    await db
      .insert(otNotasCorreccion)
      .values({ otItemId: items.embrague.id, texto: 'Era el kit de 5 piezas.', creadoPor: subidor });

    const res = await admin.get(`/${vehiculo.id}/historial`);
    const item = res.body.servicios[0].trabajos[0].items[0];

    expect(item.descripcion).toBe('Kit de embrague');
    expect(item.adjuntos).toHaveLength(1);
    expect(item.adjuntos[0]).toMatchObject({
      tipo: 'FOTO_PIEZA',
      url: expect.stringContaining('ot/1/items/1/foto.jpg'),
    });
    expect(item.adjuntos[0]).not.toHaveProperty('storageKey');
    expect(item.notasCorreccion).toMatchObject([{ texto: 'Era el kit de 5 piezas.' }]);
    expect(res.body.servicios[0].totalAdjuntos).toBe(1);
  });

  it('ADMIN y MECANICO ven a nombre de quién estaba cada OT', async () => {
    const { vehiculo, ots, anterior, nuevo } = await escenario();

    for (const sesion of [admin, mecanico]) {
      const res = await sesion.get(`/${vehiculo.id}/historial`);
      const responsable = (id: number) =>
        res.body.servicios.find((s: { otId: number }) => s.otId === id).responsable;
      expect(responsable(ots.ot1.id)).toEqual({ id: anterior.id, nombre: 'Diego', apellido: 'Benítez' });
      expect(responsable(ots.ot2.id)).toMatchObject({ id: nuevo.cliente.id });
    }
  });

  it('el nuevo titular ve el historial técnico completo sin el nombre del dueño anterior (H-4)', async () => {
    const { vehiculo, ots, nuevo } = await escenario();
    const sesion = await sesionDe(nuevo.usuario.email);

    const res = await sesion.get(`/${vehiculo.id}/historial`);

    expect(res.status).toBe(200);
    // Historial técnico completo: las tres OT, con trabajos, km y garantías.
    expect(res.body.servicios.map((s: { otId: number }) => s.otId)).toEqual([
      ots.ot3.id,
      ots.ot2.id,
      ots.ot1.id,
    ]);
    expect(res.body.servicios[2].trabajos[0].items).toHaveLength(2);
    expect(res.body.servicios[1].garantia.estado).toBe('VENCIDA');
    // …sin el responsable de la OT anterior a su titularidad; las suyas sí lo muestran.
    expect(res.body.servicios[2].responsable).toBeNull();
    expect(res.body.servicios[0].responsable).toMatchObject({ id: nuevo.cliente.id });
    // Y el dato no aparece en ningún otro lugar de la respuesta.
    const texto = JSON.stringify(res.body);
    expect(texto).not.toContain('Benítez');
    expect(texto).not.toContain('Diego');
    expect(
      res.body.servicios.map((s: { responsable: { id: number } | null }) => s.responsable?.id ?? null),
    ).toEqual([nuevo.cliente.id, nuevo.cliente.id, null]);
  });

  it('después de transferir con el endpoint real, el nuevo titular hereda el historial sin el nombre del anterior', async () => {
    const anterior = await crearCuentaCliente();
    // Las cuentas de prueba se llaman todas igual: el anterior necesita un nombre propio para poder buscarlo.
    await db
      .update(clientes)
      .set({ nombre: 'Roberto', apellido: 'Quiroga' })
      .where(eq(clientes.id, anterior.cliente.id));
    const nuevo = await crearCuentaCliente();
    const motor = await crearSubsistema({ codigo: 'MOTOR_T', nombre: 'Motor' });
    const vehiculo = await crearVehiculo();
    await crearTitularidad({ vehiculoId: vehiculo.id, clienteId: anterior.cliente.id, desde: '2020-01-01' });
    const ot = await crearOt({
      vehiculoId: vehiculo.id,
      clienteId: anterior.cliente.id,
      estado: 'ENTREGADO',
      kmIngreso: 30_000,
      ingresadoEn: instante('2023-03-01'),
      finalizadoEn: instante('2023-03-02'),
      entregadoEn: instante('2023-03-03'),
    });
    await crearOtItem({ otId: ot.id, subsistemaId: motor.id, descripcion: 'Cambio de aceite' });

    // Antes de transferir, el dueño anterior ve su propio nombre como responsable.
    const antes = await (await sesionDe(anterior.usuario.email)).get(`/${vehiculo.id}/historial`);
    expect(antes.body.servicios[0].responsable).toMatchObject({ id: anterior.cliente.id });

    const transferencia = await admin.post(`/${vehiculo.id}/transferir`, {
      clienteId: nuevo.cliente.id,
      desde: '2024-02-01',
    });
    expect(transferencia.status).toBe(200);

    const despues = await (await sesionDe(nuevo.usuario.email)).get(`/${vehiculo.id}/historial`);
    expect(despues.status).toBe(200);
    expect(despues.body.servicios).toHaveLength(1);
    expect(despues.body.servicios[0].trabajos[0].items[0].descripcion).toBe('Cambio de aceite');
    expect(despues.body.servicios[0].responsable).toBeNull();
    expect(JSON.stringify(despues.body)).not.toContain('Roberto');
    expect(JSON.stringify(despues.body)).not.toContain('Quiroga');
    // El dueño anterior ya no tiene el vehículo.
    expect((await (await sesionDe(anterior.usuario.email)).get(`/${vehiculo.id}/historial`)).status).toBe(
      404,
    );
  });

  it('el dueño anterior ya no ve el vehículo: 404', async () => {
    const cuentaAnterior = await crearCuentaCliente();
    const vehiculo = await crearVehiculo();
    await crearTitularidad({
      vehiculoId: vehiculo.id,
      clienteId: cuentaAnterior.cliente.id,
      desde: '2020-01-01',
      hasta: '2023-01-01',
    });
    await crearTitularidad({
      vehiculoId: vehiculo.id,
      clienteId: (await crearCliente()).id,
      desde: '2023-01-01',
    });

    const res = await (await sesionDe(cuentaAnterior.usuario.email)).get(`/${vehiculo.id}/historial`);

    expect(res.status).toBe(404);
  });

  it('un CLIENTE ajeno recibe 404, igual que un vehículo inexistente; sin token es 401', async () => {
    const { vehiculo } = await escenario();
    const ajeno = await sesionDe((await crearCuentaCliente()).usuario.email);

    expect((await ajeno.get(`/${vehiculo.id}/historial`)).status).toBe(404);
    expect((await ajeno.get('/999999/historial')).status).toBe(404);
    expect((await request(app).get(`/api/v1/vehiculos/${vehiculo.id}/historial`)).status).toBe(401);
  });

  it('un vehículo sin servicios entregados devuelve una cronología vacía', async () => {
    const { usuario, cliente } = await crearCuentaCliente();
    const vehiculo = await crearVehiculo();
    await crearTitularidad({ vehiculoId: vehiculo.id, clienteId: cliente.id });

    const res = await (await sesionDe(usuario.email)).get(`/${vehiculo.id}/historial`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ kmActual: null, servicios: [] });
  });

  it('los id inválidos son 400', async () => {
    expect((await admin.get('/abc/historial')).status).toBe(400);
  });
});

describe('GET /vehiculos/:id/proximos-servicios', () => {
  it('calcula el match exacto por repuesto y el heurístico por subsistema y texto', async () => {
    const { vehiculo, subsistemas, kit } = await escenario();
    await crearIntervalo({
      nombre: 'Correa de distribución',
      subsistemaId: subsistemas.motor.id,
      repuestoId: kit.id,
      intervaloKm: 60_000,
      intervaloMeses: 48,
    });
    await crearIntervalo({
      nombre: 'Service de aceite y filtro de aceite',
      subsistemaId: subsistemas.mantenimiento.id,
      intervaloKm: 10_000,
      intervaloMeses: 12,
    });

    const res = await admin.get(`/${vehiculo.id}/proximos-servicios`);

    expect(res.status).toBe(200);
    expect(res.body.kmActual).toBe(80_000);
    const porNombre = (nombre: string) =>
      res.body.servicios.find((s: { nombre: string }) => s.nombre === nombre);
    expect(porNombre('Correa de distribución')).toMatchObject({
      exacto: true,
      nuncaRegistrado: false,
      ultimoKm: 61_500,
      ultimaFecha: '2023-09-20',
      proximoKm: 121_500,
      proximaFecha: '2027-09-20',
      faltanKm: 41_500,
      vencido: false,
      subsistema: { codigo: 'MOTOR' },
    });
    // El service se hizo a los 48.200 km el 14/11/2022: venció por km y por tiempo.
    expect(porNombre('Service de aceite y filtro de aceite')).toMatchObject({
      exacto: false,
      ultimoKm: 48_200,
      proximoKm: 58_200,
      proximaFecha: '2023-11-14',
      vencido: true,
    });
    // Vencidos primero.
    expect(res.body.servicios[0].nombre).toBe('Service de aceite y filtro de aceite');
  });

  it('un intervalo sin ningún ítem que calce es "nunca registrado"; sin intervalos activos no hay sugerencias (H-5)', async () => {
    const { vehiculo, subsistemas } = await escenario();
    const frenos = await crearSubsistema({ codigo: 'FRENOS', nombre: 'Frenos' });
    await crearIntervalo({
      nombre: 'Líquido de frenos',
      subsistemaId: frenos.id,
      repuestoId: null,
      intervaloKm: null,
      intervaloMeses: 24,
    });
    await crearIntervalo({ nombre: 'Apagado', subsistemaId: subsistemas.motor.id, activo: false });

    const res = await admin.get(`/${vehiculo.id}/proximos-servicios`);

    expect(res.body.servicios).toHaveLength(1);
    expect(res.body.servicios[0]).toMatchObject({
      nombre: 'Líquido de frenos',
      nuncaRegistrado: true,
      proximoKm: null,
      proximaFecha: null,
      vencido: false,
    });
  });

  it('sin intervalos cargados la lista está vacía', async () => {
    const { vehiculo } = await escenario();
    const res = await admin.get(`/${vehiculo.id}/proximos-servicios`);
    expect(res.body).toMatchObject({ kmActual: 80_000, servicios: [] });
  });

  it('con el km actual por encima del intervalo, el servicio es vencido', async () => {
    const { vehiculo, subsistemas, kit } = await escenario();
    await crearIntervalo({
      nombre: 'Kit corto',
      subsistemaId: subsistemas.motor.id,
      repuestoId: kit.id,
      intervaloKm: 15_000,
    });

    const res = await admin.get(`/${vehiculo.id}/proximos-servicios`);

    // 61.500 + 15.000 = 76.500 < 80.000.
    expect(res.body.servicios[0]).toMatchObject({
      vencido: true,
      proximoKm: 76_500,
      faltanKm: -3_500,
      progreso: 1,
    });
  });

  it('un CLIENTE ve el de su vehículo; el de otro es 404', async () => {
    const { vehiculo, nuevo } = await escenario();

    expect(
      (await (await sesionDe(nuevo.usuario.email)).get(`/${vehiculo.id}/proximos-servicios`)).status,
    ).toBe(200);
    const ajeno = await sesionDe((await crearCuentaCliente()).usuario.email);
    expect((await ajeno.get(`/${vehiculo.id}/proximos-servicios`)).status).toBe(404);
  });
});

describe('HistorialService.buscarEnHistorial (para el asistente de consulta, M8)', () => {
  it('filtra por subsistema, por repuesto y por texto sin importar tildes', async () => {
    const { vehiculo, subsistemas, kit } = await escenario();
    const { historialService } = contenedor;

    const porSubsistema = await historialService.buscarEnHistorial(vehiculo.id, {
      subsistemaId: subsistemas.mantenimiento.id,
    });
    const porRepuesto = await historialService.buscarEnHistorial(vehiculo.id, { repuestoId: kit.id });
    const porTexto = await historialService.buscarEnHistorial(vehiculo.id, { texto: 'DISTRIBUCION' });
    const combinado = await historialService.buscarEnHistorial(vehiculo.id, {
      texto: 'distribucion',
      subsistemaId: subsistemas.motor.id,
    });
    const sinFiltros = await historialService.buscarEnHistorial(vehiculo.id, {});

    expect(porSubsistema.map((c) => c.descripcion)).toEqual(['Filtro de aceite', 'Mano de obra del service']);
    expect(porRepuesto).toHaveLength(1);
    expect(porRepuesto[0]).toMatchObject({
      descripcion: 'Kit de distribución',
      kmIngreso: 61_500,
      subsistema: { codigo: 'MOTOR' },
    });
    expect(porTexto).toHaveLength(1);
    expect(combinado).toHaveLength(1);
    // La OT abierta no es historial (H-1): 4 ítems entregados.
    expect(sinFiltros).toHaveLength(4);
  });
});

describe('GET /vehiculos/:id/historial.pdf', () => {
  const comoBuffer = (peticion: request.Test): request.Test =>
    peticion.buffer(true).parse((res, callback) => {
      const partes: Buffer[] = [];
      res.on('data', (parte: Buffer) => partes.push(parte));
      res.on('end', () => callback(null, Buffer.concat(partes)));
    });

  async function textoDelPdf(res: { body: unknown }): Promise<string> {
    const parser = new PDFParse({ data: res.body as Buffer });
    try {
      return (await parser.getText()).text;
    } finally {
      await parser.destroy();
    }
  }

  it('lista los servicios con su km y garantía, y los próximos servicios', async () => {
    const { vehiculo, subsistemas, kit } = await escenario();
    await crearIntervalo({
      nombre: 'Correa de distribución',
      subsistemaId: subsistemas.motor.id,
      repuestoId: kit.id,
      intervaloKm: 60_000,
    });

    const res = await comoBuffer(admin.get(`/${vehiculo.id}/historial.pdf`));

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    const texto = await textoDelPdf(res);
    expect(texto).toContain('Historial clínico');
    expect(texto).toContain('HJK482');
    for (const km of ['74.800 km', '61.500 km', '48.200 km']) expect(texto).toContain(km);
    expect(texto).toContain('Kit de embrague');
    expect(texto).toContain('Garantía vigente');
    expect(texto).toContain('Garantía vencida');
    expect(texto).toContain('Próximos servicios');
    expect(texto).toContain('Correa de distribución');
    // ADMIN: el PDF trae el responsable de la OT anterior.
    expect(texto).toContain('Diego Benítez');
  });

  it('el PDF del nuevo titular aplica el mismo filtro H-4 que el JSON', async () => {
    const { vehiculo, nuevo } = await escenario();

    const res = await comoBuffer((await sesionDe(nuevo.usuario.email)).get(`/${vehiculo.id}/historial.pdf`));

    expect(res.status).toBe(200);
    const texto = await textoDelPdf(res);
    expect(texto).toContain('48.200 km');
    expect(texto).not.toContain('Benítez');
    expect(texto).not.toContain('Diego');
  });

  it('un CLIENTE ajeno recibe 404 y sin token es 401', async () => {
    const { vehiculo } = await escenario();
    const ajeno = await sesionDe((await crearCuentaCliente()).usuario.email);

    expect((await ajeno.get(`/${vehiculo.id}/historial.pdf`)).status).toBe(404);
    expect((await request(app).get(`/api/v1/vehiculos/${vehiculo.id}/historial.pdf`)).status).toBe(401);
  });
});
