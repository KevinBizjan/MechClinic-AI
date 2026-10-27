import { ReportePdf } from './reporte-pdf';
import type { DatosOrdenTrabajoPdf, OtItemPdf } from './tipos';

const ETIQUETA_TIPO_ITEM = { REPUESTO: 'Repuesto', MANO_OBRA: 'Mano de obra' } as const;

const ETIQUETA_ESTADO_VISIBLE: Record<DatosOrdenTrabajoPdf['ot']['estadoVisible'], string> = {
  BORRADOR: 'Borrador',
  PRESUPUESTADO: 'Presupuestado',
  EN_REPARACION: 'En reparación',
  ESPERA_REPUESTOS: 'Espera de repuestos',
  FINALIZADO: 'Finalizado',
  ENTREGADO: 'Entregado',
  CANCELADA: 'Cancelada',
  RECHAZADO: 'Rechazado',
};

const TINTA = '#1a1c20';
const TINTA_SUAVE = '#5e6169';

const formatearMonto = (valor: string): string =>
  `$ ${Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

const formatearFecha = (fecha: Date): string => fecha.toLocaleDateString('es-AR');

/** Orden de trabajo (docs/02 §9.4, RF3): datos del ingreso, trabajos realizados (`ot_items`) y garantías. */
export class OrdenTrabajoPdf extends ReportePdf<DatosOrdenTrabajoPdf> {
  protected cuerpo(doc: PDFKit.PDFDocument, datos: DatosOrdenTrabajoPdf): void {
    this.datosDelIngreso(doc, datos);
    this.trabajosRealizados(doc, datos.items);
    this.total(doc, datos.totalGeneral);
  }

  private datosDelIngreso(doc: PDFKit.PDFDocument, datos: DatosOrdenTrabajoPdf): void {
    doc.font('Helvetica-Bold').fontSize(11).fillColor(TINTA);
    doc.text(`${datos.vehiculo.marca} ${datos.vehiculo.modelo} · ${datos.vehiculo.patente}`);
    doc.font('Helvetica').fontSize(10).fillColor(TINTA_SUAVE);
    doc.text(`${datos.cliente.nombre} ${datos.cliente.apellido ?? ''}`.trim());
    doc.text(`${datos.ot.kmIngreso.toLocaleString('es-AR')} km al ingreso`);
    doc.text(`Estado: ${ETIQUETA_ESTADO_VISIBLE[datos.ot.estadoVisible]}`);
    doc.text(`Ingresada el ${formatearFecha(datos.ot.ingresadoEl)}`);
    if (datos.ot.finalizadoEl) doc.text(`Finalizada el ${formatearFecha(datos.ot.finalizadoEl)}`);
    if (datos.ot.entregadoEl) doc.text(`Entregada el ${formatearFecha(datos.ot.entregadoEl)}`);
    doc.moveDown(0.5);

    doc.font('Helvetica-Bold').fontSize(10).fillColor(TINTA).text('Motivo de ingreso:');
    doc.font('Helvetica').fontSize(10).fillColor(TINTA_SUAVE).text(`  ${datos.ot.motivoIngreso}`);
    if (datos.ot.diagnostico) {
      doc.font('Helvetica-Bold').fillColor(TINTA).text('Diagnóstico del mecánico:');
      doc.font('Helvetica').fillColor(TINTA_SUAVE).text(`  ${datos.ot.diagnostico}`);
    }
    doc.moveDown(0.8);
  }

  private trabajosRealizados(doc: PDFKit.PDFDocument, items: OtItemPdf[]): void {
    doc.font('Helvetica-Bold').fontSize(10).fillColor(TINTA).text('Trabajos realizados:');
    doc.font('Helvetica').fontSize(9).fillColor(TINTA_SUAVE);
    if (items.length === 0) {
      doc.text('  Todavía no se cargaron consumos en esta orden.');
      return;
    }
    for (const item of items) {
      doc.text(
        `  • ${item.descripcion} (${ETIQUETA_TIPO_ITEM[item.tipo]}) — ${item.cantidad} x ${formatearMonto(item.precioUnitario)} = ${formatearMonto(item.subtotal)}`,
      );
      if (item.garantia) {
        doc.text(
          `    Garantía: ${item.garantia.meses} meses / ${item.garantia.km.toLocaleString('es-AR')} km`,
        );
      }
    }
  }

  private total(doc: PDFKit.PDFDocument, totalGeneral: string): void {
    doc.moveDown(0.5);
    this.separador(doc);
    doc.moveDown(0.5);
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor(TINTA)
      .text(`Total: ${formatearMonto(totalGeneral)}`);
  }
}
