import PDFDocument from 'pdfkit';
import type { DatosReporteBase } from './tipos';

const TINTA = '#1a1c20';
const TINTA_SUAVE = '#5e6169';
const LINEA = '#e4e2da';

/**
 * Template Method (docs/02 §9.4): `generar()` fija el orden encabezado → cuerpo → pie, igual para cualquier
 * reporte; cada subclase sólo decide el `cuerpo()`. Se genera a demanda y se transmite por streaming — nunca
 * se guarda en disco ni en la base (reproducible porque los ítems ya guardan su propio snapshot).
 */
export abstract class ReportePdf<T extends DatosReporteBase> {
  generar(datos: T, destino: NodeJS.WritableStream): void {
    const doc = new PDFDocument({ size: 'A4', margin: 50, bufferPages: true });
    doc.pipe(destino);
    this.encabezado(doc, datos);
    this.cuerpo(doc, datos);
    this.pie(doc, datos);
    doc.end();
  }

  /** Lo único que cambia entre un presupuesto y una OT: el resto es común (Template Method). */
  protected abstract cuerpo(doc: PDFKit.PDFDocument, datos: T): void;

  protected encabezado(doc: PDFKit.PDFDocument, datos: T): void {
    doc.font('Helvetica-Bold').fontSize(16).fillColor(TINTA).text(datos.taller.nombre, { continued: false });
    doc.font('Helvetica').fontSize(9).fillColor(TINTA_SUAVE).text(datos.taller.telefono);
    doc.moveDown(0.8);
    doc.font('Helvetica-Bold').fontSize(14).fillColor(TINTA).text(datos.titulo);
    doc.font('Helvetica').fontSize(10).fillColor(TINTA_SUAVE).text(datos.subtitulo);
    doc.moveDown(0.6);
    this.separador(doc);
    doc.moveDown(0.6);
    doc.fillColor(TINTA).font('Helvetica').fontSize(10);
  }

  protected pie(doc: PDFKit.PDFDocument, datos: T): void {
    const rango = doc.bufferedPageRange();
    const generadoEl = datos.generadoEl.toLocaleDateString('es-AR');
    for (let i = rango.start; i < rango.start + rango.count; i++) {
      doc.switchToPage(i);
      const y = doc.page.height - doc.page.margins.bottom + 10;
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor(TINTA_SUAVE)
        .text(
          `Generado el ${generadoEl} · página ${i - rango.start + 1} de ${rango.count}`,
          doc.page.margins.left,
          y,
          {
            width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
            align: 'center',
          },
        );
    }
  }

  /** Línea separadora horizontal, al ancho del contenido, en el `y` actual. */
  protected separador(doc: PDFKit.PDFDocument): void {
    doc
      .strokeColor(LINEA)
      .lineWidth(1)
      .moveTo(doc.page.margins.left, doc.y)
      .lineTo(doc.page.width - doc.page.margins.right, doc.y)
      .stroke()
      .strokeColor('#000000');
  }
}
