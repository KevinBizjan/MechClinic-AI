import type { DatosReporteBase } from './tipos';

/**
 * Template Method (docs/02 §9.4): `generar()` fija el orden encabezado → cuerpo → pie, igual para cualquier
 * reporte; cada subclase sólo decide el `cuerpo()`. Se genera a demanda y se transmite por streaming — nunca
 * se guarda en disco ni en la base (reproducible porque los ítems ya guardan su propio snapshot).
 *
 * El render todavía es un **mock de texto plano** con una cabecera `%PDF-` (no PDFKit): esta pasada se enfoca
 * en la arquitectura de clases (Factory + Template Method) y los endpoints, no en el documento visual. Cuando
 * se agregue PDFKit como dependencia, sólo cambia cómo escribe cada método — la forma (`generar/encabezado/
 * cuerpo/pie`) y quién la llama (`ReportesService`, los controladores) quedan iguales.
 */
export abstract class ReportePdf<T extends DatosReporteBase> {
  generar(datos: T, destino: NodeJS.WritableStream): void {
    destino.write('%PDF-1.4 mock\n');
    this.encabezado(destino, datos);
    this.cuerpo(destino, datos);
    this.pie(destino, datos);
    destino.end();
  }

  /** Lo único que cambia entre un presupuesto y una OT: el resto es común (Template Method). */
  protected abstract cuerpo(destino: NodeJS.WritableStream, datos: T): void;

  protected encabezado(destino: NodeJS.WritableStream, datos: T): void {
    this.linea(destino, datos.taller.nombre);
    this.linea(destino, datos.taller.telefono);
    this.linea(destino, '');
    this.linea(destino, datos.titulo);
    this.linea(destino, datos.subtitulo);
    this.separador(destino);
  }

  /** Numeración y fecha de emisión (docs/02 §9.4 "pie: numeración, fecha de emisión"). */
  protected pie(destino: NodeJS.WritableStream, datos: T): void {
    this.separador(destino);
    this.linea(destino, `Generado el ${datos.generadoEl.toLocaleString('es-AR')}`);
  }

  protected linea(destino: NodeJS.WritableStream, texto: string): void {
    destino.write(`${texto}\n`);
  }

  protected separador(destino: NodeJS.WritableStream): void {
    destino.write('----------------------------------------\n');
  }
}
