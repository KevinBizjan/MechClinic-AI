import { describe, expect, it } from 'vitest';
import { calcularProximosServicios, type IntervaloEntrada, type ItemEjecutado } from '../proximos-servicios';

const MOTOR = 1;
const MANTENIMIENTO = 2;
const KIT_DISTRIBUCION = 10;

const correa: IntervaloEntrada = {
  id: 1,
  nombre: 'Correa de distribución',
  subsistemaId: MOTOR,
  repuestoId: KIT_DISTRIBUCION,
  intervaloKm: 60_000,
  intervaloMeses: 48,
};
const service: IntervaloEntrada = {
  id: 2,
  nombre: 'Service de aceite y filtro de aceite',
  subsistemaId: MANTENIMIENTO,
  repuestoId: null,
  intervaloKm: 10_000,
  intervaloMeses: 12,
};

const kitPuesto = (kmIngreso: number, fecha: string): ItemEjecutado => ({
  descripcion: 'Kit de distribución',
  subsistemaId: MOTOR,
  repuestoId: KIT_DISTRIBUCION,
  kmIngreso,
  fecha,
});

describe('calcularProximosServicios', () => {
  it('match exacto por repuesto: proyecta km y fecha desde el último ítem', () => {
    const [proximo] = calcularProximosServicios({
      intervalos: [correa],
      items: [kitPuesto(61_500, '2023-09-20')],
      kmActual: 74_800,
      hoy: '2024-10-01',
    });

    expect(proximo).toMatchObject({
      exacto: true,
      nuncaRegistrado: false,
      ultimoKm: 61_500,
      ultimaFecha: '2023-09-20',
      proximoKm: 121_500,
      proximaFecha: '2027-09-20',
      faltanKm: 46_700,
      vencido: false,
    });
  });

  it('usa el ítem más reciente cuando el repuesto se cambió más de una vez', () => {
    const [proximo] = calcularProximosServicios({
      intervalos: [correa],
      items: [kitPuesto(20_000, '2019-01-10'), kitPuesto(80_000, '2022-05-02')],
      kmActual: 90_000,
      hoy: '2024-01-01',
    });
    expect(proximo?.ultimoKm).toBe(80_000);
  });

  it('match heurístico por subsistema y texto: marca exacto = false', () => {
    const [proximo] = calcularProximosServicios({
      intervalos: [service],
      items: [
        {
          descripcion: 'Filtro de aceite',
          subsistemaId: MANTENIMIENTO,
          repuestoId: 5,
          kmIngreso: 48_200,
          fecha: '2022-11-14',
        },
        {
          descripcion: 'Filtro de aire',
          subsistemaId: MANTENIMIENTO,
          repuestoId: 6,
          kmIngreso: 48_200,
          fecha: '2022-11-14',
        },
      ],
      kmActual: 50_000,
      hoy: '2023-01-01',
    });

    expect(proximo).toMatchObject({
      exacto: false,
      nuncaRegistrado: false,
      ultimoKm: 48_200,
      proximoKm: 58_200,
    });
  });

  it('el heurístico no cruza subsistemas ni calza con una palabra suelta', () => {
    const resultado = calcularProximosServicios({
      intervalos: [service],
      items: [
        {
          descripcion: 'Filtro de aceite',
          subsistemaId: MOTOR,
          repuestoId: null,
          kmIngreso: 1_000,
          fecha: '2022-01-01',
        },
        {
          descripcion: 'Mano de obra del service',
          subsistemaId: MANTENIMIENTO,
          repuestoId: null,
          kmIngreso: 1_000,
          fecha: '2022-01-01',
        },
      ],
      kmActual: 2_000,
      hoy: '2022-06-01',
    });
    expect(resultado[0]?.nuncaRegistrado).toBe(true);
  });

  it('nunca registrado: sin match no se puede proyectar', () => {
    const [proximo] = calcularProximosServicios({
      intervalos: [correa],
      items: [],
      kmActual: 74_800,
      hoy: '2024-10-01',
    });

    expect(proximo).toMatchObject({
      nuncaRegistrado: true,
      ultimoKm: null,
      proximoKm: null,
      proximaFecha: null,
      vencido: false,
      progreso: null,
    });
  });

  it('vencido por km aunque la fecha todavía no llegó', () => {
    const [proximo] = calcularProximosServicios({
      intervalos: [correa],
      items: [kitPuesto(10_000, '2024-06-01')],
      kmActual: 70_000,
      hoy: '2024-07-01',
    });

    expect(proximo).toMatchObject({ vencido: true, faltanKm: 0, progreso: 1 });
    expect(proximo?.faltanDias).toBeGreaterThan(0);
  });

  it('vencido por tiempo aunque el km todavía no llegó', () => {
    const [proximo] = calcularProximosServicios({
      intervalos: [service],
      items: [
        {
          descripcion: 'Aceite y filtro de aceite',
          subsistemaId: MANTENIMIENTO,
          repuestoId: null,
          kmIngreso: 40_000,
          fecha: '2022-01-15',
        },
      ],
      kmActual: 42_000,
      hoy: '2023-01-15',
    });

    expect(proximo).toMatchObject({ vencido: true, proximaFecha: '2023-01-15', faltanDias: 0 });
    expect(proximo?.faltanKm).toBeGreaterThan(0);
  });

  it('sin intervalos configurados no hay sugerencias (H-5)', () => {
    expect(
      calcularProximosServicios({
        intervalos: [],
        items: [kitPuesto(61_500, '2023-09-20')],
        kmActual: 74_800,
        hoy: '2024-10-01',
      }),
    ).toEqual([]);
  });

  it('un intervalo sólo por meses no proyecta km', () => {
    const frenos: IntervaloEntrada = {
      id: 3,
      nombre: 'Líquido de frenos',
      subsistemaId: 3,
      repuestoId: 30,
      intervaloKm: null,
      intervaloMeses: 24,
    };
    const [proximo] = calcularProximosServicios({
      intervalos: [frenos],
      items: [
        {
          descripcion: 'Líquido de frenos',
          subsistemaId: 3,
          repuestoId: 30,
          kmIngreso: 50_000,
          fecha: '2023-03-31',
        },
      ],
      kmActual: 55_000,
      hoy: '2024-01-01',
    });
    expect(proximo).toMatchObject({ proximoKm: null, faltanKm: null, proximaFecha: '2025-03-31' });
  });

  it('ordena vencidos primero, después por avance y al final los nunca registrados', () => {
    const resultado = calcularProximosServicios({
      intervalos: [
        { ...correa, id: 1, nombre: 'Nunca', repuestoId: 99 },
        { ...service, id: 2, nombre: 'Casi' },
        { ...correa, id: 3, nombre: 'Vencido' },
      ],
      items: [
        kitPuesto(1_000, '2020-01-01'),
        {
          descripcion: 'Casi aceite',
          subsistemaId: MANTENIMIENTO,
          repuestoId: null,
          kmIngreso: 50_000,
          fecha: '2024-06-01',
        },
      ],
      kmActual: 59_000,
      hoy: '2024-07-01',
    });
    expect(resultado.map((servicio) => servicio.nombre)).toEqual(['Vencido', 'Casi', 'Nunca']);
  });
});
