import type { RequestHandler } from 'express';
import multer, { MulterError } from 'multer';
import { AppError } from '../errors/app-error';

export interface OpcionesSubida {
  campo: string;
  tiposPermitidos: readonly string[];
  maxBytes: number;
}

/**
 * Subida de un archivo en memoria con multer (H-6 de docs/requisitos/03): tipo y tamaño se validan en el borde,
 * antes de que el servicio toque el bucket. Los errores salen como `AppError` para que los formatee el errorHandler.
 */
export function subidaDeArchivo({ campo, tiposPermitidos, maxBytes }: OpcionesSubida): RequestHandler {
  const subida = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxBytes, files: 1, fields: 10 },
    fileFilter: (_req, archivo, cb) => {
      if (tiposPermitidos.includes(archivo.mimetype)) {
        cb(null, true);
        return;
      }
      cb(new AppError(415, 'TIPO_ARCHIVO_NO_PERMITIDO', 'Sólo se aceptan imágenes JPG, PNG o WebP.'));
    },
  }).single(campo);

  return (req, res, next) => {
    subida(req, res, (error: unknown) => {
      if (!(error instanceof MulterError)) {
        next(error);
        return;
      }
      if (error.code === 'LIMIT_FILE_SIZE') {
        next(
          new AppError(
            413,
            'ARCHIVO_DEMASIADO_GRANDE',
            `El archivo supera los ${Math.floor(maxBytes / (1024 * 1024))} MB.`,
          ),
        );
        return;
      }
      next(new AppError(400, 'ARCHIVO_INVALIDO', 'No se pudo leer el archivo enviado.'));
    });
  };
}
