export const TIPOS_IMAGEN_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type TipoImagen = (typeof TIPOS_IMAGEN_PERMITIDOS)[number];

/** Tope de la BD (`ot_item_adjuntos_tamanio_bytes_check`) y de multer: 5 MB. */
export const TAMANIO_MAXIMO_ADJUNTO_BYTES = 5 * 1024 * 1024;
/** H-2: máximo de fotos por ítem, validado en el servicio. */
export const MAXIMO_ADJUNTOS_POR_ITEM = 10;

export const EXTENSION_POR_TIPO: Record<TipoImagen, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const FIRMA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Tipo real del archivo según sus primeros bytes. El `Content-Type` que declara el cliente no alcanza (H-6): un
 * `.pdf` renombrado a `.jpg` llega con `image/jpeg` y se descarta acá, antes de tocar el bucket.
 */
export function detectarTipoImagen(buffer: Buffer): TipoImagen | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(FIRMA_PNG)) return 'image/png';
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buffer.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}
