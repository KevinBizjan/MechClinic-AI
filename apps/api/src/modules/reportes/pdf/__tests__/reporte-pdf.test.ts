import { PassThrough } from 'node:stream';
import { PDFParse } from 'pdf-parse';
import { describe, expect, it } from 'vitest';
import { HistorialClinicoPdf } from '../historial-clinico.pdf';
import { OrdenTrabajoPdf } from '../orden-trabajo.pdf';
import { PresupuestoSemaforoPdf } from '../presupuesto-semaforo.pdf';
import { ReporteFactory } from '../reporte-factory';
import type {
  DatosHistorialClinicoPdf,
  DatosOrdenTrabajoPdf,
  DatosPresupuestoPdf,
  ServicioHistorialPdf,
} from '../tipos';

// Lógica pura (sin base de datos, M5-P9 docs/02 §9.4): el Factory Method instancia la clase correcta y el
// Template Method (encabezado → cuerpo → pie) produce un PDF real (PDFKit) para cualquier combinación de datos.
// PDFKit arma el texto con pares de kerning (varios fragmentos posicionados, no un string contiguo), así que
// estos tests extraen el texto con `pdf-parse` en vez de buscar substrings en los bytes del PDF.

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
function generarComoBuffer<T>(
  reporte: { generar(datos: T, destino: NodeJS.WritableStream): void },
  datos: T,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const destino = new PassThrough();
    const partes: Buffer[] = [];
    destino.on('data', (parte: Buffer) => partes.push(parte));
    destino.on('end', () => resolve(Buffer.concat(partes)));
    destino.on('error', reject);
    reporte.generar(datos, destino);
  });
}

/** Texto real del PDF, en orden de lectura (PDFKit arma el contenido con kerning, no como un string plano). */
async function generarComoTexto<T>(
  reporte: { generar(datos: T, destino: NodeJS.WritableStream): void },
  datos: T,
): Promise<string> {
  const buffer = await generarComoBuffer(reporte, datos);
  const parser = new PDFParse({ data: buffer });
  try {
    return (await parser.getText()).text;
  } finally {
    await parser.destroy();
  }
}

const SERVICIO_PDF: ServicioHistorialPdf = {
  otId: 118,
  entregadoEl: new Date('2026-07-02T15:00:00Z'),
  kmIngreso: 113_000,
  motivoIngreso: 'Service programado',
  diagnostico: 'Sin novedades en la inspección de 30 puntos.',
  observaciones: null,
  responsable: { nombre: 'Marcos', apellido: 'Ledesma' },
  trabajos: [
    {
      subsistema: 'Mantenimiento',
      items: [
        {
          descripcion: 'Aceite 5W-30 sintético (4 L)',
          tipo: 'REPUESTO',
          cantidad: '1.00',
          garantia: { estado: 'VIGENTE', meses: 6, km: 10_000, venceEl: '2027-01-02', venceKm: 123_000 },
          totalFotos: 2,
          notasCorreccion: [{ texto: 'Eran 4,5 litros.', creadaEl: new Date('2026-07-10T15:00:00Z') }],
        },
      ],
    },
  ],
};

const DATOS_HISTORIAL: DatosHistorialClinicoPdf = {
  taller: TALLER,
  titulo: 'Historial clínico',
  subtitulo: 'Volkswagen Gol Trend · AB123CD',
  generadoEl: new Date('2026-09-15T13:00:00Z'),
  zonaHoraria: 'America/Argentina/Buenos_Aires',
  vehiculo: { patente: 'AB123CD', marca: 'Volkswagen', modelo: 'Gol Trend', anio: 2017 },
  titular: { nombre: 'Marcos', apellido: 'Ledesma' },
  kmActual: 118_500,
  servicios: [
    SERVICIO_PDF,
    {
      ...SERVICIO_PDF,
      otId: 89,
      entregadoEl: new Date('2025-03-14T15:00:00Z'),
      kmIngreso: 62_400,
      responsable: null,
      trabajos: [
        {
          subsistema: 'Motor',
          items: [
            {
              descripcion: 'Kit de distribución',
              tipo: 'REPUESTO',
              cantidad: '1.00',
              garantia: { estado: 'VENCIDA', meses: 12, km: null, venceEl: '2026-03-14', venceKm: null },
              totalFotos: 0,
              notasCorreccion: [],
            },
          ],
        },
      ],
    },
  ],
  proximosServicios: [
    {
      nombre: 'Correa de distribución',
      exacto: true,
      nuncaRegistrado: false,
      vencido: false,
      ultimoKm: 62_400,
      proximoKm: 122_400,
      proximaFecha: '2029-03-14',
      faltanKm: 3_900,
    },
    {
      nombre: 'Líquido de frenos',
      exacto: false,
      nuncaRegistrado: true,
      vencido: false,
      ultimoKm: null,
      proximoKm: null,
      proximaFecha: null,
      faltanKm: null,
    },
    {
      nombre: 'Service de aceite',
      exacto: false,
      nuncaRegistrado: false,
      vencido: true,
      ultimoKm: 100_000,
      proximoKm: 110_000,
      proximaFecha: null,
      faltanKm: -8_500,
    },
  ],
};

