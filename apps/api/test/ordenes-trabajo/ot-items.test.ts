import { eq } from 'drizzle-orm';
import type { Express } from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../src/db/client';
import { otItemAdjuntos, otItems, otNotasCorreccion } from '../../src/db/schema';
import type { MemoryStorageClient } from '../../src/shared/storage';
import { entornoDeTest } from '../app';
import { conSesion, crearCuentaCliente, crearCuentaEmpleado, tokenDe } from '../auth/cuentas';
import { crearOt, crearOtItem, crearSubsistema, crearTitularidad, crearVehiculo } from '../factories';

// M6-P2: adjuntos, observaciones y notas de corrección (docs/requisitos/03 H-2, H-3 y H-6).

const AHORA = new Date('2030-01-07T15:00:00Z');
const BASE = 'ordenes-trabajo';

let app: Express;
let storage: MemoryStorageClient;
let mecanico: { token: string; usuarioId: number };
let admin: { token: string; usuarioId: number };

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]);

beforeEach(async () => {
  const entorno = entornoDeTest(() => AHORA);
  app = entorno.app;
  storage = entorno.storage;
  const cuentaMecanico = await crearCuentaEmpleado('MECANICO');
  mecanico = {
    token: await tokenDe(app, cuentaMecanico.usuario.email),
    usuarioId: cuentaMecanico.usuario.id,
  };
  const cuentaAdmin = await crearCuentaEmpleado('ADMIN');
  admin = { token: await tokenDe(app, cuentaAdmin.usuario.email), usuarioId: cuentaAdmin.usuario.id };
});

interface OpcionesSubida {
  archivo?: Buffer | null;
  filename?: string;
  contentType?: string;
  tipo?: string | null;
}

function subir(token: string, otId: number, itemId: number, opciones: OpcionesSubida = {}) {
  const { archivo = JPEG, filename = 'foto.jpg', contentType = 'image/jpeg', tipo = 'FOTO_ANTES' } = opciones;
  let peticion = request(app)
    .post(`/api/v1/${BASE}/${otId}/items/${itemId}/adjuntos`)
    .set('Authorization', `Bearer ${token}`);
  if (tipo !== null) peticion = peticion.field('tipo', tipo);
  if (archivo !== null) peticion = peticion.attach('archivo', archivo, { filename, contentType });
  return peticion;
}

async function otConItem(estado: 'EN_REPARACION' | 'ENTREGADO' | 'CANCELADA' = 'EN_REPARACION') {
  const entregada = estado === 'ENTREGADO';
  const ot = await crearOt({
    estado,
    finalizadoEn: entregada ? new Date('2030-01-05T12:00:00Z') : undefined,
    entregadoEn: entregada ? new Date('2030-01-06T12:00:00Z') : undefined,
    ingresadoEn: new Date('2030-01-04T12:00:00Z'),
  });
  const item = await crearOtItem({ otId: ot.id, descripcion: 'Kit de embrague' });
  return { ot, item };
}

const filasDeAdjuntos = (itemId: number) =>
  db.select().from(otItemAdjuntos).where(eq(otItemAdjuntos.otItemId, itemId));

