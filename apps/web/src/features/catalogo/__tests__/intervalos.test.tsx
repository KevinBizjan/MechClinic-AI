import type { IntervaloDTO, RepuestoDTO, SubsistemaDTO } from '@taller/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';

// M6-P7: /admin/catalogo/intervalos (app/intervalos.png, intervalos-dialogo.png, intervalos-dialogo-error.png y
// estados/intervalos-*.png).

const LISTA = 'GET /api/v1/intervalos-mantenimiento';
const SUBSISTEMAS = 'GET /api/v1/subsistemas';
const REPUESTOS = 'GET /api/v1/repuestos?activo=true&pageSize=500';

const subsistema = (id: number, codigo: string): SubsistemaDTO => ({
  id,
  codigo,
  nombre: codigo,
  descripcion: 'Síntomas',
  duracionEstimadaMin: 60,
});
const SUBS = [subsistema(1, 'MOTOR'), subsistema(2, 'FRENOS'), subsistema(3, 'MANTENIMIENTO')];

const repuesto = (id: number, descripcion: string): RepuestoDTO => ({
  id,
  codigo: `R-${id}`,
  descripcion,
  marca: null,
  precioReferencia: '100.00',
  activo: true,
  creadoEn: '2026-01-01T12:00:00Z',
  actualizadoEn: '2026-01-01T12:00:00Z',
});
const REPS = [repuesto(10, 'Kit de distribución'), repuesto(11, 'Líquido de frenos DOT 4')];
// M9-P2: /repuestos quedó paginado ({data,meta}); este catálogo de prueba entra entero en una sola página.
const PAGINA_REPS = { data: REPS, meta: { page: 1, pageSize: 500, total: REPS.length } };

const intervalo = (datos: Partial<IntervaloDTO> = {}): IntervaloDTO => ({
  id: 1,
  nombre: 'Correa de distribución',
  subsistema: { id: 1, codigo: 'MOTOR', nombre: 'Motor' },
  repuesto: { id: 10, codigo: 'R-10', descripcion: 'Kit de distribución' },
  intervaloKm: 60_000,
  intervaloMeses: 48,
  activo: true,
  ...datos,
});

const LISTADO = [
  intervalo(),
  intervalo({
    id: 2,
    nombre: 'Líquido de frenos',
    subsistema: { id: 2, codigo: 'FRENOS', nombre: 'Frenos' },
    repuesto: { id: 11, codigo: 'R-11', descripcion: 'Líquido de frenos DOT 4' },
    intervaloKm: null,
    intervaloMeses: 24,
  }),
  intervalo({
    id: 3,
    nombre: 'Líquido refrigerante',
    subsistema: { id: 3, codigo: 'MANTENIMIENTO', nombre: 'Mantenimiento' },
    repuesto: null,
    intervaloKm: 40_000,
    intervaloMeses: 24,
    activo: false,
  }),
];

const base = (extra: Record<string, unknown> = {}) => ({
  [LISTA]: { status: 200, body: LISTADO },
  [SUBSISTEMAS]: { status: 200, body: SUBS },
  [REPUESTOS]: { status: 200, body: PAGINA_REPS },
  ...extra,
});

