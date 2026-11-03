import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { type StorageClient, TTL_URL_FIRMADA_SEGUNDOS } from './storage-client';

export interface ConfiguracionS3 {
  endpoint: string;
  region: string;
  bucket: string;
  accessKey: string;
  secretKey: string;
}

/**
 * Adaptador S3 (RustFS en dev y CI, Supabase Storage en prod). Dos ajustes que ADR-021 dejó pendientes de
 * validar contra RustFS: `forcePathStyle` (estos servidores no resuelven `bucket.host`) y los checksums
 * `WHEN_REQUIRED` — desde el SDK 3.729 manda CRC32 por defecto y los S3 compatibles lo rechazan o lo ignoran.
 */
export class S3StorageClient implements StorageClient {
  private readonly cliente: S3Client;

  constructor(private readonly config: ConfiguracionS3) {
    this.cliente = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      credentials: { accessKeyId: config.accessKey, secretAccessKey: config.secretKey },
      forcePathStyle: true,
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }

  async subir(buffer: Buffer, key: string, contentType: string): Promise<void> {
    await this.cliente.send(
      new PutObjectCommand({ Bucket: this.config.bucket, Key: key, Body: buffer, ContentType: contentType }),
    );
  }

  urlFirmada(key: string, ttlSegundos = TTL_URL_FIRMADA_SEGUNDOS): Promise<string> {
    return getSignedUrl(this.cliente, new GetObjectCommand({ Bucket: this.config.bucket, Key: key }), {
      expiresIn: ttlSegundos,
    });
  }

  async eliminar(key: string): Promise<void> {
    await this.cliente.send(new DeleteObjectCommand({ Bucket: this.config.bucket, Key: key }));
  }

  destruir(): void {
    this.cliente.destroy();
  }
}
