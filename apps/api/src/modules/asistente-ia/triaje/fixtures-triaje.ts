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
      mensaje: 'Por lo que contás, es una situación seria. ¿Desde cuándo te pasa esto?',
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
    patron: /fren/i,
    salida: () => ({
      mensaje: '¿El ruido aparece siempre que frenás o sólo a veces?',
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
      mensaje: '¿A qué velocidad empieza a vibrar?',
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
