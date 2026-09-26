import { describe, expect, it } from 'vitest';
import { describirDestino, describirErrorDb } from '../describir-error';

const URL_CON_CLAVE = 'postgres://postgres:clave-secreta@localhost:5433/taller';

describe('describirDestino', () => {
  it('muestra host, puerto y base sin credenciales', () => {
    expect(describirDestino(URL_CON_CLAVE)).toBe('localhost:5433/taller');
  });

  it('asume el puerto 5432 si la URL no lo trae', () => {
    expect(describirDestino('postgres://u:p@db.ejemplo.com/taller')).toBe('db.ejemplo.com:5432/taller');
  });

  it('no revienta con una URL inválida', () => {
    expect(describirDestino('abc')).toContain('no es una URL válida');
  });
});

describe('describirErrorDb', () => {
  const conCodigo = (code: string, message = '') => Object.assign(new Error(message), { code });

  it.each([
    ['ECONNREFUSED', 'conexión rechazada'],
    ['ENOTFOUND', 'el host no existe'],
    ['ETIMEDOUT', 'tiempo de espera'],
    ['28P01', 'usuario o la contraseña'],
    ['3D000', 'no existe'],
  ])('traduce %s a un mensaje accionable', (code, fragmento) => {
    const mensaje = describirErrorDb(conCodigo(code), URL_CON_CLAVE);
    expect(mensaje).toContain(fragmento);
    expect(mensaje).toContain('localhost:5433/taller');
  });

  it('nunca incluye la contraseña de la URL', () => {
    for (const code of ['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', '28P01', '3D000']) {
      expect(describirErrorDb(conCodigo(code), URL_CON_CLAVE)).not.toContain('clave-secreta');
    }
  });

  it('para otros errores devuelve el mensaje y el de su causa (Drizzle envuelve el error de pg)', () => {
    const error = Object.assign(new Error('Failed query'), {
      cause: new Error('relation "x" does not exist'),
    });
    expect(describirErrorDb(error, URL_CON_CLAVE)).toBe('Failed query — relation "x" does not exist');
  });
});
