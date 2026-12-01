import type {
  BloqueoDTO,
  ClienteDTO,
  ConfiguracionDTO,
  HorarioHabilDTO,
  PuestoDTO,
  TurnoDTO,
  VehiculoDTO,
} from '@taller/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { instanteDelTaller } from '@/lib/fechas';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';
import { simularAncho } from '@/test/setup';

const HOY = '2030-01-07'; // lunes
const MANIANA = '2030-01-08';
const DOMINGO = '2030-01-13';
const en = (hora: string, dia = HOY) => instanteDelTaller(dia, hora);

// Las 07:00 del lunes en el taller: todo el horario hábil del día todavía es futuro.
const AHORA = new Date(en('07:00'));
const ISO = AHORA.toISOString();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(AHORA);
});
afterEach(() => vi.useRealTimers());

const puesto = (id: number, codigo: string, nombre: string): PuestoDTO => ({
  id,
  codigo,
  nombre,
  tipo: 'ELEVADOR',
  orden: id,
  activo: true,
  creadoEn: ISO,
  actualizadoEn: ISO,
});
const E1 = puesto(1, 'E1', 'Elevador 1');
const E2 = puesto(2, 'E2', 'Elevador 2');

const franja = (id: number, diaSemana: number, horaDesde: string, horaHasta: string): HorarioHabilDTO => ({
  id,
  diaSemana,
  horaDesde,
  horaHasta,
});
const HORARIOS = [
  franja(1, 1, '08:00', '12:00'),
  franja(2, 1, '14:00', '18:00'),
  franja(3, 2, '08:00', '12:00'),
];

const CONFIGURACION: ConfiguracionDTO = {
  nombreTaller: 'Taller MechClinic',
  telefonoContacto: '+54 11 5555-0100',
  zonaHoraria: 'America/Argentina/Buenos_Aires',
  granularidadTurnoMin: 60,
  anticipacionMinimaMin: 120,
  horizonteAgendaDias: 30,
  horasExpiracionPrereserva: 24,
  diasValidezPresupuesto: 7,
  tarifaHoraManoObra: '24000.00',
  actualizadoEn: ISO,
};

const turno = (id: number, cambios: Partial<TurnoDTO> = {}): TurnoDTO => ({
  id,
  estado: 'CONFIRMADO',
  origen: 'MOSTRADOR',
  inicio: en('09:00'),
  fin: en('10:00'),
  motivo: null,
  expiraEn: null,
  puesto: { id: 1, codigo: 'E1', nombre: 'Elevador 1' },
  subsistema: { id: 4, codigo: 'FRENOS', nombre: 'Frenos' },
  vehiculo: { id, patente: `AB${id}00CD`, marca: 'Fiat', modelo: 'Cronos' },
  cliente: { id: 7, nombre: 'Ana', apellido: 'Pérez' },
  triajeId: null,
  severidad: null,
  confianza: null,
  resumenTecnico: null,
  creadoEn: ISO,
  actualizadoEn: ISO,
  ...cambios,
});

const CONFIRMADO = turno(1, {
  inicio: en('08:00'),
  fin: en('10:00'),
  motivo: 'Embrague patina',
  vehiculo: { id: 1, patente: 'AE560QR', marca: 'Chevrolet', modelo: 'Cruze' },
});
const PRE_RESERVA = turno(2, {
  estado: 'PRE_RESERVADO',
  origen: 'AGENTE_IA',
  puesto: { id: 2, codigo: 'E2', nombre: 'Elevador 2' },
  inicio: en('14:00'),
  fin: en('15:30'),
  motivo: 'Testigo check engine',
  expiraEn: en('09:00'),
  subsistema: { id: 6, codigo: 'ELECTRONICA', nombre: 'Electrónica' },
  vehiculo: { id: 2, patente: 'AE412PZ', marca: 'Fiat', modelo: 'Cronos' },
  severidad: 'MEDIA',
  confianza: 0.82,
});
const EXPIRADO = turno(3, {
  estado: 'EXPIRADO',
  origen: 'AGENTE_IA',
  puesto: { id: 2, codigo: 'E2', nombre: 'Elevador 2' },
  inicio: en('10:30'),
  fin: en('12:00'),
  motivo: 'Ruido en la suspensión',
  vehiculo: { id: 3, patente: 'AD448JJ', marca: 'Renault', modelo: 'Logan' },
  cliente: { id: 9, nombre: 'Marta', apellido: 'Gil' },
});

const BLOQUEO: BloqueoDTO = {
  id: 1,
  puestoId: 1,
  inicio: en('14:00'),
  fin: en('16:00'),
  motivo: 'Mantenimiento',
  creadoPor: 1,
  creadoEn: ISO,
};

const cliente = (id: number, nombre: string, apellido: string): ClienteDTO => ({
  id,
  usuarioId: null,
  nombre,
  apellido,
  tipoDocumento: 'DNI',
  nroDocumento: '30111222',
  telefono: '1155550101',
  email: null,
  creadoEn: ISO,
  actualizadoEn: ISO,
});

