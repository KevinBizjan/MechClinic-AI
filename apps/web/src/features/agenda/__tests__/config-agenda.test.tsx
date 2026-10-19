import type {
  BloqueoDTO,
  ConfiguracionDTO,
  HorarioHabilDTO,
  PuestoDTO,
  TurnoAfectadoDTO,
} from '@taller/shared';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { instanteDelTaller } from '@/lib/fechas';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';

const RUTA = '/admin/agenda';
const AHORA_ISO = '2030-01-01T12:00:00Z';

const puesto = (datos: Partial<PuestoDTO>): PuestoDTO => ({
  id: 1,
  codigo: 'E1',
  nombre: 'Elevador 1',
  tipo: 'ELEVADOR',
  orden: 1,
  activo: true,
  creadoEn: AHORA_ISO,
  actualizadoEn: AHORA_ISO,
  ...datos,
});
const E1 = puesto({});
const E2 = puesto({ id: 2, codigo: 'E2', nombre: 'Elevador 2', orden: 2 });
const FOSA = puesto({ id: 5, codigo: 'FOSA', nombre: 'Fosa', tipo: 'FOSA', orden: 5, activo: false });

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

const bloqueo = (datos: Partial<BloqueoDTO>): BloqueoDTO => ({
  id: 1,
  puestoId: null,
  inicio: instanteDelTaller('2030-10-12', '00:00'),
  fin: instanteDelTaller('2030-10-13', '00:00'),
  motivo: 'Feriado nacional',
  creadoPor: 1,
  creadoEn: AHORA_ISO,
  ...datos,
});
const BLOQUEO_FOSA = bloqueo({
  id: 1,
  puestoId: 5,
  inicio: instanteDelTaller('2030-09-17', '08:00'),
  fin: instanteDelTaller('2030-09-17', '10:00'),
  motivo: 'Mantenimiento de la fosa',
});
const FERIADO = bloqueo({ id: 2 });

const CONFIGURACION: ConfiguracionDTO = {
  nombreTaller: 'Taller MechClinic',
  telefonoContacto: '+54 11 5555-0100',
  zonaHoraria: 'America/Argentina/Buenos_Aires',
  granularidadTurnoMin: 30,
  anticipacionMinimaMin: 120,
  horizonteAgendaDias: 30,
  horasExpiracionPrereserva: 24,
  diasValidezPresupuesto: 7,
  tarifaHoraManoObra: '24000.00',
  actualizadoEn: AHORA_ISO,
};

const ok = (body: unknown) => ({ status: 200, body });
const error = (status: number, code: string, message: string, details: unknown = null) => ({
  status,
  body: { status, code, message, details },
});

/** La agenda de ejemplo de app/config.png; cada test pisa lo que necesita. */
const agenda = (cambios: Parameters<typeof simularApi>[0] = {}) =>
  simularApi({
    'GET /api/v1/puestos': ok([E1, E2, FOSA]),
    'GET /api/v1/horarios-habiles': ok(HORARIOS),
    'GET /api/v1/bloqueos': ok([BLOQUEO_FOSA, FERIADO]),
    'GET /api/v1/configuracion': ok(CONFIGURACION),
    ...cambios,
  });

const abrir = () => renderizarEn(RUTA, { sesion: 'ADMIN' });
const tarjeta = async (nombre: string) => within(await screen.findByRole('region', { name: nombre }));
const encendido = (interruptor: HTMLElement) => interruptor.getAttribute('aria-checked') === 'true';

