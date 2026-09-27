import type { EmpleadoDTO } from '@taller/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn, USUARIOS } from '@/test/renderizar';

const empleado = (datos: Partial<EmpleadoDTO>): EmpleadoDTO => ({
  id: 10,
  empleadoId: 10,
  email: 'diego.paz@taller.ar',
  rol: 'MECANICO',
  nombre: 'Diego',
  apellido: 'Paz',
  telefono: null,
  activo: true,
  ultimoLoginEn: null,
  creadoEn: '2026-09-01T12:00:00Z',
  ...datos,
});

// La sesión de los tests es la de Laura Rossi (id 1), ADMIN.
const YO = empleado({
  id: USUARIOS.ADMIN.id,
  empleadoId: 1,
  email: 'laura@taller.test',
  rol: 'ADMIN',
  nombre: 'Laura',
  apellido: 'Rossi',
});
const DIEGO = empleado({});
const NICOLAS = empleado({
  id: 11,
  empleadoId: 11,
  nombre: 'Nicolás',
  apellido: 'Ibarra',
  email: 'nico@taller.ar',
  activo: false,
});

const pagina = (data: EmpleadoDTO[]) => ({
  status: 200,
  body: { data, meta: { page: 1, pageSize: 20, total: data.length } },
});
const LISTA = 'GET /api/v1/usuarios?page=1&pageSize=20';

// Contraseñas temporales generadas al correr: ninguna credencial queda escrita en el repo (CLAUDE.md §6).
const temporalDePrueba = () => crypto.randomUUID().replaceAll('-', '').slice(0, 12);
const TEMPORAL_ALTA = temporalDePrueba();
const TEMPORAL_RESTABLECIDA = temporalDePrueba();

const fila = (nombre: string) =>
  within(screen.getByRole('table')).getByText(nombre).closest('tr') as HTMLElement;

