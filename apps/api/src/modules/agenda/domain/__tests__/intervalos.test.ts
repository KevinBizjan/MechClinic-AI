import { describe, expect, it } from 'vitest';
import { instanteLocal, type Rango } from '../../../../shared/time';
import { restarIntervalos } from '../intervalos';

const BA = 'America/Argentina/Buenos_Aires';
const hora = (hhmm: string) => instanteLocal('2026-09-21', hhmm, BA);
const rango = (desde: string, hasta: string): Rango => ({ inicio: hora(desde), fin: hora(hasta) });
// "09:00-10:00" es más fácil de leer en un fallo que dos instantes UTC.
const texto = (rangos: Rango[]) =>
  rangos.map(({ inicio, fin }) => {
    const local = (fecha: Date) =>
      new Intl.DateTimeFormat('en-GB', {
        timeZone: BA,
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).format(fecha);
    return `${local(inicio)}-${local(fin)}`;
  });

describe('restarIntervalos', () => {
  it('sin nada que quitar devuelve las ventanas tal cual', () => {
    expect(texto(restarIntervalos([rango('08:00', '12:00')], []))).toEqual(['08:00-12:00']);
  });

  it('un intervalo en el medio parte la ventana en dos', () => {
    expect(texto(restarIntervalos([rango('08:00', '12:00')], [rango('09:00', '10:00')]))).toEqual([
      '08:00-09:00',
      '10:00-12:00',
    ]);
  });

  it('un intervalo en un borde deja un solo resto', () => {
    const ventana = [rango('08:00', '12:00')];
    expect(texto(restarIntervalos(ventana, [rango('08:00', '09:00')]))).toEqual(['09:00-12:00']);
    expect(texto(restarIntervalos(ventana, [rango('11:00', '12:00')]))).toEqual(['08:00-11:00']);
  });

  it('un intervalo que cubre o excede la ventana la elimina', () => {
    expect(restarIntervalos([rango('08:00', '12:00')], [rango('08:00', '12:00')])).toEqual([]);
    expect(restarIntervalos([rango('08:00', '12:00')], [rango('07:00', '13:00')])).toEqual([]);
  });

  it('un intervalo que arranca antes o termina después sólo recorta la parte que se pisa', () => {
    const ventana = [rango('08:00', '12:00')];
    expect(texto(restarIntervalos(ventana, [rango('07:00', '09:00')]))).toEqual(['09:00-12:00']);
    expect(texto(restarIntervalos(ventana, [rango('11:00', '13:00')]))).toEqual(['08:00-11:00']);
  });

  it('un intervalo contiguo no recorta nada (los rangos son semiabiertos)', () => {
    const ventana = [rango('08:00', '12:00')];
    expect(texto(restarIntervalos(ventana, [rango('07:00', '08:00'), rango('12:00', '13:00')]))).toEqual([
      '08:00-12:00',
    ]);
  });

  it('un intervalo fuera de la ventana no la toca', () => {
    expect(texto(restarIntervalos([rango('08:00', '12:00')], [rango('14:00', '15:00')]))).toEqual([
      '08:00-12:00',
    ]);
  });

  it('acepta intervalos desordenados, superpuestos o pegados entre sí', () => {
    const quitar = [rango('10:00', '11:00'), rango('09:00', '10:00'), rango('09:30', '10:30')];
    expect(texto(restarIntervalos([rango('08:00', '12:00')], quitar))).toEqual([
      '08:00-09:00',
      '11:00-12:00',
    ]);
  });

  it('un intervalo contenido en otro más grande no reabre la ventana', () => {
    const quitar = [rango('09:00', '11:00'), rango('09:30', '10:00')];
    expect(texto(restarIntervalos([rango('08:00', '12:00')], quitar))).toEqual([
      '08:00-09:00',
      '11:00-12:00',
    ]);
  });

  it('resta a cada ventana por separado y no une las contiguas', () => {
    const ventanas = [rango('08:00', '12:00'), rango('12:00', '14:00')];
    expect(texto(restarIntervalos(ventanas, []))).toEqual(['08:00-12:00', '12:00-14:00']);
    expect(texto(restarIntervalos(ventanas, [rango('11:00', '13:00')]))).toEqual([
      '08:00-11:00',
      '13:00-14:00',
    ]);
  });

  it('no modifica las entradas', () => {
    const ventanas = [rango('08:00', '12:00')];
    const quitar = [rango('10:00', '11:00'), rango('09:00', '09:30')];
    restarIntervalos(ventanas, quitar);
    expect(texto(ventanas)).toEqual(['08:00-12:00']);
    expect(texto(quitar)).toEqual(['10:00-11:00', '09:00-09:30']);
  });
});
