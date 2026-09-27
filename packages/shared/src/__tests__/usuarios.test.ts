import { describe, expect, it } from 'vitest';
import {
  empleadoAltaSchema,
  empleadoEdicionSchema,
  listarEmpleadosQuerySchema,
  rolEmpleadoSchema,
} from '../index';

describe('rolEmpleadoSchema', () => {
  it('acepta ADMIN y MECANICO, no CLIENTE', () => {
    expect(rolEmpleadoSchema.options).toEqual(['ADMIN', 'MECANICO']);
    expect(rolEmpleadoSchema.safeParse('CLIENTE').success).toBe(false);
  });
});

describe('empleadoAltaSchema', () => {
  it('usa los mensajes de app/usuarios-nuevo-errores.png', () => {
    const resultado = empleadoAltaSchema.safeParse({
      nombre: '',
      apellido: ' ',
      email: 'x',
      rol: 'MECANICO',
    });
    expect(resultado.error?.issues.map((issue) => issue.message)).toEqual([
      'Ingresá el nombre.',
      'Ingresá el apellido.',
      'Ingresá un email válido.',
    ]);
  });

  it('normaliza y deja el teléfono opcional', () => {
    expect(
      empleadoAltaSchema.parse({
        nombre: ' Diego ',
        apellido: 'Paz',
        email: 'Diego@Taller.AR',
        rol: 'MECANICO',
      }),
    ).toEqual({ nombre: 'Diego', apellido: 'Paz', email: 'diego@taller.ar', rol: 'MECANICO' });
  });

  it('la edición acepta cambios parciales', () => {
    expect(empleadoEdicionSchema.parse({ rol: 'ADMIN' })).toEqual({ rol: 'ADMIN' });
  });
});

describe('listarEmpleadosQuerySchema', () => {
  it('pagina de a 20 por defecto y convierte los números de la query', () => {
    expect(listarEmpleadosQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(listarEmpleadosQuerySchema.parse({ page: '2', pageSize: '5', q: ' paz ' })).toEqual({
      page: 2,
      pageSize: 5,
      q: 'paz',
    });
  });

  it('no acepta páginas de más de 100', () => {
    expect(listarEmpleadosQuerySchema.safeParse({ pageSize: '500' }).success).toBe(false);
  });
});
