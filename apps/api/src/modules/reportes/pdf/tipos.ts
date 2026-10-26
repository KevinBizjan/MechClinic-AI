import type {
  Criticidad,
  DecisionRenglon,
  EstadoOT,
  EstadoPresupuesto,
  EstadoVisibleOT,
  TipoItem,
} from '@taller/shared';

// Contrato del módulo reportes (M5-P9, docs/02 §9.4): lo que cada `ReportePdf<T>` necesita para dibujarse. Los
// montos y cantidades viajan como string decimal, igual que en el resto de la API (CLAUDE.md §3).

export type TipoReporte = 'PRESUPUESTO' | 'ORDEN_TRABAJO';

/** Lo que usa `ReportePdf.encabezado()` (Template Method): común a cualquier tipo de reporte. */
export interface DatosReporteBase {
  taller: { nombre: string; telefono: string };
  titulo: string;
  subtitulo: string;
  generadoEl: Date;
}

interface VehiculoPdf {
  patente: string;
  marca: string;
  modelo: string;
}

interface ClientePdf {
  nombre: string;
  apellido: string | null;
}

export interface ItemPdf {
  descripcion: string;
  tipo: TipoItem;
  cantidad: string;
  precioUnitario: string;
  subtotal: string;
}

export interface RenglonPdf {
  descripcion: string;
  criticidad: Criticidad;
  decision: DecisionRenglon;
  subtotal: string;
  items: ItemPdf[];
}

export interface TotalesPdf {
  totalGeneral: string;
  totalRojo: string;
  totalAmarillo: string;
  totalVerde: string;
  totalRepuestos: string;
  totalManoObra: string;
  totalAprobado: string;
}

export interface DatosPresupuestoPdf extends DatosReporteBase {
  presupuesto: {
    id: number;
    estado: EstadoPresupuesto;
    emitidoEl: Date | null;
    validoHasta: string | null;
  };
  vehiculo: VehiculoPdf;
  cliente: ClientePdf;
  renglones: RenglonPdf[];
  totales: TotalesPdf;
}

export interface OtItemPdf {
  descripcion: string;
  tipo: TipoItem;
  cantidad: string;
  precioUnitario: string;
  subtotal: string;
  garantia: { meses: number; km: number } | null;
}

export interface DatosOrdenTrabajoPdf extends DatosReporteBase {
  ot: {
    id: number;
    estado: EstadoOT;
    estadoVisible: EstadoVisibleOT;
    kmIngreso: number;
    motivoIngreso: string;
    diagnostico: string | null;
    ingresadoEl: Date;
    finalizadoEl: Date | null;
    entregadoEl: Date | null;
  };
  vehiculo: VehiculoPdf;
  cliente: ClientePdf;
  items: OtItemPdf[];
  totalGeneral: string;
}
