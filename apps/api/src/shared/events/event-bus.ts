import type { Logger } from 'pino';
import type { EventoDe, EventoDominio, TipoEvento } from './eventos';

export type Suscriptor<T extends TipoEvento> = (evento: EventoDe<T>) => void | Promise<void>;

// El mapa guarda suscriptores de tipos distintos: la correspondencia tipo ↔ suscriptor la garantiza `suscribir`.
type SuscriptorGenerico = (evento: EventoDominio) => void | Promise<void>;

/**
 * Observer in-process (docs/02 §9.3, ADR-010). Quien publica lo hace DESPUÉS del commit: si la transacción se
 * revirtió, el evento nunca llega acá. Los suscriptores sólo hacen efectos no críticos (avisos, emails): si uno
 * falla se loguea y la operación que publicó no se entera.
 */
export class EventBus {
  private readonly suscriptores = new Map<TipoEvento, SuscriptorGenerico[]>();
  private readonly enCurso = new Set<Promise<void>>();

  constructor(private readonly logger: Logger) {}

  suscribir<T extends TipoEvento>(tipo: T, suscriptor: Suscriptor<T>): void {
    const lista = this.suscriptores.get(tipo) ?? [];
    lista.push(suscriptor as SuscriptorGenerico);
    this.suscriptores.set(tipo, lista);
  }

  /** No espera a los suscriptores y nunca lanza: la request que publicó no depende de los avisos. */
  publicar(evento: EventoDominio): void {
    for (const suscriptor of this.suscriptores.get(evento.tipo) ?? []) {
      const ejecucion = this.ejecutar(evento, suscriptor).finally(() => this.enCurso.delete(ejecucion));
      this.enCurso.add(ejecucion);
    }
  }

  // Un suscriptor síncrono que lanza o uno asíncrono que rechaza terminan igual: en el log, sin contenido.
  private async ejecutar(evento: EventoDominio, suscriptor: SuscriptorGenerico): Promise<void> {
    try {
      await suscriptor(evento);
    } catch (error) {
      this.logger.error({ err: error, evento: evento.tipo }, 'Falló un suscriptor de eventos');
    }
  }

  /** Espera a que terminen los suscriptores en curso: lo usan los tests y el cierre ordenado del proceso. */
  async vaciar(): Promise<void> {
    while (this.enCurso.size > 0) await Promise.allSettled([...this.enCurso]);
  }
}
