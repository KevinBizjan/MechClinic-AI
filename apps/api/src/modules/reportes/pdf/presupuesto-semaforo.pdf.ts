import { CRITICIDADES } from '@taller/shared';
import { COLOR_CRITICIDAD } from './colores';
import { ReportePdf } from './reporte-pdf';
import type { DatosPresupuestoPdf, RenglonPdf } from './tipos';

const ETIQUETA_DECISION: Record<RenglonPdf['decision'], string> = {
  PENDIENTE: 'Pendiente de respuesta',
  APROBADO: 'Aprobado',
  RECHAZADO: 'Rechazado',
};

const ETIQUETA_ESTADO_PRESUPUESTO: Record<DatosPresupuestoPdf['presupuesto']['estado'], string> = {
  BORRADOR: 'Borrador',
  EMITIDO: 'Emitido',
  APROBADO: 'Aprobado',
  APROBADO_PARCIAL: 'Aprobado parcial',
  RECHAZADO: 'Rechazado',
  VENCIDO: 'Vencido',
  ANULADO: 'Anulado',
};

const ETIQUETA_TIPO_ITEM = { REPUESTO: 'Repuesto', MANO_OBRA: 'Mano de obra' } as const;
const TINTA = '#1a1c20';
const TINTA_SUAVE = '#5e6169';

const formatearMonto = (valor: string): string =>
  `$ ${Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

/**
 * Presupuesto con semáforo (docs/02 §9.4, RF6): renglones agrupados por criticidad (🔴 primero), con ítems y
 * los totales de `v_presupuesto_totales` (nunca recalculados acá). El semáforo se dibuja como un círculo
 * vectorial de color más la etiqueta de texto (CLAUDE.md §7: rojo/amarillo/verde exclusivos de la criticidad).
 */
export class PresupuestoSemaforoPdf extends ReportePdf<DatosPresupuestoPdf> {
  protected cuerpo(doc: PDFKit.PDFDocument, datos: DatosPresupuestoPdf): void {
    this.datosDeLaOrden(doc, datos);

    for (const criticidad of CRITICIDADES) {
      const renglones = datos.renglones.filter((renglon) => renglon.criticidad === criticidad);
      if (renglones.length === 0) continue;
      this.bandaCriticidad(doc, criticidad);
      for (const renglon of renglones) this.renglon(doc, renglon);
    }

    this.totales(doc, datos);
  }

  private datosDeLaOrden(doc: PDFKit.PDFDocument, datos: DatosPresupuestoPdf): void {
    doc.font('Helvetica-Bold').fontSize(11).fillColor(TINTA);
    doc.text(`${datos.vehiculo.marca} ${datos.vehiculo.modelo} · ${datos.vehiculo.patente}`);
    doc.font('Helvetica').fontSize(10).fillColor(TINTA_SUAVE);
    doc.text(`${datos.cliente.nombre} ${datos.cliente.apellido ?? ''}`.trim());
    doc.text(`Estado: ${ETIQUETA_ESTADO_PRESUPUESTO[datos.presupuesto.estado]}`);
    if (datos.presupuesto.emitidoEl) {
      doc.text(`Emitido el ${datos.presupuesto.emitidoEl.toLocaleDateString('es-AR')}`);
    }
    if (datos.presupuesto.validoHasta) {
      doc.text(`Válido hasta el ${datos.presupuesto.validoHasta}`);
    }
    doc.moveDown(0.8);
  }

  private bandaCriticidad(doc: PDFKit.PDFDocument, criticidad: RenglonPdf['criticidad']): void {
    const info = COLOR_CRITICIDAD[criticidad];
    const y = doc.y;
    doc.circle(doc.page.margins.left + 5, y + 6, 5).fill(info.solido);
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor(TINTA)
      .text(info.etiqueta.toUpperCase(), doc.page.margins.left + 16, y, { continued: false });
    doc
      .font('Helvetica')
      .fontSize(9)
      .fillColor(TINTA_SUAVE)
      .text(info.explicacion, doc.page.margins.left + 16);
    doc.moveDown(0.3);
  }

  private renglon(doc: PDFKit.PDFDocument, renglon: RenglonPdf): void {
    doc.font('Helvetica-Bold').fontSize(10).fillColor(TINTA);
    doc.text(`  ${renglon.descripcion} — Subtotal: ${formatearMonto(renglon.subtotal)}`);
    doc.font('Helvetica').fontSize(9).fillColor(TINTA_SUAVE);
    for (const item of renglon.items) {
      doc.text(
        `    • ${item.descripcion} (${ETIQUETA_TIPO_ITEM[item.tipo]}) — ${item.cantidad} x ${formatearMonto(item.precioUnitario)} = ${formatearMonto(item.subtotal)}`,
      );
    }
    doc.text(`    Decisión del cliente: ${ETIQUETA_DECISION[renglon.decision]}`);
    doc.moveDown(0.5);
  }

  private totales(doc: PDFKit.PDFDocument, datos: DatosPresupuestoPdf): void {
    const t = datos.totales;
    this.separador(doc);
    doc.moveDown(0.5);
    doc.font('Helvetica').fontSize(10).fillColor(TINTA);
    doc.text(`Repuestos: ${formatearMonto(t.totalRepuestos)}`);
    doc.text(`Mano de obra: ${formatearMonto(t.totalManoObra)}`);
    doc.text(`Total aprobado: ${formatearMonto(t.totalAprobado)}`);
    doc.font('Helvetica-Bold').text(`Total general: ${formatearMonto(t.totalGeneral)}`);
  }
}
