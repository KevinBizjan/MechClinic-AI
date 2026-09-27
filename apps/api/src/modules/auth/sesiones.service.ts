import type { DbExecutor } from '../../shared/types';
import type { RefreshTokensRepository } from './refresh-tokens.repository';

/**
 * API pública del módulo auth para cerrar las sesiones de un usuario. La usa usuarios al desactivar o
 * restablecer una cuenta a través de su interfaz `CierreDeSesiones`, así usuarios no depende de auth (docs/02 §4).
 */
export class SesionesService {
  constructor(private readonly refreshTokens: RefreshTokensRepository) {}

  cerrarSesionesDe(usuarioId: number, ex?: DbExecutor): Promise<void> {
    return this.refreshTokens.revocarTodasDelUsuario(usuarioId, null, ex);
  }
}
