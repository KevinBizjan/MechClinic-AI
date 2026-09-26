import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { renderizarEn } from '@/test/renderizar';
import { simularAncho } from '@/test/setup';

const menuPrincipal = () => screen.getByRole('navigation', { name: 'Menú principal' });

describe('rutas por rol', () => {
  it('/admin muestra el panel y el menú de recepción y administración', () => {
    renderizarEn('/admin');
    expect(screen.getByRole('heading', { level: 1, name: 'Panel del taller' })).toBeInTheDocument();
    const menu = within(menuPrincipal());
    expect(menu.getByText('Recepción')).toBeInTheDocument();
    expect(menu.getByText('Administración')).toBeInTheDocument();
    expect(menu.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/admin/usuarios');
    expect(menu.getByRole('link', { name: 'Panel' })).toHaveAttribute('aria-current', 'page');
  });

  it('/taller muestra el menú del mecánico, sin usuarios ni clientes', () => {
    renderizarEn('/taller/ordenes');
    expect(screen.getByRole('heading', { level: 1, name: 'Órdenes de trabajo' })).toBeInTheDocument();
    const menu = within(menuPrincipal());
    expect(menu.getByRole('link', { name: 'Órdenes de trabajo' })).toHaveAttribute('aria-current', 'page');
    expect(menu.queryByRole('link', { name: 'Usuarios' })).not.toBeInTheDocument();
    expect(menu.queryByRole('link', { name: 'Clientes y vehículos' })).not.toBeInTheDocument();
  });

  it('/cliente muestra el menú del cliente y la barra inferior', () => {
    renderizarEn('/cliente');
    expect(screen.getByRole('heading', { level: 1, name: 'Mi panel' })).toBeInTheDocument();
    expect(within(menuPrincipal()).getByRole('link', { name: 'Mis turnos' })).toBeInTheDocument();
    const barra = within(screen.getByRole('navigation', { name: 'Secciones' }));
    expect(barra.getByRole('link', { name: 'Vehículos' })).toHaveAttribute('href', '/cliente/vehiculos');
  });

  it('en el celular, /cliente lleva a Mis vehículos', () => {
    simularAncho('movil');
    const { router } = renderizarEn('/cliente');
    expect(router.state.location.pathname).toBe('/cliente/vehiculos');
    expect(screen.getByRole('heading', { level: 1, name: 'Mis vehículos' })).toBeInTheDocument();
  });

  it('una ruta inexistente muestra la 404 con la ruta pedida', () => {
    renderizarEn('/taller/ordenes/999/nada');
    expect(screen.getByRole('heading', { name: 'No encontramos esa página' })).toBeInTheDocument();
    expect(screen.getByText('/taller/ordenes/999/nada')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Volver al inicio' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Ingresar con otra cuenta' })).toHaveAttribute('href', '/login');
  });

  it('/ lleva al ingreso', () => {
    const { router } = renderizarEn('/');
    expect(router.state.location.pathname).toBe('/login');
  });
});

describe('menú móvil del taller', () => {
  it('la hamburguesa abre el panel con las entradas, sin la de inicio', async () => {
    renderizarEn('/admin/usuarios');
    const boton = screen.getByRole('button', { name: 'Abrir el menú' });
    expect(boton).toHaveAttribute('aria-expanded', 'false');

    await userEvent.click(boton);
    expect(boton).toHaveAttribute('aria-expanded', 'true');
    const panel = within(screen.getByRole('dialog'));
    expect(panel.getByRole('link', { name: 'Usuarios' })).toBeInTheDocument();
    expect(panel.queryByRole('link', { name: 'Panel' })).not.toBeInTheDocument();

    await userEvent.click(panel.getByRole('link', { name: 'Órdenes de trabajo' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Órdenes de trabajo' })).toBeInTheDocument();
  });
});
