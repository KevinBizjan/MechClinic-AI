import type { Tx } from '../../shared/types';
import { subsistemas } from '../schema';

// Taxonomía de docs/04 §5.2. La descripción (síntomas típicos) se inyecta en el prompt del agente.
export const SUBSISTEMAS = [
  {
    codigo: 'MOTOR',
    nombre: 'Motor',
    descripcion:
      'Mecánica interna: pérdida de potencia, ruidos internos o golpeteo, humo por el escape, consumo excesivo de aceite.',
    duracionEstimadaMin: 180,
  },
  {
    codigo: 'REFRIGERACION',
    nombre: 'Refrigeración',
    descripcion:
      'Temperatura alta o testigo de temperatura encendido, pérdidas de líquido refrigerante, electroventilador que no arranca, vapor bajo el capó.',
    duracionEstimadaMin: 120,
  },
  {
    codigo: 'LUBRICACION',
    nombre: 'Lubricación',
    descripcion:
      'Testigo de presión de aceite encendido, pérdida de aceite, manchas bajo el motor, nivel de aceite que baja.',
    duracionEstimadaMin: 90,
  },
  {
    codigo: 'ALIMENTACION',
    nombre: 'Alimentación e inyección',
    descripcion:
      'Dificultad para arrancar, tirones o cortes al acelerar, marcha irregular, consumo alto de combustible, olor a combustible.',
    duracionEstimadaMin: 120,
  },
  {
    codigo: 'ENCENDIDO_ELECTRICO',
    nombre: 'Encendido y electricidad',
    descripcion:
      'Batería descargada, no arranca ni hace ruido, alternador que no carga, luces débiles, fallas eléctricas en general.',
    duracionEstimadaMin: 90,
  },
  {
    codigo: 'ELECTRONICA',
    nombre: 'Electrónica y testigos',
    descripcion:
      'Testigos del tablero encendidos (check engine, ABS, airbag), sensores con falla, códigos de error del escáner.',
    duracionEstimadaMin: 90,
  },
  {
    codigo: 'TRANSMISION',
    nombre: 'Transmisión',
    descripcion:
      'Caja de cambios y embrague: patina el embrague, cuesta meter los cambios, ruidos al cambiar, la caja saltea marchas.',
    duracionEstimadaMin: 180,
  },
  {
    codigo: 'FRENOS',
    nombre: 'Frenos',
    descripcion:
      'Chillidos o ruidos al frenar, vibración del volante o del pedal al frenar, pedal largo o blando, el auto se desvía al frenar, testigo de ABS.',
    duracionEstimadaMin: 120,
  },
  {
    codigo: 'SUSPENSION',
    nombre: 'Suspensión',
    descripcion:
      'Golpes o ruidos en pozos y lomos, el auto rebota, amortiguadores con pérdida, inclinación excesiva en curvas.',
    duracionEstimadaMin: 120,
  },
  {
    codigo: 'DIRECCION',
    nombre: 'Dirección y tren delantero',
    descripcion:
      'Volante duro o con juego, el auto se desvía hacia un lado, vibración en el volante, ruidos al girar.',
    duracionEstimadaMin: 120,
  },
  {
    codigo: 'NEUMATICOS',
    nombre: 'Neumáticos y alineación',
    descripcion:
      'Desgaste irregular, vibración a cierta velocidad, el auto tira hacia un lado, pinchaduras, alineación y balanceo.',
    duracionEstimadaMin: 60,
  },
  {
    codigo: 'ESCAPE',
    nombre: 'Escape y emisiones',
    descripcion:
      'Ruido excesivo del escape, humo negro, azul o blanco, olor a gases dentro del habitáculo, caño flojo o roto.',
    duracionEstimadaMin: 60,
  },
  {
    codigo: 'CLIMATIZACION',
    nombre: 'Climatización',
    descripcion:
      'El aire acondicionado no enfría, la calefacción no calienta, olor desagradable al encenderlo, ruidos del compresor.',
    duracionEstimadaMin: 90,
  },
  {
    codigo: 'MANTENIMIENTO',
    nombre: 'Mantenimiento programado',
    descripcion:
      'Service por kilometraje o tiempo: cambio de aceite y filtros, correas, revisión general del vehículo.',
    duracionEstimadaMin: 90,
  },
  {
    codigo: 'INDETERMINADO',
    nombre: 'Indeterminado',
    descripcion:
      'No se puede clasificar con la información disponible: requiere un diagnóstico previo en el taller.',
    duracionEstimadaMin: 60,
  },
] satisfies (typeof subsistemas.$inferInsert)[];

// DO NOTHING y no DO UPDATE: el mecánico ajusta la taxonomía y un re-seed no debe pisar sus cambios.
export async function sembrarSubsistemas(tx: Tx): Promise<void> {
  await tx.insert(subsistemas).values(SUBSISTEMAS).onConflictDoNothing();
}
