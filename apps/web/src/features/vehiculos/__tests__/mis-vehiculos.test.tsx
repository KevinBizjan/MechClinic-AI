import type { ClienteDTO, VehiculoDTO } from '@taller/shared';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';

// El CLIENTE de test/renderizar.tsx (Marcos Ledesma) tiene clienteId 7.
const CLIENTE_ID = 7;
const VEHICULOS = `GET /api/v1/clientes/${CLIENTE_ID}/vehiculos`;

const vehiculo = (datos: Partial<VehiculoDTO> = {}): VehiculoDTO => ({
  id: 1,
  patente: 'ABC123',
  vin: null,
  nroMotor: null,
  marca: 'Ford',
  modelo: 'Fiesta',
  anio: 2020,
  titular: { clienteId: CLIENTE_ID, nombre: 'Marcos', apellido: 'Ledesma' },
  kmActual: null,
  resumenHistorial: { otsEntregadas: 0, ultimaEntregaEn: null },
  historialTitularidad: [
    { clienteId: CLIENTE_ID, nombre: 'Marcos', apellido: 'Ledesma', desde: '2026-01-01', hasta: null },
  ],
  creadoEn: '2026-09-01T12:00:00Z',
  actualizadoEn: '2026-09-01T12:00:00Z',
  ...datos,
});

const cliente = (datos: Partial<ClienteDTO> = {}): ClienteDTO => ({
  id: CLIENTE_ID,
  usuarioId: 3,
  nombre: 'Marcos',
  apellido: 'Ledesma',
  tipoDocumento: 'DNI',
  nroDocumento: '33482910',
  telefono: '1155551234',
  email: 'marcos@correo.ar',
  creadoEn: '2026-09-01T12:00:00Z',
  actualizadoEn: '2026-09-01T12:00:00Z',
  ...datos,
});

describe('Mis vehículos (/cliente/vehiculos)', () => {
  it('vacío: invita a agregar el primer vehículo', async () => {
    simularApi({ [VEHICULOS]: { status: 200, body: [] } });
    renderizarEn('/cliente/vehiculos', { sesion: 'CLIENTE' });
    expect(await screen.findByRole('heading', { name: 'Todavía no tenés vehículos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar vehículo' })).toBeInTheDocument();
  });

  it('lista los vehículos, cada uno con link a su ficha, y mantiene el acceso a Mi cuenta', async () => {
    simularApi({ [VEHICULOS]: { status: 200, body: [vehiculo()] } });
    renderizarEn('/cliente/vehiculos', { sesion: 'CLIENTE' });

    const tarjeta = await screen.findByRole('link', { name: /Ford Fiesta 2020/ });
    expect(tarjeta).toHaveAttribute('href', '/cliente/vehiculos/1');
    expect(within(tarjeta).getByText('ABC123')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Agregar otro vehículo' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mi cuenta' })).toHaveAttribute('href', '/cliente/cuenta');
  });

  it('el alta propia no manda clienteId: lo resuelve el servicio con la sesión', async () => {
    const fetchFalso = simularApi({
      [VEHICULOS]: { status: 200, body: [] },
      'POST /api/v1/vehiculos': { status: 201, body: vehiculo({ patente: 'DEF456' }) },
    });
    renderizarEn('/cliente/vehiculos', { sesion: 'CLIENTE' });
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar vehículo' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo vehículo' }));
    await userEvent.type(dialogo.getByLabelText('Patente'), 'def 456');
    await userEvent.type(dialogo.getByLabelText('Marca'), 'Renault');
    await userEvent.type(dialogo.getByLabelText('Modelo'), 'Sandero');
    await userEvent.type(dialogo.getByLabelText('Año'), '2019');
    await userEvent.click(dialogo.getByRole('button', { name: 'Agregar vehículo' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    const body = bodyEnviado(fetchFalso, 'POST /api/v1/vehiculos') as Record<string, unknown>;
    expect(body.patente).toBe('DEF456');
    expect(body).not.toHaveProperty('clienteId');
  });

  it('V-6: una patente de otro titular se rechaza en el campo, sin revelar de quién es', async () => {
    simularApi({
      [VEHICULOS]: { status: 200, body: [] },
      'POST /api/v1/vehiculos': {
        status: 409,
        body: {
          status: 409,
          code: 'PATENTE_RECHAZADA',
          message: 'Esa patente ya está registrada. Contactate con el taller para resolverlo.',
        },
      },
    });
    renderizarEn('/cliente/vehiculos', { sesion: 'CLIENTE' });
    await userEvent.click(await screen.findByRole('button', { name: 'Agregar vehículo' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo vehículo' }));
    await userEvent.type(dialogo.getByLabelText('Patente'), 'abc123');
    await userEvent.type(dialogo.getByLabelText('Marca'), 'Ford');
    await userEvent.type(dialogo.getByLabelText('Modelo'), 'Fiesta');
    await userEvent.type(dialogo.getByLabelText('Año'), '2020');
    await userEvent.click(dialogo.getByRole('button', { name: 'Agregar vehículo' }));

    expect(
      await dialogo.findByText('Esa patente ya está registrada. Contactate con el taller para resolverlo.'),
    ).toBeInTheDocument();
    expect(dialogo.getByLabelText('Patente')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('Ficha del propio vehículo (/cliente/vehiculos/:id)', () => {
  it('muestra los datos pero nunca "Transferir", "Editar" ni el nombre del titular', async () => {
    simularApi({ 'GET /api/v1/vehiculos/1': { status: 200, body: vehiculo() } });
    renderizarEn('/cliente/vehiculos/1', { sesion: 'CLIENTE' });

    expect(await screen.findByRole('heading', { name: 'Ford Fiesta 2020' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Transferir' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Marcos Ledesma' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Trazabilidad de titularidad' })).not.toBeInTheDocument();
  });

  it('un vehículo ajeno es 404', async () => {
    simularApi({
      'GET /api/v1/vehiculos/2': {
        status: 404,
        body: { status: 404, code: 'NO_ENCONTRADO', message: 'No existe ese vehículo.' },
      },
    });
    renderizarEn('/cliente/vehiculos/2', { sesion: 'CLIENTE' });
    expect(await screen.findByText('No pudimos cargar el vehículo')).toBeInTheDocument();
  });
});

describe('Mi cuenta (cliente): DNI en la tarjeta de datos', () => {
  it('suma el documento a nombre y email', async () => {
    simularApi({ 'GET /api/v1/clientes/7': { status: 200, body: cliente() } });
    renderizarEn('/cliente/cuenta', { sesion: 'CLIENTE' });
    expect(await screen.findByText('DNI 33482910')).toBeInTheDocument();
  });
});
