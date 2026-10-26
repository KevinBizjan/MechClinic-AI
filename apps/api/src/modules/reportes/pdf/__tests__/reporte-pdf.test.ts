import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { OrdenTrabajoPdf } from '../orden-trabajo.pdf';
import { PresupuestoSemaforoPdf } from '../presupuesto-semaforo.pdf';
import { ReporteFactory } from '../reporte-factory';
import type { DatosOrdenTrabajoPdf, DatosPresupuestoPdf } from '../tipos';

// Lógica pura (sin base de datos, M5-P9 docs/02 §9.4): el Factory Method instancia la clase correcta y el
// Template Method (encabezado → cuerpo → pie) produce un documento válido para cualquier combinación de datos.
// El render hoy es un mock de texto plano (`%PDF-...`, ver reporte-pdf.ts); estos tests verifican la forma del
// documento (empieza con "%PDF-", trae el cuerpo esperado), no bytes de PDF reales.

const TALLER = { nombre: 'Taller Mecánico Rossi', telefono: '011 4555-1234' };

const DATOS_PRESUPUESTO: DatosPresupuestoPdf = {
  taller: TALLER,
  titulo: 'Presupuesto',
  subtitulo: 'OT-000142',
  generadoEl: new Date('2026-09-15T13:00:00Z'),
  presupuesto: {
    id: 1,
    estado: 'EMITIDO',
    emitidoEl: new Date('2026-09-15T12:00:00Z'),
    validoHasta: '2026-09-22',
  },
  vehiculo: { patente: 'AB123CD', marca: 'Volkswagen', modelo: 'Gol Trend' },
  cliente: { nombre: 'Marcos', apellido: 'Ledesma' },
  renglones: [
    {
      descripcion: 'Cambio de pastillas y discos de freno delanteros',
      criticidad: 'ROJO',
      decision: 'PENDIENTE',
      subtotal: '170900.00',
      items: [
        {
          descripcion: 'Juego de pastillas delanteras',
          tipo: 'REPUESTO',
          cantidad: '1.00',
          precioUnitario: '38400.00',
          subtotal: '38400.00',
        },
        {
          descripcion: 'Mano de obra: frenos delanteros',
          tipo: 'MANO_OBRA',
          cantidad: '1.50',
          precioUnitario: '24000.00',
          subtotal: '36000.00',
        },
      ],
    },
    {
      descripcion: 'Alineación y balanceo',
      criticidad: 'VERDE',
      decision: 'APROBADO',
      subtotal: '24000.00',
      items: [
        {
          descripcion: 'Alineación y balanceo 4 ruedas',
          tipo: 'MANO_OBRA',
          cantidad: '1.00',
          precioUnitario: '24000.00',
          subtotal: '24000.00',
        },
      ],
    },
  ],
  totales: {
    totalGeneral: '194900.00',
    totalRojo: '170900.00',
    totalAmarillo: '0.00',
    totalVerde: '24000.00',
    totalRepuestos: '38400.00',
    totalManoObra: '156500.00',
    totalAprobado: '24000.00',
  },
};

const DATOS_OT: DatosOrdenTrabajoPdf = {
  taller: TALLER,
  titulo: 'Orden de trabajo',
  subtitulo: 'OT-000142',
  generadoEl: new Date('2026-09-20T13:00:00Z'),
  ot: {
    id: 142,
    estado: 'FINALIZADO',
    estadoVisible: 'FINALIZADO',
    kmIngreso: 118_500,
    motivoIngreso: 'Chirrido y pedal esponjoso al frenar',
    diagnostico: 'Pastillas delanteras al límite y discos con surco marcado.',
    ingresadoEl: new Date('2026-09-15T09:10:00Z'),
    finalizadoEl: new Date('2026-09-16T17:30:00Z'),
    entregadoEl: null,
  },
  vehiculo: { patente: 'AB123CD', marca: 'Volkswagen', modelo: 'Gol Trend' },
  cliente: { nombre: 'Marcos', apellido: 'Ledesma' },
  items: [
    {
      descripcion: 'Juego de pastillas delanteras',
      tipo: 'REPUESTO',
      cantidad: '1.00',
      precioUnitario: '38400.00',
      subtotal: '38400.00',
      garantia: { meses: 6, km: 10_000 },
    },
    {
      descripcion: 'Mano de obra: frenos delanteros',
      tipo: 'MANO_OBRA',
      cantidad: '1.50',
      precioUnitario: '24000.00',
      subtotal: '36000.00',
      garantia: null,
    },
  ],
  totalGeneral: '74400.00',
};

