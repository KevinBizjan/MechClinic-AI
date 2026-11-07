import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { DeleteObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getEnv } from '../../src/config/env';

// M9-P4 (docs/plan/M9-release.md, docs/02 §13): sube un dump ya comprimido al mismo bucket S3-compatible que
// los adjuntos (ADR-019), bajo el prefijo `backups/` — nunca se genera una URL firmada para esa clave, así
// que no es alcanzable desde la API pública aunque comparta bucket. Después poda lo que pasó la retención.
// No usa `StorageClient` (shared/storage): esa interfaz es la de los adjuntos de una OT, un concepto
// distinto; este script ni siquiera corre dentro del proceso de la API (lo dispara el cron del runbook).

const PREFIJO = 'backups/';
const RETENCION_DIAS = 14;

async function main(): Promise<void> {
  const archivoLocal = process.argv[2];
  if (!archivoLocal) {
    console.error('Uso: subir-backup.ts <archivo .sql.gz>');
    process.exitCode = 1;
    return;
  }

  const { S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY } = getEnv();
  if (!S3_ENDPOINT || !S3_REGION || !S3_BUCKET || !S3_ACCESS_KEY || !S3_SECRET_KEY) {
    console.error('Faltan las variables S3_* (mismas que los adjuntos, infra/.env.example).');
    process.exitCode = 1;
    return;
  }

  const cliente = new S3Client({
    endpoint: S3_ENDPOINT,
    region: S3_REGION,
    credentials: { accessKeyId: S3_ACCESS_KEY, secretAccessKey: S3_SECRET_KEY },
    forcePathStyle: true,
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

  const clave = `${PREFIJO}${basename(archivoLocal)}`;
  const contenido = await readFile(archivoLocal);
  await cliente.send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: clave,
      Body: contenido,
      ContentType: 'application/gzip',
    }),
  );
  console.log(`Subido: ${clave} (${contenido.length} bytes)`);

  const limite = Date.now() - RETENCION_DIAS * 86_400_000;
  const listado = await cliente.send(new ListObjectsV2Command({ Bucket: S3_BUCKET, Prefix: PREFIJO }));
  const vencidos = (listado.Contents ?? []).filter(
    (obj) => obj.Key && obj.LastModified && obj.LastModified.getTime() < limite,
  );
  for (const obj of vencidos) {
    await cliente.send(new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: obj.Key }));
    console.log(`Podado por retención (> ${RETENCION_DIAS} días): ${obj.Key}`);
  }

  cliente.destroy();
}

await main();
