import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';
import { simularAncho } from '@/test/setup';

const menuPrincipal = () => screen.getByRole('navigation', { name: 'Menú principal' });

describe('rutas por rol', () => {
  it('/admin muestra el panel y el menú de recepción y administración', () => {
    renderizarEn('/admin', { sesion: 'ADMIN' });
    expect(screen.getByRole('heading', { level: 1, name: 'Panel del taller' })).toBeInTheDocument();
    const menu = within(menuPrincipal());
    expect(menu.getByText('Recepción')).toBeInTheDocument();
    expect(menu.getByText('Administración')).toBeInTheDocument();
    expect(menu.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/admin/usuarios');
    expect(menu.getByRole('link', { name: 'Panel' })).toHaveAttribute('aria-current', 'page');
  });

  it('/taller muestra el menú del mecánico, sin usuarios ni clientes', () => {
    renderizarEn('/taller/ordenes', { sesion: 'MECANICO' });
    expect(screen.getByRole('heading', { level: 1, name: 'Órdenes de trabajo' })).toBeInTheDocument();
    const menu = within(menuPrincipal());
    expect(menu.getByRole('link', { name: 'Órdenes de trabajo' })).toHaveAttribute('aria-current', 'page');
    expect(menu.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument();
    expect(menu.queryByRole('link', { name: 'Clientes y vehículos' })).not.toBeInTheDocument();
  });

  it('un ADMIN en /taller/* ve su propio menú, con administración', () => {
    renderizarEn('/taller/agenda', { sesion: 'ADMIN' });
    expect(within(menuPrincipal()).getByRole('link', { name: 'Usuarios' })).toBeInTheDocument();
  });

  it('/cliente muestra el menú del cliente y la barra inferior', () => {
    renderizarEn('/cliente', { sesion: 'CLIENTE' });
    expect(screen.getByRole('heading', { level: 1, name: 'Mi panel' })).toBeInTheDocument();
    expect(within(menuPrincipal()).getByRole('link', { name: 'Mis turnos' })).toBeInTheDocument();
    const barra = within(screen.getByRole('navigation', { name: 'Secciones' }));
    expect(barra.getByRole('link', { name: 'Vehículos' })).toHaveAttribute('href', '/cliente/vehiculos');
  });

  it('en el celular, /cliente lleva a Mis vehículos, que da acceso a Mi cuenta', async () => {
    simularAncho('movil');
    // clienteId 7: USUARIOS.CLIENTE en test/renderizar.tsx.
    simularApi({
      'GET /api/v1/clientes/7/vehiculos': { status: 200, body: [] },
    });
    const { router } = renderizarEn('/cliente', { sesion: 'CLIENTE' });
    expect(router.state.location.pathname).toBe('/cliente/vehiculos');
    expect(await screen.findByRole('link', { name: 'Mi cuenta' })).toHaveAttribute('href', '/cliente/cuenta');
  });

  it('una ruta inexistente muestra la 404 con la ruta pedida', () => {
    renderizarEn('/taller/ordenes/999/nada', { sesion: 'ADMIN' });
    expect(screen.getByRole('heading', { name: 'No encontramos esa página' })).toBeInTheDocument();
    expect(screen.getByText('/taller/ordenes/999/nada')).toBeInTheDocument();
  });
});

describe('guards', () => {
  it('mientras corre el refresh silencioso muestra la forma del marco, no una pantalla en blanco', () => {
    renderizarEn('/admin');
    expect(screen.getByRole('status', { name: 'Cargando tu sesión' })).toBeInTheDocument();
  });

  it('sin sesión, una ruta protegida lleva al ingreso', () => {
    const { router } = renderizarEn('/admin/usuarios', { sesion: 'anonima' });
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state).toEqual({ desde: '/admin/usuarios' });
  });

  it('un CLIENTE que escribe /admin termina en su propio inicio', () => {
    const { router } = renderizarEn('/admin', { sesion: 'CLIENTE' });
    expect(router.state.location.pathname).toBe('/cliente');
  });

  it('un MECANICO no entra a /admin', () => {
    const { router } = renderizarEn('/admin/usuarios', { sesion: 'MECANICO' });
    expect(router.state.location.pathname).toBe('/taller');
  });

  it('con la sesión iniciada, /login y / llevan al inicio del rol', () => {
    expect(renderizarEn('/login', { sesion: 'MECANICO' }).router.state.location.pathname).toBe('/taller');
  });

  it('/ sin sesión lleva al ingreso', () => {
    expect(renderizarEn('/', { sesion: 'anonima' }).router.state.location.pathname).toBe('/login');
  });
});

describe('menú móvil del taller', () => {
  it('la hamburguesa abre el panel con las entradas, sin la de inicio', async () => {
    renderizarEn('/admin/usuarios', { sesion: 'ADMIN' });
    const boton = screen.getByRole('button', { name: 'Abrir el menú' });
    expect(boton).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    const panel = within(screen.getByRole('dialog'));
    expect(panel.getByRole('link', { name: 'Usuarios' })).toBeInTheDocument();
    expect(panel.queryByRole('link', { name: 'Panel' })).not.toBeInTheDocument();
    expect(panel.getByRole('button', { name: 'Cerrar sesión' })).toBeInTheDocument();

    await userEvent.click(panel.getByRole('link', { name: 'Órdenes de trabajo' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Órdenes de trabajo' })).toBeInTheDocument();
  });
});
