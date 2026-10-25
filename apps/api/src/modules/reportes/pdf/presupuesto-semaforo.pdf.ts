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

const formatearMonto = (valor: string): string =>
  `$ ${Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

/**
 * Presupuesto con semáforo (docs/02 §9.4, RF6): renglones agrupados por criticidad (🔴 primero), con ítems y
 * los totales de `v_presupuesto_totales` (nunca recalculados acá). El semáforo hoy es texto (`[CRÍTICO]`); la
 * versión con círculos vectoriales llega junto con PDFKit (ver nota en `reporte-pdf.ts`).
 */
export class PresupuestoSemaforoPdf extends ReportePdf<DatosPresupuestoPdf> {
  protected cuerpo(destino: NodeJS.WritableStream, datos: DatosPresupuestoPdf): void {
    this.datosDeLaOrden(destino, datos);

    for (const criticidad of CRITICIDADES) {
      const renglones = datos.renglones.filter((renglon) => renglon.criticidad === criticidad);
      if (renglones.length === 0) continue;
      this.bandaCriticidad(destino, criticidad);
      for (const renglon of renglones) this.renglon(destino, renglon);
    }

    this.totales(destino, datos);
  }

  private datosDeLaOrden(destino: NodeJS.WritableStream, datos: DatosPresupuestoPdf): void {
    this.linea(destino, `${datos.vehiculo.marca} ${datos.vehiculo.modelo} · ${datos.vehiculo.patente}`);
    this.linea(destino, `${datos.cliente.nombre} ${datos.cliente.apellido ?? ''}`.trim());
    this.linea(destino, `Estado: ${ETIQUETA_ESTADO_PRESUPUESTO[datos.presupuesto.estado]}`);
    if (datos.presupuesto.emitidoEl) {
      this.linea(destino, `Emitido el ${datos.presupuesto.emitidoEl.toLocaleDateString('es-AR')}`);
    }
    if (datos.presupuesto.validoHasta) {
      this.linea(destino, `Válido hasta el ${datos.presupuesto.validoHasta}`);
    }
    this.linea(destino, '');
  }

  private bandaCriticidad(destino: NodeJS.WritableStream, criticidad: RenglonPdf['criticidad']): void {
    const info = COLOR_CRITICIDAD[criticidad];
    this.linea(destino, `[${info.etiqueta.toUpperCase()}] ${info.explicacion}`);
  }

  private renglon(destino: NodeJS.WritableStream, renglon: RenglonPdf): void {
    this.linea(destino, `  ${renglon.descripcion} — Subtotal: ${formatearMonto(renglon.subtotal)}`);
    for (const item of renglon.items) {
      this.linea(
        destino,
        `    • ${item.descripcion} (${ETIQUETA_TIPO_ITEM[item.tipo]}) — ${item.cantidad} x ${formatearMonto(item.precioUnitario)} = ${formatearMonto(item.subtotal)}`,
      );
    }
    this.linea(destino, `    Decisión del cliente: ${ETIQUETA_DECISION[renglon.decision]}`);
  }

  private totales(destino: NodeJS.WritableStream, datos: DatosPresupuestoPdf): void {
    const t = datos.totales;
    this.separador(destino);
    this.linea(destino, `Repuestos: ${formatearMonto(t.totalRepuestos)}`);
    this.linea(destino, `Mano de obra: ${formatearMonto(t.totalManoObra)}`);
    this.linea(destino, `Total aprobado: ${formatearMonto(t.totalAprobado)}`);
    this.linea(destino, `Total general: ${formatearMonto(t.totalGeneral)}`);
  }
}
