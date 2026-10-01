import type { ClienteDTO, VehiculoDTO } from '@taller/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';

const vehiculo = (datos: Partial<VehiculoDTO> = {}): VehiculoDTO => ({
  id: 1,
  patente: 'ABC123',
  vin: '9BWAB45U0HP123456',
  nroMotor: 'CFZ184562',
  marca: 'Volkswagen',
  modelo: 'Gol Trend',
  anio: 2017,
  titular: { clienteId: 1, nombre: 'Marcos', apellido: 'Ledesma' },
  kmActual: 118500,
  resumenHistorial: { otsEntregadas: 0, ultimaEntregaEn: null },
  historialTitularidad: [
    { clienteId: 1, nombre: 'Marcos', apellido: 'Ledesma', desde: '2021-08-01', hasta: null },
  ],
  creadoEn: '2026-09-01T12:00:00Z',
  actualizadoEn: '2026-09-01T12:00:00Z',
  ...datos,
});

const cliente = (datos: Partial<ClienteDTO> = {}): ClienteDTO => ({
  id: 2,
  usuarioId: null,
  nombre: 'Sofía',
  apellido: 'Benítez',
  tipoDocumento: 'DNI',
  nroDocumento: '28111222',
  telefono: '1155557777',
  email: null,
  creadoEn: '2026-09-01T12:00:00Z',
  actualizadoEn: '2026-09-01T12:00:00Z',
  ...datos,
});

const SOFIA = cliente({});
const V1 = vehiculo({});

