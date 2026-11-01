// El agente no informa precios (CLAUDE.md §7, docs/04 §1 y §7.7): si el mensaje redactado por el LLM
// menciona un monto, se descarta y se reintenta en vez de mostrárselo al cliente.
const PATRON_MONTO = /\$\s?\d|\b\d[\d.,]*\s*(pesos|ars)\b|\bpreci(o|os)\b/i;

export function contieneMontoOPrecio(mensaje: string): boolean {
  return PATRON_MONTO.test(mensaje);
}
