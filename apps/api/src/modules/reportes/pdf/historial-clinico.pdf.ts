import { ReportePdf } from './reporte-pdf';
import type {
  DatosHistorialClinicoPdf,
  ItemHistorialPdf,
  ProximoServicioPdf,
  ServicioHistorialPdf,
} from './tipos';

const ETIQUETA_TIPO_ITEM = { REPUESTO: 'Repuesto', MANO_OBRA: 'Mano de obra' } as const;
const TINTA = '#1a1c20';
const TINTA_SUAVE = '#5e6169';
/** Alto mínimo libre para no dejar el encabezado de un servicio huérfano al pie de la página. */
const ALTO_MINIMO_BLOQUE = 120;

const formatearKm = (km: number): string => `${km.toLocaleString('es-AR')} km`;

// Las fechas se leen en la zona del taller: `toLocaleDateString` sin zona usaría la del servidor (UTC en Docker).
const formatearFecha = (fecha: Date, zona: string): string =>
  fecha.toLocaleDateString('es-AR', { timeZone: zona, day: '2-digit', month: '2-digit', year: 'numeric' });

/** `2027-01-02` → `02/01/2027`. */
const formatearFechaLocal = (fecha: string): string => fecha.split('-').reverse().join('/');

const nombreDe = (persona: { nombre: string; apellido: string | null }): string =>
  `${persona.nombre} ${persona.apellido ?? ''}`.trim();

/**
 * Historial clínico (docs/02 §9.4, RF3): datos del vehículo, cronología de servicios con km, trabajos y garantías, y
 * los próximos servicios. Recibe los datos ya filtrados por rol (H-4): este documento no decide qué se muestra.
 * La garantía va en texto (vigente o vencida), sin color: rojo, amarillo y verde son sólo del semáforo.
 */
export class HistorialClinicoPdf extends ReportePdf<DatosHistorialClinicoPdf> {
  protected cuerpo(doc: PDFKit.PDFDocument, datos: DatosHistorialClinicoPdf): void {
    this.datosDelVehiculo(doc, datos);
    this.cronologia(doc, datos);
    this.proximosServicios(doc, datos.proximosServicios);
  }

  private datosDelVehiculo(doc: PDFKit.PDFDocument, datos: DatosHistorialClinicoPdf): void {
    const { vehiculo } = datos;
    const anio = vehiculo.anio === null ? '' : ` ${vehiculo.anio}`;
    doc.font('Helvetica-Bold').fontSize(11).fillColor(TINTA);
    doc.text(`${vehiculo.marca} ${vehiculo.modelo}${anio} · ${vehiculo.patente}`);
    doc.font('Helvetica').fontSize(10).fillColor(TINTA_SUAVE);
    if (datos.titular) doc.text(`Titular: ${nombreDe(datos.titular)}`);
    if (datos.kmActual !== null) doc.text(`Kilometraje actual: ${formatearKm(datos.kmActual)}`);
    doc.text(
      `${datos.servicios.length} ${datos.servicios.length === 1 ? 'servicio registrado' : 'servicios registrados'}`,
    );
    doc.moveDown(0.8);
  }

  private cronologia(doc: PDFKit.PDFDocument, datos: DatosHistorialClinicoPdf): void {
    doc.font('Helvetica-Bold').fontSize(11).fillColor(TINTA).text('Cronología de servicios');
    doc.moveDown(0.4);
    if (datos.servicios.length === 0) {
      doc.font('Helvetica').fontSize(10).fillColor(TINTA_SUAVE).text('Todavía no hay servicios entregados.');
      doc.moveDown(0.8);
      return;
    }
    for (const servicio of datos.servicios) this.servicio(doc, servicio, datos.zonaHoraria);
  }