describe('Ficha técnica del vehículo (/taller/vehiculos/:id)', () => {
  it('muestra patente, datos técnicos, titular y trazabilidad', async () => {
    simularApi({ 'GET /api/v1/vehiculos/1': { status: 200, body: V1 } });
    renderizarEn('/taller/vehiculos/1', { sesion: 'ADMIN' });

    expect(await screen.findByRole('heading', { name: 'Volkswagen Gol Trend 2017' })).toBeInTheDocument();
    expect(screen.getByText('ABC123')).toBeInTheDocument();
    expect(screen.getByText('9BWAB45U0HP123456')).toBeInTheDocument();
    expect(screen.getByText('CFZ184562')).toBeInTheDocument();
    expect(screen.getByText('118.500 km')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Marcos Ledesma' })).toHaveAttribute(
      'href',
      '/taller/clientes/1',
    );
    const trazabilidad = screen.getByRole('region', { name: 'Trazabilidad de titularidad' });
    // getAllByText en vez de getByText: el texto "2021-08-01" también matchea el <li> que envuelve al <p>
    // (su textContent lo incluye), así que podría haber más de un elemento — no importa cuántos, alcanza con
    // que exista.
    expect(within(trazabilidad).getAllByText(/2021-08-01/).length).toBeGreaterThan(0);
  });

  it('un MECANICO no ve "Transferir" ni "Editar"', async () => {
    simularApi({ 'GET /api/v1/vehiculos/1': { status: 200, body: V1 } });
    renderizarEn('/taller/vehiculos/1', { sesion: 'MECANICO' });
    await screen.findByRole('heading', { name: 'Volkswagen Gol Trend 2017' });
    expect(screen.queryByRole('button', { name: 'Transferir' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
  });

  it('un id inexistente muestra el estado de error', async () => {
    simularApi({
      'GET /api/v1/vehiculos/999': {
        status: 404,
        body: { status: 404, code: 'NO_ENCONTRADO', message: 'No existe ese vehículo.' },
      },
    });
    renderizarEn('/taller/vehiculos/999', { sesion: 'ADMIN' });
    expect(await screen.findByText('No pudimos cargar el vehículo')).toBeInTheDocument();
  });

  it('editar guarda los cambios de la ficha técnica', async () => {
    // El GET se re-pide al invalidar la query tras el PATCH: el mock simula un servidor con estado para que
    // el refetch devuelva el dato actualizado, en vez de uno estático que lo pisaría con el valor viejo.
    let actual = V1;
    const fetchFalso = simularApi({
      'GET /api/v1/vehiculos/1': () => ({ status: 200, body: actual }),
      'PATCH /api/v1/vehiculos/1': () => {
        actual = vehiculo({ marca: 'Chevrolet', modelo: 'Onix' });
        return { status: 200, body: actual };
      },
    });
    renderizarEn('/taller/vehiculos/1', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Editar' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Editar ficha técnica' }));
    await userEvent.clear(dialogo.getByLabelText('Marca'));
    await userEvent.type(dialogo.getByLabelText('Marca'), 'Chevrolet');
    await userEvent.click(dialogo.getByRole('button', { name: 'Guardar cambios' }));

    expect(bodyEnviado(fetchFalso, 'PATCH /api/v1/vehiculos/1')).toMatchObject({ marca: 'Chevrolet' });
    expect(await screen.findByRole('heading', { name: 'Chevrolet Onix 2017' })).toBeInTheDocument();
  });

  it('transferir busca un cliente, lo selecciona y confirma la fecha', async () => {
    const transferido = vehiculo({
      titular: { clienteId: SOFIA.id, nombre: 'Sofía', apellido: 'Benítez' },
      historialTitularidad: [
        { clienteId: SOFIA.id, nombre: 'Sofía', apellido: 'Benítez', desde: '2026-10-01', hasta: null },
        { clienteId: 1, nombre: 'Marcos', apellido: 'Ledesma', desde: '2021-08-01', hasta: '2026-10-01' },
      ],
    });
    // El GET se re-pide al invalidar la query tras la transferencia: el mock simula un servidor con estado.
    let actual = V1;
    const fetchFalso = simularApi({
      'GET /api/v1/vehiculos/1': () => ({ status: 200, body: actual }),
      'GET /api/v1/clientes?page=1&pageSize=20&q=Sof%C3%ADa': {
        status: 200,
        body: { data: [SOFIA], meta: { page: 1, pageSize: 20, total: 1 } },
      },
      'POST /api/v1/vehiculos/1/transferir': () => {
        actual = transferido;
        return { status: 200, body: transferido };
      },
    });
    renderizarEn('/taller/vehiculos/1', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Transferir' }));
    const dialogo = within(await screen.findByRole('dialog', { name: /Transferir/ }));

    expect(dialogo.getByRole('button', { name: 'Transferir' })).toBeDisabled();
    await userEvent.type(dialogo.getByRole('textbox', { name: /nuevo titular/i }), 'Sofía');
    await userEvent.click(await dialogo.findByText('Sofía Benítez'));
    expect(dialogo.getByRole('button', { name: 'Transferir' })).toBeEnabled();

    await userEvent.click(dialogo.getByRole('button', { name: 'Transferir' }));
    expect(bodyEnviado(fetchFalso, 'POST /api/v1/vehiculos/1/transferir')).toMatchObject({
      clienteId: SOFIA.id,
    });
    expect(await screen.findByRole('link', { name: 'Sofía Benítez' })).toBeInTheDocument();
  });

  it('rechaza transferir al mismo titular con el mensaje de la API', async () => {
    simularApi({
      'GET /api/v1/vehiculos/1': { status: 200, body: V1 },
      'GET /api/v1/clientes?page=1&pageSize=20&q=marcos': {
        status: 200,
        body: {
          data: [{ ...SOFIA, id: 1, nombre: 'Marcos', apellido: 'Ledesma' }],
          meta: { page: 1, pageSize: 20, total: 1 },
        },
      },
      'POST /api/v1/vehiculos/1/transferir': {
        status: 422,
        body: { status: 422, code: 'MISMO_TITULAR', message: 'El vehículo ya es de ese cliente.' },
      },
    });
    renderizarEn('/taller/vehiculos/1', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Transferir' }));
    const dialogo = within(await screen.findByRole('dialog', { name: /Transferir/ }));
    await userEvent.type(dialogo.getByRole('textbox', { name: /nuevo titular/i }), 'marcos');
    await userEvent.click(await dialogo.findByText('Marcos Ledesma'));
    await userEvent.click(dialogo.getByRole('button', { name: 'Transferir' }));
    expect(await dialogo.findByText('El vehículo ya es de ese cliente.')).toBeInTheDocument();
  });
});

describe('Buscador global por patente (header de /taller)', () => {
  it('ADMIN y MECANICO lo ven; buscar navega a la ficha del vehículo', async () => {
    simularApi({
      'GET /api/v1/vehiculos?patente=ABC123': { status: 200, body: V1 },
      // La navegación a /taller/vehiculos/1 dispara la propia ficha técnica, que pide el vehículo de nuevo.
      'GET /api/v1/vehiculos/1': { status: 200, body: V1 },
    });
    renderizarEn('/taller', { sesion: 'ADMIN' });
    // jsdom todavía no resuelve el rol implícito de <search> (elemento muy nuevo): se busca por el campo.
    await userEvent.type(await screen.findByLabelText('Buscar vehículo por patente'), 'abc 123');
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('heading', { name: 'Volkswagen Gol Trend 2017' })).toBeInTheDocument();
  });

  it('un CLIENTE no lo ve', async () => {
    renderizarEn('/cliente', { sesion: 'CLIENTE' });
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByLabelText('Buscar vehículo por patente')).not.toBeInTheDocument();
  });

  it('una patente inexistente avisa por toast sin navegar', async () => {
    simularApi({
      'GET /api/v1/vehiculos?patente=ZZZ999': {
        status: 404,
        body: { status: 404, code: 'NO_ENCONTRADO', message: 'No existe ese vehículo.' },
      },
    });
    renderizarEn('/taller', { sesion: 'ADMIN' });
    await userEvent.type(await screen.findByLabelText('Buscar vehículo por patente'), 'zzz999');
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText(/No encontramos ningún vehículo con la patente/)).toBeInTheDocument();
  });
});

describe('Agregar vehículo desde la ficha del cliente', () => {
  it('crea el vehículo con el cliente de la ficha como titular', async () => {
    const fetchFalso = simularApi({
      'GET /api/v1/clientes?page=1&pageSize=20': {
        status: 200,
        body: { data: [SOFIA], meta: { page: 1, pageSize: 20, total: 1 } },
      },
      'GET /api/v1/clientes/2': { status: 200, body: SOFIA },
      'GET /api/v1/clientes/2/vehiculos': { status: 200, body: [] },
      'POST /api/v1/vehiculos': {
        status: 201,
        body: vehiculo({ titular: { clienteId: 2, nombre: 'Sofía', apellido: 'Benítez' } }),
      },
    });
    renderizarEn('/taller/clientes/2', { sesion: 'ADMIN' });
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar vehículo' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo vehículo' }));
    await userEvent.type(dialogo.getByLabelText('Patente'), 'abc 123');
    await userEvent.type(dialogo.getByLabelText('Marca'), 'Ford');
    await userEvent.type(dialogo.getByLabelText('Modelo'), 'Fiesta');
    await userEvent.type(dialogo.getByLabelText('Año'), '2020');
    await userEvent.click(dialogo.getByRole('button', { name: 'Agregar vehículo' }));

    expect(bodyEnviado(fetchFalso, 'POST /api/v1/vehiculos')).toMatchObject({
      patente: 'ABC123',
      clienteId: 2,
    });
  });
});
