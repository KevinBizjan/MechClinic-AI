import { describe, expect, it } from 'vitest';
import { evaluarCompletitud, fichaVacia, listaParaAgendar, mergearFicha } from '../ficha';
import type { SalidaTriaje } from '../salida-llm.schema';

const salida = (
  datos: Partial<SalidaTriaje['ficha']> = {},
  resto: Partial<SalidaTriaje> = {},
): SalidaTriaje => ({
  mensaje: 'ok',
  resumenTecnico: null,
  pideHumano: false,
  ...resto,
  ficha: {
    vehiculoNuevo: null,
    sintomas: [],
    subsistema: null,
    severidad: null,
    confianza: null,
    senalesAlerta: [],
    ...datos,
  },
});

describe('mergearFicha', () => {
  it('nunca toca vehiculoId: lo fija la UI, no el LLM', () => {
    const actual = { ...fichaVacia(), vehiculoId: 42 };
    const resultado = mergearFicha(actual, salida());
    expect(resultado.vehiculoId).toBe(42);
  });

  it('con vehiculoId ya fijado, descarta cualquier vehiculoNuevo que mande el LLM', () => {
    const actual = { ...fichaVacia(), vehiculoId: 42 };
    const resultado = mergearFicha(
      actual,
      salida({ vehiculoNuevo: { patente: 'ABC123', marca: 'Ford', modelo: 'Fiesta', anio: 2020 } }),
    );
    expect(resultado.vehiculoNuevo).toBeNull();
  });

  it('acumula síntomas nuevos sin duplicar una descripción ya registrada', () => {
    const actual = {
      ...fichaVacia(),
      sintomas: [{ descripcion: 'Chirrido al frenar', cuandoOcurre: null, desdeCuando: null }],
    };
    const resultado = mergearFicha(
      actual,
      salida({
        sintomas: [
          { descripcion: 'chirrido al frenar', cuandoOcurre: null, desdeCuando: null }, // mismo, sólo cambia mayúsculas
          { descripcion: 'Vibra el volante', cuandoOcurre: 'a alta velocidad', desdeCuando: null },
        ],
      }),
    );
    expect(resultado.sintomas).toHaveLength(2);
    expect(resultado.sintomas.map((s) => s.descripcion)).toEqual(['Chirrido al frenar', 'Vibra el volante']);
  });

  it('un campo null del LLM no borra un valor ya confirmado en un turno anterior', () => {
    const actual = { ...fichaVacia(), subsistema: 'FRENOS', severidad: 'MEDIA' as const, confianza: 0.8 };
    const resultado = mergearFicha(actual, salida({ subsistema: null, severidad: null, confianza: null }));
    expect(resultado.subsistema).toBe('FRENOS');
    expect(resultado.severidad).toBe('MEDIA');
    expect(resultado.confianza).toBe(0.8);
  });

  it('un valor nuevo no nulo sí actualiza el campo', () => {
    const actual = { ...fichaVacia(), severidad: 'BAJA' as const };
    const resultado = mergearFicha(actual, salida({ severidad: 'ALTA' }));
    expect(resultado.severidad).toBe('ALTA');
  });

  it('acumula señales de alerta sin duplicar', () => {
    const actual = { ...fichaVacia(), senalesAlerta: ['ruido fuerte'] };
    const resultado = mergearFicha(actual, salida({ senalesAlerta: ['ruido fuerte', 'olor a quemado'] }));
    expect(resultado.senalesAlerta).toEqual(['ruido fuerte', 'olor a quemado']);
  });

  it('pideHumano refleja siempre el último turno', () => {
    const actual = { ...fichaVacia(), pideHumano: true };
    const resultado = mergearFicha(actual, salida({}, { pideHumano: false }));
    expect(resultado.pideHumano).toBe(false);
  });
});

