import type { ConfiguracionPublicaDTO, TurnoDTO, VehiculoDTO } from '@taller/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { instanteDelTaller } from '@/lib/fechas';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';
import { simularAncho } from '@/test/setup';

const HOY = '2030-01-07'; // lunes
const en = (hora: string, dia = HOY) => instanteDelTaller(dia, hora);

// Las 07:00 del lunes en el taller.
const AHORA = new Date(en('07:00'));
const ISO = AHORA.toISOString();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AHORA);
});
afterEach(() => vi.useRealTimers());

const CONFIGURACION: ConfiguracionPublicaDTO = {
  nombreTaller: 'Taller MechClinic',
  telefonoContacto: '+54 11 5555-0100',
  zonaHoraria: 'America/Argentina/Buenos_Aires',
  granularidadTurnoMin: 30,
  anticipacionMinimaMin: 120,
  horizonteAgendaDias: 30,
  horasExpiracionPrereserva: 24,
};

const turno = (id: number, cambios: Partial<TurnoDTO> = {}): TurnoDTO => ({
  id,
  estado: 'CONFIRMADO',
  origen: 'WEB_CLIENTE',
  inicio: en('14:00', '2030-01-09'),
  fin: en('16:00', '2030-01-09'),
  motivo: null,
  expiraEn: null,
  puesto: { id: 1, codigo: 'E1', nombre: 'Elevador 1' },
  subsistema: { id: 4, codigo: 'FRENOS', nombre: 'Frenos' },
  vehiculo: { id: 11, patente: 'AB123CD', marca: 'Volkswagen', modelo: 'Gol Trend' },
  cliente: { id: 7, nombre: 'Marcos', apellido: 'Ledesma' },
  triajeId: null,
  severidad: null,
  confianza: null,
  resumenTecnico: null,
  creadoEn: ISO,
  actualizadoEn: ISO,
  ...cambios,
});

const PRE_RESERVADO = turno(1, {
  estado: 'PRE_RESERVADO',
  origen: 'AGENTE_IA',
  inicio: en('14:00', '2030-01-11'),
  fin: en('16:00', '2030-01-11'),
  motivo: 'Ruido metálico al girar el volante',
  expiraEn: en('08:20'),
});
const CONFIRMADO = turno(2, {
  inicio: en('15:00', '2030-01-17'),
  fin: en('17:00', '2030-01-17'),
  motivo: 'Alineación y balanceo',
  puesto: { id: 5, codigo: 'BOX2', nombre: 'Box 2' },
});
const COMPLETADO = turno(3, {
  estado: 'COMPLETADO',
  inicio: en('09:00', '2029-12-15'),
  fin: en('11:00', '2029-12-15'),
  motivo: 'Ingreso por frenos',
});
const CANCELADO = turno(4, {
  estado: 'CANCELADO',
  inicio: en('09:00', '2029-11-18'),
  fin: en('10:00', '2029-11-18'),
  motivo: null,
  subsistema: { id: 9, codigo: 'SUSPENSION', nombre: 'Suspensión' },
});

const vehiculo = (id: number, patente: string, modelo: string): VehiculoDTO => ({
  id,
  patente,
  vin: null,
  nroMotor: null,
  marca: 'Volkswagen',
  modelo,
  anio: 2017,
  titular: null,
  kmActual: null,
  resumenHistorial: { otsEntregadas: 0, ultimaEntregaEn: null },
  historialTitularidad: [],
  creadoEn: ISO,
  actualizadoEn: ISO,
});
const GOL = vehiculo(11, 'AB123CD', 'Gol Trend');

const SUBSISTEMAS = [
  { id: 4, codigo: 'FRENOS', nombre: 'Frenos', descripcion: 'Ruidos al frenar', duracionEstimadaMin: 120 },
  { id: 6, codigo: 'ELECTRONICA', nombre: 'Electrónica', descripcion: 'Testigos', duracionEstimadaMin: 90 },
];

const ok = (body: unknown) => ({ status: 200, body });
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, pageSize: 50, total: data.length } });
const error = (status: number, code: string, message: string) => ({
  status,
  body: { status, code, message, details: null },
});

