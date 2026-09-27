import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn, sesionDe } from '@/test/renderizar';

async function completar(cambios: Record<string, string> = {}) {
  const valores: Record<string, string> = {
    Nombre: 'Marcos',
    Apellido: 'Ledesma',
    'Documento (DNI)': '33.482.910',
    Teléfono: '11 5555-0142',
    Email: 'marcos@correo.ar',
    'Contraseña (mínimo 8)': 'una-clave-segura',
    'Repetí la contraseña': 'una-clave-segura',
    ...cambios,
  };
  for (const [etiqueta, valor] of Object.entries(valores)) {
    if (valor) await userEvent.type(screen.getByLabelText(etiqueta), valor);
  }
  await userEvent.click(screen.getByRole('button', { name: 'Crear cuenta' }));
}

describe('Registro de cliente', () => {
  it('avisa si la repetición no coincide', async () => {
    renderizarEn('/registro', { sesion: 'anonima' });
    await completar({ 'Repetí la contraseña': 'otra-clave' });
    expect(await screen.findByText('No coincide con la contraseña.')).toBeInTheDocument();
  });

  it('crea la cuenta sin enviar la repetición y lleva al panel del cliente', async () => {
    const fetchFalso = simularApi({
      'POST /api/v1/auth/registro': { status: 201, body: sesionDe('CLIENTE') },
    });
    const { router } = renderizarEn('/registro', { sesion: 'anonima' });
    await completar();

    await screen.findByRole('heading', { level: 1, name: 'Mi panel' });
    expect(router.state.location.pathname).toBe('/cliente');
    expect(bodyEnviado(fetchFalso, 'POST /api/v1/auth/registro')).toEqual({
      nombre: 'Marcos',
      apellido: 'Ledesma',
      nroDocumento: '33482910',
      telefono: '1155550142',
      email: 'marcos@correo.ar',
      password: 'una-clave-segura',
    });
  });

  it('el rechazo genérico (decisión #3) se muestra como aviso', async () => {
    simularApi({
      'POST /api/v1/auth/registro': {
        status: 409,
        body: {
          status: 409,
          code: 'REGISTRO_RECHAZADO',
          message:
            'No pudimos crear la cuenta con esos datos. Si ya sos cliente del taller, acercate al mostrador y te ayudamos.',
        },
      },
    });
    renderizarEn('/registro', { sesion: 'anonima' });
    await completar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Si ya sos cliente del taller');
  });

  it('los errores por campo de la API van a su campo', async () => {
    simularApi({
      'POST /api/v1/auth/registro': {
        status: 400,
        body: {
          status: 400,
          code: 'VALIDACION',
          message: 'x',
          details: [{ campo: 'body.telefono', mensaje: 'Ingresá un teléfono válido.' }],
        },
      },
    });
    renderizarEn('/registro', { sesion: 'anonima' });
    await completar();
    expect(await screen.findByText('Ingresá un teléfono válido.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
