import type { OrdenTrabajoDTO, PresupuestoDetalleDTO, TurnoDTO } from '@taller/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { instanteDelTaller } from '@/lib/fechas';
import { simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';
import { simularAncho } from '@/test/setup';

const AHORA = new Date(instanteDelTaller('2030-01-07', '07:00'));
const ISO = AHORA.toISOString();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AHORA);
});
afterEach(() => vi.useRealTimers());

const pagina = <T,>(data: T[]) => ({
  status: 200,
  body: { data, meta: { page: 1, pageSize: 100, total: data.length } },
});

const turno = (cambios: Partial<TurnoDTO> = {}): TurnoDTO => ({
  id: 1,
  estado: 'PRE_RESERVADO',
  origen: 'AGENTE_IA',
  inicio: instanteDelTaller('2030-01-07', '15:30'),
  fin: instanteDelTaller('2030-01-07', '17:30'),
  motivo: 'Check engine y tirones',
  expiraEn: instanteDelTaller('2030-01-07', '07:42'),
  puesto: { id: 1, codigo: 'E1', nombre: 'Elevador 1' },
  subsistema: { id: 4, codigo: 'ELECTRONICA', nombre: 'Electrónica' },
  vehiculo: { id: 11, patente: 'AE412PZ', marca: 'Fiat', modelo: 'Cronos' },
  cliente: { id: 7, nombre: 'Marcos', apellido: 'Ledesma' },
  triajeId: 9,
  severidad: 'MEDIA',
  confianza: 0.74,
  resumenTecnico: 'Testigo de check engine encendido y tirones al acelerar.',
  creadoEn: ISO,
  actualizadoEn: ISO,
  ...cambios,
});

const orden = (id: number, cambios: Partial<OrdenTrabajoDTO> = {}): OrdenTrabajoDTO => ({
  id,
  estado: 'EN_REPARACION',
  estadoVisible: 'EN_REPARACION',
  vehiculo: { id: 11, patente: 'AB123CD', marca: 'Volkswagen', modelo: 'Gol Trend' },
  cliente: { id: 7, nombre: 'Marcos', apellido: 'Ledesma' },
  presupuestoVigenteId: null,
  turnoId: null,
  mecanicoId: 2,
  kmIngreso: 118500,
  motivoIngreso: 'Ruido y pedal esponjoso al frenar',
  diagnostico: null,
  observaciones: null,
  ingresadoEn: ISO,
  finalizadoEn: null,
  entregadoEn: null,
  creadoPor: 1,
  creadoEn: ISO,
  actualizadoEn: ISO,
  ...cambios,
});

const URL_PRE_RESERVAS = 'GET /api/v1/turnos?estado=PRE_RESERVADO&pageSize=50&orden=asc';
const URL_TABLERO =
  'GET /api/v1/ordenes-trabajo?estado=PENDIENTE,EN_REPARACION,ESPERA_REPUESTOS,FINALIZADO&pageSize=100';

const detallePresupuesto = (): PresupuestoDetalleDTO => ({
  id: 5,
  otId: 2,
  mecanicoId: 2,
  estado: 'EMITIDO',
  observaciones: null,
  emitidoEn: ISO,
  validoHasta: '2030-01-20',
  respondidoEn: null,
  respondidoPor: null,
  creadoEn: ISO,
  actualizadoEn: ISO,
  renglones: [],
  totales: {
    totalGeneral: '405000.00',
    totalRojo: '170900.00',
    totalAmarillo: '100100.00',
    totalVerde: '134000.00',
    totalRepuestos: '200000.00',
    totalManoObra: '205000.00',
    totalAprobado: '0.00',
  },
});

