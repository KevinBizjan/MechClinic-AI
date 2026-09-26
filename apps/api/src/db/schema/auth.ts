import { type AnyPgColumn, index, pgTable, text, unique } from 'drizzle-orm/pg-core';
import { creadoEn, fkBigint, idBigint, instante, RESTRICT } from './columnas';
import { usuarios } from './usuarios';

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: idBigint(),
    usuarioId: fkBigint()
      .notNull()
      .references(() => usuarios.id, RESTRICT),
    tokenHash: text().notNull(),
    expiraEn: instante().notNull(),
    revocadoEn: instante(),
    // Cadena de rotación para detectar el reuso de un token.
    reemplazadoPor: fkBigint().references((): AnyPgColumn => refreshTokens.id, RESTRICT),
    creadoEn: creadoEn(),
  },
  (t) => [
    unique('refresh_tokens_token_hash_key').on(t.tokenHash),
    index('ix_refresh_tokens_usuario').on(t.usuarioId),
    index('ix_refresh_tokens_reemplazado').on(t.reemplazadoPor),
  ],
);
