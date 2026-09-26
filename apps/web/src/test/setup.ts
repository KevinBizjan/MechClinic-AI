import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

// jsdom no implementa matchMedia. Por defecto se simula escritorio; `simularAncho` cambia a móvil.
let esMovil = false;

export function simularAncho(ancho: 'movil' | 'escritorio'): void {
  esMovil = ancho === 'movil';
}

window.matchMedia = vi.fn((consulta: string) => ({
  matches: esMovil && consulta.includes('max-width'),
  media: consulta,
  onchange: null,
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  addListener: vi.fn(),
  removeListener: vi.fn(),
  dispatchEvent: vi.fn(),
}));

afterEach(() => {
  cleanup();
  esMovil = false;
});
