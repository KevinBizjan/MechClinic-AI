import type { ClienteDTO, VehiculoDTO } from '@taller/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';

const cliente = (datos: Partial<ClienteDTO>): ClienteDTO => ({
  id: 1,
  usuarioId: null,
  nombre: 'Julieta',
  apellido: 'Pérez',
  tipoDocumento: 'DNI',
  nroDocumento: '30123456',
  telefono: '1155551234',
  email: 'julieta@taller.ar',
  creadoEn: '2026-09-01T12:00:00Z',
  actualizadoEn: '2026-09-01T12:00:00Z',
  ...datos,
});

const JULIETA = cliente({});
const CAROLINA = cliente({ id: 2, nombre: 'Carolina', apellido: 'Vega', nroDocumento: '30999888' });

const vehiculo = (datos: Partial<VehiculoDTO> = {}): VehiculoDTO => ({
  id: 1,
  patente: 'ABC123',
  vin: null,
  nroMotor: null,
  marca: 'Ford',
  modelo: 'Fiesta',
  anio: 2020,
  titular: { clienteId: 1, nombre: 'Julieta', apellido: 'Pérez' },
  kmActual: null,
  resumenHistorial: { otsEntregadas: 0, ultimaEntregaEn: null },
  historialTitularidad: [],
  creadoEn: '2026-09-01T12:00:00Z',
  actualizadoEn: '2026-09-01T12:00:00Z',
  ...datos,
});

const pagina = (data: ClienteDTO[]) => ({
  status: 200,
  body: { data, meta: { page: 1, pageSize: 20, total: data.length } },
});
const LISTA = 'GET /api/v1/clientes?page=1&pageSize=20';
const ficha = (c: ClienteDTO) => ({ status: 200, body: c });
const vehiculosDe = (vs: VehiculoDTO[]) => ({ status: 200, body: vs });

// Contraseña temporal generada al correr: ninguna credencial queda escrita en el repo (CLAUDE.md §6).
const TEMPORAL = crypto.randomUUID().replaceAll('-', '').slice(0, 12);