/** Junta todo lo que `generar()` escribe en el destino, para inspeccionar el documento resultante. */
function generarComoTexto<T>(
  reporte: { generar(datos: T, destino: NodeJS.WritableStream): void },
  datos: T,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const destino = new PassThrough();
    const partes: Buffer[] = [];
    destino.on('data', (parte: Buffer) => partes.push(parte));
    destino.on('end', () => resolve(Buffer.concat(partes).toString('utf8')));
    destino.on('error', reject);
    reporte.generar(datos, destino);
  });
}

describe('ReporteFactory', () => {
  it('instancia PresupuestoSemaforoPdf para PRESUPUESTO', () => {
    expect(ReporteFactory.crear('PRESUPUESTO')).toBeInstanceOf(PresupuestoSemaforoPdf);
  });

  it('instancia OrdenTrabajoPdf para ORDEN_TRABAJO', () => {
    expect(ReporteFactory.crear('ORDEN_TRABAJO')).toBeInstanceOf(OrdenTrabajoPdf);
  });
});

describe('PresupuestoSemaforoPdf (Template Method)', () => {
  it('empieza con la cabecera del documento y trae los datos del taller', async () => {
    const texto = await generarComoTexto(new PresupuestoSemaforoPdf(), DATOS_PRESUPUESTO);
    expect(texto.startsWith('%PDF-')).toBe(true);
    expect(texto).toContain(TALLER.nombre);
    expect(texto).toContain('Presupuesto');
  });

  it('agrupa los renglones por criticidad, ROJO antes que VERDE', async () => {
    const texto = await generarComoTexto(new PresupuestoSemaforoPdf(), DATOS_PRESUPUESTO);
    const indiceRojo = texto.indexOf('CRÍTICO');
    const indiceVerde = texto.indexOf('RECOMENDADO');
    expect(indiceRojo).toBeGreaterThan(-1);
    expect(indiceVerde).toBeGreaterThan(-1);
    expect(indiceRojo).toBeLessThan(indiceVerde);
    expect(texto).toContain('Cambio de pastillas y discos de freno delanteros');
    expect(texto).toContain('Total general: $ 194.900');
  });

  it('no revienta con un presupuesto sin renglones', async () => {
    const sinRenglones: DatosPresupuestoPdf = { ...DATOS_PRESUPUESTO, renglones: [] };
    const texto = await generarComoTexto(new PresupuestoSemaforoPdf(), sinRenglones);
    expect(texto.startsWith('%PDF-')).toBe(true);
  });
});

describe('OrdenTrabajoPdf (Template Method)', () => {
  it('empieza con la cabecera del documento y trae los consumos con garantía', async () => {
    const texto = await generarComoTexto(new OrdenTrabajoPdf(), DATOS_OT);
    expect(texto.startsWith('%PDF-')).toBe(true);
    expect(texto).toContain('Orden de trabajo');
    expect(texto).toContain('Juego de pastillas delanteras');
    expect(texto).toContain('Garantía: 6 meses / 10.000 km');
    expect(texto).toContain('Total: $ 74.400');
  });

  it('no revienta con una OT sin consumos cargados', async () => {
    const sinItems: DatosOrdenTrabajoPdf = { ...DATOS_OT, items: [], totalGeneral: '0.00' };
    const texto = await generarComoTexto(new OrdenTrabajoPdf(), sinItems);
    expect(texto.startsWith('%PDF-')).toBe(true);
    expect(texto).toContain('Todavía no se cargaron consumos en esta orden.');
  });
});
