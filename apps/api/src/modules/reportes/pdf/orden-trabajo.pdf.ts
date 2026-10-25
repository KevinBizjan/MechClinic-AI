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

const formatearMonto = (valor: string): string =>
  `$ ${Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

const formatearFecha = (fecha: Date): string => fecha.toLocaleDateString('es-AR');

/** Orden de trabajo (docs/02 §9.4, RF3): datos del ingreso, trabajos realizados (`ot_items`) y garantías. */
export class OrdenTrabajoPdf extends ReportePdf<DatosOrdenTrabajoPdf> {
  protected cuerpo(destino: NodeJS.WritableStream, datos: DatosOrdenTrabajoPdf): void {
    this.datosDelIngreso(destino, datos);
    this.trabajosRealizados(destino, datos.items);
    this.total(destino, datos.totalGeneral);
  }

  private datosDelIngreso(destino: NodeJS.WritableStream, datos: DatosOrdenTrabajoPdf): void {
    this.linea(destino, `${datos.vehiculo.marca} ${datos.vehiculo.modelo} · ${datos.vehiculo.patente}`);
    this.linea(destino, `${datos.cliente.nombre} ${datos.cliente.apellido ?? ''}`.trim());
    this.linea(destino, `${datos.ot.kmIngreso.toLocaleString('es-AR')} km al ingreso`);
    this.linea(destino, `Estado: ${ETIQUETA_ESTADO_VISIBLE[datos.ot.estadoVisible]}`);
    this.linea(destino, `Ingresada el ${formatearFecha(datos.ot.ingresadoEl)}`);
    if (datos.ot.finalizadoEl) this.linea(destino, `Finalizada el ${formatearFecha(datos.ot.finalizadoEl)}`);
    if (datos.ot.entregadoEl) this.linea(destino, `Entregada el ${formatearFecha(datos.ot.entregadoEl)}`);
    this.linea(destino, '');

    this.linea(destino, 'Motivo de ingreso:');
    this.linea(destino, `  ${datos.ot.motivoIngreso}`);
    if (datos.ot.diagnostico) {
      this.linea(destino, 'Diagnóstico del mecánico:');
      this.linea(destino, `  ${datos.ot.diagnostico}`);
    }
    this.linea(destino, '');
  }

  private trabajosRealizados(destino: NodeJS.WritableStream, items: OtItemPdf[]): void {
    this.linea(destino, 'Trabajos realizados:');
    if (items.length === 0) {
      this.linea(destino, '  Todavía no se cargaron consumos en esta orden.');
      return;
    }
    for (const item of items) {
      this.linea(
        destino,
        `  • ${item.descripcion} (${ETIQUETA_TIPO_ITEM[item.tipo]}) — ${item.cantidad} x ${formatearMonto(item.precioUnitario)} = ${formatearMonto(item.subtotal)}`,
      );
      if (item.garantia) {
        this.linea(
          destino,
          `    Garantía: ${item.garantia.meses} meses / ${item.garantia.km.toLocaleString('es-AR')} km`,
        );
      }
    }
  }

  private total(destino: NodeJS.WritableStream, totalGeneral: string): void {
    this.separador(destino);
    this.linea(destino, `Total: ${formatearMonto(totalGeneral)}`);
  }
}
