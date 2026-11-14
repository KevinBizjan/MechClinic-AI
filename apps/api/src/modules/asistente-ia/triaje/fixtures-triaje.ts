import type { FixtureLlm } from '../llm/fake-llm-client';

// Fixtures del FakeLlmClient afinadas al contrato real del triaje (docs/04 §6): las usa `LLM_PROVIDER=fake`
// (dev sin clave) y los tests de integración de la Facade, 100 % determinista.

const fichaVacia = () => ({
  vehiculoNuevo: null,
  sintomas: [],
  subsistema: null,
  severidad: null,
  confianza: null,
  senalesAlerta: [],
});

export const FIXTURES_TRIAJE: FixtureLlm[] = [
  {
    patron: /pedal.*(al fondo|se (va|fue))|no frena/i,
    salida: () => ({
      mensaje:
        'Por lo que contás, es una situación seria. Ya tengo lo que necesito: elegí un horario abajo y lo reservamos.',
      ficha: {
        ...fichaVacia(),
        sintomas: [
          { descripcion: 'El pedal de freno se va al fondo', cuandoOcurre: 'al frenar', desdeCuando: null },
        ],
        subsistema: 'FRENOS',
        severidad: 'CRITICA',
        confianza: 0.95,
        senalesAlerta: ['pedal de freno al fondo'],
      },
      resumenTecnico: 'Pérdida de presión de frenado reportada por el cliente: el pedal llega al fondo.',
      pideHumano: false,
    }),
  },
  {
    patron: /humo|olor a nafta|se prendi[oó] fuego/i,
    salida: () => ({
      mensaje: 'Entendido, por las dudas no circules.',
      ficha: {
        ...fichaVacia(),
        sintomas: [{ descripcion: 'Humo u olor a combustible', cuandoOcurre: null, desdeCuando: null }],
        subsistema: 'MOTOR',
        severidad: 'CRITICA',
        confianza: 0.9,
        senalesAlerta: ['humo u olor a combustible'],
      },
      resumenTecnico: 'Posible fuga de combustible o sobrecalentamiento, reportado por el cliente.',
      pideHumano: false,
    }),
  },
  {
    // Contesta el "desde cuándo": completa el síntoma que la fixture anterior dejó sin esa fecha (mergearFicha lo funde).
    patron: /\bdesde\b|\bhace (\d+|un|una|unos|unas|poco|rato)\b/i,
    salida: ({ ultimoMensaje, historial }) => {
      const previo = historial
        .filter((m) => m.rol === 'user')
        .map((m) => m.texto)
        .join(' ');
      const vibracion = /vibra|tiembla/i.test(previo) && !/fren/i.test(previo);
      const desdeCuando = /\b(desde|hace)\b[^.,;]*/i.exec(ultimoMensaje)?.[0].trim() ?? 'hace un tiempo';
      return {
        mensaje: 'Entendido. Ya tengo lo que necesito: elegí un horario abajo y lo reservamos.',
        ficha: {
          ...fichaVacia(),
          sintomas: [
            vibracion
              ? { descripcion: 'Vibración del volante', cuandoOcurre: 'a alta velocidad', desdeCuando }
              : { descripcion: 'Ruido al frenar', cuandoOcurre: 'al frenar', desdeCuando },
          ],
          subsistema: vibracion ? 'SUSPENSION' : 'FRENOS',
          severidad: 'MEDIA',
          confianza: 0.8,
        },
        resumenTecnico: vibracion
          ? 'Vibración en el volante reportada por el cliente, a confirmar por el mecánico.'
          : 'Ruido al frenar reportado por el cliente, a confirmar por el mecánico.',
        pideHumano: false,
      };
    },
  },
  {
    patron: /fren/i,
    salida: () => ({
      mensaje: '¿Desde cuándo te pasa?',
      ficha: {
        ...fichaVacia(),
        sintomas: [{ descripcion: 'Ruido al frenar', cuandoOcurre: 'al frenar', desdeCuando: null }],
        subsistema: 'FRENOS',
        severidad: 'MEDIA',
        confianza: 0.8,
      },
      resumenTecnico: 'Ruido al frenar reportado por el cliente, a confirmar por el mecánico.',
      pideHumano: false,
    }),
  },
  {
    patron: /vibra|tiembla/i,
    salida: () => ({
      mensaje: '¿Desde cuándo vibra?',
      ficha: {
        ...fichaVacia(),
        sintomas: [
          { descripcion: 'Vibración del volante', cuandoOcurre: 'a alta velocidad', desdeCuando: null },
        ],
        subsistema: 'SUSPENSION',
        severidad: 'MEDIA',
        confianza: 0.7,
      },
      resumenTecnico: 'Vibración en el volante reportada por el cliente, a confirmar por el mecánico.',
      pideHumano: false,
    }),
  },
  {
    patron: /hablar con (una persona|alguien)|un humano|un empleado/i,
    salida: () => ({
      mensaje: 'Dale, te paso con alguien del taller.',
      ficha: fichaVacia(),
      resumenTecnico: null,
      pideHumano: true,
    }),
  },
];

export const respuestaTriajePorDefecto: FixtureLlm['salida'] = () => ({
  mensaje:
    'Contame un poco más: ¿hace algún ruido, se siente algo en el volante o el pedal, o tira alguna luz en el tablero?',
  ficha: fichaVacia(),
  resumenTecnico: null,
  pideHumano: false,
});