const URL_PROXIMOS = 'GET /api/v1/turnos?estado=PRE_RESERVADO,CONFIRMADO,INGRESADO&orden=asc&pageSize=50';
const URL_ANTERIORES =
  'GET /api/v1/turnos?estado=COMPLETADO,CANCELADO,AUSENTE,EXPIRADO&orden=desc&pageSize=20';
const URL_HORARIOS = 'GET /api/v1/disponibilidad?desde=2030-01-07&hasta=2030-01-20&subsistemaId=4';

const franja = (dia: string, hora: string, duracionH = 2) => ({
  inicio: en(hora, dia),
  fin: en(`${String(Number(hora.slice(0, 2)) + duracionH).padStart(2, '0')}${hora.slice(2)}`, dia),
  puestosLibres: 1,
});
const HORARIOS = [
  franja('2030-01-07', '14:00'),
  franja('2030-01-07', '16:00'),
  franja('2030-01-08', '08:00'),
  franja('2030-01-08', '10:30'),
  franja('2030-01-09', '08:00'),
  franja('2030-01-09', '14:00'),
  franja('2030-01-10', '09:00'),
  franja('2030-01-10', '11:00'),
];

/** Los turnos del cliente de app/turnos.png y todo lo que necesita el pedido; cada test pisa lo que necesita. */
const turnos = (cambios: Parameters<typeof simularApi>[0] = {}) =>
  simularApi({
    [URL_PROXIMOS]: ok(pagina([PRE_RESERVADO, CONFIRMADO])),
    [URL_ANTERIORES]: ok(pagina([COMPLETADO, CANCELADO])),
    'GET /api/v1/configuracion': ok(CONFIGURACION),
    'GET /api/v1/clientes/7/vehiculos': ok([GOL]),
    'GET /api/v1/subsistemas': ok(SUBSISTEMAS),
    [URL_HORARIOS]: ok(HORARIOS),
    ...cambios,
  });

const abrir = (ruta = '/cliente/turnos') => renderizarEn(ruta, { sesion: 'CLIENTE' });
const pedido = async () => within(await screen.findByRole('region', { name: 'Pedir turno' }));
const continuar = () => userEvent.click(screen.getByRole('button', { name: 'Continuar' }));

/** Lleva el pedido hasta el paso 3, con el vehículo único y "Frenos". */
async function hastaElHorario(escrito = '') {
  const tarjeta = await pedido();
  await continuar();
  await userEvent.click(tarjeta.getByRole('combobox', { name: '¿Qué parte del vehículo?' }));
  await userEvent.click(await screen.findByRole('option', { name: 'Frenos' }));
  if (escrito) await userEvent.type(tarjeta.getByLabelText('Contanos qué pasa'), escrito);
  await continuar();
  return tarjeta;
}