describe('POST /ordenes-trabajo/:id/items/:itemId/adjuntos', () => {
  it('un MECANICO sube una foto: queda en el bucket y su referencia en la base', async () => {
    const { ot, item } = await otConItem();

    const res = await subir(mecanico.token, ot.id, item.id, { tipo: 'FOTO_PIEZA' });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      otItemId: item.id,
      tipo: 'FOTO_PIEZA',
      contentType: 'image/jpeg',
      tamanioBytes: JPEG.length,
      descripcion: null,
    });
    // El DTO no filtra la ruta del bucket ni quién la subió.
    expect(res.body).not.toHaveProperty('storageKey');
    expect(res.body).not.toHaveProperty('subidoPor');

    const [fila] = await filasDeAdjuntos(item.id);
    expect(fila?.subidoPor).toBe(mecanico.usuarioId);
    expect(storage.obtener(fila?.storageKey ?? '')).toMatchObject({ contentType: 'image/jpeg' });
    expect(fila?.storageKey).toMatch(new RegExp(`^ot/${ot.id}/items/${item.id}/[0-9a-f-]{36}\\.jpg$`));
  });

  it('la URL firmada vence a los 5 minutos', async () => {
    const { ot, item } = await otConItem();

    const res = await subir(mecanico.token, ot.id, item.id);

    expect(res.body.urlVenceEn).toBe(new Date(AHORA.getTime() + 5 * 60_000).toISOString());
    expect(new URL(res.body.url).searchParams.get('expires')).toBe(String(AHORA.getTime() + 300_000));
  });

  it('acepta PNG y WebP y guarda la descripción', async () => {
    const { ot, item } = await otConItem();
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.alloc(50),
    ]);
    const webp = Buffer.concat([
      Buffer.from('RIFF'),
      Buffer.alloc(4),
      Buffer.from('WEBPVP8 '),
      Buffer.alloc(30),
    ]);

    const a = await subir(admin.token, ot.id, item.id, {
      archivo: png,
      contentType: 'image/png',
      filename: 'a.png',
    });
    const b = await subir(admin.token, ot.id, item.id, {
      archivo: webp,
      contentType: 'image/webp',
      filename: 'a.webp',
    });

    expect([a.status, b.status]).toEqual([201, 201]);
    expect([a.body.contentType, b.body.contentType]).toEqual(['image/png', 'image/webp']);
  });

  it('una foto de 6 MB se rechaza con 413 y nunca llega al bucket', async () => {
    const { ot, item } = await otConItem();
    const grande = Buffer.concat([JPEG, Buffer.alloc(6 * 1024 * 1024)]);

    const res = await subir(mecanico.token, ot.id, item.id, { archivo: grande });

    expect(res.status).toBe(413);
    expect(res.body.code).toBe('ARCHIVO_DEMASIADO_GRANDE');
    expect(storage.claves()).toEqual([]);
    expect(await filasDeAdjuntos(item.id)).toHaveLength(0);
  });

  it('un .pdf se rechaza con 415, sea por su Content-Type o por sus bytes', async () => {
    const { ot, item } = await otConItem();
    const pdf = Buffer.from('%PDF-1.7\n%âãÏÓ\n');

    const declarado = await subir(mecanico.token, ot.id, item.id, {
      archivo: pdf,
      contentType: 'application/pdf',
      filename: 'informe.pdf',
    });
    // Un PDF renombrado a .jpg y declarado como imagen: pasa el filtro de multer, no el de los bytes.
    const disfrazado = await subir(mecanico.token, ot.id, item.id, { archivo: pdf, filename: 'informe.jpg' });

    expect(declarado.status).toBe(415);
    expect(declarado.body.code).toBe('TIPO_ARCHIVO_NO_PERMITIDO');
    expect(disfrazado.status).toBe(415);
    expect(storage.claves()).toEqual([]);
    expect(await filasDeAdjuntos(item.id)).toHaveLength(0);
  });

  it('la 11.ª foto de un ítem se rechaza con 422', async () => {
    const { ot, item } = await otConItem();
    for (let i = 0; i < 10; i++) {
      expect((await subir(mecanico.token, ot.id, item.id)).status).toBe(201);
    }

    const res = await subir(mecanico.token, ot.id, item.id);

    expect(res.status).toBe(422);
    expect(res.body.code).toBe('LIMITE_ADJUNTOS');
    expect(storage.claves()).toHaveLength(10);
  });

  it('el tope vale también para subidas simultáneas: de 12 entran exactamente 10', async () => {
    const { ot, item } = await otConItem();

    const respuestas = await Promise.all(
      Array.from({ length: 12 }, () => subir(mecanico.token, ot.id, item.id)),
    );

    expect(respuestas.filter((res) => res.status === 201)).toHaveLength(10);
    expect(respuestas.filter((res) => res.status === 422)).toHaveLength(2);
    expect(await filasDeAdjuntos(item.id)).toHaveLength(10);
    expect(storage.claves()).toHaveLength(10);
  });

  it('con la OT ENTREGADA responde 409 y no sube nada (H-2)', async () => {
    const { ot, item } = await otConItem('ENTREGADO');

    const res = await subir(admin.token, ot.id, item.id);

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('OT_ENTREGADA');
    expect(storage.claves()).toEqual([]);
  });

  it('con la OT CANCELADA también responde 409', async () => {
    const { ot, item } = await otConItem('CANCELADA');
    expect((await subir(admin.token, ot.id, item.id)).status).toBe(409);
  });

  it('exige un tipo válido y un archivo', async () => {
    const { ot, item } = await otConItem();

    expect((await subir(mecanico.token, ot.id, item.id, { tipo: 'VIDEO' })).status).toBe(400);
    expect((await subir(mecanico.token, ot.id, item.id, { tipo: null })).status).toBe(400);
    expect((await subir(mecanico.token, ot.id, item.id, { archivo: null })).status).toBe(400);
  });

  it('un ítem que no es de esa OT, o una OT inexistente, es 404', async () => {
    const { ot } = await otConItem();
    const { item: ajeno } = await otConItem();

    expect((await subir(mecanico.token, ot.id, ajeno.id)).status).toBe(404);
    expect((await subir(mecanico.token, 999_999, ajeno.id)).status).toBe(404);
  });

  it('un CLIENTE no sube fotos y sin token es 401', async () => {
    const { ot, item } = await otConItem();
    const { usuario } = await crearCuentaCliente();

    expect((await subir(await tokenDe(app, usuario.email), ot.id, item.id)).status).toBe(403);
    expect(
      (await request(app).post(`/api/v1/${BASE}/${ot.id}/items/${item.id}/adjuntos`).field('tipo', 'OTRO'))
        .status,
    ).toBe(401);
  });
});