const vehiculo = (id: number, patente: string, marca: string, modelo: string): VehiculoDTO => ({
  id,
  patente,
  vin: null,
  nroMotor: null,
  marca,
  modelo,
  anio: 2020,
  titular: null,
  kmActual: null,
  resumenHistorial: { otsEntregadas: 0, ultimaEntregaEn: null },
  historialTitularidad: [],
  creadoEn: ISO,
  actualizadoEn: ISO,
});

const SUBSISTEMAS = [
  { id: 4, codigo: 'FRENOS', nombre: 'Frenos', descripcion: 'Ruidos al frenar', duracionEstimadaMin: 60 },
  { id: 6, codigo: 'ELECTRONICA', nombre: 'Electrónica', descripcion: 'Testigos', duracionEstimadaMin: 90 },
];

const ok = (body: unknown) => ({ status: 200, body });
const pagina = (data: unknown[]) => ({ data, meta: { page: 1, pageSize: 200, total: data.length } });
const error = (status: number, code: string, message: string) => ({
  status,
  body: { status, code, message, details: null },
});

const URL_PRE_RESERVAS = 'GET /api/v1/turnos?estado=PRE_RESERVADO&pageSize=50&orden=asc';
const urlTurnos = (dia: string) => `GET /api/v1/turnos?desde=${dia}&hasta=${dia}&pageSize=200&orden=asc`;
const urlBloqueos = (dia: string) => `GET /api/v1/bloqueos?desde=${dia}&hasta=${dia}`;
const urlDisponibilidad = (dia: string, subsistemaId: number) =>
  `GET /api/v1/disponibilidad?desde=${dia}&subsistemaId=${subsistemaId}`;

/** Un lunes con un turno confirmado, una pre-reserva del asistente, una vencida y un bloqueo; cada test pisa lo que necesita. */
const agenda = (cambios: Parameters<typeof simularApi>[0] = {}) =>
  simularApi({
    'GET /api/v1/puestos': ok([E1, E2]),
    'GET /api/v1/horarios-habiles': ok(HORARIOS),
    'GET /api/v1/configuracion': ok(CONFIGURACION),
    'GET /api/v1/subsistemas': ok(SUBSISTEMAS),
    [urlTurnos(HOY)]: ok(pagina([CONFIRMADO, PRE_RESERVA, EXPIRADO])),
    [urlTurnos(MANIANA)]: ok(pagina([])),
    [urlTurnos(DOMINGO)]: ok(pagina([])),
    [URL_PRE_RESERVAS]: ok(pagina([PRE_RESERVA])),
    [urlBloqueos(HOY)]: ok([BLOQUEO]),
    [urlBloqueos(MANIANA)]: ok([]),
    [urlBloqueos(DOMINGO)]: ok([]),
    'GET /api/v1/turnos/1': ok(CONFIRMADO),
    'GET /api/v1/turnos/2': ok(PRE_RESERVA),
    'GET /api/v1/turnos/3': ok(EXPIRADO),
    ...cambios,
  });

const abrir = (ruta = '/taller/agenda', sesion: 'ADMIN' | 'MECANICO' = 'ADMIN') =>
  renderizarEn(ruta, { sesion });
const grilla = async () => within(await screen.findByRole('region', { name: 'Agenda del día' }));
const panel = (nombre: RegExp | string) => screen.findByRole('dialog', { name: nombre });
const franjas = (...horas: string[]) =>
  ok(horas.map((hora) => ({ inicio: en(hora), fin: en(hora), puestosLibres: 1 })));

