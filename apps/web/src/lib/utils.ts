import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Combina clases condicionales y resuelve conflictos de Tailwind (convención de shadcn/ui). */
export function cn(...clases: ClassValue[]): string {
  return twMerge(clsx(clases));
}