describe('GET /ordenes-trabajo/:id/items/:itemId/adjuntos', () => {
  it('el staff y el CLIENTE dueño de la OT reciben URLs firmadas', async () => {
    const { usuario, cliente } = await crearCuentaCliente();
    const ot = await crearOt({ clienteId: cliente.id, estado: 'EN_REPARACION' });
    const item = await crearOtItem({ otId: ot.id });
    await subir(mecanico.token, ot.id, item.id, { tipo: 'FOTO_ANTES' });
    await subir(mecanico.token, ot.id, item.id, { tipo: 'FOTO_DESPUES' });

    const delCliente = await conSesion(app, await tokenDe(app, usuario.email), BASE).get(
      `/${ot.id}/items/${item.id}/adjuntos`,
    );
    const delTaller = await conSesion(app, mecanico.token, BASE).get(`/${ot.id}/items/${item.id}/adjuntos`);

    expect(delCliente.status).toBe(200);
    expect(delCliente.body.map((a: { tipo: string }) => a.tipo)).toEqual(['FOTO_ANTES', 'FOTO_DESPUES']);
    expect(delCliente.body[0].url).toMatch(/^memory:\/\//);
    expect(delTaller.body).toHaveLength(2);
  });

  it('un CLIENTE ajeno recibe 404, igual que una OT inexistente', async () => {
    const { ot, item } = await otConItem();
    await subir(mecanico.token, ot.id, item.id);
    const { usuario } = await crearCuentaCliente();
    const ajeno = conSesion(app, await tokenDe(app, usuario.email), BASE);

    expect((await ajeno.get(`/${ot.id}/items/${item.id}/adjuntos`)).status).toBe(404);
    expect((await ajeno.get(`/999999/items/${item.id}/adjuntos`)).status).toBe(404);
  });

  it('el nuevo titular ve las fotos de una OT entregada a nombre del dueño anterior (H-4)', async () => {
    const anterior = await crearCuentaCliente();
    const nuevo = await crearCuentaCliente();
    const vehiculo = await crearVehiculo();
    await crearTitularidad({
      vehiculoId: vehiculo.id,
      clienteId: anterior.cliente.id,
      desde: '2029-01-01',
      hasta: '2030-01-06',
    });
    await crearTitularidad({ vehiculoId: vehiculo.id, clienteId: nuevo.cliente.id, desde: '2030-01-06' });
    const ot = await crearOt({
      vehiculoId: vehiculo.id,
      clienteId: anterior.cliente.id,
      estado: 'ENTREGADO',
      ingresadoEn: new Date('2029-06-01T12:00:00Z'),
      finalizadoEn: new Date('2029-06-02T12:00:00Z'),
      entregadoEn: new Date('2029-06-03T12:00:00Z'),
    });
    const item = await crearOtItem({ otId: ot.id });
    const { id: adjuntoId } = (
      await db
        .insert(otItemAdjuntos)
        .values({
          otItemId: item.id,
          tipo: 'FOTO_ANTES',
          storageKey: 'ot/x.jpg',
          contentType: 'image/jpeg',
          tamanioBytes: 10,
          subidoPor: mecanico.usuarioId,
        })
        .returning()
    )[0] ?? { id: 0 };

    const res = await conSesion(app, await tokenDe(app, nuevo.usuario.email), BASE).get(
      `/${ot.id}/items/${item.id}/adjuntos`,
    );

    expect(res.status).toBe(200);
    expect(res.body.map((a: { id: number }) => a.id)).toEqual([adjuntoId]);
  });
});

describe('PATCH /ordenes-trabajo/:id/items/:itemId (observaciones)', () => {
  it('edita la observación mientras la OT está abierta', async () => {
    const { ot, item } = await otConItem();

    const res = await conSesion(app, mecanico.token, BASE).patch(`/${ot.id}/items/${item.id}`, {
      descripcion: '  Disco con desgaste dispar  ',
    });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      id: item.id,
      descripcion: 'Disco con desgaste dispar',
      adjuntosCount: 0,
    });
    const [fila] = await db.select().from(otItems).where(eq(otItems.id, item.id));
    expect(fila?.descripcion).toBe('Disco con desgaste dispar');
  });

  it('después de ENTREGAR responde 409 y no cambia nada (H-3)', async () => {
    const { ot, item } = await otConItem('ENTREGADO');

    const res = await conSesion(app, admin.token, BASE).patch(`/${ot.id}/items/${item.id}`, {
      descripcion: 'Reescribo la historia',
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('OT_ENTREGADA');
    const [fila] = await db.select().from(otItems).where(eq(otItems.id, item.id));
    expect(fila?.descripcion).toBe('Kit de embrague');
  });

  it('valida el texto, el ítem y el rol', async () => {
    const { ot, item } = await otConItem();
    const { item: ajeno } = await otConItem();
    const sesion = conSesion(app, mecanico.token, BASE);
    const { usuario } = await crearCuentaCliente();

    expect((await sesion.patch(`/${ot.id}/items/${item.id}`, { descripcion: '   ' })).status).toBe(400);
    expect((await sesion.patch(`/${ot.id}/items/${ajeno.id}`, { descripcion: 'x' })).status).toBe(404);
    expect(
      (
        await conSesion(app, await tokenDe(app, usuario.email), BASE).patch(`/${ot.id}/items/${item.id}`, {
          descripcion: 'x',
        })
      ).status,
    ).toBe(403);
  });
});

describe('POST /ordenes-trabajo/:id/items/:itemId/notas-correccion (ADMIN)', () => {
  it('agrega la nota sin tocar el original ni sus fotos (H-3)', async () => {
    const { ot, item } = await otConItem('ENTREGADO');

    const res = await conSesion(app, admin.token, BASE).post(`/${ot.id}/items/${item.id}/notas-correccion`, {
      texto: ' El kit incluía también el rodamiento. ',
    });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ otItemId: item.id, texto: 'El kit incluía también el rodamiento.' });
    expect(res.body).not.toHaveProperty('creadoPor');
    const [fila] = await db.select().from(otNotasCorreccion).where(eq(otNotasCorreccion.otItemId, item.id));
    expect(fila?.creadoPor).toBe(admin.usuarioId);
    const [original] = await db.select().from(otItems).where(eq(otItems.id, item.id));
    expect(original?.descripcion).toBe('Kit de embrague');
  });

  it('un MECANICO y un CLIENTE reciben 403', async () => {
    const { ot, item } = await otConItem('ENTREGADO');
    const { usuario } = await crearCuentaCliente();

    expect(
      (
        await conSesion(app, mecanico.token, BASE).post(`/${ot.id}/items/${item.id}/notas-correccion`, {
          texto: 'x',
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await conSesion(app, await tokenDe(app, usuario.email), BASE).post(
          `/${ot.id}/items/${item.id}/notas-correccion`,
          { texto: 'x' },
        )
      ).status,
    ).toBe(403);
  });

  it('con la OT todavía abierta responde 409: ahí se edita la observación', async () => {
    const { ot, item } = await otConItem();

    const res = await conSesion(app, admin.token, BASE).post(`/${ot.id}/items/${item.id}/notas-correccion`, {
      texto: 'Corrección',
    });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('OT_NO_ENTREGADA');
  });

  it('exige texto y un ítem de esa OT', async () => {
    const { ot, item } = await otConItem('ENTREGADO');
    const { item: ajeno } = await otConItem('ENTREGADO');
    const sesion = conSesion(app, admin.token, BASE);

    expect((await sesion.post(`/${ot.id}/items/${item.id}/notas-correccion`, { texto: '  ' })).status).toBe(
      400,
    );
    expect((await sesion.post(`/${ot.id}/items/${ajeno.id}/notas-correccion`, { texto: 'x' })).status).toBe(
      404,
    );
  });
});

describe('GET /ordenes-trabajo/:id/items', () => {
  it('lista los ítems con su subsistema y cuántas fotos tienen', async () => {
    const subsistema = await crearSubsistema({ codigo: 'TRANSMISION', nombre: 'Transmisión' });
    const ot = await crearOt({ estado: 'EN_REPARACION' });
    const conFotos = await crearOtItem({
      otId: ot.id,
      subsistemaId: subsistema.id,
      descripcion: 'Kit de embrague',
    });
    await crearOtItem({ otId: ot.id, descripcion: 'Aceite de caja' });
    await subir(mecanico.token, ot.id, conFotos.id);
    await subir(mecanico.token, ot.id, conFotos.id);

    const res = await conSesion(app, mecanico.token, BASE).get(`/${ot.id}/items`);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ otEstado: 'EN_REPARACION', editable: true });
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items[0]).toMatchObject({
      id: conFotos.id,
      subsistema: { codigo: 'TRANSMISION', nombre: 'Transmisión' },
      descripcion: 'Kit de embrague',
      adjuntosCount: 2,
    });
    expect(res.body.items[1].adjuntosCount).toBe(0);
  });

  it('con la OT entregada no es editable; un CLIENTE ajeno recibe 404', async () => {
    const { ot } = await otConItem('ENTREGADO');
    const { usuario } = await crearCuentaCliente();

    expect((await conSesion(app, admin.token, BASE).get(`/${ot.id}/items`)).body.editable).toBe(false);
    expect(
      (await conSesion(app, await tokenDe(app, usuario.email), BASE).get(`/${ot.id}/items`)).status,
    ).toBe(404);
  });
});