describe('Turnos del cliente', () => {
  describe('Mis turnos (/cliente/turnos)', () => {
    it('lista los próximos con su estado y lo que falta, y los anteriores', async () => {
      turnos();
      abrir();

      expect(await screen.findByRole('heading', { name: 'Próximos' })).toBeVisible();
      const pre = within(screen.getByText('Vie 11/01 · 14:00').closest('article') as HTMLElement);
      expect(pre.getByText('Pre-reservado')).toBeVisible();
      expect(pre.getByText('Volkswagen Gol Trend AB123CD')).toBeVisible();
      expect(pre.getByText(/Ruido metálico al girar el volante/)).toBeVisible();
      expect(
        pre.getByText(/Puesto E1\. Creada por el asistente: el taller la confirma o se libera sola\./),
      ).toBeVisible();
      expect(pre.getByText('Vence en 1 h 20 min')).toBeVisible();

      const confirmado = within(screen.getByText('Jue 17/01 · 15:00').closest('article') as HTMLElement);
      expect(confirmado.getByText('Confirmado')).toBeVisible();
      expect(confirmado.getByText('Puesto BOX2. Confirmado por el taller.')).toBeVisible();

      const anteriores = within(screen.getByRole('list', { name: 'Turnos anteriores' }));
      expect(anteriores.getByText('15/12/2029')).toBeVisible();
      expect(anteriores.getByText('Ingreso por frenos')).toBeVisible();
      expect(anteriores.getByText('Completado')).toBeVisible();
      // Sin motivo escrito se muestra el subsistema.
      expect(anteriores.getByText('Suspensión')).toBeVisible();
      expect(anteriores.getByText('Cancelado')).toBeVisible();
    });

    it('una pre-reserva pedida por la web lo dice así', async () => {
      turnos({ [URL_PROXIMOS]: ok(pagina([{ ...PRE_RESERVADO, origen: 'WEB_CLIENTE' }])) });
      abrir();

      expect(
        await screen.findByText(/Pedida por vos: el taller la confirma o se libera sola\./),
      ).toBeVisible();
    });

    it('cancelar pide confirmación, no manda motivo y quita el turno de la lista', async () => {
      let proximos = [PRE_RESERVADO, CONFIRMADO];
      const fetchFalso = turnos({
        [URL_PROXIMOS]: () => ok(pagina(proximos)),
        'POST /api/v1/turnos/1/cancelar': () => {
          proximos = [CONFIRMADO];
          return ok({ ...PRE_RESERVADO, estado: 'CANCELADO' });
        },
      });
      abrir();
      await userEvent.click(
        await screen.findByRole('button', { name: 'Cancelar el turno del Vie 11/01 · 14:00' }),
      );

      const dialogo = within(await screen.findByRole('alertdialog', { name: '¿Cancelar este turno?' }));
      expect(dialogo.getByText(/Turno del Vie 11\/01 · 14:00/)).toBeVisible();
      await userEvent.click(dialogo.getByRole('button', { name: 'Cancelar turno' }));

      expect(await screen.findByText('Turno cancelado.')).toBeVisible();
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/turnos/1/cancelar')).toEqual({});
      await waitFor(() => expect(screen.queryByText('Vie 11/01 · 14:00')).not.toBeInTheDocument());
    });

    it('fuera del plazo no ofrece cancelar y dice a quién llamar', async () => {
      // Sale en una hora y el taller pide dos de anticipación.
      const pronto = { ...CONFIRMADO, inicio: en('08:00'), fin: en('10:00') };
      turnos({ [URL_PROXIMOS]: ok(pagina([pronto])) });
      abrir();

      expect(
        await screen.findByText(
          /Ya no se puede cancelar desde la web\. Llamá al taller: \+54 11 5555-0100\./,
        ),
      ).toBeVisible();
      expect(screen.queryByRole('button', { name: /^Cancelar el turno/ })).not.toBeInTheDocument();
    });

    it('un turno ya ingresado no se cancela', async () => {
      turnos({ [URL_PROXIMOS]: ok(pagina([{ ...CONFIRMADO, estado: 'INGRESADO' }])) });
      abrir();

      expect(await screen.findByText(/Tu vehículo ya ingresó al taller./)).toBeVisible();
      expect(screen.queryByRole('button', { name: /^Cancelar el turno/ })).not.toBeInTheDocument();
      expect(screen.queryByText(/Ya no se puede cancelar/)).not.toBeInTheDocument();
    });

    it('sin turnos dice que no hay ninguno, y el pedido sigue al lado', async () => {
      turnos({ [URL_PROXIMOS]: ok(pagina([])), [URL_ANTERIORES]: ok(pagina([])) });
      abrir();

      expect(await screen.findByRole('heading', { name: 'No tenés turnos' })).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Ver datos de ejemplo' })).not.toBeInTheDocument();
      expect(await pedido()).toBeDefined();
    });

    it('sin próximos pero con anteriores lo aclara', async () => {
      turnos({ [URL_PROXIMOS]: ok(pagina([])) });
      abrir();

      expect(await screen.findByText('No tenés turnos próximos.')).toBeVisible();
      expect(screen.getByRole('heading', { name: 'Anteriores' })).toBeVisible();
    });

    it('mientras carga muestra el esqueleto', () => {
      turnos();
      abrir();

      expect(screen.getByRole('status', { name: 'Cargando tus turnos' })).toHaveAttribute(
        'aria-busy',
        'true',
      );
    });

    it('si falla muestra el error con su código y reintenta', async () => {
      let intentos = 0;
      turnos({
        [URL_PROXIMOS]: () => {
          intentos++;
          return intentos === 1 ? error(500, 'ERROR_INTERNO', 'Falló') : ok(pagina([CONFIRMADO]));
        },
      });
      abrir();

      expect(await screen.findByRole('heading', { name: 'No pudimos cargar tus turnos' })).toBeVisible();
      expect(screen.getByText('ERROR_INTERNO · X-Request-Id: req-de-prueba')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      expect(await screen.findByText('Jue 17/01 · 15:00')).toBeVisible();
    });
  });

  describe('Pedir turno en escritorio (la columna de /cliente/turnos)', () => {
    it('arranca en el paso 1 con el único vehículo elegido', async () => {
      turnos();
      abrir();

      const tarjeta = await pedido();
      expect(await tarjeta.findByRole('radio', { name: /Volkswagen Gol Trend 2017/ })).toBeChecked();
      expect(tarjeta.getByText('¿Para qué vehículo?')).toBeVisible();
      expect(tarjeta.getByRole('list', { name: 'Pasos del pedido' })).toBeVisible();
      expect(tarjeta.getByRole('button', { name: 'Volver' })).toBeDisabled();
      expect(tarjeta.getByRole('button', { name: 'Continuar' })).toBeEnabled();
    });

    it('con varios vehículos hay que elegir uno antes de seguir', async () => {
      turnos({ 'GET /api/v1/clientes/7/vehiculos': ok([GOL, vehiculo(12, 'AC555ZZ', 'Polo')]) });
      abrir();
      const tarjeta = await pedido();

      expect(await tarjeta.findByRole('radio', { name: /Gol Trend/ })).not.toBeChecked();
      expect(tarjeta.getByRole('button', { name: 'Continuar' })).toBeDisabled();
      await userEvent.click(tarjeta.getByRole('radio', { name: /Polo/ }));

      expect(tarjeta.getByRole('button', { name: 'Continuar' })).toBeEnabled();
    });

    it('sin vehículos manda a cargar uno', async () => {
      turnos({ 'GET /api/v1/clientes/7/vehiculos': ok([]) });
      abrir();
      const tarjeta = await pedido();

      expect(await tarjeta.findByText(/primero tenés que agregar tu vehículo/)).toBeVisible();
      expect(tarjeta.getByRole('link', { name: 'Ir a Mis vehículos' })).toHaveAttribute(
        'href',
        '/cliente/vehiculos',
      );
      expect(tarjeta.getByRole('button', { name: 'Continuar' })).toBeDisabled();
    });

    it('el paso 2 pide la parte del vehículo, el detalle es opcional y no hay precios ni datos personales', async () => {
      turnos();
      abrir();
      const tarjeta = await pedido();
      await tarjeta.findByRole('radio', { name: /Gol Trend/ });

      await continuar();

      expect(tarjeta.getByText('¿Qué parte del vehículo?')).toBeVisible();
      expect(
        tarjeta.getByText('Sin precios ni datos personales: sólo lo que le pasa al vehículo.'),
      ).toBeVisible();
      expect(tarjeta.getByRole('button', { name: 'Continuar' })).toBeDisabled();
      await userEvent.click(tarjeta.getByRole('combobox', { name: '¿Qué parte del vehículo?' }));
      await userEvent.click(await screen.findByRole('option', { name: 'Frenos' }));
      expect(tarjeta.getByRole('button', { name: 'Continuar' })).toBeEnabled();
    });

    it('el paso 3 ofrece los horarios de la API con la duración estimada y muestra de a seis', async () => {
      turnos();
      abrir();
      const tarjeta = await hastaElHorario();

      expect(await tarjeta.findByText('Elegí un horario disponible')).toBeVisible();
      expect(tarjeta.getByText(/Duración estimada: 2 h/)).toBeVisible();
      const lista = within(await tarjeta.findByRole('list', { name: 'Horarios disponibles' }));
      expect(lista.getAllByRole('button')).toHaveLength(6);
      expect(lista.getAllByText('Lun 07/01')).toHaveLength(2);
      expect(lista.getAllByText('14:00 a 16:00')).toHaveLength(2);
      // Al cliente no se le dice en qué puesto va: sólo cuándo.
      expect(tarjeta.queryByText(/E1|E2|BOX|FOSA/)).not.toBeInTheDocument();
      expect(tarjeta.getByRole('button', { name: 'Continuar' })).toBeDisabled();

      await userEvent.click(tarjeta.getByRole('button', { name: 'Ver más horarios' }));

      expect(lista.getAllByRole('button')).toHaveLength(8);
      expect(tarjeta.queryByRole('button', { name: 'Ver más horarios' })).not.toBeInTheDocument();
    });

    it('pide horarios de las próximas dos semanas para el subsistema elegido', async () => {
      const fetchFalso = turnos();
      abrir();
      await hastaElHorario();

      await screen.findByRole('list', { name: 'Horarios disponibles' });

      expect(fetchFalso).toHaveBeenCalledWith(URL_HORARIOS.replace('GET ', ''), expect.anything());
    });

    it('sin horarios lo dice y da el teléfono del taller', async () => {
      turnos({ [URL_HORARIOS]: ok([]) });
      abrir();
      const tarjeta = await hastaElHorario();

      expect(await tarjeta.findByText(/No hay horarios disponibles en los próximos 14 días/)).toBeVisible();
      expect(tarjeta.getByText(/Llamá al taller: \+54 11 5555-0100\./)).toBeVisible();
    });

    it('el paso 4 resume el pedido y avisa que queda pre-reservado hasta que el taller lo confirme', async () => {
      turnos();
      abrir();
      const tarjeta = await hastaElHorario('Chirrido al frenar');
      await userEvent.click(await tarjeta.findByRole('button', { name: /Mar 08\/01 08:00 a 10:00/ }));

      await continuar();

      expect(tarjeta.getByText('Revisá y confirmá')).toBeVisible();
      expect(tarjeta.getByText('Volkswagen Gol Trend · AB123CD')).toBeVisible();
      expect(tarjeta.getByText('Frenos')).toBeVisible();
      expect(tarjeta.getByText('Chirrido al frenar')).toBeVisible();
      expect(tarjeta.getByText('Mar 08/01 · 08:00')).toBeVisible();
      expect(tarjeta.getByText(/Si nadie lo confirma en 24 horas, se libera solo\./)).toBeVisible();
      expect(tarjeta.getByText('pre-reservado')).toBeVisible();
    });

    it('confirmar pide el turno al nombre del cliente, sin elegir puesto, y muestra la confirmación', async () => {
      const creado = turno(9, {
        estado: 'PRE_RESERVADO',
        inicio: en('08:00', '2030-01-08'),
        fin: en('10:00', '2030-01-08'),
        expiraEn: en('07:00', '2030-01-08'),
      });
      const fetchFalso = turnos({ 'POST /api/v1/turnos': { status: 201, body: creado } });
      abrir();
      const tarjeta = await hastaElHorario('Chirrido al frenar');
      await userEvent.click(await tarjeta.findByRole('button', { name: /Mar 08\/01 08:00 a 10:00/ }));
      await continuar();

      await userEvent.click(tarjeta.getByRole('button', { name: 'Confirmar turno' }));

      expect(await tarjeta.findByRole('heading', { name: 'Turno solicitado' })).toBeVisible();
      expect(
        tarjeta.getByText(/para Mar 08\/01 a las 08:00 \(E1\)\. El taller lo confirma y te avisa/),
      ).toBeVisible();
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/turnos')).toEqual({
        vehiculoId: 11,
        subsistemaId: 4,
        inicio: en('08:00', '2030-01-08'),
        motivo: 'Chirrido al frenar',
      });
      // En escritorio la lista ya está al lado: no hay "Ver mis turnos".
      expect(tarjeta.queryByRole('button', { name: 'Ver mis turnos' })).not.toBeInTheDocument();
      await userEvent.click(tarjeta.getByRole('button', { name: 'Pedir otro turno' }));
      expect(await tarjeta.findByRole('radio', { name: /Gol Trend/ })).toBeChecked();
    });

    it('si el horario se ocupó mientras tanto vuelve a elegir y dice por qué', async () => {
      turnos({
        'POST /api/v1/turnos': error(409, 'TURNO_SUPERPUESTO', 'El horario elegido ya no está disponible.'),
      });
      abrir();
      const tarjeta = await hastaElHorario();
      await userEvent.click(await tarjeta.findByRole('button', { name: /Mar 08\/01 08:00 a 10:00/ }));
      await continuar();

      await userEvent.click(tarjeta.getByRole('button', { name: 'Confirmar turno' }));

      expect(await tarjeta.findByText('El horario elegido ya no está disponible.')).toBeVisible();
      expect(tarjeta.getByText('Elegí un horario disponible')).toBeVisible();
      expect(tarjeta.getByRole('button', { name: 'Continuar' })).toBeDisabled();
    });

    it('Volver conserva lo elegido', async () => {
      turnos();
      abrir();
      const tarjeta = await hastaElHorario('Chirrido al frenar');

      await userEvent.click(tarjeta.getByRole('button', { name: 'Volver' }));

      expect(tarjeta.getByRole('combobox', { name: '¿Qué parte del vehículo?' })).toHaveTextContent('Frenos');
      expect(tarjeta.getByLabelText('Contanos qué pasa')).toHaveValue('Chirrido al frenar');
    });

    it('/cliente/turnos/nuevo en escritorio lleva a la pantalla de turnos', async () => {
      turnos();
      const { router } = abrir('/cliente/turnos/nuevo');

      await waitFor(() => expect(router.state.location.pathname).toBe('/cliente/turnos'));
      expect(await pedido()).toBeDefined();
    });
  });

  describe('en el celular', () => {
    beforeEach(() => simularAncho('movil'));

    it('Mis turnos ofrece pedir uno en su propia pantalla, sin la columna del pedido', async () => {
      turnos();
      abrir();

      expect(await screen.findByRole('heading', { name: 'Mis turnos' })).toBeVisible();
      expect(screen.getByRole('link', { name: 'Pedir turno' })).toHaveAttribute(
        'href',
        '/cliente/turnos/nuevo',
      );
      expect(screen.queryByRole('region', { name: 'Pedir turno' })).not.toBeInTheDocument();
    });

    it('el pedido va paso a paso con el avance arriba y termina con "Ver mis turnos"', async () => {
      const creado = turno(9, {
        estado: 'PRE_RESERVADO',
        inicio: en('14:00'),
        fin: en('16:00'),
        expiraEn: en('07:00', '2030-01-08'),
      });
      turnos({ 'POST /api/v1/turnos': { status: 201, body: creado } });
      const { router } = abrir('/cliente/turnos/nuevo');

      expect(await screen.findByText('Paso 1 de 4 · Vehículo')).toBeVisible();
      await screen.findByRole('radio', { name: /Gol Trend/ });
      await continuar();
      expect(screen.getByText('Paso 2 de 4 · Motivo')).toBeVisible();
      await userEvent.click(screen.getByRole('combobox', { name: '¿Qué parte del vehículo?' }));
      await userEvent.click(await screen.findByRole('option', { name: 'Frenos' }));
      await continuar();
      expect(await screen.findByText('Paso 3 de 4 · Horario')).toBeVisible();
      await userEvent.click(await screen.findByRole('button', { name: /Lun 07\/01 14:00 a 16:00/ }));
      await continuar();
      expect(screen.getByText('Paso 4 de 4 · Confirmar')).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Confirmar turno' }));

      expect(await screen.findByRole('heading', { name: 'Turno solicitado' })).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Ver mis turnos' }));
      await waitFor(() => expect(router.state.location.pathname).toBe('/cliente/turnos'));
    });
  });
});
