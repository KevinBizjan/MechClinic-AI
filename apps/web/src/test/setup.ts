import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, vi } from 'vitest';
import { reiniciarSesion } from '@/lib/sesion';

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

// jsdom tampoco implementa ResizeObserver, que Radix usa para medir radios y toggles.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// Radix Select consulta la captura de puntero y hace scroll hasta la opción activa: jsdom no los implementa.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

afterEach(() => {
  cleanup();
  esMovil = false;
  vi.unstubAllGlobals();
  // La sesión es un store del módulo: cada test arranca como antes del refresh silencioso.
  reiniciarSesion();
  // El store de toasts de sonner es global: sin esto, un toast de un test reaparece en el siguiente.
  toast.dismiss();
});
