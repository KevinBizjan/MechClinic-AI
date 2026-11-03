import { type FechaLocal, sumarMeses } from '../../../shared/time';

export type EstadoGarantia = 'VIGENTE' | 'VENCIDA';

export interface GarantiaEvaluada {
  meses: number | null;
  km: number | null;
  venceEl: FechaLocal | null;
  venceKm: number | null;
  estado: EstadoGarantia;
}

export interface EntradaGarantia {
  garantiaMeses: number | null;
  garantiaKm: number | null;
  /** Día de la entrega en la zona del taller: desde ahí corren los meses. */
  entregadoEl: FechaLocal;
  kmIngreso: number;
  kmActual: number;
  hoy: FechaLocal;
}

/**
 * Misma cuenta que `v_historial_clinico` (docs/03 §4): vence a `entregado_en + meses` y a `km_ingreso + garantia_km`,
 * y la garantía deja de valer con lo que ocurra primero. Depende de "hoy" y del km actual, por eso no se guarda.
 */
export function evaluarGarantia(entrada: EntradaGarantia): GarantiaEvaluada | null {
  const { garantiaMeses: meses, garantiaKm: km } = entrada;
  if (meses === null && km === null) return null;

  const venceEl = meses === null ? null : sumarMeses(entrada.entregadoEl, meses);
  const venceKm = km === null ? null : entrada.kmIngreso + km;
  const vigentePorFecha = venceEl === null || entrada.hoy <= venceEl;
  const vigentePorKm = venceKm === null || entrada.kmActual <= venceKm;
  return { meses, km, venceEl, venceKm, estado: vigentePorFecha && vigentePorKm ? 'VIGENTE' : 'VENCIDA' };
}