describe('evaluarCompletitud', () => {
  const base = {
    ...fichaVacia(),
    vehiculoId: 1,
    sintomas: [{ descripcion: 'x', cuandoOcurre: null, desdeCuando: null }],
    subsistema: 'FRENOS',
    severidad: 'MEDIA' as const,
    confianza: 0.9,
    resumenTecnico: 'Resumen',
  };

  it('está completa cuando hay vehículo, síntomas, subsistema, severidad, resumen y confianza alta', () => {
    expect(evaluarCompletitud(base)).toEqual({ completa: true, subsistemaEfectivo: 'FRENOS' });
  });

  it('no está completa sin ningún síntoma', () => {
    expect(evaluarCompletitud({ ...base, sintomas: [] }).completa).toBe(false);
  });

  it('no está completa sin vehículo identificado (ni vehiculoId ni vehiculoNuevo completo)', () => {
    expect(evaluarCompletitud({ ...base, vehiculoId: null }).completa).toBe(false);
  });

  it('un vehículo nuevo con todos los campos cuenta como identificado', () => {
    const resultado = evaluarCompletitud({
      ...base,
      vehiculoId: null,
      vehiculoNuevo: { patente: 'ABC123', marca: 'Ford', modelo: 'Fiesta', anio: 2020 },
    });
    expect(resultado.completa).toBe(true);
  });

  it('con confianza < 0.5 fuerza INDETERMINADO aunque haya un subsistema clasificado', () => {
    const resultado = evaluarCompletitud({ ...base, confianza: 0.3 });
    expect(resultado.subsistemaEfectivo).toBe('INDETERMINADO');
    expect(resultado.completa).toBe(true); // INDETERMINADO cuenta como subsistema válido para completitud
  });
});

describe('mergearFicha: completar un síntoma ya registrado', () => {
  it('el "desde cuándo" que llega después se funde en el mismo síntoma, no se pierde', () => {
    const actual = {
      ...fichaVacia(),
      sintomas: [{ descripcion: 'Chirrido al frenar', cuandoOcurre: 'al frenar', desdeCuando: null }],
    };
    const resultado = mergearFicha(
      actual,
      salida({
        sintomas: [{ descripcion: 'chirrido al frenar', cuandoOcurre: null, desdeCuando: 'hace una semana' }],
      }),
    );
    expect(resultado.sintomas).toEqual([
      { descripcion: 'Chirrido al frenar', cuandoOcurre: 'al frenar', desdeCuando: 'hace una semana' },
    ]);
  });

  it('un dato ya confirmado no lo pisa uno nuevo del mismo síntoma', () => {
    const actual = {
      ...fichaVacia(),
      sintomas: [{ descripcion: 'Ruido', cuandoOcurre: 'al frenar', desdeCuando: 'ayer' }],
    };
    const resultado = mergearFicha(
      actual,
      salida({ sintomas: [{ descripcion: 'ruido', cuandoOcurre: 'siempre', desdeCuando: 'hace un mes' }] }),
    );
    expect(resultado.sintomas[0]).toMatchObject({ cuandoOcurre: 'al frenar', desdeCuando: 'ayer' });
  });
});

describe('listaParaAgendar', () => {
  const completa = {
    ...fichaVacia(),
    vehiculoId: 1,
    sintomas: [{ descripcion: 'Chirrido al frenar', cuandoOcurre: 'al frenar', desdeCuando: null }],
    subsistema: 'FRENOS',
    severidad: 'MEDIA' as const,
    confianza: 0.8,
    resumenTecnico: 'Resumen',
  };

  it('una ficha completa pero sin "desde cuándo" NO se agenda con un mensaje vago (el agente sigue repreguntando)', () => {
    expect(listaParaAgendar(completa, 2)).toBe(false);
  });

  it('se agenda en cuanto algún síntoma trae el "desde cuándo"', () => {
    const conDesde = {
      ...completa,
      sintomas: [
        { descripcion: 'Chirrido al frenar', cuandoOcurre: 'al frenar', desdeCuando: 'hace una semana' },
      ],
    };
    expect(listaParaAgendar(conDesde, 2)).toBe(true);
  });

  it('un caso CRÍTICO se agenda ya, sin esperar el "desde cuándo" (seguridad primero)', () => {
    expect(listaParaAgendar({ ...completa, severidad: 'CRITICA' }, 2)).toBe(true);
  });

  it('una conversación larga se agenda igual, para no atrapar al cliente en preguntas que no sabe contestar', () => {
    expect(listaParaAgendar(completa, 3)).toBe(false);
    expect(listaParaAgendar(completa, 4)).toBe(true);
  });

  it('nunca se agenda si la ficha ni siquiera está completa', () => {
    expect(listaParaAgendar({ ...completa, sintomas: [] }, 10)).toBe(false);
    expect(listaParaAgendar({ ...completa, severidad: 'CRITICA', vehiculoId: null }, 10)).toBe(false);
  });
});
