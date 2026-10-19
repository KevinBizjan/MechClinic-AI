import type { Rango } from '../../../shared/time';

const en = (ms: number): Date => new Date(ms);

/**
 * Lo que queda de cada ventana al quitarle los intervalos de `quitar` (todos semiabiertos `[)`, así que uno
 * contiguo no recorta). Las ventanas no se unen entre sí: dos franjas pegadas siguen siendo dos.
 */
export function restarIntervalos(ventanas: Rango[], quitar: Rango[]): Rango[] {
  const ordenados = [...quitar].sort((a, b) => a.inicio.getTime() - b.inicio.getTime());

  return ventanas.flatMap((ventana) => {
    const restos: Rango[] = [];
    const fin = ventana.fin.getTime();
    let cursor = ventana.inicio.getTime();

    for (const intervalo of ordenados) {
      if (intervalo.fin.getTime() <= cursor) continue;
      // Ordenados por inicio: del primero que empieza después de la ventana en adelante ya no hay nada que restar.
      if (intervalo.inicio.getTime() >= fin) break;
      if (intervalo.inicio.getTime() > cursor) restos.push({ inicio: en(cursor), fin: intervalo.inicio });
      cursor = Math.max(cursor, intervalo.fin.getTime());
    }

    if (cursor < fin) restos.push({ inicio: en(cursor), fin: ventana.fin });
    return restos;
  });
}