describe('Configuración de la agenda (/admin/agenda)', () => {
  describe('la pantalla', () => {
    it('muestra los puestos, los horarios, los bloqueos y los parámetros del taller', async () => {
      agenda();
      abrir();

      const puestos = await tarjeta('Puestos de trabajo');
      expect(puestos.getByText('Elevador 1')).toBeInTheDocument();
      // "Fosa" es el nombre y también el tipo del puesto.
      expect(puestos.getAllByText('Fosa')).toHaveLength(2);
      expect(encendido(puestos.getByRole('switch', { name: 'Puesto E1 activo' }))).toBe(true);
      expect(encendido(puestos.getByRole('switch', { name: 'Puesto FOSA activo' }))).toBe(false);
      expect(puestos.getByText('Inactivo')).toBeInTheDocument();
      expect(puestos.getByText(/Los puestos no se borran: se desactivan/)).toBeInTheDocument();

      const horarios = await tarjeta('Horarios hábiles');
      const lunes = within(horarios.getByRole('list', { name: 'Franjas del lunes' }));
      expect(lunes.getByText('08:00 a 12:00')).toBeInTheDocument();
      expect(lunes.getByText('14:00 a 18:00')).toBeInTheDocument();
      expect(encendido(horarios.getByRole('switch', { name: 'Sábado abierto' }))).toBe(false);
      expect(horarios.getAllByText('Cerrado')).toHaveLength(5);

      const bloqueos = await tarjeta('Bloqueos');
      expect(bloqueos.getByText('17/09 08:00 a 10:00')).toBeInTheDocument();
      expect(bloqueos.getByText('FOSA')).toBeInTheDocument();
      expect(bloqueos.getByText('Mantenimiento de la fosa')).toBeInTheDocument();
      expect(bloqueos.getByText('12/10 todo el día')).toBeInTheDocument();
      expect(bloqueos.getByText('Todos')).toBeInTheDocument();

      const parametros = await tarjeta('Parámetros del taller');
      expect(parametros.getByLabelText('Tarifa por hora de mano de obra')).toHaveValue('24000.00');
      expect(parametros.getByLabelText('Teléfono de contacto')).toHaveValue('+54 11 5555-0100');
      expect(parametros.getByLabelText('Zona horaria')).toHaveValue('America/Argentina/Buenos_Aires');
      expect(parametros.getByLabelText('Zona horaria')).toHaveAttribute('readonly');
      expect(parametros.getByText('Todo guardado.')).toBeInTheDocument();
      expect(parametros.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
    });

    it('mientras carga muestra el esqueleto de las cuatro tarjetas', () => {
      agenda();
      abrir();

      expect(screen.getByRole('status', { name: 'Cargando la configuración de la agenda' })).toHaveAttribute(
        'aria-busy',
        'true',
      );
    });

    it('si una consulta falla muestra el error con su código y permite reintentar', async () => {
      let intentos = 0;
      agenda({
        'GET /api/v1/configuracion': () => {
          intentos++;
          return intentos === 1 ? error(500, 'ERROR_INTERNO', 'Falló') : ok(CONFIGURACION);
        },
      });
      abrir();

      expect(
        await screen.findByRole('heading', { name: 'No pudimos cargar la configuración' }),
      ).toBeVisible();
      expect(screen.getByText('ERROR_INTERNO · X-Request-Id: req-de-prueba')).toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

      expect(await tarjeta('Parámetros del taller')).toBeDefined();
      expect(intentos).toBe(2);
    });

    it('sin puestos ofrece cargar el primero, y no inventa datos de ejemplo', async () => {
      agenda({ 'GET /api/v1/puestos': ok([]) });
      abrir();

      expect(await screen.findByRole('heading', { name: 'Todavía no hay puestos cargados' })).toBeVisible();
      expect(screen.queryByRole('button', { name: 'Ver datos de ejemplo' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: 'Nuevo puesto' }));
      expect(await screen.findByRole('dialog', { name: 'Nuevo puesto' })).toBeVisible();
    });
  });

  describe('puestos', () => {
    it('el alta valida, crea el puesto con el código normalizado y vuelve a pedir la lista', async () => {
      const fetchFalso = agenda({
        'POST /api/v1/puestos': { status: 201, body: puesto({ id: 9, codigo: 'BOX2' }) },
      });
      abrir();
      await userEvent.click((await tarjeta('Puestos de trabajo')).getByRole('button', { name: 'Puesto' }));
      const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo puesto' }));

      await userEvent.click(dialogo.getByRole('button', { name: 'Crear puesto' }));
      expect(await dialogo.findByText(/Usá letras, números, guiones/)).toBeInTheDocument();
      expect(dialogo.getByText('Ingresá el nombre.')).toBeInTheDocument();

      await userEvent.type(dialogo.getByLabelText('Código'), 'box2');
      await userEvent.type(dialogo.getByLabelText('Nombre'), 'Box 2');
      await userEvent.click(dialogo.getByRole('combobox', { name: 'Tipo' }));
      await userEvent.click(await screen.findByRole('option', { name: 'Box' }));
      await userEvent.type(dialogo.getByLabelText('Orden'), '3');
      await userEvent.click(dialogo.getByRole('button', { name: 'Crear puesto' }));

      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Nuevo puesto' })).not.toBeInTheDocument(),
      );
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/puestos')).toEqual({
        codigo: 'BOX2',
        nombre: 'Box 2',
        tipo: 'BOX',
        orden: 3,
      });
      await waitFor(() =>
        expect(fetchFalso.mock.calls.filter(([url]) => url === '/api/v1/puestos')).toHaveLength(3),
      );
    });

    it('sin orden no lo manda: queda al final', async () => {
      const fetchFalso = agenda({ 'POST /api/v1/puestos': { status: 201, body: puesto({ id: 9 }) } });
      abrir();
      await userEvent.click((await tarjeta('Puestos de trabajo')).getByRole('button', { name: 'Puesto' }));
      const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo puesto' }));

      await userEvent.type(dialogo.getByLabelText('Código'), 'F2');
      await userEvent.type(dialogo.getByLabelText('Nombre'), 'Fosa 2');
      await userEvent.click(dialogo.getByRole('button', { name: 'Crear puesto' }));

      await waitFor(() => expect(bodyEnviado(fetchFalso, 'POST /api/v1/puestos')).toBeDefined());
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/puestos')).toEqual({
        codigo: 'F2',
        nombre: 'Fosa 2',
        tipo: 'ELEVADOR',
      });
    });

    it('un código repetido se marca en el campo', async () => {
      agenda({ 'POST /api/v1/puestos': error(409, 'CODIGO_EN_USO', 'Ya hay un puesto con ese código.') });
      abrir();
      await userEvent.click((await tarjeta('Puestos de trabajo')).getByRole('button', { name: 'Puesto' }));
      const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo puesto' }));

      await userEvent.type(dialogo.getByLabelText('Código'), 'E1');
      await userEvent.type(dialogo.getByLabelText('Nombre'), 'Otro');
      await userEvent.click(dialogo.getByRole('button', { name: 'Crear puesto' }));

      expect(await dialogo.findByText('Ya hay un puesto con ese código.')).toBeInTheDocument();
      expect(dialogo.getByLabelText('Código')).toHaveAttribute('aria-invalid', 'true');
    });

    it('la edición parte de los datos del puesto y guarda los cambios', async () => {
      const fetchFalso = agenda({
        'PATCH /api/v1/puestos/2': ok(puesto({ id: 2, nombre: 'Elevador principal' })),
      });
      abrir();
      await userEvent.click(
        await (await tarjeta('Puestos de trabajo')).findByRole('button', {
          name: 'Editar el puesto E2',
        }),
      );
      const dialogo = within(await screen.findByRole('dialog', { name: 'Editar puesto' }));
      expect(dialogo.getByLabelText('Código')).toHaveValue('E2');
      expect(dialogo.getByLabelText('Orden')).toHaveValue('2');

      await userEvent.clear(dialogo.getByLabelText('Nombre'));
      await userEvent.type(dialogo.getByLabelText('Nombre'), 'Elevador principal');
      await userEvent.click(dialogo.getByRole('button', { name: 'Guardar cambios' }));

      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Editar puesto' })).not.toBeInTheDocument(),
      );
      expect(bodyEnviado(fetchFalso, 'PATCH /api/v1/puestos/2')).toEqual({
        codigo: 'E2',
        nombre: 'Elevador principal',
        tipo: 'ELEVADOR',
        orden: 2,
      });
    });

    it('desactivar pide confirmación y manda activo: false', async () => {
      const fetchFalso = agenda({ 'PATCH /api/v1/puestos/1': ok(puesto({ activo: false })) });
      abrir();
      const puestos = await tarjeta('Puestos de trabajo');
      await userEvent.click(await puestos.findByRole('switch', { name: 'Puesto E1 activo' }));

      const confirmacion = within(
        await screen.findByRole('alertdialog', { name: '¿Desactivar el puesto E1?' }),
      );
      expect(fetchFalso.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
      await userEvent.click(confirmacion.getByRole('button', { name: 'Desactivar' }));

      expect(await screen.findByText('El puesto E1 dejó de ofrecer turnos.')).toBeInTheDocument();
      expect(bodyEnviado(fetchFalso, 'PATCH /api/v1/puestos/1')).toEqual({ activo: false });
    });

    it('si el puesto tiene turnos por delante, la API lo rechaza y el aviso explica por qué', async () => {
      agenda({
        'PATCH /api/v1/puestos/1': error(
          422,
          'PUESTO_CON_TURNOS',
          'El puesto tiene 2 turnos activos por delante. Reprogramalos o cancelalos antes de desactivarlo.',
          { turnoIds: [4, 5] },
        ),
      });
      abrir();
      await userEvent.click(
        await (await tarjeta('Puestos de trabajo')).findByRole('switch', { name: 'Puesto E1 activo' }),
      );
      await userEvent.click(
        within(await screen.findByRole('alertdialog', { name: '¿Desactivar el puesto E1?' })).getByRole(
          'button',
          {
            name: 'Desactivar',
          },
        ),
      );

      expect(await screen.findByText(/El puesto tiene 2 turnos activos por delante/)).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    });

    it('activar un puesto inactivo no pide confirmación', async () => {
      const fetchFalso = agenda({ 'PATCH /api/v1/puestos/5': ok(puesto({ id: 5, codigo: 'FOSA' })) });
      abrir();
      await userEvent.click(
        await (await tarjeta('Puestos de trabajo')).findByRole('switch', {
          name: 'Puesto FOSA activo',
        }),
      );

      expect(await screen.findByText('El puesto FOSA vuelve a ofrecer turnos.')).toBeInTheDocument();
      expect(bodyEnviado(fetchFalso, 'PATCH /api/v1/puestos/5')).toEqual({ activo: true });
    });
  });

  describe('horarios hábiles', () => {
    it('agrega una franja a un día', async () => {
      const fetchFalso = agenda({
        'POST /api/v1/horarios-habiles': { status: 201, body: franja(9, 2, '14:00', '18:00') },
      });
      abrir();
      await userEvent.click(
        await (await tarjeta('Horarios hábiles')).findByRole('button', {
          name: 'Agregar una franja al martes',
        }),
      );
      const dialogo = within(await screen.findByRole('dialog', { name: 'Nueva franja del martes' }));

      await userEvent.click(dialogo.getByRole('button', { name: 'Agregar franja' }));

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/horarios-habiles')).toEqual({
        diaSemana: 2,
        horaDesde: '08:00',
        horaHasta: '18:00',
      });
    });

    it('un cierre anterior a la apertura se corrige antes de enviar', async () => {
      const fetchFalso = agenda();
      abrir();
      await userEvent.click(
        await (await tarjeta('Horarios hábiles')).findByRole('button', {
          name: 'Agregar una franja al lunes',
        }),
      );
      const dialogo = within(await screen.findByRole('dialog', { name: 'Nueva franja del lunes' }));

      fireEvent.change(dialogo.getByLabelText('Cierra'), { target: { value: '07:00' } });
      await userEvent.click(dialogo.getByRole('button', { name: 'Agregar franja' }));

      expect(
        await dialogo.findByText('El cierre tiene que ser posterior a la apertura.'),
      ).toBeInTheDocument();
      expect(fetchFalso.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
    });

    it('una franja que se superpone con otra del día muestra el aviso de la API', async () => {
      agenda({
        'POST /api/v1/horarios-habiles': error(
          422,
          'FRANJA_SOLAPADA',
          'Esa franja se superpone con otra del mismo día.',
        ),
      });
      abrir();
      await userEvent.click(
        await (await tarjeta('Horarios hábiles')).findByRole('button', {
          name: 'Agregar una franja al lunes',
        }),
      );
      const dialogo = within(await screen.findByRole('dialog', { name: 'Nueva franja del lunes' }));

      await userEvent.click(dialogo.getByRole('button', { name: 'Agregar franja' }));

      expect(await dialogo.findByRole('alert')).toHaveTextContent(
        'Esa franja se superpone con otra del mismo día.',
      );
    });

    it('quita una franja con la x de su chip', async () => {
      const fetchFalso = agenda({ 'DELETE /api/v1/horarios-habiles/2': { status: 204 } });
      abrir();
      await userEvent.click(
        await (await tarjeta('Horarios hábiles')).findByRole('button', {
          name: 'Quitar la franja de 14:00 a 18:00 del lunes',
        }),
      );

      expect(await screen.findByText('Franja quitada.')).toBeInTheDocument();
      expect(fetchFalso).toHaveBeenCalledWith(
        '/api/v1/horarios-habiles/2',
        expect.objectContaining({ method: 'DELETE' }),
      );
    });

    it('cerrar un día pide confirmación y quita todas sus franjas', async () => {
      const fetchFalso = agenda({
        'DELETE /api/v1/horarios-habiles/1': { status: 204 },
        'DELETE /api/v1/horarios-habiles/2': { status: 204 },
      });
      abrir();
      await userEvent.click(
        await (await tarjeta('Horarios hábiles')).findByRole('switch', { name: 'Lunes abierto' }),
      );

      const confirmacion = within(await screen.findByRole('alertdialog', { name: '¿Cerrar el lunes?' }));
      expect(confirmacion.getByText(/quitan sus 2 franjas/)).toBeInTheDocument();
      await userEvent.click(confirmacion.getByRole('button', { name: 'Cerrar el día' }));

      expect(await screen.findByText('Lunes quedó cerrado.')).toBeInTheDocument();
      const borradas = fetchFalso.mock.calls
        .filter(([, init]) => init?.method === 'DELETE')
        .map(([url]) => url);
      expect(borradas.sort()).toEqual(['/api/v1/horarios-habiles/1', '/api/v1/horarios-habiles/2']);
    });

    it('abrir un día cerrado crea su franja por defecto', async () => {
      const fetchFalso = agenda({
        'POST /api/v1/horarios-habiles': { status: 201, body: franja(9, 6, '08:00', '12:00') },
      });
      abrir();
      await userEvent.click(
        await (await tarjeta('Horarios hábiles')).findByRole('switch', { name: 'Sábado abierto' }),
      );

      expect(await screen.findByText('Sábado abierto de 08:00 a 12:00.')).toBeInTheDocument();
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/horarios-habiles')).toEqual({
        diaSemana: 6,
        horaDesde: '08:00',
        horaHasta: '12:00',
      });
    });
  });

  describe('bloqueos', () => {
    const afectado = (id: number, patente: string, inicio: string, codigo: string): TurnoAfectadoDTO => ({
      id,
      estado: 'CONFIRMADO',
      inicio,
      fin: inicio,
      puesto: { id, codigo, nombre: codigo },
      vehiculo: { id, patente, marca: 'Ford', modelo: 'Fiesta' },
      cliente: { id, nombre: 'Lucía', apellido: 'Pérez' },
    });
    const vistaPrevia = (turnosAfectados: TurnoAfectadoDTO[]) => ({
      inicio: instanteDelTaller('2030-09-20', '00:00'),
      fin: instanteDelTaller('2030-09-21', '00:00'),
      turnosAfectados,
    });
    const abrirFormulario = async () => {
      await userEvent.click((await tarjeta('Bloqueos')).getByRole('button', { name: 'Bloqueo' }));
      return within(await screen.findByRole('form', { name: 'Nuevo bloqueo' }));
    };
    const completarFechas = (formulario: ReturnType<typeof within>, desde: string, hasta = desde) => {
      fireEvent.change(formulario.getByLabelText('Desde'), { target: { value: desde } });
      fireEvent.change(formulario.getByLabelText('Hasta'), { target: { value: hasta } });
    };

    it('muestra qué turnos quedarían adentro antes de confirmar', async () => {
      const fetchFalso = agenda({
        'POST /api/v1/bloqueos/vista-previa': () =>
          ok(
            vistaPrevia([
              afectado(1, 'AE221KC', instanteDelTaller('2030-09-20', '14:00'), 'E1'),
              afectado(2, 'AH551PB', instanteDelTaller('2030-09-20', '14:00'), 'FOSA'),
            ]),
          ),
      });
      abrir();
      const formulario = await abrirFormulario();
      completarFechas(formulario, '2030-09-20');

      const aviso = await screen.findByText(/Afecta a 2 turnos:/);
      expect(aviso.closest('[role="status"]')).toHaveTextContent(
        'Afecta a 2 turnos: AE221KC · vie 14:00 · E1 y AH551PB · vie 14:00 · FOSA.',
      );
      expect(aviso.closest('[role="status"]')).toHaveTextContent(
        /reprogramalos o cancelalos desde la agenda/,
      );
      const pedidos = fetchFalso.mock.calls.filter(([url]) => url === '/api/v1/bloqueos/vista-previa');
      expect(pedidos.length).toBeGreaterThan(0);
    });

    it('si no hay turnos adentro lo dice sin alarmar', async () => {
      agenda({ 'POST /api/v1/bloqueos/vista-previa': ok(vistaPrevia([])) });
      abrir();
      const formulario = await abrirFormulario();
      completarFechas(formulario, '2030-09-20');

      expect(await formulario.findByText('No afecta a ningún turno.')).toBeInTheDocument();
    });

    it('crea un bloqueo de días enteros para todo el taller', async () => {
      const fetchFalso = agenda({
        'POST /api/v1/bloqueos/vista-previa': ok(vistaPrevia([])),
        'POST /api/v1/bloqueos': {
          status: 201,
          body: { bloqueo: bloqueo({ id: 7 }), turnosAfectados: [] },
        },
      });
      abrir();
      const formulario = await abrirFormulario();
      completarFechas(formulario, '2030-10-12', '2030-10-14');
      await userEvent.type(formulario.getByLabelText('Motivo'), 'Feriado largo');
      await userEvent.click(formulario.getByRole('button', { name: 'Confirmar bloqueo' }));

      expect(await screen.findByText('Bloqueo creado.')).toBeInTheDocument();
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/bloqueos')).toEqual({
        puestoId: null,
        motivo: 'Feriado largo',
        desde: '2030-10-12',
        hasta: '2030-10-14',
      });
      await waitFor(() =>
        expect(screen.queryByRole('form', { name: 'Nuevo bloqueo' })).not.toBeInTheDocument(),
      );
    });

    it('un bloqueo de un puesto y sólo unas horas manda los instantes en la hora del taller', async () => {
      const fetchFalso = agenda({
        'POST /api/v1/bloqueos/vista-previa': ok(vistaPrevia([])),
        'POST /api/v1/bloqueos': {
          status: 201,
          body: {
            bloqueo: bloqueo({ id: 7, puestoId: 1 }),
            turnosAfectados: [afectado(1, 'AB123CD', AHORA_ISO, 'E1')],
          },
        },
      });
      abrir();
      const formulario = await abrirFormulario();
      completarFechas(formulario, '2030-09-17');
      await userEvent.click(formulario.getByRole('combobox', { name: 'Alcance' }));
      await userEvent.click(await screen.findByRole('option', { name: 'E1 · Elevador 1' }));
      await userEvent.type(formulario.getByLabelText('Motivo'), 'Mantenimiento');
      await userEvent.click(formulario.getByRole('switch', { name: 'Sólo una parte del día' }));
      fireEvent.change(formulario.getByLabelText('De'), { target: { value: '08:00' } });
      fireEvent.change(formulario.getByLabelText('A'), { target: { value: '10:00' } });
      await userEvent.click(formulario.getByRole('button', { name: 'Confirmar bloqueo' }));

      expect(await screen.findByText('Bloqueo creado.')).toBeInTheDocument();
      expect(screen.getByText(/1 turno quedaron adentro/)).toBeInTheDocument();
      expect(bodyEnviado(fetchFalso, 'POST /api/v1/bloqueos')).toEqual({
        puestoId: 1,
        motivo: 'Mantenimiento',
        inicio: '2030-09-17T11:00:00.000Z',
        fin: '2030-09-17T13:00:00.000Z',
      });
    });

    it('exige el motivo y que el último día no sea anterior al primero', async () => {
      const fetchFalso = agenda({ 'POST /api/v1/bloqueos/vista-previa': ok(vistaPrevia([])) });
      abrir();
      const formulario = await abrirFormulario();

      await userEvent.click(formulario.getByRole('button', { name: 'Confirmar bloqueo' }));
      expect(await formulario.findByText('Ingresá el motivo.')).toBeInTheDocument();

      fireEvent.change(formulario.getByLabelText('Hasta'), { target: { value: '2020-01-01' } });
      await userEvent.click(formulario.getByRole('button', { name: 'Confirmar bloqueo' }));
      expect(await formulario.findByText('No puede ser anterior al primer día.')).toBeInTheDocument();
      // La vista previa también es un POST: lo que no tiene que salir es el alta del bloqueo.
      expect(
        fetchFalso.mock.calls.some(([url, init]) => url === '/api/v1/bloqueos' && init?.method === 'POST'),
      ).toBe(false);
    });

    it('cancelar cierra el formulario sin crear nada', async () => {
      const fetchFalso = agenda({ 'POST /api/v1/bloqueos/vista-previa': ok(vistaPrevia([])) });
      abrir();
      const formulario = await abrirFormulario();

      await userEvent.click(formulario.getByRole('button', { name: 'Cancelar' }));

      expect(screen.queryByRole('form', { name: 'Nuevo bloqueo' })).not.toBeInTheDocument();
      expect(
        fetchFalso.mock.calls.some(([url, init]) => url === '/api/v1/bloqueos' && init?.method === 'POST'),
      ).toBe(false);
    });

    it('quita un bloqueo después de confirmar', async () => {
      const fetchFalso = agenda({ 'DELETE /api/v1/bloqueos/2': { status: 204 } });
      abrir();
      await userEvent.click(
        await (await tarjeta('Bloqueos')).findByRole('button', {
          name: 'Quitar el bloqueo de 12/10 todo el día',
        }),
      );

      const confirmacion = within(
        await screen.findByRole('alertdialog', { name: '¿Quitar el bloqueo de 12/10 todo el día?' }),
      );
      expect(confirmacion.getByText(/Feriado nacional/)).toBeInTheDocument();
      await userEvent.click(confirmacion.getByRole('button', { name: 'Quitar bloqueo' }));

      expect(await screen.findByText('Bloqueo quitado.')).toBeInTheDocument();
      expect(fetchFalso).toHaveBeenCalledWith(
        '/api/v1/bloqueos/2',
        expect.objectContaining({ method: 'DELETE' }),
      );
    });

    it('sin bloqueos lo dice', async () => {
      agenda({ 'GET /api/v1/bloqueos': ok([]) });
      abrir();

      expect(await (await tarjeta('Bloqueos')).findByText('No hay bloqueos cargados.')).toBeInTheDocument();
    });
  });

  describe('parámetros del taller', () => {
    it('al editar avisa que hay cambios y manda sólo lo que cambió, con los números convertidos', async () => {
      const fetchFalso = agenda({
        'PATCH /api/v1/configuracion': ok({
          ...CONFIGURACION,
          tarifaHoraManoObra: '26500.50',
          horizonteAgendaDias: 45,
        }),
      });
      abrir();
      const parametros = await tarjeta('Parámetros del taller');

      const tarifa = await parametros.findByLabelText('Tarifa por hora de mano de obra');
      await userEvent.clear(tarifa);
      await userEvent.type(tarifa, '26500.50');
      const horizonte = parametros.getByLabelText('Horizonte (días)');
      await userEvent.clear(horizonte);
      await userEvent.type(horizonte, '45');

      expect(parametros.getByText('Tenés cambios sin guardar.')).toBeInTheDocument();
      await userEvent.click(parametros.getByRole('button', { name: 'Guardar cambios' }));

      expect(await screen.findByText('Parámetros guardados.')).toBeInTheDocument();
      expect(bodyEnviado(fetchFalso, 'PATCH /api/v1/configuracion')).toEqual({
        tarifaHoraManoObra: '26500.50',
        horizonteAgendaDias: 45,
      });
      await waitFor(() => expect(parametros.getByText('Todo guardado.')).toBeInTheDocument());
    });

    it('cambia el intervalo entre turnos con el selector', async () => {
      const fetchFalso = agenda({
        'PATCH /api/v1/configuracion': ok({ ...CONFIGURACION, granularidadTurnoMin: 15 }),
      });
      abrir();
      const parametros = await tarjeta('Parámetros del taller');

      await userEvent.click(await parametros.findByRole('combobox', { name: 'Intervalo entre turnos' }));
      await userEvent.click(await screen.findByRole('option', { name: '15 minutos' }));
      await userEvent.click(parametros.getByRole('button', { name: 'Guardar cambios' }));

      await screen.findByText('Parámetros guardados.');
      expect(bodyEnviado(fetchFalso, 'PATCH /api/v1/configuracion')).toEqual({ granularidadTurnoMin: 15 });
    });

    it('rechaza valores fuera de rango con el mismo mensaje que la API y no envía nada', async () => {
      const fetchFalso = agenda();
      abrir();
      const parametros = await tarjeta('Parámetros del taller');

      const horizonte = await parametros.findByLabelText('Horizonte (días)');
      await userEvent.clear(horizonte);
      await userEvent.type(horizonte, '0');
      await userEvent.clear(parametros.getByLabelText('Anticipación mínima (minutos)'));
      await userEvent.type(parametros.getByLabelText('Anticipación mínima (minutos)'), 'dos horas');
      await userEvent.clear(parametros.getByLabelText('Tarifa por hora de mano de obra'));
      await userEvent.type(parametros.getByLabelText('Tarifa por hora de mano de obra'), '12,5');
      await userEvent.click(parametros.getByRole('button', { name: 'Guardar cambios' }));

      expect(await parametros.findByText('El horizonte no puede ser menor a 1.')).toBeInTheDocument();
      expect(parametros.getAllByText('Ingresá un número entero.')).toHaveLength(1);
      expect(parametros.getByText('Ingresá un monto válido, con hasta 2 decimales.')).toBeInTheDocument();
      expect(fetchFalso.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
    });

    it('un error de la API se muestra como aviso del sistema', async () => {
      agenda({ 'PATCH /api/v1/configuracion': error(500, 'ERROR_INTERNO', 'Ocurrió un error inesperado.') });
      abrir();
      const parametros = await tarjeta('Parámetros del taller');
      const nombre = await parametros.findByLabelText('Nombre del taller');
      await userEvent.type(nombre, ' Sur');

      await userEvent.click(parametros.getByRole('button', { name: 'Guardar cambios' }));

      expect(await parametros.findByRole('alert')).toHaveTextContent('Ocurrió un error inesperado.');
    });
  });

  it('un MECÁNICO no entra: la configuración de la agenda es del ADMIN', async () => {
    agenda();
    renderizarEn(RUTA, { sesion: 'MECANICO' });

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Puestos de trabajo' })).not.toBeInTheDocument(),
    );
    expect(
      screen.queryByRole('heading', { name: 'No pudimos cargar la configuración' }),
    ).not.toBeInTheDocument();
  });
});
