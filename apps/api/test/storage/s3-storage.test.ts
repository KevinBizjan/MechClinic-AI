import { randomUUID } from 'node:crypto';
import { CreateBucketCommand, HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getEnv } from '../../src/config/env';
import { S3StorageClient } from '../../src/shared/storage';

// M6-P1: el adaptador S3 contra el RustFS del docker compose (ADR-021). Valida lo que ADR-021 dejó pendiente: URLs
// prefirmadas y checksums por defecto del SDK. Necesita `docker compose up -d` (en CI, el job levanta rustfs).

const env = getEnv();
const config = {
  endpoint: env.S3_ENDPOINT ?? '',
  region: env.S3_REGION ?? '',
  bucket: env.S3_BUCKET ?? '',
  accessKey: env.S3_ACCESS_KEY ?? '',
  secretKey: env.S3_SECRET_KEY ?? '',
};

const storage = new S3StorageClient(config);
// Prefijo propio de esta corrida: los objetos no pisan los de nadie ni dependen de un bucket vacío.
const prefijo = `tests/${randomUUID()}`;
const claves: string[] = [];
const claveNueva = (extension = 'jpg') => {
  const key = `${prefijo}/${randomUUID()}.${extension}`;
  claves.push(key);
  return key;
};

const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from('contenido de prueba')]);

beforeAll(async () => {
  // El bucket lo crea `rustfs-init` en el compose; si falta (otro entorno), se crea acá.
  const cliente = new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
    forcePathStyle: true,
  });
  try {
    await cliente.send(new HeadBucketCommand({ Bucket: config.bucket }));
  } catch {
    await cliente.send(new CreateBucketCommand({ Bucket: config.bucket }));
  } finally {
    cliente.destroy();
  }
});

afterAll(async () => {
  await Promise.all(claves.map((key) => storage.eliminar(key)));
  storage.destruir();
});

describe('S3StorageClient contra RustFS', () => {
  it('sube un objeto y se lee con la URL firmada, sin credenciales', async () => {
    const key = claveNueva();

    await storage.subir(JPEG, key, 'image/jpeg');
    const respuesta = await fetch(await storage.urlFirmada(key));

    expect(respuesta.status).toBe(200);
    expect(respuesta.headers.get('content-type')).toBe('image/jpeg');
    expect(Buffer.from(await respuesta.arrayBuffer()).equals(JPEG)).toBe(true);
  });

  it('la URL firmada trae el vencimiento de 5 minutos por defecto', async () => {
    const key = claveNueva();
    await storage.subir(JPEG, key, 'image/jpeg');

    const url = new URL(await storage.urlFirmada(key));

    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
  });

  it('deja de funcionar pasado su vencimiento', async () => {
    const key = claveNueva();
    await storage.subir(JPEG, key, 'image/jpeg');
    const url = await storage.urlFirmada(key, 1);

    expect((await fetch(url)).status).toBe(200);
    await new Promise((resolver) => setTimeout(resolver, 2500));

    expect((await fetch(url)).status).toBe(403);
  });

  it('una URL firmada para una clave no sirve para otra', async () => {
    const key = claveNueva();
    const otra = claveNueva();
    await storage.subir(JPEG, key, 'image/jpeg');
    await storage.subir(JPEG, otra, 'image/jpeg');

    const alterada = (await storage.urlFirmada(key)).replace(key, otra);

    expect((await fetch(alterada)).status).toBe(403);
  });

  it('elimina el objeto, y eliminar uno que no existe no falla', async () => {
    const key = claveNueva();
    await storage.subir(JPEG, key, 'image/jpeg');
    const url = await storage.urlFirmada(key);

    await storage.eliminar(key);
    await expect(storage.eliminar(key)).resolves.toBeUndefined();

    expect((await fetch(url)).status).toBe(404);
  });

  it('sube un archivo del tamaño máximo (5 MB) sin que los checksums por defecto del SDK lo rompan', async () => {
    const key = claveNueva();
    const grande = Buffer.concat([JPEG, Buffer.alloc(5 * 1024 * 1024 - JPEG.length, 7)]);

    await storage.subir(grande, key, 'image/jpeg');
    const respuesta = await fetch(await storage.urlFirmada(key));

    expect(respuesta.status).toBe(200);
    expect(Buffer.from(await respuesta.arrayBuffer()).length).toBe(grande.length);
  });
});