describe('Clientes (/taller/clientes)', () => {
  it('lista los clientes con su documento y abre la ficha con sus vehículos al elegir uno', async () => {
    simularApi({
      [LISTA]: pagina([JULIETA, CAROLINA]),
      'GET /api/v1/clientes/1': ficha(JULIETA),
      'GET /api/v1/clientes/1/vehiculos': vehiculosDe([vehiculo()]),
    });
    renderizarEn('/taller/clientes', { sesion: 'ADMIN' });

    await screen.findByText('Julieta Pérez');
    expect(screen.getByText('DNI 30123456')).toBeInTheDocument();
    expect(screen.getByText('DNI 30999888')).toBeInTheDocument();

    await userEvent.click(screen.getByText('Julieta Pérez'));
    // El panel de lista sigue en el DOM (sólo se oculta por CSS en pantallas chicas): se busca dentro de la
    // ficha para no ambiguar con la fila de la lista, que repite el mismo nombre y documento.
    const panelFicha = within(await screen.findByRole('region', { name: 'Ficha de Julieta Pérez' }));
    expect(panelFicha.getByText(/DNI 30123456/)).toBeInTheDocument();
    expect(await panelFicha.findByText('Ford Fiesta 2020')).toBeInTheDocument();
    expect(panelFicha.getByText('ABC123')).toBeInTheDocument();
  });

  it('el buscador filtra por documento o texto, y "Nuevo" sólo aparece si no hay resultados (V-4)', async () => {
    const fetchFalso = simularApi({
      [LISTA]: pagina([JULIETA, CAROLINA]),
      'GET /api/v1/clientes?page=1&pageSize=20&q=30999888': pagina([CAROLINA]),
      'GET /api/v1/clientes?page=1&pageSize=20&q=inexistente': pagina([]),
    });
    renderizarEn('/taller/clientes', { sesion: 'ADMIN' });
    await screen.findByText('Julieta Pérez');
    expect(screen.queryByRole('button', { name: 'Nuevo cliente' })).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Buscar por nombre o documento'), '30999888');
    await screen.findByText('Clientes · 1');
    expect(screen.queryByText('Julieta Pérez')).not.toBeInTheDocument();
    expect(fetchFalso).toHaveBeenCalledWith(
      '/api/v1/clientes?page=1&pageSize=20&q=30999888',
      expect.anything(),
    );

    await userEvent.clear(screen.getByLabelText('Buscar por nombre o documento'));
    await userEvent.type(screen.getByLabelText('Buscar por nombre o documento'), 'inexistente');
    expect(await screen.findByText(/Ningún cliente coincide con «inexistente»/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nuevo cliente' })).toBeInTheDocument();
  });

  it('el alta valida, crea el cliente y navega a su ficha', async () => {
    const creado = cliente({ id: 3, nombre: 'Marcos', apellido: 'Ledesma', nroDocumento: '33482910' });
    const fetchFalso = simularApi({
      [LISTA]: pagina([JULIETA]),
      'POST /api/v1/clientes': { status: 201, body: creado },
      'GET /api/v1/clientes/3': ficha(creado),
      'GET /api/v1/clientes/3/vehiculos': vehiculosDe([]),
    });
    renderizarEn('/taller/clientes', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo cliente' }));

    await userEvent.click(dialogo.getByRole('button', { name: 'Crear cliente' }));
    expect(await dialogo.findByText('Ingresá el nombre o la razón social.')).toBeInTheDocument();

    // El formato del documento (ctx.addIssue del transform) sólo se evalúa si el resto del objeto ya es
    // válido: con el nombre todavía vacío, Zod ni llega a esa validación. Se completa el resto primero.
    await userEvent.type(dialogo.getByLabelText('Nombre o razón social'), 'Marcos');
    await userEvent.type(dialogo.getByLabelText('Apellido'), 'Ledesma');
    await userEvent.type(dialogo.getByLabelText('Teléfono'), '1155550142');
    await userEvent.type(dialogo.getByLabelText('Documento'), '123');
    await userEvent.click(dialogo.getByRole('button', { name: 'Crear cliente' }));
    expect(await dialogo.findByText('Ingresá 7 u 8 números, sin puntos.')).toBeInTheDocument();

    await userEvent.clear(dialogo.getByLabelText('Documento'));
    await userEvent.type(dialogo.getByLabelText('Documento'), '33482910');
    await userEvent.click(dialogo.getByRole('button', { name: 'Crear cliente' }));

    expect(await screen.findByRole('heading', { name: 'Marcos Ledesma' })).toBeInTheDocument();
    expect(bodyEnviado(fetchFalso, 'POST /api/v1/clientes')).toMatchObject({
      tipoDocumento: 'DNI',
      nroDocumento: '33482910',
      nombre: 'Marcos',
      apellido: 'Ledesma',
      telefono: '1155550142',
    });
  });

  it('un documento duplicado se marca en el campo', async () => {
    simularApi({
      [LISTA]: pagina([JULIETA]),
      'POST /api/v1/clientes': {
        status: 409,
        body: { status: 409, code: 'DOCUMENTO_EN_USO', message: 'Ya existe un cliente con ese documento.' },
      },
    });
    renderizarEn('/taller/clientes', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo' }));
    const dialogo = within(await screen.findByRole('dialog'));
    await userEvent.type(dialogo.getByLabelText('Documento'), '30123456');
    await userEvent.type(dialogo.getByLabelText('Nombre o razón social'), 'Otra Persona');
    await userEvent.type(dialogo.getByLabelText('Teléfono'), '1100000000');
    await userEvent.click(dialogo.getByRole('button', { name: 'Crear cliente' }));
    expect(await dialogo.findByText('Ya existe un cliente con ese documento.')).toBeInTheDocument();
    expect(dialogo.getByLabelText('Documento')).toHaveAttribute('aria-invalid', 'true');
  });

  it('la edición precarga los datos y guarda los cambios', async () => {
    const fetchFalso = simularApi({
      [LISTA]: pagina([JULIETA]),
      'GET /api/v1/clientes/1': ficha(JULIETA),
      'GET /api/v1/clientes/1/vehiculos': vehiculosDe([]),
      'PATCH /api/v1/clientes/1': ficha(cliente({ telefono: '1199998888' })),
    });
    renderizarEn('/taller/clientes/1', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Editar datos' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Editar datos' }));
    expect(dialogo.getByLabelText('Documento')).toHaveValue('30123456');

    await userEvent.clear(dialogo.getByLabelText('Teléfono'));
    await userEvent.type(dialogo.getByLabelText('Teléfono'), '1199998888');
    await userEvent.click(dialogo.getByRole('button', { name: 'Guardar cambios' }));

    expect(bodyEnviado(fetchFalso, 'PATCH /api/v1/clientes/1')).toMatchObject({ telefono: '1199998888' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('habilitar acceso web muestra la contraseña temporal una sola vez', async () => {
    simularApi({
      [LISTA]: pagina([JULIETA]),
      'GET /api/v1/clientes/1': ficha(JULIETA),
      'GET /api/v1/clientes/1/vehiculos': vehiculosDe([]),
      'POST /api/v1/clientes/1/acceso-web': {
        status: 200,
        body: { cliente: cliente({ usuarioId: 55 }), passwordTemporal: TEMPORAL },
      },
    });
    renderizarEn('/taller/clientes/1', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Habilitar acceso web' }));
    const dialogo = within(await screen.findByRole('dialog', { name: /Habilitar acceso web/ }));
    // El email ya viene precargado con el que tiene el cliente en mostrador.
    expect(dialogo.getByLabelText('Email')).toHaveValue('julieta@taller.ar');
    await userEvent.click(dialogo.getByRole('button', { name: 'Habilitar acceso web' }));

    const temporal = await screen.findByRole('dialog', { name: 'Contraseña temporal de Julieta Pérez' });
    expect(within(temporal).getByLabelText('Contraseña temporal')).toHaveTextContent(TEMPORAL);
    expect(within(temporal).getByText(/Mi cuenta/)).toBeInTheDocument();
    await userEvent.click(within(temporal).getByRole('button', { name: 'Listo' }));
    expect(screen.queryByText(TEMPORAL)).not.toBeInTheDocument();
  });

  it('un MECANICO no ve "Nuevo", "Editar datos" ni "Habilitar acceso web"', async () => {
    simularApi({
      [LISTA]: pagina([JULIETA]),
      'GET /api/v1/clientes/1': ficha(JULIETA),
      'GET /api/v1/clientes/1/vehiculos': vehiculosDe([]),
    });
    renderizarEn('/taller/clientes/1', { sesion: 'MECANICO' });
    await screen.findByRole('heading', { name: 'Julieta Pérez' });
    expect(screen.queryByRole('button', { name: 'Nuevo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar datos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Habilitar acceso web' })).not.toBeInTheDocument();
  });
});

describe('estados de /taller/clientes', () => {
  it('cargando: el esqueleto de la pantalla', () => {
    simularApi({ [LISTA]: () => new Promise(() => undefined) as never });
    renderizarEn('/taller/clientes', { sesion: 'ADMIN' });
    expect(screen.getByRole('status', { name: 'Cargando los clientes' })).toBeInTheDocument();
  });

  it('vacío: todavía no hay clientes cargados', async () => {
    simularApi({ [LISTA]: pagina([]) });
    renderizarEn('/taller/clientes', { sesion: 'ADMIN' });
    expect(
      await screen.findByRole('heading', { name: 'Todavía no hay clientes cargados' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nuevo cliente' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ver datos de ejemplo' })).not.toBeInTheDocument();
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
          : pagina([JULIETA]);
      },
    });
    renderizarEn('/taller/clientes', { sesion: 'ADMIN' });
    const alerta = await screen.findByRole('alert');
    expect(within(alerta).getByText('No pudimos cargar los clientes')).toBeInTheDocument();
    expect(within(alerta).getByText('ERROR_INTERNO · X-Request-Id: 8f2c1a94')).toBeInTheDocument();
    await userEvent.click(within(alerta).getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Julieta Pérez')).toBeInTheDocument();
  });
});
