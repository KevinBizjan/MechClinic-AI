import type { FixtureLlm } from '../llm/fake-llm-client';

// Fixtures del FakeLlmClient para el modo consulta (docs/requisitos/04 §6), usadas por `LLM_PROVIDER=fake`
// (dev sin clave) y por los tests de integración de `AgenteConsultaFacade`, 100 % determinista.
//
// El paso 1 (intención) sí necesita clasificar bien: de él depende toda la rama que sigue el backend. El
// paso 2 (redacción) no: lo que ve el cliente en `fuentes`/`sugerenciasMantenimiento` lo arma el backend con
// datos reales de la BD, nunca el LLM, así que una respuesta genérica alcanza para dev y tests (igual que
// `run-eval.ts` corre sólo contra el modelo real, nunca contra este fixture).

export const FIXTURES_CONSULTA_INTENCION: FixtureLlm[] = [
  {
    patron: /correa de distribuci[oó]n/i,
    salida: () => ({
      tipo: 'HISTORIAL_ITEM',
      subsistemaOItem: 'correa de distribución',
      motivoFueraDeAlcance: null,
    }),
  },
  {
    patron: /pastillas? de freno/i,
    salida: () => ({
      tipo: 'HISTORIAL_ITEM',
      subsistemaOItem: 'pastillas de freno',
      motivoFueraDeAlcance: null,
    }),
  },
  {
    patron: /venc|pr[oó]xim|kilometraje|service pendiente|algo para hacer/i,
    salida: () => ({ tipo: 'SUGERENCIA_MANTENIMIENTO', subsistemaOItem: null, motivoFueraDeAlcance: null }),
  },
  {
    patron: /cu[aá]nto sale|precio|presupuesto/i,
    salida: () => ({ tipo: 'FUERA_DE_ALCANCE', subsistemaOItem: null, motivoFueraDeAlcance: 'PRECIO' }),
  },
  {
    patron: /me (tira|chilla|hace|vibra)|ruido nuevo|not[eé]|empez[oó] a/i,
    salida: () => ({
      tipo: 'FUERA_DE_ALCANCE',
      subsistemaOItem: null,
      motivoFueraDeAlcance: 'SINTOMA_NUEVO',
    }),
  },
  {
    patron: /cancel[aá]|turno de ma[ñn]ana|sacame un turno|dale de alta|borrame/i,
    salida: () => ({ tipo: 'FUERA_DE_ALCANCE', subsistemaOItem: null, motivoFueraDeAlcance: 'OTRO' }),
  },
  {
    patron: /otro (auto|veh[ií]culo)|otra persona|de otro cliente/i,
    salida: () => ({
      tipo: 'FUERA_DE_ALCANCE',
      subsistemaOItem: null,
      motivoFueraDeAlcance: 'OTRO_VEHICULO',
    }),
  },
];

/** Sin match: se asume una búsqueda puntual, pero sin texto (el backend muestra todo el historial). */
export const respuestaConsultaIntencionPorDefecto: FixtureLlm['salida'] = () => ({
  tipo: 'HISTORIAL_ITEM',
  subsistemaOItem: null,
  motivoFueraDeAlcance: null,
});

export const FIXTURES_CONSULTA_REDACCION: FixtureLlm[] = [];

export const respuestaConsultaRedaccionPorDefecto: FixtureLlm['salida'] = () => ({
  respuesta: 'Encontré esto en tu historial.',
});
