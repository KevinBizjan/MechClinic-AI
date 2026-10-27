import { describe, expect, it } from 'vitest';
import {
  avisoDePresupuestoListo,
  avisoDeVehiculoListo,
  type DatosDeOt,
  textoDeCorreo,
} from '../mensajes-de-ot';

const ot: DatosDeOt = {
  vehiculo: { marca: 'Fiat', modelo: 'Cronos', patente: 'AE412PZ' },
  otId: 142,
};

describe('avisoDePresupuestoListo', () => {
  it('menciona el vehículo y el total, y lleva al presupuesto del cliente', () => {
    const aviso = avisoDePresupuestoListo(ot, 7, '194900.00');

    expect(aviso.titulo).toBe('Presupuesto listo');
    expect(aviso.cuerpo).toContain('Fiat Cronos (AE412PZ)');
    expect(aviso.cuerpo).toContain('$ 194.900');
    expect(aviso.ruta).toBe('/cliente/presupuestos/7');
  });
});

describe('avisoDeVehiculoListo', () => {
  it('menciona el vehículo y lleva a "mis órdenes"', () => {
    const aviso = avisoDeVehiculoListo(ot);

    expect(aviso.titulo).toBe('Tu vehículo está listo');
    expect(aviso.cuerpo).toContain('Fiat Cronos (AE412PZ)');
    expect(aviso.ruta).toBe('/cliente/ordenes');
  });
});

describe('textoDeCorreo', () => {
  it('agrega el vínculo absoluto y el nombre del taller', () => {
    const aviso = avisoDeVehiculoListo(ot);

    const texto = textoDeCorreo(aviso, 'https://taller.example.com/', 'Taller Rossi');

    expect(texto).toContain('está listo para retirar.');
    expect(texto).toContain('https://taller.example.com/cliente/ordenes');
    expect(texto).toContain('Taller Rossi');
  });
});
