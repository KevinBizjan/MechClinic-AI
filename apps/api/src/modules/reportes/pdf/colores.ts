import type { Criticidad } from '@taller/shared';

/**
 * Semáforo del reporte (docs/02 §9.4, RF6): en el PDF final 🔴🟡🟢 se dibujan como círculos vectoriales de color
 * más la etiqueta de texto (PDFKit no tiene emojis; accesible e imprimible en blanco y negro). `solido` queda
 * listo para esa implementación — por ahora el renderer es un mock de texto plano (ver `reporte-pdf.ts`).
 * Mismos valores que docs/wireframes/design-tokens.md §1 "Semáforo de criticidad" (uso exclusivo, CLAUDE.md §7).
 */
export const COLOR_CRITICIDAD: Record<Criticidad, { solido: string; etiqueta: string; explicacion: string }> =
  {
    ROJO: {
      solido: '#C62828',
      etiqueta: 'Crítico',
      explicacion: 'Riesgo de seguridad vial. Conviene hacerlo ya.',
    },
    AMARILLO: {
      solido: '#F0A80D',
      etiqueta: 'Preventivo',
      explicacion: 'Desgaste intermedio. Resolver a corto o mediano plazo.',
    },
    VERDE: {
      solido: '#1E8E4E',
      etiqueta: 'Recomendado',
      explicacion: 'Mantenimiento o confort. Se puede postergar.',
    },
  };
