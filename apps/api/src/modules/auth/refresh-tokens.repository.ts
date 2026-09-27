import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import { refreshTokens } from '../../db/schema';
import type { Db, DbExecutor } from '../../shared/types';

export interface RefreshTokenBloqueado {
  id: number;
  usuarioId: number;
  revocado: boolean;
  rotado: boolean;
  vencido: boolean;
}

export class RefreshTokensRepository {
  constructor(private readonly db: Db) {}

  /** Guarda el hash del token; el vencimiento lo calcula la base con su reloj. */
  async crear(
    datos: { usuarioId: number; tokenHash: string; dias: number },
    ex: DbExecutor = this.db,
  ): Promise<number> {
    const [fila] = await ex
      .insert(refreshTokens)
      .values({
        usuarioId: datos.usuarioId,
        tokenHash: datos.tokenHash,
        expiraEn: sql`now() + make_interval(days => ${datos.dias})`,
      })
      .returning({ id: refreshTokens.id });
    if (!fila) throw new Error('El INSERT de refresh_tokens no devolvió la fila.');
    return fila.id;
  }

  /** Lee el token con `FOR UPDATE`: dos refresh simultáneos con la misma cookie se serializan. */
  async bloquearPorHash(tokenHash: string, ex: DbExecutor): Promise<RefreshTokenBloqueado | null> {
    const [fila] = await ex
      .select({
        id: refreshTokens.id,
        usuarioId: refreshTokens.usuarioId,
        revocado: sql<boolean>`${refreshTokens.revocadoEn} is not null`,
        rotado: sql<boolean>`${refreshTokens.reemplazadoPor} is not null`,
        vencido: sql<boolean>`${refreshTokens.expiraEn} <= now()`,
      })
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .for('update');
    return fila ?? null;
  }

  async buscarIdVigentePorHash(tokenHash: string, ex: DbExecutor = this.db): Promise<number | null> {
    const [fila] = await ex
      .select({ id: refreshTokens.id })
      .from(refreshTokens)
      .where(
        and(
          eq(refreshTokens.tokenHash, tokenHash),
          isNull(refreshTokens.revocadoEn),
          sql`${refreshTokens.expiraEn} > now()`,
        ),
      );
    return fila?.id ?? null;
  }

  async rotar(id: number, reemplazadoPor: number, ex: DbExecutor = this.db): Promise<void> {
    await ex
      .update(refreshTokens)
      .set({ revocadoEn: sql`now()`, reemplazadoPor })
      .where(eq(refreshTokens.id, id));
  }

  async revocarPorHash(tokenHash: string, ex: DbExecutor = this.db): Promise<void> {
    await ex
      .update(refreshTokens)
      .set({ revocadoEn: sql`now()` })
      .where(and(eq(refreshTokens.tokenHash, tokenHash), isNull(refreshTokens.revocadoEn)));
  }

  async revocar(id: number, ex: DbExecutor = this.db): Promise<void> {
    await ex
      .update(refreshTokens)
      .set({ revocadoEn: sql`now()` })
      .where(and(eq(refreshTokens.id, id), isNull(refreshTokens.revocadoEn)));
  }

  /** Revoca todas las sesiones vigentes del usuario, salvo `excepto` (la sesión desde la que se pide). */
  async revocarTodasDelUsuario(
    usuarioId: number,
    excepto: number | null = null,
    ex: DbExecutor = this.db,
  ): Promise<void> {
    await ex
      .update(refreshTokens)
      .set({ revocadoEn: sql`now()` })
      .where(
        and(
          eq(refreshTokens.usuarioId, usuarioId),
          isNull(refreshTokens.revocadoEn),
          excepto === null ? undefined : ne(refreshTokens.id, excepto),
        ),
      );
  }
}
