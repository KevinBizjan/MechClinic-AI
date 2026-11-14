import type { NotificacionDTO } from '@taller/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';
import { simularAncho } from '@/test/setup';

const AHORA = new Date('2030-01-07T15:00:00Z');
const URL_AVISOS = 'GET /api/v1/notificaciones?pageSize=20';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AHORA);
});
afterEach(() => vi.useRealTimers());

const aviso = (id: number, cambios: Partial<NotificacionDTO> = {}): NotificacionDTO => ({
  id,
  tipo: 'turno.confirmado',
  titulo: `Aviso ${id}`,
  cuerpo: `Detalle del aviso ${id}.`,
  ruta: null,
  leidaEn: null,
  creadoEn: new Date(AHORA.getTime() - 5 * 60_000).toISOString(),
  ...cambios,
});

const pagina = (data: NotificacionDTO[], noLeidas = data.filter((a) => a.leidaEn === null).length) => ({
  status: 200,
  body: { data, meta: { page: 1, pageSize: 20, total: data.length, noLeidas } },
});

const campana = () => screen.findByRole('button', { name: /^Notificaciones/ });

describe('Notificaciones', () => {
  describe('la campana en escritorio', () => {
    it('avisa cuántas hay sin leer, y sin ninguna no marca nada', async () => {
      simularApi({ [URL_AVISOS]: pagina([aviso(1), aviso(2), aviso(3, { leidaEn: AHORA.toISOString() })]) });
      renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });

      expect(await screen.findByRole('button', { name: 'Notificaciones, 2 sin leer' })).toBeVisible();
    });

    it('sin avisos nuevos el botón no cuenta nada', async () => {
      simularApi({});
      renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });

      expect(await campana()).toHaveAccessibleName('Notificaciones');
    });

    it('abre la lista con los avisos, los sin leer destacados y cuánto hace que llegaron', async () => {
      simularApi({
        [URL_AVISOS]: pagina([
          aviso(1, { titulo: 'Turno confirmado', cuerpo: 'Jue 24/09 · 15:00 · BOX2.' }),
          aviso(2, {
            titulo: 'Pre-reserva creada',
            cuerpo: 'Vie 18/09 · 14:00.',
            leidaEn: AHORA.toISOString(),
            creadoEn: new Date(AHORA.getTime() - 26 * 3_600_000).toISOString(),
          }),
        ]),
      });
      renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });

      await userEvent.click(await campana());

      const panel = within(await screen.findByRole('dialog'));
      expect(panel.getByRole('heading', { name: 'Notificaciones' })).toBeVisible();
      expect(panel.getByText('Turno confirmado')).toBeVisible();
      expect(panel.getByText('(sin leer)')).toBeInTheDocument();
      expect(panel.getByText('hace 5 min')).toBeVisible();
      expect(panel.getByText('Jue 24/09 · 15:00 · BOX2.')).toBeVisible();
      expect(panel.getByText('ayer')).toBeVisible();
      expect(panel.getByText('Se actualiza cada 60 segundos.')).toBeVisible();
    });

    it('abrir un aviso lo marca como leído y lleva a su pantalla', async () => {
      const fetchFalso = simularApi({
        [URL_AVISOS]: pagina([aviso(1, { titulo: 'Turno confirmado', ruta: '/cliente/turnos' })]),
        'POST /api/v1/notificaciones/1/leer': {
          status: 200,
          body: aviso(1, { leidaEn: AHORA.toISOString() }),
        },
        'GET /api/v1/turnos?estado=PRE_RESERVADO,CONFIRMADO,INGRESADO&orden=asc&pageSize=50': {
          status: 200,
          body: { data: [], meta: { page: 1, pageSize: 50, total: 0 } },
        },
      });
      const { router } = renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });
      await userEvent.click(await campana());

      await userEvent.click(await screen.findByRole('button', { name: /Turno confirmado/ }));

      await waitFor(() => expect(router.state.location.pathname).toBe('/cliente/turnos'));
      expect(fetchFalso).toHaveBeenCalledWith(
        '/api/v1/notificaciones/1/leer',
        expect.objectContaining({ method: 'POST' }),
      );
      await waitFor(() => expect(screen.queryByRole('dialog', { name: '' })).not.toBeInTheDocument());
    });

    it('un aviso ya leído no vuelve a marcarse', async () => {
      const fetchFalso = simularApi({
        [URL_AVISOS]: pagina([aviso(1, { titulo: 'Viejo', leidaEn: AHORA.toISOString() })]),
      });
      renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });
      await userEvent.click(await campana());

      await userEvent.click(await screen.findByRole('button', { name: /Viejo/ }));

      expect(fetchFalso).not.toHaveBeenCalledWith(expect.stringContaining('/leer'), expect.anything());
    });

    it('"Marcar todas como leídas" las marca y la campana deja de contar', async () => {
      let leidas = false;
      const fetchFalso = simularApi({
        [URL_AVISOS]: () =>
          pagina([aviso(1), aviso(2)].map((a) => (leidas ? { ...a, leidaEn: AHORA.toISOString() } : a))),
        'POST /api/v1/notificaciones/leer-todas': () => {
          leidas = true;
          return { status: 200, body: { marcadas: 2 } };
        },
      });
      renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });
      await userEvent.click(await screen.findByRole('button', { name: 'Notificaciones, 2 sin leer' }));
      const panel = within(await screen.findByRole('dialog'));

      await userEvent.click(panel.getByRole('button', { name: 'Marcar todas como leídas' }));

      await waitFor(() => expect(screen.getByRole('button', { name: 'Notificaciones' })).toBeInTheDocument());
      expect(panel.getByRole('button', { name: 'Marcar todas como leídas' })).toBeDisabled();
      expect(fetchFalso).toHaveBeenCalledWith(
        '/api/v1/notificaciones/leer-todas',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('muestra los cinco más nuevos y ofrece ver todos en su pantalla', async () => {
      simularApi({ [URL_AVISOS]: pagina([1, 2, 3, 4, 5, 6, 7].map((id) => aviso(id))) });
      const { router } = renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });
      await userEvent.click(await campana());
      const panel = within(await screen.findByRole('dialog'));

      expect(panel.getAllByRole('listitem')).toHaveLength(5);
      await userEvent.click(panel.getByRole('link', { name: 'Ver todos los avisos' }));

      await waitFor(() => expect(router.state.location.pathname).toBe('/avisos'));
    });

    it('sin avisos lo dice', async () => {
      simularApi({});
      renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });

      await userEvent.click(await campana());

      expect(await screen.findByText('No tenés avisos')).toBeVisible();
    });

    it('si la consulta falla muestra el código y permite reintentar', async () => {
      let intentos = 0;
      simularApi({
        [URL_AVISOS]: () => {
          intentos++;
          return intentos <= 2
            ? { status: 500, body: { status: 500, code: 'ERROR_INTERNO', message: 'Falló', details: null } }
            : pagina([aviso(1, { titulo: 'Llegó' })]);
        },
      });
      renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });
      await userEvent.click(await campana());

      expect(await screen.findByText(/No pudimos cargar tus avisos \(ERROR_INTERNO\)/)).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      expect(await screen.findByText('Llegó')).toBeVisible();
    });

    it('también la tiene el personal del taller', async () => {
      simularApi({ [URL_AVISOS]: pagina([aviso(1, { titulo: 'Nueva pre-reserva' })]) });
      renderizarEn('/taller', { sesion: 'ADMIN' });

      await userEvent.click(await screen.findByRole('button', { name: 'Notificaciones, 1 sin leer' }));

      expect(await screen.findByText('Nueva pre-reserva')).toBeVisible();
    });
  });

  describe('en el celular', () => {
    beforeEach(() => simularAncho('movil'));

    it('la campana lleva a la pantalla de avisos, que lista todo con su pie', async () => {
      simularApi({
        [URL_AVISOS]: pagina([1, 2, 3, 4, 5, 6].map((id) => aviso(id, { titulo: `Aviso ${id}` }))),
        'GET /api/v1/clientes/7/vehiculos': { status: 200, body: [] },
      });
      const { router } = renderizarEn('/cliente/vehiculos', { sesion: 'CLIENTE' });

      const enlace = await screen.findByRole('link', { name: 'Notificaciones, 6 sin leer' });
      expect(enlace).toHaveAttribute('href', '/avisos');
      await userEvent.click(enlace);

      await waitFor(() => expect(router.state.location.pathname).toBe('/avisos'));
      expect(await screen.findByRole('heading', { name: 'Avisos' })).toBeVisible();
      const lista = within(await screen.findByRole('region', { name: 'Notificaciones' }));
      expect(lista.getByRole('heading', { name: 'Notificaciones' })).toBeVisible();
      expect(lista.getAllByRole('listitem')).toHaveLength(6);
      expect(lista.getByText('Se actualiza cada 60 segundos.')).toBeVisible();
      expect(lista.getByRole('button', { name: 'Marcar todas como leídas' })).toBeEnabled();
    });
  });
});
