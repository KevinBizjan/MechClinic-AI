/** Vida por defecto de una URL firmada: 5 minutos (docs/requisitos/03, plan M6-P2). */
export const TTL_URL_FIRMADA_SEGUNDOS = 300;

/**
 * Almacenamiento de objetos para los adjuntos (ADR-019): S3 estándar contra RustFS en dev/CI (ADR-021) y contra
 * Supabase Storage en producción. Los servicios hablan con esta interfaz, nunca con el SDK.
 */
export interface StorageClient {
  subir(buffer: Buffer, key: string, contentType: string): Promise<void>;
  /** URL de lectura que deja de funcionar a los `ttlSegundos`; la lectura no pasa por la API. */
  urlFirmada(key: string, ttlSegundos?: number): Promise<string>;
  /** Idempotente: eliminar una clave que no existe no es un error. */
  eliminar(key: string): Promise<void>;
}
