// Generador determinístico para el seed de volumen de M9-P2 (docs/plan/notas/rendimiento.md): sin librerías
// nuevas (xorshift32 con semilla fija), para que "antes" y "después" midan exactamente el mismo dataset.

const SEMILLA = 0x6d6563_68; // 'mech' en hex, arbitraria pero fija.

export interface Generador {
  siguiente(): number;
  entero(min: number, max: number): number;
  elegir<T>(opciones: readonly T[]): T;
  booleano(probabilidad: number): boolean;
}

export function crearGenerador(semilla = SEMILLA): Generador {
  let estado = semilla >>> 0 || 1;
  const siguiente = (): number => {
    estado ^= estado << 13;
    estado >>>= 0;
    estado ^= estado >>> 17;
    estado ^= estado << 5;
    estado >>>= 0;
    return estado / 0xffffffff;
  };
  return {
    siguiente,
    entero: (min, max) => min + Math.floor(siguiente() * (max - min + 1)),
    elegir: (opciones) => opciones[Math.floor(siguiente() * opciones.length)] as (typeof opciones)[number],
    booleano: (probabilidad) => siguiente() < probabilidad,
  };
}

export const NOMBRES = [
  'Lucas',
  'Martina',
  'Mateo',
  'Sofía',
  'Joaquín',
  'Valentina',
  'Benjamín',
  'Camila',
  'Tomás',
  'Agustina',
  'Santiago',
  'Catalina',
  'Juan',
  'Mía',
  'Nicolás',
  'Isabella',
  'Facundo',
  'Emma',
  'Franco',
  'Victoria',
  'Bruno',
  'Zoe',
  'Ignacio',
  'Pilar',
  'Gonzalo',
  'Josefina',
  'Emiliano',
  'Delfina',
  'Federico',
  'Renata',
  'Agustín',
  'Julieta',
  'Maximiliano',
  'Antonella',
  'Rodrigo',
  'Florencia',
  'Diego',
  'Luján',
  'Pablo',
  'Milagros',
] as const;

export const APELLIDOS = [
  'González',
  'Rodríguez',
  'Gómez',
  'Fernández',
  'López',
  'Díaz',
  'Martínez',
  'Pérez',
  'García',
  'Sánchez',
  'Romero',
  'Sosa',
  'Torres',
  'Álvarez',
  'Ruiz',
  'Ramírez',
  'Flores',
  'Acosta',
  'Benítez',
  'Medina',
  'Herrera',
  'Suárez',
  'Rojas',
  'Núñez',
  'Molina',
  'Aguirre',
  'Vera',
  'Peralta',
  'Ibáñez',
  'Cabrera',
] as const;

export const MARCAS_MODELOS = [
  { marca: 'Volkswagen', modelo: 'Gol Trend' },
  { marca: 'Volkswagen', modelo: 'Polo' },
  { marca: 'Toyota', modelo: 'Corolla' },
  { marca: 'Toyota', modelo: 'Hilux' },
  { marca: 'Ford', modelo: 'Fiesta' },
  { marca: 'Ford', modelo: 'Ranger' },
  { marca: 'Renault', modelo: 'Sandero' },
  { marca: 'Renault', modelo: 'Kangoo' },
  { marca: 'Fiat', modelo: 'Cronos' },
  { marca: 'Fiat', modelo: 'Argo' },
  { marca: 'Chevrolet', modelo: 'Onix' },
  { marca: 'Chevrolet', modelo: 'Cruze' },
  { marca: 'Peugeot', modelo: '208' },
  { marca: 'Peugeot', modelo: '2008' },
  { marca: 'Citroën', modelo: 'C3' },
  { marca: 'Honda', modelo: 'Civic' },
] as const;

const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

/** Patente vieja [AAA999], determinística por índice: 3000 valores no se repiten ni colisionan entre sí. */
export function patenteDesdeIndice(indice: number): string {
  const letras = Array.from({ length: 3 }, (_, i) => LETRAS.charAt(Math.floor(indice / 26 ** i) % 26))
    .reverse()
    .join('');
  const numero = (indice % 1000).toString().padStart(3, '0');
  return `${letras}${numero}`;
}

/** DNI determinístico por índice, en un rango que nunca pisa los documentos fijos de `seeds/demo.ts`. */
export function dniDesdeIndice(indice: number): string {
  return String(60_000_000 + indice);
}

export function telefono(gen: Generador): string {
  return `11${gen.entero(10_000_000, 99_999_999)}`;
}