  private servicio(doc: PDFKit.PDFDocument, servicio: ServicioHistorialPdf, zona: string): void {
    if (doc.y > doc.page.height - doc.page.margins.bottom - ALTO_MINIMO_BLOQUE) doc.addPage();

    doc.font('Helvetica-Bold').fontSize(10).fillColor(TINTA);
    doc.text(
      `${formatearFecha(servicio.entregadoEl, zona)} · ${formatearKm(servicio.kmIngreso)} · OT-${String(servicio.otId).padStart(6, '0')}`,
    );
    doc.font('Helvetica').fillColor(TINTA_SUAVE);
    doc.text(`Motivo: ${servicio.motivoIngreso}`);
    if (servicio.diagnostico) doc.text(`Diagnóstico: ${servicio.diagnostico}`);
    if (servicio.observaciones) doc.text(`Observaciones: ${servicio.observaciones}`);
    if (servicio.responsable) doc.text(`Responsable: ${nombreDe(servicio.responsable)}`);

    for (const trabajo of servicio.trabajos) {
      doc.moveDown(0.3);
      doc.font('Helvetica-Bold').fontSize(9).fillColor(TINTA).text(trabajo.subsistema);
      for (const item of trabajo.items) this.item(doc, item, zona);
    }
    doc.moveDown(0.5);
    this.separador(doc);
    doc.moveDown(0.5);
  }

  private item(doc: PDFKit.PDFDocument, item: ItemHistorialPdf, zona: string): void {
    doc.font('Helvetica').fontSize(9).fillColor(TINTA_SUAVE);
    doc.text(`  • ${item.descripcion} (${ETIQUETA_TIPO_ITEM[item.tipo]}) x ${item.cantidad}`);
    if (item.garantia) {
      const { estado, meses, km, venceEl } = item.garantia;
      const alcance = [meses === null ? null : `${meses} meses`, km === null ? null : formatearKm(km)]
        .filter((parte) => parte !== null)
        .join(' / ');
      const vence = venceEl ? ` · hasta el ${formatearFechaLocal(venceEl)}` : '';
      doc.text(`      Garantía ${estado === 'VIGENTE' ? 'vigente' : 'vencida'}: ${alcance}${vence}`);
    }
    if (item.totalFotos > 0) {
      doc.text(`      ${item.totalFotos} ${item.totalFotos === 1 ? 'foto adjunta' : 'fotos adjuntas'}`);
    }
    for (const nota of item.notasCorreccion) {
      doc.text(`      Nota de corrección (${formatearFecha(nota.creadaEl, zona)}): ${nota.texto}`);
    }
  }

  private proximosServicios(doc: PDFKit.PDFDocument, proximos: ProximoServicioPdf[]): void {
    if (doc.y > doc.page.height - doc.page.margins.bottom - ALTO_MINIMO_BLOQUE) doc.addPage();
    doc.font('Helvetica-Bold').fontSize(11).fillColor(TINTA).text('Próximos servicios');
    doc.moveDown(0.4);
    doc.font('Helvetica').fontSize(9).fillColor(TINTA_SUAVE);
    if (proximos.length === 0) {
      doc.text('Sin intervalos cargados por el taller: no hay sugerencias.');
      return;
    }
    for (const proximo of proximos) {
      doc.font('Helvetica-Bold').fillColor(TINTA).text(`  • ${proximo.nombre}`, { continued: true });
      doc
        .font('Helvetica')
        .fillColor(TINTA_SUAVE)
        .text(`  ${this.detalle(proximo)}`);
    }
    doc.moveDown(0.3);
    doc.text(
      'Se calcula con los intervalos que cargó el taller. "Aproximado" indica un match por subsistema y texto.',
    );
  }

  private detalle(proximo: ProximoServicioPdf): string {
    if (proximo.nuncaRegistrado) return '— nunca registrado';
    const partes: string[] = [];
    if (proximo.proximoKm !== null) partes.push(`próximo a los ${formatearKm(proximo.proximoKm)}`);
    if (proximo.proximaFecha) partes.push(`o el ${formatearFechaLocal(proximo.proximaFecha)}`);
    const estado = proximo.vencido
      ? 'VENCIDO'
      : proximo.faltanKm !== null
        ? `faltan ${formatearKm(proximo.faltanKm)}`
        : '';
    const aproximado = proximo.exacto ? '' : ' (aproximado)';
    return `— ${[estado, ...partes].filter((parte) => parte.length > 0).join(' · ')}${aproximado}`;
  }
}