describe('Panel del taller', () => {
  it('resume pre-reservas, órdenes y presupuestos, y confirma el triaje del asistente', async () => {
    const fetchFalso = simularApi({
      [URL_PRE_RESERVAS]: pagina([turno()]),
      [URL_TABLERO]: pagina([
        orden(1),
        orden(2, {
          estadoVisible: 'PRESUPUESTADO',
          estado: 'PENDIENTE',
          presupuestoVigenteId: 5,
          vehiculo: { id: 12, patente: 'AA331BC', marca: 'Ford', modelo: 'Ranger' },
        }),
        orden(3, { estadoVisible: 'ESPERA_REPUESTOS', estado: 'ESPERA_REPUESTOS' }),
      ]),
      'GET /api/v1/presupuestos/5': { status: 200, body: detallePresupuesto() },
      'POST /api/v1/turnos/1/confirmar': { status: 200, body: turno({ estado: 'CONFIRMADO' }) },
    });
    renderizarEn('/taller', { sesion: 'ADMIN' });

    expect(await screen.findByText('Triaje del asistente · Nuevo')).toBeVisible();
    expect(screen.getByText('Testigo de check engine encendido y tirones al acelerar.')).toBeVisible();
    expect(screen.getByText('Confianza 74 %')).toBeVisible();
    expect(screen.getByText('La próxima vence en 42 min')).toBeVisible();
    expect(screen.getByText('1 en espera de repuestos')).toBeVisible();
    const lista = within(screen.getByRole('region', { name: 'En el taller ahora' }));
    expect(lista.getAllByRole('link', { name: /Abrir el tablero/ })).toHaveLength(3);
    expect(await screen.findByText('$ 405.000')).toBeVisible();
    expect(screen.getByText('$ 170.900')).toBeVisible();

    await userEvent.click(screen.getByRole('button', { name: /Confirmar turno de hoy 15:30/ }));
    await waitFor(() =>
      expect(fetchFalso).toHaveBeenCalledWith('/api/v1/turnos/1/confirmar', expect.anything()),
    );
  });

  it('el mecánico ve el triaje pero lo confirma el administrador', async () => {
    simularApi({ [URL_PRE_RESERVAS]: pagina([turno()]), [URL_TABLERO]: pagina([orden(1)]) });
    renderizarEn('/taller', { sesion: 'MECANICO' });

    expect(await screen.findByText('Triaje del asistente · Nuevo')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Confirmar turno/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver en la agenda' })).toBeVisible();
  });

  it('sin actividad muestra el vacío con una acción', async () => {
    simularApi({ [URL_PRE_RESERVAS]: pagina([]), [URL_TABLERO]: pagina([]) });
    renderizarEn('/admin', { sesion: 'ADMIN' });

    expect(await screen.findByText('Todavía no hay actividad hoy')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ir al tablero de órdenes' })).toBeVisible();
  });

  it('si falla muestra el código y permite reintentar', async () => {
    let intentos = 0;
    simularApi({
      [URL_PRE_RESERVAS]: pagina([]),
      [URL_TABLERO]: () => {
        intentos++;
        return intentos === 1
          ? { status: 500, body: { status: 500, code: 'ERROR_INTERNO', message: 'Falló', details: null } }
          : pagina([orden(1)]);
      },
    });
    renderizarEn('/taller', { sesion: 'ADMIN' });

    expect(await screen.findByText(/ERROR_INTERNO/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText('En el taller ahora')).toBeVisible();
  });
});

describe('Mi panel (cliente, escritorio)', () => {
  const URL_ORDENES = 'GET /api/v1/ordenes-trabajo?pageSize=50';
  const URL_TURNOS = 'GET /api/v1/turnos?estado=PRE_RESERVADO,CONFIRMADO,INGRESADO&orden=asc&pageSize=50';

  it('muestra la orden en curso, sus pasos y los próximos servicios', async () => {
    simularApi({
      [URL_ORDENES]: pagina([orden(142, { estadoVisible: 'PRESUPUESTADO', presupuestoVigenteId: 5 })]),
      [URL_TURNOS]: pagina([]),
      'GET /api/v1/vehiculos/11/proximos-servicios': {
        status: 200,
        body: {
          kmActual: 118500,
          servicios: [
            {
              intervaloId: 1,
              nombre: 'Correa de distribución',
              subsistema: { id: 3, codigo: 'MOTOR', nombre: 'Motor' },
              exacto: true,
              nuncaRegistrado: false,
              ultimoKm: 80000,
              ultimaFecha: '2028-01-10',
              proximoKm: 122400,
              proximaFecha: null,
              faltanKm: 3900,
              faltanDias: null,
              vencido: false,
              progreso: 0.9,
            },
          ],
        },
      },
    });
    renderizarEn('/cliente', { sesion: 'CLIENTE' });

    expect(await screen.findByText('Volkswagen Gol Trend')).toBeVisible();
    expect(screen.getByText(/OT-000142/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Revisar presupuesto' })).toHaveAttribute(
      'href',
      '/cliente/presupuestos/5',
    );
    expect(screen.getByText('Presupuestado').closest('[aria-current="step"]')).not.toBeNull();
    expect(await screen.findByText('Correa de distribución')).toBeVisible();
    expect(screen.getByText('Faltan 3.900 km')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Abrir el asistente' })).toHaveAttribute(
      'href',
      '/cliente/asistente',
    );
  });

  it('sin orden en curso muestra el próximo turno', async () => {
    simularApi({
      [URL_ORDENES]: pagina([]),
      [URL_TURNOS]: pagina([turno({ estado: 'CONFIRMADO', origen: 'WEB_CLIENTE', expiraEn: null })]),
      'GET /api/v1/vehiculos/11/proximos-servicios': { status: 200, body: { kmActual: null, servicios: [] } },
    });
    renderizarEn('/cliente', { sesion: 'CLIENTE' });

    expect(await screen.findByText('Fiat Cronos')).toBeVisible();
    expect(screen.getByText(/Turno confirmado/)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Ver mis turnos' })).toBeVisible();
  });

  it('sin novedades ofrece hablar con el asistente', async () => {
    simularApi({ [URL_ORDENES]: pagina([]), [URL_TURNOS]: pagina([]) });
    renderizarEn('/cliente', { sesion: 'CLIENTE' });

    expect(await screen.findByText('Todavía no hay novedades')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Hablar con el asistente' })).toBeVisible();
  });

  it('en el celular el inicio sigue siendo Mis vehículos', async () => {
    simularAncho('movil');
    simularApi({ 'GET /api/v1/clientes/7/vehiculos': { status: 200, body: [] } });
    const { router } = renderizarEn('/cliente', { sesion: 'CLIENTE' });

    await waitFor(() => expect(router.state.location.pathname).toBe('/cliente/vehiculos'));
  });
});
