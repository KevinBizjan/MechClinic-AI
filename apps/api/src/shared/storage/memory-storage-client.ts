import { type StorageClient, TTL_URL_FIRMADA_SEGUNDOS } from './storage-client';

interface ObjetoEnMemoria {
  buffer: Buffer;
  contentType: string;
}

/** Adaptador para tests: guarda los objetos en un `Map` y firma URLs con una expiración que se puede inspeccionar. */
export class MemoryStorageClient implements StorageClient {
  private readonly objetos = new Map<string, ObjetoEnMemoria>();

  constructor(private readonly reloj: () => Date = () => new Date()) {}

  async subir(buffer: Buffer, key: string, contentType: string): Promise<void> {
    this.objetos.set(key, { buffer, contentType });
  }

  async urlFirmada(key: string, ttlSegundos = TTL_URL_FIRMADA_SEGUNDOS): Promise<string> {
    const vence = this.reloj().getTime() + ttlSegundos * 1000;
    return `memory://${encodeURI(key)}?expires=${vence}`;
  }

  async eliminar(key: string): Promise<void> {
    this.objetos.delete(key);
  }

  // Lo siguiente es sólo para que un test verifique qué quedó guardado.
  existe(key: string): boolean {
    return this.objetos.has(key);
  }

  obtener(key: string): ObjetoEnMemoria | undefined {
    return this.objetos.get(key);
  }

  claves(): string[] {
    return [...this.objetos.keys()];
  }
}
