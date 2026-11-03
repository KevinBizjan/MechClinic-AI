import { HistorialClinicoPdf } from './historial-clinico.pdf';
import { OrdenTrabajoPdf } from './orden-trabajo.pdf';
import { PresupuestoSemaforoPdf } from './presupuesto-semaforo.pdf';
import type { ReportePdf } from './reporte-pdf';
import type { DatosReporteBase, TipoReporte } from './tipos';

/**
 * Factory Method (docs/02 §9.4): instancia el PDF correcto según `tipo`. Devuelve `ReportePdf<DatosReporteBase>`
 * a propósito (el equivalente tipado de `ReportePdf<unknown>` de docs/02, ya que acá `T` está acotado a
 * `DatosReporteBase`): quien llama (`ReportesService`) siempre sabe qué `datos` concretos le corresponden a
 * cada `tipo`.
 */
export const ReporteFactory = {
  crear(tipo: TipoReporte): ReportePdf<DatosReporteBase> {
    switch (tipo) {
      case 'PRESUPUESTO':
        return new PresupuestoSemaforoPdf();
      case 'ORDEN_TRABAJO':
        return new OrdenTrabajoPdf();
      case 'HISTORIAL_CLINICO':
        return new HistorialClinicoPdf();
    }
  },
};
