import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn, sesionDe } from '@/test/renderizar';

const requisito = (nombre: string) =>
  within(screen.getByRole('list', { name: 'Requisitos de la contraseña nueva' }))
    .getByText(nombre)
    .closest('li');

async function completar(actual: string, nueva: string, repetir = nueva) {
  await userEvent.type(screen.getByLabelText('Contraseña actual'), actual);
  await userEvent.type(screen.getByLabelText('Contraseña nueva'), nueva);
  await userEvent.type(screen.getByLabelText('Repetí la contraseña nueva'), repetir);
}

describe('Cambiar contraseña en Mi cuenta (cliente)', () => {
  it('el checklist sigue lo que se escribe', async () => {
    renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });
    await completar('clave-actual', 'clave-actual', 'otra');
    expect(requisito('8 caracteres o más')).toHaveTextContent('(cumplido)');
    expect(requisito('Distinta de la actual')).toHaveTextContent('(pendiente)');
    expect(requisito('Coincide con la confirmación')).toHaveTextContent('(pendiente)');
  });

  it('la contraseña actual incorrecta aparece bajo su campo', async () => {
    simularApi({
      'POST /api/v1/auth/cambiar-password': {
        status: 400,
        body: {
          status: 400,
          code: 'PASSWORD_ACTUAL_INCORRECTA',
          message: 'La contraseña actual no es correcta.',
          details: [{ campo: 'body.passwordActual', mensaje: 'La contraseña actual no es correcta.' }],
        },
      },
    });
    renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });
    await completar('mal', 'otra-clave-segura');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByText('La contraseña actual no es correcta.')).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña actual')).toHaveAttribute('aria-invalid', 'true');
  });

  it('con la actual correcta la guarda sin enviar la repetición y avisa', async () => {
    const fetchFalso = simularApi({ 'POST /api/v1/auth/cambiar-password': { status: 204 } });
    renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });
    await completar('clave-actual', 'otra-clave-segura');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByText('Contraseña actualizada.')).toBeInTheDocument();
    expect(bodyEnviado(fetchFalso, 'POST /api/v1/auth/cambiar-password')).toEqual({
      passwordActual: 'clave-actual',
      passwordNueva: 'otra-clave-segura',
    });
  });
});

describe('Menú de usuario (taller)', () => {
  it('abre el diálogo de cambiar contraseña y lo cierra al guardar', async () => {
    simularApi({ 'POST /api/v1/auth/cambiar-password': { status: 204 } });
    renderizarEn('/taller', { sesion: 'MECANICO' });

    await userEvent.click(screen.getAllByRole('button', { name: 'Menú de Diego Paz' })[0] as HTMLElement);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Cambiar contraseña' }));
    const dialogo = await screen.findByRole('dialog', { name: 'Cambiar contraseña' });
    expect(dialogo).toBeInTheDocument();

    await completar('clave-actual', 'otra-clave-segura');
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByText('Contraseña actualizada.')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Cambiar contraseña' })).not.toBeInTheDocument();
  });

  it('cerrar sesión llama a la API y lleva al ingreso', async () => {
    const fetchFalso = simularApi({ 'POST /api/v1/auth/logout': { status: 204 } });
    const { router } = renderizarEn('/taller', { sesion: 'MECANICO' });
    await userEvent.click(screen.getAllByRole('button', { name: 'Menú de Diego Paz' })[0] as HTMLElement);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Cerrar sesión' }));
    await screen.findByRole('heading', { name: 'Ingresar' });
    expect(router.state.location.pathname).toBe('/login');
    expect(fetchFalso).toHaveBeenCalledWith(
      '/api/v1/auth/logout',
      expect.objectContaining({ method: 'POST' }),
    );
  });

  it('tras cerrar sesión, quien ingresa después empieza en su inicio y no en la última página', async () => {
    simularApi({
      'POST /api/v1/auth/logout': { status: 204 },
      'POST /api/v1/auth/login': { status: 200, body: sesionDe('CLIENTE') },
    });
    const { router } = renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar sesión' }));
    await screen.findByRole('heading', { name: 'Ingresar' });
    expect(router.state.location.state).toBeNull();

    await userEvent.type(screen.getByLabelText('Email'), 'marcos@correo.ar');
    await userEvent.type(screen.getByLabelText('Contraseña'), 'clave-correcta');
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }));
    await screen.findByRole('heading', { level: 1, name: 'Mi panel' });
    expect(router.state.location.pathname).toBe('/cliente');
  });
});
