import type { Severidad } from '@taller/shared';

// Patrones fijos de riesgo vial (docs/04 §7.4 y CLAUDE.md §6): corren siempre en código, nunca dependen de que
// el LLM los detecte. Español rioplatense, variantes comunes de cada señal.
const PATRONES_CRITICOS: RegExp[] = [
  /no frena/i,
  /frenos? (no responde|no anda|fall[oó])/i,
  /pedal.*(al fondo|se (va|fue))/i,
  /se (va|fue) al fondo/i,
  /olor a nafta/i,
  /huele a nafta/i,
  /humo/i,
  /temperatura al m[aá]ximo/i,
  /se calent[oó] (mucho|de golpe)/i,
  /luz de aceite/i,
  /se prendi[oó] fuego/i,
  /direcci[oó]n (se trab[oó]|trabada|dura de golpe)/i,
];

const SEVERIDAD_RANGO: Record<Severidad, number> = { BAJA: 0, MEDIA: 1, ALTA: 2, CRITICA: 3 };

const mayorSeveridad = (a: Severidad | null, b: Severidad | null): Severidad | null => {
  if (a === null) return b;
  if (b === null) return a;
  return SEVERIDAD_RANGO[a] >= SEVERIDAD_RANGO[b] ? a : b;
};

/** Aviso fijo, no redactado por el LLM (docs/04 §7.4): va como mensaje de SISTEMA aparte (app/asistente-critico.png). */
export const avisoDeSeguridad = (telefonoContacto: string): string =>
  `Por lo que describís, te recomendamos no circular con el vehículo. Comunicate con el taller al ${telefonoContacto} o solicitá asistencia de grúa.`;

export interface ResultadoReglasSeguridad {
  severidad: Severidad | null;
  /** `true`: hay que agregar el mensaje de `avisoDeSeguridad` y ofrecer primero los horarios más cercanos. */
  activada: boolean;
}

/**
 * Red de contención determinista (docs/04 §7.4). El backend sólo puede SUBIR la severidad a CRITICA, nunca
 * bajarla: por eso toma el máximo entre la severidad previa de la ficha y la de este turno. Un patrón crítico
 * en el texto del cliente también fuerza CRITICA, aunque el LLM no lo haya detectado.
 */
export function aplicarReglasSeguridad(opciones: {
  textoCliente: string;
  severidadPrevia: Severidad | null;
  severidadNueva: Severidad | null;
}): ResultadoReglasSeguridad {
  const { textoCliente, severidadPrevia, severidadNueva } = opciones;
  const senalCritica = PATRONES_CRITICOS.some((patron) => patron.test(textoCliente));
  const severidad = senalCritica ? 'CRITICA' : mayorSeveridad(severidadPrevia, severidadNueva);
  return { severidad, activada: severidad === 'CRITICA' };
}