describe('Agenda del taller (/taller/agenda)', () => {
  describe('la grilla', () => {
    it('muestra un bloque por turno según su estado, el bloqueo, la leyenda y la capacidad del día', async () => {
      agenda();
      abrir();

      const g = await grilla();
      expect(g.getByText('Elevador 1')).toBeInTheDocument();
      expect(g.getByText('Elevador 2')).toBeInTheDocument();
      expect(
        g.getByRole('button', { name: 'AE560QR · Chevrolet Cruze, Confirmado, 08:00 a 10:00' }),
      ).toBeVisible();
      expect(
        g.getByRole('button', { name: 'AE412PZ · Fiat Cronos, Pre-reservado, 14:00 a 15:30' }),
      ).toBeVisible();
      expect(
        g.getByRole('button', { name: 'AD448JJ · Renault Logan, Expirado, 10:30 a 12:00' }),
      ).toBeVisible();
      expect(g.getByText('Venció sin confirmar')).toBeInTheDocument();
      expect(g.getByRole('note', { name: 'Bloqueo de E1: Mantenimiento' })).toBeVisible();
      expect(g.getByText('Franja rayada: fuera del horario hábil (12:00 a 14:00)')).toBeInTheDocument();
      // 2 puestos × 8 h − 2 h de bloqueo = 14 h; usadas: 2 h confirmadas + 1,5 h pre-reservadas (el vencido no cuenta).
      expect(screen.getByText('3,5 / 14 h')).toBeInTheDocument();
      expect(screen.getByRole('progressbar', { name: 'Capacidad usada del día' })).toHaveAttribute(
        'aria-valuenow',
        '25',
      );
    });

    it('ofrece los huecos libres del horario hábil, y no los que tienen turno ni bloqueo', async () => {
      agenda();
      abrir();

      const g = await grilla();
      expect(g.getByRole('button', { name: 'Nuevo turno en E1 a las 10:00' })).toBeVisible();
      expect(g.getByRole('button', { name: 'Nuevo turno en E2 a las 08:00' })).toBeVisible();
      expect(g.queryByRole('button', { name: 'Nuevo turno en E1 a las 08:00' })).not.toBeInTheDocument();
      expect(g.queryByRole('button', { name: 'Nuevo turno en E1 a las 14:00' })).not.toBeInTheDocument();
      expect(g.queryByRole('button', { name: 'Nuevo turno en E1 a las 12:00' })).not.toBeInTheDocument();
    });

    it('no ofrece huecos que ya pasaron', async () => {
      vi.setSystemTime(new Date(en('11:00')));
      agenda();
      abrir();

      const g = await grilla();
      expect(g.queryByRole('button', { name: 'Nuevo turno en E2 a las 08:00' })).not.toBeInTheDocument();
      expect(g.queryByRole('button', { name: 'Nuevo turno en E2 a las 10:00' })).not.toBeInTheDocument();
      expect(g.getByRole('button', { name: 'Nuevo turno en E2 a las 11:00' })).toBeVisible();
    });

    it('mientras carga muestra el esqueleto', () => {
      agenda();
      abrir();

      expect(screen.getByRole('status', { name: 'Cargando la agenda' })).toHaveAttribute('aria-busy', 'true');
    });

    it('si una consulta falla muestra el error con su código y permite reintentar', async () => {
      let intentos = 0;
      agenda({
        [urlTurnos(HOY)]: () => {
          intentos++;
          return intentos === 1
            ? error(500, 'ERROR_INTERNO', 'Falló')
            : ok(pagina([CONFIRMADO, PRE_RESERVA, EXPIRADO]));
        },
      });
      abrir();

      expect(await screen.findByRole('heading', { name: 'No pudimos cargar la agenda' })).toBeVisible();
      expect(screen.getByText('ERROR_INTERNO · X-Request-Id: req-de-prueba')).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      expect(await grilla()).toBeDefined();
      expect(intentos).toBe(2);
    });

    it('un día sin turnos dice que los puestos están libres, y la barra sigue ofreciendo cargar uno', async () => {
      agenda();
      abrir(`/taller/agenda?dia=${MANIANA}`);

      expect(await screen.findByRole('heading', { name: 'No hay turnos para este día' })).toBeVisible();
      expect(screen.getByText(/Los 2 puestos están libres/)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Ver datos de ejemplo' })).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Nuevo turno' }));
      expect(await screen.findByRole('dialog', { name: 'Nuevo turno' })).toBeVisible();
    });

    it('un día sin horario hábil dice que el taller no atiende', async () => {
      agenda();
      abrir(`/taller/agenda?dia=${DOMINGO}`);

      expect(await screen.findByRole('heading', { name: 'El taller no atiende este día' })).toBeVisible();
      expect(screen.getByText(/no tiene horario hábil/)).toBeInTheDocument();
    });

    it('un día inválido en la dirección se ignora y muestra hoy', async () => {
      agenda();
      abrir('/taller/agenda?dia=2030-02-30');

      expect(await grilla()).toBeDefined();
      expect(screen.getByRole('button', { name: /^Hoy · lun 7/ })).toHaveAttribute('aria-pressed', 'true');
    });
  });

  describe('navegación por día', () => {
    it('los atajos cambian el día en la dirección y piden los turnos de ese día', async () => {
      agenda();
      const { router } = abrir();
      await grilla();

      await userEvent.click(screen.getByRole('button', { name: 'Mar 8' }));

      await waitFor(() => expect(router.state.location.search).toBe(`?dia=${MANIANA}`));
      expect(await screen.findByRole('heading', { name: 'No hay turnos para este día' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Mar 8' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('el selector de fecha lleva a cualquier día y lo suma a los atajos', async () => {
      agenda();
      const { router } = abrir();
      await grilla();

      fireEvent.change(screen.getByLabelText('Elegir otra fecha'), { target: { value: DOMINGO } });

      await waitFor(() => expect(router.state.location.search).toBe(`?dia=${DOMINGO}`));
      expect(await screen.findByRole('button', { name: 'Dom 13' })).toHaveAttribute('aria-pressed', 'true');
    });

    it('volver a hoy deja la dirección limpia', async () => {
      agenda();
      const { router } = abrir(`/taller/agenda?dia=${MANIANA}`);
      await screen.findByRole('heading', { name: 'No hay turnos para este día' });

      await userEvent.click(screen.getByRole('button', { name: /^Hoy · lun 7/ }));

      await waitFor(() => expect(router.state.location.search).toBe(''));
      expect(await grilla()).toBeDefined();
    });
  });

  describe('pre-reservas por confirmar', () => {
    it('lista las pendientes con su vencimiento, y confirmar la lleva a CONFIRMADO', async () => {
      let pendientes = [PRE_RESERVA];
      const fetchFalso = agenda({
        [URL_PRE_RESERVAS]: () => ok(pagina(pendientes)),
        'POST /api/v1/turnos/2/confirmar': () => {
          pendientes = [];
          return ok({ ...PRE_RESERVA, estado: 'CONFIRMADO', expiraEn: null });
        },
      });
      abrir();

      const seccion = within(await screen.findByRole('region', { name: 'Pre-reservas por confirmar' }));
      expect(seccion.getByText('Fiat Cronos')).toBeInTheDocument();
      expect(seccion.getByText('Hoy 14:00 · E2 · ELECTRONICA')).toBeInTheDocument();
      expect(seccion.getByText('Vence en 2 h')).toBeInTheDocument();

      await userEvent.click(seccion.getByRole('button', { name: 'Confirmar la pre-reserva de AE412PZ' }));

      expect(await screen.findByText('Turno de AE412PZ confirmado. Se le avisó al cliente.')).toBeVisible();
      await waitFor(() =>
        expect(screen.queryByRole('region', { name: 'Pre-reservas por confirmar' })).not.toBeInTheDocument(),
      );
      expect(fetchFalso).toHaveBeenCalledWith(
        '/api/v1/turnos/2/confirmar',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('"Ver" lleva la grilla al día de la pre-reserva y abre su detalle', async () => {
      const deManiana = turno(5, {
        estado: 'PRE_RESERVADO',
        origen: 'WEB_CLIENTE',
        inicio: en('10:00', MANIANA),
        fin: en('11:00', MANIANA),
        expiraEn: en('20:00'),
        vehiculo: { id: 5, patente: 'AB331FG', marca: 'Toyota', modelo: 'Hilux' },
      });
      agenda({
        [URL_PRE_RESERVAS]: ok(pagina([deManiana])),
        [urlTurnos(MANIANA)]: ok(pagina([deManiana])),
        'GET /api/v1/turnos/5': ok(deManiana),
      });
      const { router } = abrir();

      await userEvent.click(await screen.findByRole('button', { name: 'Ver la pre-reserva de AB331FG' }));

      await waitFor(() => expect(router.state.location.search).toBe(`?dia=${MANIANA}`));
      expect(await panel('Toyota Hilux · AB331FG')).toBeVisible();
    });

    it('las que pidió el cliente por la web no llevan el estilo de la IA', async () => {
      const web = { ...PRE_RESERVA, origen: 'WEB_CLIENTE' as const };
      agenda({ [URL_PRE_RESERVAS]: ok(pagina([web])), [urlTurnos(HOY)]: ok(pagina([web])) });
      abrir();

      const seccion = await screen.findByRole('region', { name: 'Pre-reservas por confirmar' });
      expect(seccion.querySelector('.borde-ia')).toBeNull();
    });

    it('las del asistente sí', async () => {
      agenda();
      abrir();

      const seccion = await screen.findByRole('region', { name: 'Pre-reservas por confirmar' });
      expect(seccion.querySelector('.borde-ia')).not.toBeNull();
    });
  });

  describe('detalle de un turno', () => {
    it('una pre-reserva del asistente muestra sus datos y las acciones para resolverla', async () => {
      agenda();
      abrir();

      await userEvent.click(
        (await grilla()).getByRole('button', { name: /AE412PZ · Fiat Cronos, Pre-reservado/ }),
      );

      const detalle = within(await panel('Fiat Cronos · AE412PZ'));
      expect(detalle.getByText('Pre-reservado')).toBeInTheDocument();
      expect(detalle.getByText('Ana Pérez')).toBeInTheDocument();
      expect(detalle.getByText('E2')).toBeInTheDocument();
      expect(detalle.getByText('14:00 a 15:30')).toBeInTheDocument();
      expect(detalle.getByText('Testigo check engine')).toBeInTheDocument();
      expect(detalle.getByText('ELECTRONICA')).toBeInTheDocument();
      expect(detalle.getByText('Asistente IA')).toBeInTheDocument();
      expect(detalle.getByText('MEDIA')).toBeInTheDocument();
      expect(detalle.getByText('82 %')).toBeInTheDocument();
      expect(detalle.getByText('Creada por el asistente.')).toBeInTheDocument();
      expect(detalle.getByRole('button', { name: 'Confirmar turno' })).toBeEnabled();
      expect(detalle.getByRole('button', { name: 'Reprogramar' })).toBeEnabled();
      expect(detalle.getByRole('button', { name: 'Rechazar pre-reserva' })).toBeEnabled();
    });

    it('un turno vencido explica que el puesto quedó libre y ofrece un nuevo horario', async () => {
      agenda({
        'GET /api/v1/clientes/9/vehiculos': ok([vehiculo(3, 'AD448JJ', 'Renault', 'Logan')]),
        [urlDisponibilidad(HOY, 4)]: franjas('09:00', '11:00'),
      });
      abrir();

      await userEvent.click(
        (await grilla()).getByRole('button', { name: /AD448JJ · Renault Logan, Expirado/ }),
      );
      const detalle = within(await panel('Renault Logan · AD448JJ'));
      expect(detalle.getByText(/La pre-reserva venció sin confirmación del taller/)).toBeInTheDocument();

      await userEvent.click(detalle.getByRole('button', { name: 'Ofrecer un nuevo horario' }));

      const alta = within(await screen.findByRole('dialog', { name: 'Nuevo turno' }));
      expect(alta.getByText('Marta Gil')).toBeInTheDocument();
      expect(alta.getByRole('combobox', { name: 'Vehículo' })).toHaveTextContent('AD448JJ · Renault Logan');
      expect(alta.getByRole('combobox', { name: 'Motivo del turno' })).toHaveTextContent('Frenos · 60 min');
      expect(alta.getByLabelText('Detalle (opcional)')).toHaveValue('Ruido en la suspensión');
    });

    it('"Marcar ausente" espera a la hora del turno y dice por qué', async () => {
      agenda();
      abrir();

      await userEvent.click((await grilla()).getByRole('button', { name: /AE560QR · Chevrolet Cruze/ }));

      const detalle = within(await panel('Chevrolet Cruze · AE560QR'));
      expect(detalle.getByRole('button', { name: 'Marcar ausente' })).toBeDisabled();
      expect(detalle.getByText('Se habilita a la hora del turno.')).toBeInTheDocument();
    });

    it('"Recibir vehículo" abre la recepción con ese turno ya elegido, aunque no sea de hoy', async () => {
      agenda({
        [`GET /api/v1/turnos?desde=${HOY}&hasta=${HOY}&estado=CONFIRMADO&pageSize=100&orden=asc`]: ok(
          pagina([]),
        ),
      });
      abrir();

      await userEvent.click((await grilla()).getByRole('button', { name: /AE560QR · Chevrolet Cruze/ }));
      await userEvent.click(
        within(await panel('Chevrolet Cruze · AE560QR')).getByRole('button', { name: 'Recibir vehículo' }),
      );

      const recepcion = within(await screen.findByRole('dialog', { name: 'Recibir vehículo' }));
      expect(recepcion.getByText('Turno a recibir')).toBeInTheDocument();
      expect(recepcion.getByText('AE560QR')).toBeInTheDocument();
      expect(recepcion.queryByText('No hay turnos confirmados para hoy.')).not.toBeInTheDocument();
    });

    it('un turno ya iniciado se marca ausente', async () => {
      vi.setSystemTime(new Date(en('09:00')));
      const fetchFalso = agenda({
        'POST /api/v1/turnos/1/marcar-ausente': ok({ ...CONFIRMADO, estado: 'AUSENTE' }),
      });
      abrir();

      await userEvent.click((await grilla()).getByRole('button', { name: /AE560QR · Chevrolet Cruze/ }));
      await userEvent.click(
        within(await panel('Chevrolet Cruze · AE560QR')).getByRole('button', { name: 'Marcar ausente' }),
      );

      expect(await screen.findByText('Turno marcado como ausente.')).toBeVisible();
      expect(fetchFalso).toHaveBeenCalledWith(
        '/api/v1/turnos/1/marcar-ausente',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('se cierra con la X y deja la grilla como estaba', async () => {
      agenda();
      abrir();
      await userEvent.click((await grilla()).getByRole('button', { name: /AE560QR · Chevrolet Cruze/ }));
      await panel('Chevrolet Cruze · AE560QR');

      await userEvent.click(screen.getByRole('button', { name: 'Cerrar el detalle' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(await grilla()).toBeDefined();
    });
  });

  describe('alta de mostrador', () => {
    it('un clic en un hueco abre el alta, busca al cliente y reserva en el puesto tocado', async () => {
      const reservado = turno(8, {
        origen: 'MOSTRADOR',
        puesto: { id: 2, codigo: 'E2', nombre: 'Elevador 2' },
        inicio: en('08:00'),
        fin: en('09:00'),
      });
      const fetchFalso = agenda({
        'GET /api/v1/clientes?page=1&pageSize=20&q=Ana': ok(pagina([cliente(7, 'Ana', 'Pérez')])),
        'GET /api/v1/clientes/7/vehiculos': ok([vehiculo(11, 'AB123CD', 'Fiat', 'Cronos')]),
        [urlDisponibilidad(HOY, 4)]: franjas('08:00', '09:00', '10:00'),
        'POST /api/v1/turnos': { status: 201, body: reservado },
      });
      abrir();

      await userEvent.click((await grilla()).getByRole('button', { name: 'Nuevo turno en E2 a las 08:00' }));
      const alta = within(await screen.findByRole('dialog', { name: 'Nuevo turno' }));
      expect(alta.getByText(/Hueco elegido:/)).toHaveTextContent('Hueco elegido: E2 a las 08:00.');
      expect(alta.getByRole('button', { name: 'Confirmar turno' })).toBeDisabled();

      await userEvent.type(alta.getByLabelText('Buscar cliente'), 'Ana');
      await userEvent.click(await alta.findByRole('button', { name: /Ana Pérez/ }));
      // Con un solo vehículo queda elegido.
      await waitFor(() =>
        expect(alta.getByRole('combobox', { name: 'Vehículo' })).toHaveTextContent('AB123CD · Fiat Cronos'),
      );
      await userEvent.click(alta.getByRole('combobox', { name: 'Motivo del turno' }));
      await userEvent.click(await screen.findByRole('option', { name: 'Frenos · 60 min' }));

      // El horario tocado ya viene elegido porque la API lo ofrece para ese subsistema.
      expect(await alta.findByRole('button', { name: '08:00' })).toHaveAttribute('aria-pressed', 'true');
      await userEvent.click(alta.getByRole('button', { name: 'Confirmar turno' }));

      expect(await screen.findByText('Turno confirmado en E2, de 08:00 a 09:00.')).toBeVisible();
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/turnos')).toEqual({
        clienteId: 7,
        vehiculoId: 11,
        subsistemaId: 4,
        inicio: en('08:00'),
        puestoId: 2,
      });
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Nuevo turno' })).not.toBeInTheDocument(),
      );
    });

    it('si se elige otro horario, no se manda el puesto del hueco tocado', async () => {
      const fetchFalso = agenda({
        'GET /api/v1/clientes?page=1&pageSize=20&q=Ana': ok(pagina([cliente(7, 'Ana', 'Pérez')])),
        'GET /api/v1/clientes/7/vehiculos': ok([vehiculo(11, 'AB123CD', 'Fiat', 'Cronos')]),
        [urlDisponibilidad(HOY, 4)]: franjas('08:00', '10:00'),
        'POST /api/v1/turnos': {
          status: 201,
          body: turno(8, { inicio: en('10:00'), fin: en('11:00') }),
        },
      });
      abrir();
      await userEvent.click((await grilla()).getByRole('button', { name: 'Nuevo turno en E2 a las 08:00' }));
      const alta = within(await screen.findByRole('dialog', { name: 'Nuevo turno' }));
      await userEvent.type(alta.getByLabelText('Buscar cliente'), 'Ana');
      await userEvent.click(await alta.findByRole('button', { name: /Ana Pérez/ }));
      await userEvent.click(alta.getByRole('combobox', { name: 'Motivo del turno' }));
      await userEvent.click(await screen.findByRole('option', { name: 'Frenos · 60 min' }));

      await userEvent.click(await alta.findByRole('button', { name: '10:00' }));
      await userEvent.click(alta.getByRole('button', { name: 'Confirmar turno' }));

      await screen.findByText(/Turno confirmado en E1/);
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/turnos')).toEqual({
        clienteId: 7,
        vehiculoId: 11,
        subsistemaId: 4,
        inicio: en('10:00'),
      });
    });

    it('un horario que la API ya no ofrece no se puede confirmar', async () => {
      agenda({
        'GET /api/v1/clientes?page=1&pageSize=20&q=Ana': ok(pagina([cliente(7, 'Ana', 'Pérez')])),
        'GET /api/v1/clientes/7/vehiculos': ok([vehiculo(11, 'AB123CD', 'Fiat', 'Cronos')]),
        // El subsistema elegido dura más y el 08:00 ya no entra.
        [urlDisponibilidad(HOY, 4)]: franjas('10:00'),
      });
      abrir();
      await userEvent.click((await grilla()).getByRole('button', { name: 'Nuevo turno en E2 a las 08:00' }));
      const alta = within(await screen.findByRole('dialog', { name: 'Nuevo turno' }));
      await userEvent.type(alta.getByLabelText('Buscar cliente'), 'Ana');
      await userEvent.click(await alta.findByRole('button', { name: /Ana Pérez/ }));
      await userEvent.click(alta.getByRole('combobox', { name: 'Motivo del turno' }));
      await userEvent.click(await screen.findByRole('option', { name: 'Frenos · 60 min' }));

      expect(await alta.findByRole('button', { name: '10:00' })).toHaveAttribute('aria-pressed', 'false');
      expect(alta.getByRole('button', { name: 'Confirmar turno' })).toBeDisabled();
    });

    it('si el horario se ocupó mientras tanto muestra el motivo y deja elegir otro', async () => {
      agenda({
        'GET /api/v1/clientes?page=1&pageSize=20&q=Ana': ok(pagina([cliente(7, 'Ana', 'Pérez')])),
        'GET /api/v1/clientes/7/vehiculos': ok([vehiculo(11, 'AB123CD', 'Fiat', 'Cronos')]),
        [urlDisponibilidad(HOY, 4)]: franjas('08:00', '10:00'),
        'POST /api/v1/turnos': error(409, 'TURNO_SUPERPUESTO', 'El horario elegido ya no está disponible.'),
      });
      abrir();
      await userEvent.click((await grilla()).getByRole('button', { name: 'Nuevo turno en E2 a las 08:00' }));
      const alta = within(await screen.findByRole('dialog', { name: 'Nuevo turno' }));
      await userEvent.type(alta.getByLabelText('Buscar cliente'), 'Ana');
      await userEvent.click(await alta.findByRole('button', { name: /Ana Pérez/ }));
      await userEvent.click(alta.getByRole('combobox', { name: 'Motivo del turno' }));
      await userEvent.click(await screen.findByRole('option', { name: 'Frenos · 60 min' }));
      await userEvent.click(await alta.findByRole('button', { name: '08:00' }));

      await userEvent.click(alta.getByRole('button', { name: 'Confirmar turno' }));

      expect(await alta.findByText('El horario elegido ya no está disponible.')).toBeVisible();
      expect(alta.getByRole('button', { name: '10:00' })).toBeEnabled();
    });

    it('un cliente sin vehículos lo dice y no deja confirmar', async () => {
      agenda({
        'GET /api/v1/clientes?page=1&pageSize=20&q=Ana': ok(pagina([cliente(7, 'Ana', 'Pérez')])),
        'GET /api/v1/clientes/7/vehiculos': ok([]),
      });
      abrir();
      await userEvent.click(await screen.findByRole('button', { name: 'Nuevo turno' }));
      const alta = within(await screen.findByRole('dialog', { name: 'Nuevo turno' }));

      await userEvent.type(alta.getByLabelText('Buscar cliente'), 'Ana');
      await userEvent.click(await alta.findByRole('button', { name: /Ana Pérez/ }));

      expect(await alta.findByText(/no tiene vehículos cargados/)).toBeInTheDocument();
      expect(alta.getByRole('button', { name: 'Confirmar turno' })).toBeDisabled();
    });

    it('una búsqueda sin resultados lo dice', async () => {
      agenda({ 'GET /api/v1/clientes?page=1&pageSize=20&q=Zzz': ok(pagina([])) });
      abrir();
      await userEvent.click(await screen.findByRole('button', { name: 'Nuevo turno' }));
      const alta = within(await screen.findByRole('dialog', { name: 'Nuevo turno' }));

      await userEvent.type(alta.getByLabelText('Buscar cliente'), 'Zzz');

      expect(await alta.findByText('Ningún cliente coincide con «Zzz».')).toBeInTheDocument();
    });
  });

  describe('cancelar y reprogramar', () => {
    it('cancelar un turno pide el motivo, que es opcional, y lo manda', async () => {
      const fetchFalso = agenda({
        'POST /api/v1/turnos/1/cancelar': ok({ ...CONFIRMADO, estado: 'CANCELADO' }),
      });
      abrir();
      await userEvent.click((await grilla()).getByRole('button', { name: /AE560QR · Chevrolet Cruze/ }));
      await userEvent.click(
        within(await panel('Chevrolet Cruze · AE560QR')).getByRole('button', { name: 'Cancelar turno' }),
      );

      const dialogo = within(await screen.findByRole('dialog', { name: '¿Cancelar el turno?' }));
      await userEvent.type(dialogo.getByLabelText('Motivo (opcional)'), 'Lo pidió el cliente');
      await userEvent.click(dialogo.getByRole('button', { name: 'Cancelar turno' }));

      expect(await screen.findByText('Turno cancelado.')).toBeVisible();
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/turnos/1/cancelar')).toEqual({
        motivo: 'Lo pidió el cliente',
      });
    });

    it('rechazar una pre-reserva sin motivo manda el cuerpo vacío', async () => {
      const fetchFalso = agenda({
        'POST /api/v1/turnos/2/cancelar': ok({ ...PRE_RESERVA, estado: 'CANCELADO' }),
      });
      abrir();
      await userEvent.click(await screen.findByRole('button', { name: 'Ver la pre-reserva de AE412PZ' }));
      await userEvent.click(
        within(await panel('Fiat Cronos · AE412PZ')).getByRole('button', { name: 'Rechazar pre-reserva' }),
      );

      const dialogo = within(await screen.findByRole('dialog', { name: '¿Rechazar la pre-reserva?' }));
      await userEvent.click(dialogo.getByRole('button', { name: 'Rechazar pre-reserva' }));

      expect(await screen.findByText('Pre-reserva rechazada.')).toBeVisible();
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/turnos/2/cancelar')).toEqual({});
    });

    it('reprogramar muestra los horarios del subsistema y manda el elegido', async () => {
      const fetchFalso = agenda({
        [urlDisponibilidad(HOY, 4)]: franjas('11:00', '14:00'),
        'POST /api/v1/turnos/1/reprogramar': ok({ ...CONFIRMADO, inicio: en('11:00'), fin: en('13:00') }),
      });
      abrir();
      await userEvent.click((await grilla()).getByRole('button', { name: /AE560QR · Chevrolet Cruze/ }));
      await userEvent.click(
        within(await panel('Chevrolet Cruze · AE560QR')).getByRole('button', { name: 'Reprogramar' }),
      );

      const dialogo = within(await screen.findByRole('dialog', { name: 'Reprogramar el turno' }));
      expect(dialogo.getByRole('button', { name: 'Reprogramar' })).toBeDisabled();
      await userEvent.click(await dialogo.findByRole('button', { name: '11:00' }));
      await userEvent.click(dialogo.getByRole('button', { name: 'Reprogramar' }));

      expect(await screen.findByText('Turno reprogramado. Se le avisó al cliente.')).toBeVisible();
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/turnos/1/reprogramar')).toEqual({ inicio: en('11:00') });
    });

    it('si no hay horarios ese día lo dice', async () => {
      agenda({ [urlDisponibilidad(HOY, 4)]: ok([]) });
      abrir();
      await userEvent.click((await grilla()).getByRole('button', { name: /AE560QR · Chevrolet Cruze/ }));
      await userEvent.click(
        within(await panel('Chevrolet Cruze · AE560QR')).getByRole('button', { name: 'Reprogramar' }),
      );

      const dialogo = within(await screen.findByRole('dialog', { name: 'Reprogramar el turno' }));

      expect(
        await dialogo.findByText('No hay horarios disponibles ese día. Probá con otro.'),
      ).toBeInTheDocument();
    });
  });

  describe('un mecánico', () => {
    it('ve la agenda y el detalle de un turno, pero no puede cargar ni cambiar nada', async () => {
      agenda();
      abrir('/taller/agenda', 'MECANICO');

      const g = await grilla();
      expect(screen.queryByRole('button', { name: 'Nuevo turno' })).not.toBeInTheDocument();
      expect(g.queryByRole('button', { name: /^Nuevo turno en/ })).not.toBeInTheDocument();
      const seccion = within(await screen.findByRole('region', { name: 'Pre-reservas por confirmar' }));
      expect(seccion.queryByRole('button', { name: /^Confirmar la pre-reserva/ })).not.toBeInTheDocument();

      await userEvent.click(g.getByRole('button', { name: /AE412PZ · Fiat Cronos, Pre-reservado/ }));

      const detalle = within(await panel('Fiat Cronos · AE412PZ'));
      expect(detalle.getByText('Creada por el asistente.')).toBeInTheDocument();
      expect(detalle.queryByRole('button', { name: 'Confirmar turno' })).not.toBeInTheDocument();
      expect(detalle.queryByRole('button', { name: 'Rechazar pre-reserva' })).not.toBeInTheDocument();
    });
  });

  describe('en el celular', () => {
    beforeEach(() => simularAncho('movil'));

    it('muestra una lista por puesto con el rango de cada turno y los huecos libres', async () => {
      agenda();
      abrir();

      const e1 = within(await screen.findByRole('region', { name: 'Puesto E1' }));
      expect(e1.getByText('Elevador 1')).toBeInTheDocument();
      expect(e1.getByText('AE560QR')).toBeInTheDocument();
      expect(e1.getByText('Embrague patina', { exact: false })).toBeInTheDocument();
      expect(e1.getByText('Libre hasta 12:00')).toBeInTheDocument();
      expect(e1.getByText('Bloqueo · Mantenimiento')).toBeInTheDocument();
      expect(e1.getByText('1 turno y 1 bloqueo')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: 'Agenda del día' })).not.toBeInTheDocument();
      expect(screen.getByText('Horario hábil de 08:00 a 12:00 y de 14:00 a 18:00.')).toBeInTheDocument();
    });

    it('avisa de las pre-reservas por confirmar y las resuelve desde la lista', async () => {
      const fetchFalso = agenda({
        'POST /api/v1/turnos/2/confirmar': ok({ ...PRE_RESERVA, estado: 'CONFIRMADO', expiraEn: null }),
      });
      abrir();

      expect(
        await screen.findByRole('button', {
          name: /1 pre-reserva del asistente por confirmar\. Vence en 2 h\./,
        }),
      ).toBeVisible();
      const e2 = within(await screen.findByRole('region', { name: 'Puesto E2' }));
      await userEvent.click(e2.getByRole('button', { name: 'Confirmar la pre-reserva de AE412PZ' }));

      expect(await screen.findByText('Turno de AE412PZ confirmado. Se le avisó al cliente.')).toBeVisible();
      expect(fetchFalso).toHaveBeenCalledWith(
        '/api/v1/turnos/2/confirmar',
        expect.objectContaining({ method: 'POST' }),
      );
    });

    it('rechazar abre la confirmación, y tocar un turno abre su detalle', async () => {
      agenda();
      abrir();
      const e2 = within(await screen.findByRole('region', { name: 'Puesto E2' }));

      await userEvent.click(e2.getByRole('button', { name: 'Rechazar la pre-reserva de AE412PZ' }));
      expect(await screen.findByRole('dialog', { name: '¿Rechazar la pre-reserva?' })).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Volver' }));

      await userEvent.click(
        within(await screen.findByRole('region', { name: 'Puesto E1' })).getByText('AE560QR'),
      );
      expect(await panel('Chevrolet Cruze · AE560QR')).toBeVisible();
    });

    it('un hueco libre abre el alta en ese puesto, y el botón flotante, el alta sin hueco', async () => {
      agenda();
      abrir();
      const e1 = within(await screen.findByRole('region', { name: 'Puesto E1' }));

      await userEvent.click(e1.getByRole('button', { name: /Libre hasta 12:00/ }));
      const conHueco = within(await screen.findByRole('dialog', { name: 'Nuevo turno' }));
      expect(conHueco.getByText(/Hueco elegido:/)).toHaveTextContent('E1 a las 10:00');
      await userEvent.click(conHueco.getByRole('button', { name: 'Cancelar' }));
      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Nuevo turno' })).not.toBeInTheDocument(),
      );

      await userEvent.click(screen.getByRole('button', { name: 'Nuevo turno' }));
      const sinHueco = within(await screen.findByRole('dialog', { name: 'Nuevo turno' }));
      expect(sinHueco.queryByText(/Hueco elegido:/)).not.toBeInTheDocument();
    });

    it('un día sin turnos mantiene la barra del día para ir a otro', async () => {
      agenda();
      abrir(`/taller/agenda?dia=${MANIANA}`);

      expect(await screen.findByRole('heading', { name: 'No hay turnos para este día' })).toBeVisible();
      expect(screen.getByRole('button', { name: 'Mar 8' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByLabelText('Elegir otra fecha')).toBeInTheDocument();
    });
  });
});