describe('Intervalos de servicio (/admin/catalogo/intervalos)', () => {
  it('lista el catálogo con subsistema, repuesto vinculado, km, meses y estado', async () => {
    simularApi(base());
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    const tabla = await screen.findByRole('table');
    const filas = within(tabla).getAllByRole('row');
    expect(filas).toHaveLength(4);

    const correa = within(filas[1] as HTMLElement);
    expect(correa.getByText('Correa de distribución')).toBeInTheDocument();
    expect(correa.getByText('MOTOR')).toBeInTheDocument();
    expect(correa.getByText('Kit de distribución')).toBeInTheDocument();
    expect(correa.getByText('60.000')).toBeInTheDocument();
    expect(correa.getByText('48')).toBeInTheDocument();
    expect(correa.getByRole('switch', { name: 'Desactivar Correa de distribución' })).toBeChecked();

    // Sólo meses: el km va como guión. Sin vínculo: lo dice.
    expect(within(filas[2] as HTMLElement).getByText('—')).toBeInTheDocument();
    const refrigerante = within(filas[3] as HTMLElement);
    expect(refrigerante.getByText('Sin vínculo (match aproximado)')).toBeInTheDocument();
    expect(refrigerante.getByRole('switch', { name: 'Activar Líquido refrigerante' })).not.toBeChecked();

    expect(screen.getByText(/nunca usa cifras de fabricante que el taller no confirmó/)).toBeInTheDocument();
  });

  it('filtra por subsistema y por nombre contra la API', async () => {
    const fetchFalso = simularApi(
      base({
        'GET /api/v1/intervalos-mantenimiento?subsistemaId=2': { status: 200, body: [LISTADO[1]] },
        'GET /api/v1/intervalos-mantenimiento?q=correa': { status: 200, body: [LISTADO[0]] },
      }),
    );
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    await screen.findByRole('table');
    await userEvent.selectOptions(screen.getByLabelText('Subsistema'), 'FRENOS');
    await waitFor(() => expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(2));
    expect(screen.getByText('Líquido de frenos')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Subsistema'), 'Todos');
    await userEvent.type(screen.getByLabelText('Buscar por nombre del servicio'), 'correa');
    await waitFor(() =>
      expect(fetchFalso.mock.calls.some(([url]) => url === '/api/v1/intervalos-mantenimiento?q=correa')).toBe(
        true,
      ),
    );
  });

  it('crea un intervalo sólo con km, con subsistema y repuesto vinculado', async () => {
    const fetchFalso = simularApi(
      base({
        'POST /api/v1/intervalos-mantenimiento': {
          status: 201,
          body: intervalo({ id: 4, nombre: 'Filtro de aire', intervaloMeses: null, intervaloKm: 20_000 }),
        },
      }),
    );
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo intervalo' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo intervalo' }));
    await userEvent.type(dialogo.getByLabelText('Nombre del servicio'), '  Filtro de aire ');
    await userEvent.selectOptions(dialogo.getByLabelText('Subsistema'), 'MANTENIMIENTO');
    await userEvent.selectOptions(
      dialogo.getByLabelText('Repuesto vinculado (opcional)'),
      'Kit de distribución',
    );
    await userEvent.type(dialogo.getByLabelText('Cada cuántos km'), '20000');
    await userEvent.click(dialogo.getByRole('button', { name: 'Guardar intervalo' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodyEnviado(fetchFalso, 'POST /api/v1/intervalos-mantenimiento')).toEqual({
      nombre: 'Filtro de aire',
      subsistemaId: 3,
      repuestoId: 10,
      intervaloKm: 20_000,
      intervaloMeses: null,
    });
    expect(await screen.findByText('«Filtro de aire» agregado.')).toBeInTheDocument();
  });

  it('valida en el diálogo: nombre obligatorio y "Completá al menos uno: km o meses."', async () => {
    simularApi(base());
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo intervalo' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo intervalo' }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Guardar intervalo' }));

    expect(await dialogo.findByText('Ingresá el nombre del servicio.')).toBeInTheDocument();
    expect(dialogo.getByText('Completá al menos uno: km o meses.')).toBeInTheDocument();
    // Los errores van en tinta oscura: nunca en rojo (CLAUDE.md §7).
    expect(dialogo.getByText('Ingresá el nombre del servicio.').className).not.toMatch(
      /red|rojo|destructive/,
    );
  });

  it('rechaza un valor que no es un entero positivo', async () => {
    simularApi(base());
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    await userEvent.click(await screen.findByRole('button', { name: 'Nuevo intervalo' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Nuevo intervalo' }));
    await userEvent.type(dialogo.getByLabelText('Nombre del servicio'), 'Bujías');
    await userEvent.type(dialogo.getByLabelText('Cada cuántos km'), '12abc');
    await userEvent.click(dialogo.getByRole('button', { name: 'Guardar intervalo' }));
    expect(await dialogo.findByText('Ingresá sólo números enteros.')).toBeInTheDocument();

    await userEvent.clear(dialogo.getByLabelText('Cada cuántos km'));
    await userEvent.type(dialogo.getByLabelText('Cada cuántos km'), '0');
    await userEvent.click(dialogo.getByRole('button', { name: 'Guardar intervalo' }));
    expect(await dialogo.findByText('Tiene que ser mayor a 0.')).toBeInTheDocument();
  });

  it('edita un intervalo: precarga los valores y manda lo cambiado', async () => {
    const fetchFalso = simularApi(
      base({
        'PATCH /api/v1/intervalos-mantenimiento/1': { status: 200, body: intervalo({ intervaloKm: 70_000 }) },
      }),
    );
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    await userEvent.click(await screen.findByRole('button', { name: 'Editar Correa de distribución' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Editar intervalo' }));
    expect(dialogo.getByLabelText('Nombre del servicio')).toHaveValue('Correa de distribución');
    expect(dialogo.getByLabelText('Cada cuántos km')).toHaveValue('60000');
    expect(dialogo.getByLabelText('Cada cuántos meses')).toHaveValue('48');
    expect(dialogo.getByLabelText('Repuesto vinculado (opcional)')).toHaveDisplayValue('Kit de distribución');

    await userEvent.clear(dialogo.getByLabelText('Cada cuántos km'));
    await userEvent.type(dialogo.getByLabelText('Cada cuántos km'), '70000');
    await userEvent.click(dialogo.getByRole('button', { name: 'Guardar intervalo' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(bodyEnviado(fetchFalso, 'PATCH /api/v1/intervalos-mantenimiento/1')).toMatchObject({
      nombre: 'Correa de distribución',
      subsistemaId: 1,
      repuestoId: 10,
      intervaloKm: 70_000,
      intervaloMeses: 48,
    });
    expect(await screen.findByText('Cambios guardados.')).toBeInTheDocument();
  });

  it('un error del servidor se muestra como aviso, sin cerrar el diálogo', async () => {
    simularApi(
      base({
        'PATCH /api/v1/intervalos-mantenimiento/1': {
          status: 422,
          body: {
            status: 422,
            code: 'REFERENCIA_INVALIDA',
            message: 'La referencia no existe.',
            details: null,
          },
        },
      }),
    );
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    await userEvent.click(await screen.findByRole('button', { name: 'Editar Correa de distribución' }));
    const dialogo = within(await screen.findByRole('dialog', { name: 'Editar intervalo' }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Guardar intervalo' }));

    expect(await dialogo.findByRole('alert')).toHaveTextContent('La referencia no existe.');
    expect(screen.getByRole('dialog', { name: 'Editar intervalo' })).toBeInTheDocument();
  });

  it('el interruptor activa y desactiva sin borrar', async () => {
    const fetchFalso = simularApi(
      base({
        'PATCH /api/v1/intervalos-mantenimiento/3': { status: 200, body: { ...LISTADO[2], activo: true } },
      }),
    );
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    await userEvent.click(await screen.findByRole('switch', { name: 'Activar Líquido refrigerante' }));

    expect(await screen.findByText('«Líquido refrigerante» quedó activo.')).toBeInTheDocument();
    expect(bodyEnviado(fetchFalso, 'PATCH /api/v1/intervalos-mantenimiento/3')).toEqual({ activo: true });
  });

  it('cargando: esqueleto con aria-busy', () => {
    simularApi({});
    // Sin simular el listado, la request queda sin respuesta: el esqueleto es lo primero que se ve.
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });
    expect(screen.getByRole('status', { name: 'Cargando los intervalos' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('vacío: explica el efecto y ofrece crear el primero', async () => {
    simularApi(base({ [LISTA]: { status: 200, body: [] } }));
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    expect(
      await screen.findByRole('heading', { name: 'Todavía no hay intervalos de mantenimiento' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/el historial no calcula próximos servicios y el asistente no hace sugerencias/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Nuevo intervalo' }));
    expect(await screen.findByRole('dialog', { name: 'Nuevo intervalo' })).toBeInTheDocument();
  });

  it('una búsqueda sin resultados no es el estado vacío: la tabla lo dice en una fila', async () => {
    simularApi(base({ 'GET /api/v1/intervalos-mantenimiento?q=zzz': { status: 200, body: [] } }));
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    await userEvent.type(await screen.findByLabelText('Buscar por nombre del servicio'), 'zzz');

    expect(await screen.findByText('Ningún intervalo coincide con la búsqueda.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Nuevo intervalo' })).toBeInTheDocument();
  });

  it('error: code, X-Request-Id y Reintentar', async () => {
    let intento = 0;
    simularApi(
      base({
        [LISTA]: () =>
          ++intento === 1
            ? { status: 500, body: { status: 500, code: 'ERROR_INTERNO', message: 'x', details: null } }
            : { status: 200, body: LISTADO },
      }),
    );
    renderizarEn('/admin/catalogo/intervalos', { sesion: 'ADMIN' });

    expect(
      await screen.findByRole('heading', { name: 'No pudimos cargar los intervalos' }),
    ).toBeInTheDocument();
    expect(screen.getByText('ERROR_INTERNO · X-Request-Id: req-de-prueba')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('table')).toBeInTheDocument();
  });

  it('un MECANICO no entra: la ruta es del ADMIN', async () => {
    simularApi(base());
    const { router } = renderizarEn('/admin/catalogo/intervalos', { sesion: 'MECANICO' });

    await waitFor(() => expect(router.state.location.pathname).not.toBe('/admin/catalogo/intervalos'));
  });
});
