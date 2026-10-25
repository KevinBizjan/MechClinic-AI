/**
 * Suma montos decimales (`numeric` de la BD, strings en el DTO) sin pasar por aritmética de punto flotante:
 * cada valor se lleva a centavos enteros, se suma y se vuelve a formatear (CLAUDE.md §3, "prohibido
 * number/float para montos" — acá el `number` intermedio son centavos enteros, no el monto en sí).
 */

const aCentavos = (valor: string): number => {
  const negativo = valor.trim().startsWith('-');
  const [enteros = '0', decimales = ''] = valor.trim().replace('-', '').split('.');
  const centavos = Number(enteros) * 100 + Number(decimales.padEnd(2, '0').slice(0, 2));
  return negativo ? -centavos : centavos;
};

const deCentavos = (centavos: number): string => {
  const signo = centavos < 0 ? '-' : '';
  const absolutos = Math.abs(Math.round(centavos));
  return `${signo}${Math.trunc(absolutos / 100)}.${String(absolutos % 100).padStart(2, '0')}`;
};

/** Vacío suma `"0.00"`, igual que `COALESCE(SUM(...), 0)` de `v_presupuesto_totales` (docs/03 §4). */
export function sumarMontos(valores: readonly string[]): string {
  return deCentavos(valores.reduce((total, valor) => total + aCentavos(valor), 0));
}
