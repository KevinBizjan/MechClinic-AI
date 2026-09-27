import { randomBytes } from 'node:crypto';
import express from 'express';
import pino from 'pino';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AccessTokens } from '../../../modules/auth/access-tokens';
import { crearLoggerHttp } from '../../logger';
import type { Actor } from '../../types';
import { actorDe, crearAuthenticate, requireRole } from '../autenticacion';
import { errorHandler } from '../error-handler';

const SECRETO = randomBytes(32).toString('hex');
const tokens = new AccessTokens(SECRETO, '15m');

const ADMIN: Actor = { usuarioId: 1, rol: 'ADMIN', empleadoId: 1 };
const MECANICO: Actor = { usuarioId: 2, rol: 'MECANICO', empleadoId: 2 };
const CLIENTE: Actor = { usuarioId: 3, rol: 'CLIENTE', clienteId: 7 };

function crearAppDePrueba() {
  const app = express();
  app.use(crearLoggerHttp(pino({ level: 'silent' })));
  const authenticate = crearAuthenticate(tokens);
  app.get('/taller', authenticate, requireRole('ADMIN', 'MECANICO'), (req, res) => {
    res.json(actorDe(req));
  });
  app.get('/sin-authenticate', requireRole('ADMIN'), (_req, res) => {
    res.json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

const conToken = (autorizacion: string) =>
  request(crearAppDePrueba()).get('/taller').set('Authorization', autorizacion);

describe('authenticate', () => {
  it('deja el actor del token en req.actor', async () => {
    const res = await conToken(`Bearer ${await tokens.firmar(MECANICO)}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual(MECANICO);
  });

  it('acepta el esquema en minúsculas', async () => {
    expect((await conToken(`bearer ${await tokens.firmar(ADMIN)}`)).status).toBe(200);
  });

  it('sin Authorization responde 401 NO_AUTENTICADO', async () => {
    const res = await request(crearAppDePrueba()).get('/taller');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('NO_AUTENTICADO');
  });

  it.each(['Basic dXNlcjpjbGF2ZQ==', 'Bearer', 'Bearer a b', 'token-suelto'])(
    'con un header mal formado (%j) responde 401',
    async (autorizacion) => {
      const res = await conToken(autorizacion);
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('NO_AUTENTICADO');
    },
  );

  it('con un token vencido responde 401 TOKEN_INVALIDO', async () => {
    const vencido = await new AccessTokens(SECRETO, '0s').firmar(ADMIN);
    const res = await conToken(`Bearer ${vencido}`);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('TOKEN_INVALIDO');
  });

  it('con un token inválido responde 401 TOKEN_INVALIDO', async () => {
    const res = await conToken('Bearer no.es.valido');
    expect(res.body.code).toBe('TOKEN_INVALIDO');
  });
});

describe('requireRole', () => {
  it('con un rol no permitido responde 403 PROHIBIDO', async () => {
    const res = await conToken(`Bearer ${await tokens.firmar(CLIENTE)}`);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('PROHIBIDO');
  });

  it('sin authenticate delante responde 401 en vez de dejar pasar', async () => {
    const res = await request(crearAppDePrueba()).get('/sin-authenticate');
    expect(res.status).toBe(401);
  });
});
