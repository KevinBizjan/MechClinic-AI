// Comparación de texto del historial: sin tildes, sin mayúsculas y sin depender de una librería de NLP.

const PALABRAS_VACIAS = new Set(['del', 'las', 'los', 'con', 'sin', 'por', 'para', 'una', 'uno', 'que']);

/** Cobertura mínima de las palabras de un intervalo para dar por bueno un match heurístico. */
export const COBERTURA_MINIMA = 0.5;

export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}

/** Palabras con significado de un texto: sin vacías ni cortas, y con el plural reducido ("bujías" → "bujia"). */
export function palabrasClave(texto: string): Set<string> {
  const palabras = normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter((palabra) => palabra.length >= 3 && !PALABRAS_VACIAS.has(palabra))
    .map((palabra) => (palabra.length > 3 && palabra.endsWith('s') ? palabra.slice(0, -1) : palabra));
  return new Set(palabras);
}

/** Qué fracción de las palabras de `requeridas` aparece en `disponibles` (0 si `requeridas` está vacío). */
export function cobertura(requeridas: Set<string>, disponibles: Set<string>): number {
  if (requeridas.size === 0) return 0;
  let encontradas = 0;
  for (const palabra of requeridas) if (disponibles.has(palabra)) encontradas++;
  return encontradas / requeridas.size;
}

/** `true` si cada palabra de la búsqueda está contenida en la descripción (ambas normalizadas). */
export function contieneTodas(descripcion: string, busqueda: string): boolean {
  const texto = normalizar(descripcion);
  const palabras = normalizar(busqueda)
    .split(/\s+/)
    .filter((palabra) => palabra.length > 0);
  return palabras.length > 0 && palabras.every((palabra) => texto.includes(palabra));
}
