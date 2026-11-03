/** Mismo tope que la API y la BD (H-6 de docs/requisitos/03): 5 MB por foto. */
export const TAMANIO_MAXIMO_FOTO_BYTES = 5 * 1024 * 1024;
export const TIPOS_DE_FOTO_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** `2,4 MB`, `812 KB`: como se ve en dialogos/fotos-tablet.png. */
export function formatearTamanio(bytes: number): string {
  if (bytes >= 1024 * 1024)
    return `${(bytes / (1024 * 1024)).toLocaleString('es-AR', { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('es-AR')} KB`;
}

export interface ErrorDeFoto {
  mensaje: string;
  /** El tamaño tiene arreglo (reducir la foto); un tipo no permitido, no. */
  porTamanio: boolean;
}

/** Por qué la foto no se puede subir (se mira antes de gastar la subida), o `null` si está bien. */
export function errorDeFoto(archivo: { type: string; size: number }): ErrorDeFoto | null {
  if (!(TIPOS_DE_FOTO_PERMITIDOS as readonly string[]).includes(archivo.type)) {
    return { mensaje: 'Sólo se aceptan imágenes JPG, PNG o WebP.', porTamanio: false };
  }
  if (archivo.size > TAMANIO_MAXIMO_FOTO_BYTES) {
    return {
      mensaje: `La imagen supera los ${TAMANIO_MAXIMO_FOTO_BYTES / (1024 * 1024)} MB`,
      porTamanio: true,
    };
  }
  return null;
}

const LADO_MAXIMO_PX = 2048;
const CALIDADES = [0.85, 0.7, 0.55] as const;

/**
 * "Reducir y reintentar" (dialogos/fotos-tablet-errores.png): vuelve a codificar la foto como JPEG, con un lado de
 * hasta 2048 px y menos calidad, hasta que entre en el tope. `null` si el navegador no puede (o no alcanza).
 */
export async function reducirFoto(archivo: Blob): Promise<Blob | null> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return null;
  const imagen = await createImageBitmap(archivo).catch(() => null);
  if (!imagen) return null;
  const escala = Math.min(1, LADO_MAXIMO_PX / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(imagen.width * escala);
  lienzo.height = Math.round(imagen.height * escala);
  lienzo.getContext('2d')?.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();

  for (const calidad of CALIDADES) {
    const reducida = await new Promise<Blob | null>((resolver) =>
      lienzo.toBlob(resolver, 'image/jpeg', calidad),
    );
    if (reducida && reducida.size <= TAMANIO_MAXIMO_FOTO_BYTES) return reducida;
  }
  return null;
}
