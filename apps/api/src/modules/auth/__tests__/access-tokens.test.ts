import { randomBytes } from 'node:crypto';
import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { AccessTokens } from '../access-tokens';

// Secretos generados al correr: ninguna credencial queda escrita en el repo (CLAUDE.md §6).
const SECRETO = randomBytes(32).toString('hex');
const tokens = new AccessTokens(SECRETO, '15m');

async function error401(promesa: Promise<unknown>) {
  await expect(promesa).rejects.toMatchObject({ status: 401, code: 'TOKEN_INVALIDO' });
}

describe('AccessTokens', () => {
  it.each([
    { usuarioId: 7, rol: 'CLIENTE', clienteId: 3 },
    { usuarioId: 1, rol: 'ADMIN', empleadoId: 1 },
    { usuarioId: 2, rol: 'MECANICO', empleadoId: 5 },
  ] as const)('firma y verifica el actor $rol', async (actor) => {
    expect(await tokens.verificar(await tokens.firmar(actor))).toEqual(actor);
  });

  it('usa HS256 y expira según la duración configurada', async () => {
    const token = await tokens.firmar({ usuarioId: 1, rol: 'ADMIN', empleadoId: 1 });
    const [cabecera, cuerpo] = token
      .split('.')
      .slice(0, 2)
      .map((parte) => JSON.parse(Buffer.from(parte, 'base64url').toString()));
    expect(cabecera.alg).toBe('HS256');
    expect(cuerpo.exp - cuerpo.iat).toBe(15 * 60);
    expect(cuerpo.sub).toBe('1');
  });

  it('rechaza un token vencido', async () => {
    const vencido = await new AccessTokens(SECRETO, '0s').firmar({
      usuarioId: 1,
      rol: 'ADMIN',
      empleadoId: 1,
    });
    await error401(tokens.verificar(vencido));
  });

  it('rechaza un token alterado', async () => {
    const token = await tokens.firmar({ usuarioId: 7, rol: 'CLIENTE', clienteId: 3 });
    const [cabecera, , firma] = token.split('.');
    const cuerpoAdmin = Buffer.from(JSON.stringify({ sub: '7', rol: 'ADMIN', empleadoId: 1 })).toString(
      'base64url',
    );
    await error401(tokens.verificar(`${cabecera}.${cuerpoAdmin}.${firma}`));
  });

  it('rechaza un token firmado con otro secreto', async () => {
    const ajeno = new AccessTokens(randomBytes(32).toString('hex'), '15m');
    await error401(tokens.verificar(await ajeno.firmar({ usuarioId: 1, rol: 'ADMIN', empleadoId: 1 })));
  });

  it('rechaza un token bien firmado con claims incompletos', async () => {
    const sinCliente = await new SignJWT({ rol: 'CLIENTE' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('7')
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode(SECRETO));
    await error401(tokens.verificar(sinCliente));
  });

  it('rechaza algo que no es un JWT', async () => {
    await error401(tokens.verificar('no-es-un-jwt'));
  });
});
