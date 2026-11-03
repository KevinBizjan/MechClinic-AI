import type { Actor } from '../../shared/types';
import type { CatalogoService } from '../catalogo/catalogo.service';
import type { HistorialService } from '../historial/historial.service';
import type { OrdenesTrabajoService } from '../ordenes-trabajo/ordenes-trabajo.service';
import type { PresupuestosService } from '../presupuestos/presupuestos.service';
import { ReporteFactory } from './pdf/reporte-factory';
import type { DatosHistorialClinicoPdf, DatosOrdenTrabajoPdf, DatosPresupuestoPdf } from './pdf/tipos';

/** Suma strings decimales en centavos enteros: evita la imprecisión de punto flotante (CLAUDE.md §3). */
const sumarMontos = (valores: string[]): string => {
  const centavos = valores.reduce((total, valor) => {
    const [enteros, decimales = '0'] = valor.split('.');
    return total + Number(enteros) * 100 + Number(decimales.padEnd(2, '0').slice(0, 2));
  }, 0);
  return `${Math.trunc(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`;
};

/**
 * API pública del módulo reportes (docs/02 §9.4, Factory Method, RF3/RF6). Arma los datos de cada PDF a
 * partir de la API pública de `ordenes-trabajo`, `presupuestos` e `historial` — nunca de sus repositorios — así que la
 * autorización por propiedad es la misma que ya aplica `OrdenesTrabajoService.obtener` (CLAUDE.md §6): un
 * CLIENTE ajeno nunca llega a generar el documento.
 */
export class ReportesService {
  constructor(
    private readonly ordenesTrabajo: OrdenesTrabajoService,
    private readonly presupuestos: PresupuestosService,
    private readonly catalogo: CatalogoService,
    private readonly historial: HistorialService,
  ) {}

  async generarPresupuestoPdf(
    actor: Actor,
    presupuestoId: number,
    destino: NodeJS.WritableStream,
  ): Promise<void> {
    const detalle = await this.presupuestos.obtenerDetalle(presupuestoId);
    // 404 si la OT (y por lo tanto el presupuesto) es de otro CLIENTE; no-op para ADMIN y MECANICO.
    const ot = await this.ordenesTrabajo.obtener(actor, detalle.presupuesto.otId);
    const { nombreTaller, telefonoContacto } = await this.catalogo.obtenerConfiguracion();

    const datos: DatosPresupuestoPdf = {
      taller: { nombre: nombreTaller, telefono: telefonoContacto },
      titulo: 'Presupuesto',
      subtitulo: `OT-${String(ot.ot.id).padStart(6, '0')}`,
      generadoEl: new Date(),
      presupuesto: {
        id: detalle.presupuesto.id,
        estado: detalle.presupuesto.estado,
        emitidoEl: detalle.presupuesto.emitidoEn,
        validoHasta: detalle.presupuesto.validoHasta,
      },
      vehiculo: ot.vehiculo,
      cliente: ot.cliente,
      renglones: detalle.renglones.map(({ renglon, items }) => ({
        descripcion: renglon.descripcion,
        criticidad: renglon.criticidad,
        decision: renglon.decision,
        subtotal: sumarMontos(items.map((item) => item.subtotal ?? '0.00')),
        items: items.map((item) => ({
          descripcion: item.descripcion,
          tipo: item.tipo,
          cantidad: item.cantidad,
          precioUnitario: item.precioUnitario,
          subtotal: item.subtotal ?? '0.00',
        })),
      })),
      totales: detalle.totales,
    };

    ReporteFactory.crear('PRESUPUESTO').generar(datos, destino);
  }