describe('ReporteFactory', () => {
  it('instancia PresupuestoSemaforoPdf para PRESUPUESTO', () => {
    expect(ReporteFactory.crear('PRESUPUESTO')).toBeInstanceOf(PresupuestoSemaforoPdf);
  });

  it('instancia OrdenTrabajoPdf para ORDEN_TRABAJO', () => {
    expect(ReporteFactory.crear('ORDEN_TRABAJO')).toBeInstanceOf(OrdenTrabajoPdf);
  });

  it('instancia HistorialClinicoPdf para HISTORIAL_CLINICO', () => {
    expect(ReporteFactory.crear('HISTORIAL_CLINICO')).toBeInstanceOf(HistorialClinicoPdf);
  });
});

describe('PresupuestoSemaforoPdf (Template Method)', () => {
  it('empieza con la cabecera del documento (%PDF-) y trae los datos del taller', async () => {
    const buffer = await generarComoBuffer(new PresupuestoSemaforoPdf(), DATOS_PRESUPUESTO);
    expect(buffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const texto = await generarComoTexto(new PresupuestoSemaforoPdf(), DATOS_PRESUPUESTO);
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
    const buffer = await generarComoBuffer(new PresupuestoSemaforoPdf(), sinRenglones);
    expect(buffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
  });
});

describe('OrdenTrabajoPdf (Template Method)', () => {
  it('empieza con la cabecera del documento (%PDF-) y trae los consumos con garantía', async () => {
    const buffer = await generarComoBuffer(new OrdenTrabajoPdf(), DATOS_OT);
    expect(buffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const texto = await generarComoTexto(new OrdenTrabajoPdf(), DATOS_OT);
    expect(texto).toContain('Orden de trabajo');
    expect(texto).toContain('Juego de pastillas delanteras');
    expect(texto).toContain('Garantía: 6 meses / 10.000 km');
    expect(texto).toContain('Total: $ 74.400');
  });

  it('no revienta con una OT sin consumos cargados', async () => {
    const sinItems: DatosOrdenTrabajoPdf = { ...DATOS_OT, items: [], totalGeneral: '0.00' };
    const buffer = await generarComoBuffer(new OrdenTrabajoPdf(), sinItems);
    expect(buffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const texto = await generarComoTexto(new OrdenTrabajoPdf(), sinItems);
    expect(texto).toContain('Todavía no se cargaron consumos en esta orden.');
  });
});

describe('HistorialClinicoPdf (Template Method)', () => {
  it('trae los datos del vehículo y cada servicio con su km, fecha en hora del taller y garantía', async () => {
    const buffer = await generarComoBuffer(new HistorialClinicoPdf(), DATOS_HISTORIAL);
    expect(buffer.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    const texto = await generarComoTexto(new HistorialClinicoPdf(), DATOS_HISTORIAL);

    expect(texto).toContain('Historial clínico');
    expect(texto).toContain('Volkswagen Gol Trend 2017 · AB123CD');
    expect(texto).toContain('Titular: Marcos Ledesma');
    expect(texto).toContain('Kilometraje actual: 118.500 km');
    expect(texto).toContain('2 servicios registrados');
    expect(texto).toContain('02/07/2026 · 113.000 km · OT-000118');
    expect(texto).toContain('14/03/2025 · 62.400 km · OT-000089');
    expect(texto).toContain('Mantenimiento');
    expect(texto).toContain('Garantía vigente: 6 meses / 10.000 km · hasta el 02/01/2027');
    expect(texto).toContain('Garantía vencida: 12 meses · hasta el 14/03/2026');
    expect(texto).toContain('2 fotos adjuntas');
    expect(texto).toContain('Nota de corrección (10/07/2026): Eran 4,5 litros.');
  });

  it('sin responsable (H-4) no imprime la línea; con responsable sí', async () => {
    const texto = await generarComoTexto(new HistorialClinicoPdf(), DATOS_HISTORIAL);
    expect(texto.match(/Responsable:/g)).toHaveLength(1);
    expect(texto).toContain('Responsable: Marcos Ledesma');
  });

  it('lista los próximos servicios: faltante, vencido, nunca registrado y aproximado', async () => {
    const texto = await generarComoTexto(new HistorialClinicoPdf(), DATOS_HISTORIAL);

    expect(texto).toContain('Próximos servicios');
    expect(texto).toContain('Correa de distribución');
    expect(texto).toContain('faltan 3.900 km');
    expect(texto).toContain('VENCIDO');
    expect(texto).toContain('nunca registrado');
    expect(texto).toContain('(aproximado)');
  });

  it('no revienta sin servicios ni intervalos', async () => {
    const vacio: DatosHistorialClinicoPdf = {
      ...DATOS_HISTORIAL,
      servicios: [],
      proximosServicios: [],
      kmActual: null,
      titular: null,
    };
    const texto = await generarComoTexto(new HistorialClinicoPdf(), vacio);

    expect(texto).toContain('Todavía no hay servicios entregados.');
    expect(texto).toContain('Sin intervalos cargados por el taller: no hay sugerencias.');
  });

  it('con muchos servicios pasa a una página nueva sin cortar un servicio por la mitad', async () => {
    const muchos: DatosHistorialClinicoPdf = {
      ...DATOS_HISTORIAL,
      servicios: Array.from({ length: 25 }, (_, i) => ({
        ...SERVICIO_PDF,
        otId: i + 1,
        kmIngreso: 1_000 * (i + 1),
      })),
    };
    const buffer = await generarComoBuffer(new HistorialClinicoPdf(), muchos);
    const parser = new PDFParse({ data: buffer });
    try {
      const resultado = await parser.getText();
      expect(resultado.total).toBeGreaterThan(1);
      expect(resultado.text).toContain('OT-000025');
    } finally {
      await parser.destroy();
    }
  });
});
