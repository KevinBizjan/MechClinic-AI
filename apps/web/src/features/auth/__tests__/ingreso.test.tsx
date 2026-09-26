import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn, sesionDe } from '@/test/renderizar';

const escribir = async (etiqueta: RegExp | string, valor: string) =>
  userEvent.type(screen.getByLabelText(etiqueta), valor);
const ingresar = () => userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));

describe('Ingreso', () => {
  it('valida en vivo con los mensajes de acceso/login-validacion.png', async () => {
    renderizarEn('/login', { sesion: 'anonima' });
    await ingresar();
    expect(await screen.findByText('Ingresá un email válido.')).toBeInTheDocument();
    expect(screen.getByText('Ingresá tu contraseña.')).toBeInTheDocument();
  });

  it('con credenciales correctas inicia sesión y lleva al panel del rol, sin tocar localStorage', async () => {
    const fetchFalso = simularApi({ 'POST /api/v1/auth/login': { status: 200, body: sesionDe('ADMIN') } });
    const { router } = renderizarEn('/login', { sesion: 'anonima' });

    await escribir('Email', ' Laura@Taller.test ');
    await escribir('Contraseña', 'clave-correcta');
    await ingresar();

    expect(await screen.findByRole('heading', { level: 1, name: 'Panel del taller' })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin');
    expect(bodyEnviado(fetchFalso, 'POST /api/v1/auth/login')).toEqual({
      email: 'laura@taller.test',
      password: 'clave-correcta',
    });
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  it('vuelve a la ruta que se había pedido antes de ingresar', async () => {
    simularApi({ 'POST /api/v1/auth/login': { status: 200, body: sesionDe('ADMIN') } });
    const { router } = renderizarEn('/admin/usuarios', { sesion: 'anonima' });
    await escribir('Email', 'laura@taller.test');
    await escribir('Contraseña', 'clave-correcta');
    await ingresar();
    await screen.findByRole('heading', { level: 1, name: 'Usuarios' });
    expect(router.state.location.pathname).toBe('/admin/usuarios');
  });

  it('un 401 muestra el aviso genérico', async () => {
    simularApi({
      'POST /api/v1/auth/login': {
        status: 401,
        body: { status: 401, code: 'CREDENCIALES_INVALIDAS', message: 'Email o contraseña incorrectos.' },
      },
    });
    renderizarEn('/login', { sesion: 'anonima' });
    await escribir('Email', 'marcos@correo.ar');
    await escribir('Contraseña', 'mal');
    await ingresar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Email o contraseña incorrectos.');
  });

  it('un 429 bloquea el botón con la cuenta regresiva de Retry-After', async () => {
    simularApi({
      'POST /api/v1/auth/login': {
        status: 429,
        headers: { 'Retry-After': '60' },
        body: {
          status: 429,
          code: 'DEMASIADOS_INTENTOS',
          message: 'Demasiados intentos. Esperá 60 segundos y probá de nuevo.',
        },
      },
    });
    renderizarEn('/login', { sesion: 'anonima' });
    await escribir('Email', 'marcos@correo.ar');
    await escribir('Contraseña', 'mal');
    await ingresar();

    expect(await screen.findByRole('alert')).toHaveTextContent('Demasiados intentos.');
    expect(screen.getByRole('button', { name: /Bloqueado por \d+ s/ })).toBeDisabled();
  });
});
