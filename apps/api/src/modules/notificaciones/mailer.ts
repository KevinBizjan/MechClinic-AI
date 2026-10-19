import { createTransport, type Transporter } from 'nodemailer';

export interface Correo {
  para: string;
  asunto: string;
  texto: string;
}

/** Salida de correo del sistema. Es una interfaz para que los tests no necesiten un servidor SMTP. */
export interface Mailer {
  enviar(correo: Correo): Promise<void>;
}

/** SMTP real: Mailpit en desarrollo (http://localhost:8025), el proveedor de correo en producción. */
export class NodemailerMailer implements Mailer {
  private readonly transporte: Transporter;

  constructor(
    smtpUrl: string,
    private readonly remitente: string,
  ) {
    this.transporte = createTransport(smtpUrl);
  }

  async enviar({ para, asunto, texto }: Correo): Promise<void> {
    await this.transporte.sendMail({ from: this.remitente, to: para, subject: asunto, text: texto });
  }
}
