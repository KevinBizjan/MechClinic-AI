import { describe, expect, it } from 'vitest';
import { detectarTipoImagen } from '../imagenes';

const conRelleno = (cabecera: number[]) => Buffer.concat([Buffer.from(cabecera), Buffer.alloc(32)]);

describe('detectarTipoImagen', () => {
  it('reconoce JPEG, PNG y WebP por sus primeros bytes', () => {
    expect(detectarTipoImagen(conRelleno([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(detectarTipoImagen(conRelleno([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe(
      'image/png',
    );
    const webp = Buffer.concat([
      Buffer.from('RIFF'),
      Buffer.alloc(4),
      Buffer.from('WEBPVP8 '),
      Buffer.alloc(8),
    ]);
    expect(detectarTipoImagen(webp)).toBe('image/webp');
  });

  it('rechaza un PDF, un GIF y un buffer vacío', () => {
    expect(detectarTipoImagen(Buffer.from('%PDF-1.7\n'))).toBeNull();
    expect(detectarTipoImagen(Buffer.from('GIF89a'))).toBeNull();
    expect(detectarTipoImagen(Buffer.alloc(0))).toBeNull();
  });

  it('un RIFF que no es WebP (por ejemplo un WAV) no pasa', () => {
    const wav = Buffer.concat([
      Buffer.from('RIFF'),
      Buffer.alloc(4),
      Buffer.from('WAVEfmt '),
      Buffer.alloc(8),
    ]);
    expect(detectarTipoImagen(wav)).toBeNull();
  });
});
