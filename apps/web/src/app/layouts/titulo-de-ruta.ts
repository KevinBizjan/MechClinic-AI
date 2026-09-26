import { useMatches } from 'react-router';

export interface HandleRuta {
  titulo: string;
  subtitulo?: string;
}

const esHandleRuta = (handle: unknown): handle is HandleRuta =>
  typeof (handle as HandleRuta | undefined)?.titulo === 'string';

/** Título y subtítulo de la ruta más profunda que los declara en su `handle`. */
export function useTituloDeRuta(): HandleRuta | null {
  const conTitulo = useMatches()
    .map((match) => match.handle)
    .filter(esHandleRuta);
  return conTitulo.at(-1) ?? null;
}
