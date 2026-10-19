import type { Correo, Mailer } from '../src/modules/notificaciones/mailer';

/** Mailer de los tests: guarda lo que se "envía" y puede simular un SMTP caído. No toca la red. */
export class MailerEnMemoria implements Mailer {
  readonly enviados: Correo[] = [];
  /** Si está definido, `enviar` rechaza con este error. */
  falla: Error | null = null;

  async enviar(correo: Correo): Promise<void> {
    if (this.falla) throw this.falla;
    this.enviados.push(correo);
  }

  para(direccion: string): Correo[] {
    return this.enviados.filter((correo) => correo.para === direccion);
  }
}
