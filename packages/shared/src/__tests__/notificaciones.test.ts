import { describe, expect, it } from 'vitest';
import { listarNotificacionesQuerySchema } from '../index';

describe('listarNotificacionesQuerySchema', () => {
  it('sin filtros pagina de a 20 y trae también las leídas', () => {
    expect(listarNotificacionesQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20, soloNoLeidas: false });
  });

  it('traduce soloNoLeidas del query string', () => {
    expect(listarNotificacionesQuerySchema.parse({ soloNoLeidas: 'true' }).soloNoLeidas).toBe(true);
    expect(listarNotificacionesQuerySchema.parse({ soloNoLeidas: 'false' }).soloNoLeidas).toBe(false);
  });

  it.each([{ soloNoLeidas: 'si' }, { page: '0' }, { pageSize: '101' }])('rechaza %j', (consulta) => {
    expect(listarNotificacionesQuerySchema.safeParse(consulta).success).toBe(false);
  });
});
