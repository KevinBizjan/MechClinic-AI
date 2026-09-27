import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { UnauthorizedError } from '../../shared/errors/app-error';
import type { Actor } from '../../shared/types';

const ALGORITMO = 'HS256';

// Los claims se validan igual que cualquier entrada: una firma válida no garantiza la forma del payload.
const idPositivo = z.number().int().positive();
const claimsSchema = z.discriminatedUnion('rol', [
  z.object({ sub: z.string().regex(/^\d+$/), rol: z.literal('CLIENTE'), clienteId: idPositivo }),
  z.object({ sub: z.string().regex(/^\d+$/), rol: z.enum(['ADMIN', 'MECANICO']), empleadoId: idPositivo }),
]);

/** Access token JWT de vida corta (ADR-005, docs/02 §8). Vive sólo en la memoria del cliente. */
export class AccessTokens {
  private readonly clave: Uint8Array;

  constructor(
    secreto: string,
    private readonly duracion: string,
  ) {
    this.clave = new TextEncoder().encode(secreto);
  }

  firmar(actor: Actor): Promise<string> {
    const perfil =
      actor.rol === 'CLIENTE' ? { clienteId: actor.clienteId } : { empleadoId: actor.empleadoId };
    return new SignJWT({ rol: actor.rol, ...perfil })
      .setProtectedHeader({ alg: ALGORITMO })
      .setSubject(String(actor.usuarioId))
      .setIssuedAt()
      .setExpirationTime(this.duracion)
      .sign(this.clave);
  }

  /** Devuelve el actor del token o lanza 401 si está vencido, alterado o mal formado. */
  async verificar(token: string): Promise<Actor> {
    let payload: unknown;
    try {
      ({ payload } = await jwtVerify(token, this.clave, { algorithms: [ALGORITMO] }));
    } catch {
      throw new UnauthorizedError('La sesión no es válida o venció.', { code: 'TOKEN_INVALIDO' });
    }
    const claims = claimsSchema.safeParse(payload);
    if (!claims.success) {
      throw new UnauthorizedError('La sesión no es válida o venció.', { code: 'TOKEN_INVALIDO' });
    }
    const usuarioId = Number(claims.data.sub);
    return claims.data.rol === 'CLIENTE'
      ? { usuarioId, rol: 'CLIENTE', clienteId: claims.data.clienteId }
      : { usuarioId, rol: claims.data.rol, empleadoId: claims.data.empleadoId };
  }
}