describe('Usuarios (/admin/usuarios)', () => {
  it('lista los empleados con su rol y estado; "Desactivar" está deshabilitado en la propia cuenta', async () => {
    simularApi({ [LISTA]: pagina([YO, DIEGO, NICOLAS]) });
    renderizarEn('/admin/usuarios', { sesion: 'ADMIN' });

    await within(await screen.findByRole('table')).findByText('Diego Paz');
    expect(within(fila('Diego Paz')).getByText('Mecánico')).toBeInTheDocument();
    expect(within(fila('Nicolás Ibarra')).getByText('Inactivo')).toBeInTheDocument();
    expect(
      within(fila('Nicolás Ibarra')).getByRole('button', { name: 'Activar a Nicolás Ibarra' }),
    ).toBeEnabled();
    expect(
      within(fila('Laura Rossi')).getByRole('button', { name: 'Desactivar a Laura Rossi' }),
    ).toBeDisabled();
    expect(screen.getByText('3 de 3 empleados')).toBeInTheDocument();
  });

  it('filtrar por rol pide la lista filtrada', async () => {
    const fetchFalso = simularApi({
      [LISTA]: pagina([YO, DIEGO]),
      'GET /api/v1/usuarios?page=1&pageSize=20&rol=MECANICO': pagina([DIEGO]),
    });
    renderizarEn('/admin/usuarios', { sesion: 'ADMIN' });
    await within(await screen.findByRole('table')).findByText('Diego Paz');
    await userEvent.click(screen.getByRole('radio', { name: 'Mecánico' }));
    await screen.findByText('1 de 1 empleados');
    expect(fetchFalso).toHaveBeenCalledWith(
      '/api/v1/usuarios?page=1&pageSize=20&rol=MECANICO',
      expect.anything(),
    );
  });

  it('el alta valida, crea y muestra la contraseña temporal una sola vez', async () => {
    const fetchFalso = simularApi({
      [LISTA]: pagina([YO, DIEGO]),
      'POST /api/v1/usuarios': {
        status: 201,
        body: {
          empleado: empleado({ id: 12, nombre: 'Martín', apellido: 'Gómez' }),
          passwordTemporal: TEMPORAL_ALTA,
        },
      },
    });
    renderizarEn('/admin/usuarios', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo empleado' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo empleado' }));

    await userEvent.click(dialogo.getByRole('button', { name: 'Crear empleado' }));
    expect(await dialogo.findByText('Ingresá el nombre.')).toBeInTheDocument();
    expect(dialogo.getByText('Ingresá el apellido.')).toBeInTheDocument();
    expect(dialogo.getByText('Ingresá un email válido.')).toBeInTheDocument();
    expect(dialogo.getByText(/El empleado puede cambiarla desde su menú de usuario/)).toBeInTheDocument();

    await userEvent.type(dialogo.getByLabelText('Nombre'), 'Martín');
    await userEvent.type(dialogo.getByLabelText('Apellido'), 'Gómez');
    await userEvent.type(dialogo.getByLabelText('Email'), 'martin@taller.ar');
    await userEvent.click(dialogo.getByRole('radio', { name: /Admin/ }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Crear empleado' }));

    const temporal = await screen.findByRole('dialog', { name: 'Contraseña temporal de Martín Gómez' });
    expect(within(temporal).getByLabelText('Contraseña temporal')).toHaveTextContent(TEMPORAL_ALTA);
    expect(within(temporal).getByText(/Se muestra una sola vez/)).toBeInTheDocument();
    expect(bodyEnviado(fetchFalso, 'POST /api/v1/usuarios')).toEqual({
      nombre: 'Martín',
      apellido: 'Gómez',
      email: 'martin@taller.ar',
      rol: 'ADMIN',
    });

    await userEvent.click(within(temporal).getByRole('button', { name: 'Listo' }));
    expect(screen.queryByText(TEMPORAL_ALTA)).not.toBeInTheDocument();
  });

  it('un email en uso se marca en el campo', async () => {
    simularApi({
      [LISTA]: pagina([YO]),
      'POST /api/v1/usuarios': {
        status: 409,
        body: { status: 409, code: 'EMAIL_EN_USO', message: 'Ya hay un usuario con ese email.' },
      },
    });
    renderizarEn('/admin/usuarios', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo empleado' }));
    const dialogo = within(await screen.findByRole('dialog'));
    await userEvent.type(dialogo.getByLabelText('Nombre'), 'Diego');
    await userEvent.type(dialogo.getByLabelText('Apellido'), 'Paz');
    await userEvent.type(dialogo.getByLabelText('Email'), 'diego.paz@taller.ar');
    await userEvent.click(dialogo.getByRole('button', { name: 'Crear empleado' }));
    expect(await dialogo.findByText('Ya hay un usuario con ese email.')).toBeInTheDocument();
    expect(dialogo.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });

  it('desactivar pide confirmación con el texto de app/usuarios-desactivar.png', async () => {
    const fetchFalso = simularApi({
      [LISTA]: pagina([YO, DIEGO]),
      'POST /api/v1/usuarios/10/desactivar': { status: 200, body: empleado({ activo: false }) },
    });
    renderizarEn('/admin/usuarios', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Desactivar a Diego Paz' }));

    const confirmacion = within(await screen.findByRole('alertdialog', { name: '¿Desactivar a Diego Paz?' }));
    expect(
      confirmacion.getByText(
        'Ya no podrá iniciar sesión. Sus órdenes, presupuestos e historial se conservan.',
      ),
    ).toBeInTheDocument();
    await userEvent.click(confirmacion.getByRole('button', { name: 'Desactivar' }));

    expect(await screen.findByText('Diego Paz quedó inactivo.')).toBeInTheDocument();
    expect(fetchFalso).toHaveBeenCalledWith('/api/v1/usuarios/10/desactivar', expect.anything());
  });

  it('en la edición, "Restablecer contraseña" confirma y muestra la nueva temporal; no aparece en la propia cuenta', async () => {
    simularApi({
      [LISTA]: pagina([YO, DIEGO]),
      'POST /api/v1/usuarios/10/restablecer-password': {
        status: 200,
        body: { passwordTemporal: TEMPORAL_RESTABLECIDA },
      },
    });
    renderizarEn('/admin/usuarios', { sesion: 'ADMIN' });

    await userEvent.click(await screen.findByRole('button', { name: 'Editar a Laura Rossi' }));
    let dialogo = within(await screen.findByRole('dialog', { name: 'Editar empleado' }));
    expect(dialogo.queryByRole('button', { name: 'Restablecer contraseña' })).not.toBeInTheDocument();
    expect(dialogo.getByText('No podés cambiar tu propio rol.')).toBeInTheDocument();
    await userEvent.click(dialogo.getByRole('button', { name: 'Cancelar' }));

    await userEvent.click(screen.getByRole('button', { name: 'Editar a Diego Paz' }));
    dialogo = within(await screen.findByRole('dialog', { name: 'Editar empleado' }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Restablecer contraseña' }));
    const confirmacion = within(await screen.findByRole('alertdialog'));
    await userEvent.click(confirmacion.getByRole('button', { name: 'Restablecer' }));

    const temporal = await screen.findByRole('dialog', { name: 'Contraseña temporal de Diego Paz' });
    expect(within(temporal).getByLabelText('Contraseña temporal')).toHaveTextContent(TEMPORAL_RESTABLECIDA);
  });
});

describe('estados de /admin/usuarios', () => {
  it('cargando: el esqueleto de la tabla', () => {
    simularApi({ [LISTA]: () => new Promise(() => undefined) as never });
    renderizarEn('/admin/usuarios', { sesion: 'ADMIN' });
    expect(screen.getByRole('status', { name: 'Cargando los usuarios' })).toBeInTheDocument();
  });

  it('vacío: sólo está la cuenta propia', async () => {
    simularApi({ [LISTA]: pagina([YO]) });
    renderizarEn('/admin/usuarios', { sesion: 'ADMIN' });
    expect(
      await screen.findByRole('heading', { name: 'No hay otros empleados cargados' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nuevo empleado' })).toBeInTheDocument();
  });

  it('error: code, X-Request-Id y Reintentar', async () => {
    let intentos = 0;
    simularApi({
      [LISTA]: () => {
        intentos++;
        return intentos === 1
          ? {
              status: 500,
              headers: { 'X-Request-Id': '8f2c1a94' },
              body: { status: 500, code: 'ERROR_INTERNO', message: 'x' },
            }
          : pagina([YO, DIEGO]);
      },
    });
    renderizarEn('/admin/usuarios', { sesion: 'ADMIN' });
    const alerta = await screen.findByRole('alert');
    expect(within(alerta).getByText('No pudimos cargar los usuarios')).toBeInTheDocument();
    expect(within(alerta).getByText('ERROR_INTERNO · X-Request-Id: 8f2c1a94')).toBeInTheDocument();
    await userEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }));
    expect(await within(await screen.findByRole('table')).findByText('Diego Paz')).toBeInTheDocument();
  });
});