  async generarOrdenTrabajoPdf(actor: Actor, otId: number, destino: NodeJS.WritableStream): Promise<void> {
    // 404 si la OT es de otro CLIENTE, igual que una inexistente (CLAUDE.md §6).
    const detalle = await this.ordenesTrabajo.obtener(actor, otId);
    const [items, totalGeneral, configuracion] = await Promise.all([
      this.ordenesTrabajo.itemsDeOt(otId),
      this.ordenesTrabajo.totalDeItemsDeOt(otId),
      this.catalogo.obtenerConfiguracion(),
    ]);

    const datos: DatosOrdenTrabajoPdf = {
      taller: { nombre: configuracion.nombreTaller, telefono: configuracion.telefonoContacto },
      titulo: 'Orden de trabajo',
      subtitulo: `OT-${String(detalle.ot.id).padStart(6, '0')}`,
      generadoEl: new Date(),
      ot: {
        id: detalle.ot.id,
        estado: detalle.ot.estado,
        estadoVisible: detalle.estadoVisible,
        kmIngreso: detalle.ot.kmIngreso,
        motivoIngreso: detalle.ot.motivoIngreso,
        diagnostico: detalle.ot.diagnostico,
        ingresadoEl: detalle.ot.ingresadoEn,
        finalizadoEl: detalle.ot.finalizadoEn,
        entregadoEl: detalle.ot.entregadoEn,
      },
      vehiculo: detalle.vehiculo,
      cliente: detalle.cliente,
      items: items.map((item) => ({
        descripcion: item.descripcion,
        tipo: item.tipo,
        cantidad: item.cantidad,
        precioUnitario: item.precioUnitario,
        subtotal: item.subtotal ?? '0.00',
        garantia:
          item.garantiaMeses !== null && item.garantiaKm !== null
            ? { meses: item.garantiaMeses, km: item.garantiaKm }
            : null,
      })),
      totalGeneral,
    };

    ReporteFactory.crear('ORDEN_TRABAJO').generar(datos, destino);
  }
  /**
   * Historial clínico de un vehículo (M6-P5). Usa los mismos métodos de `HistorialService` que el endpoint JSON, así la
   * autorización por propiedad (404 a un CLIENTE ajeno) y el filtro H-4 del responsable son idénticos.
   */
  async generarHistorialPdf(actor: Actor, vehiculoId: number, destino: NodeJS.WritableStream): Promise<void> {
    const [historial, proximos, configuracion] = await Promise.all([
      this.historial.obtenerHistorial(actor, vehiculoId),
      this.historial.proximosServicios(actor, vehiculoId),
      this.catalogo.obtenerConfiguracion(),
    ]);

    const datos: DatosHistorialClinicoPdf = {
      taller: { nombre: configuracion.nombreTaller, telefono: configuracion.telefonoContacto },
      titulo: 'Historial clínico',
      subtitulo: `${historial.vehiculo.marca} ${historial.vehiculo.modelo} · ${historial.vehiculo.patente}`,
      generadoEl: new Date(),
      zonaHoraria: configuracion.zonaHoraria,
      vehiculo: historial.vehiculo,
      titular: historial.titular,
      kmActual: historial.kmActual,
      servicios: historial.servicios.map((servicio) => ({
        otId: servicio.ot.id,
        entregadoEl: servicio.ot.entregadoEn,
        kmIngreso: servicio.ot.kmIngreso,
        motivoIngreso: servicio.ot.motivoIngreso,
        diagnostico: servicio.ot.diagnostico,
        observaciones: servicio.ot.observaciones,
        responsable: servicio.responsable,
        trabajos: servicio.trabajos.map(({ subsistema, items }) => ({
          subsistema: subsistema.nombre,
          items: items.map((item) => ({
            descripcion: item.descripcion,
            tipo: item.tipo,
            cantidad: item.cantidad,
            garantia: item.garantia,
            totalFotos: item.adjuntos.length,
            notasCorreccion: item.notasCorreccion.map((nota) => ({
              texto: nota.texto,
              creadaEl: nota.creadoEn,
            })),
          })),
        })),
      })),
      proximosServicios: proximos.servicios.map((servicio) => ({
        nombre: servicio.nombre,
        exacto: servicio.exacto,
        nuncaRegistrado: servicio.nuncaRegistrado,
        vencido: servicio.vencido,
        ultimoKm: servicio.ultimoKm,
        proximoKm: servicio.proximoKm,
        proximaFecha: servicio.proximaFecha,
        faltanKm: servicio.faltanKm,
      })),
    };

    ReporteFactory.crear('HISTORIAL_CLINICO').generar(datos, destino);
  }
}
