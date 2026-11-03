import type {
  AdjuntoDTO,
  HistorialVehiculoDTO,
  ItemHistorialDTO,
  ProximoServicioDTO,
  ServicioHistorialDTO,
  VehiculoDTO,
} from '@taller/shared';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { bodyEnviado, simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';
import { simularAncho } from '@/test/setup';

// M6-P6: historial clínico en /taller/vehiculos/:id/historial y /cliente/historial (app/historial.png,
// movil/m-historial.png y estados/historial-*.png).

const HISTORIAL = (id: number) => `GET /api/v1/vehiculos/${id}/historial`;
const PROXIMOS = (id: number) => `GET /api/v1/vehiculos/${id}/proximos-servicios`;

const foto = (datos: Partial<AdjuntoDTO> = {}): AdjuntoDTO => ({
  id: 1,
  otItemId: 10,
  tipo: 'FOTO_ANTES',
  contentType: 'image/jpeg',
  tamanioBytes: 1000,
  descripcion: null,
  url: 'https://almacenamiento.test/foto-1.jpg?firma=abc',
  urlVenceEn: '2030-01-01T12:05:00.000Z',
  creadoEn: '2030-01-01T12:00:00.000Z',
  ...datos,
});

const item = (datos: Partial<ItemHistorialDTO> = {}): ItemHistorialDTO => ({
  id: 10,
  tipo: 'REPUESTO',
  descripcion: 'Aceite 5W-30 sintético (4 L)',
  cantidad: '1.00',
  repuestoId: 3,
  garantia: null,
  adjuntos: [],
  notasCorreccion: [],
  ...datos,
});

const servicio = (datos: Partial<ServicioHistorialDTO> = {}): ServicioHistorialDTO => ({
  otId: 118,
  ingresadoEn: '2026-07-02T12:00:00.000Z',
  entregadoEn: '2026-07-02T15:00:00.000Z',
  kmIngreso: 113_000,
  motivoIngreso: 'Service de aceite y filtros',
  diagnostico: 'Sin novedades en la inspección de 30 puntos.',
  observaciones: null,
  responsable: { id: 4, nombre: 'Diego', apellido: 'Paz' },
  trabajos: [
    {
      subsistema: { id: 1, codigo: 'MANTENIMIENTO', nombre: 'Mantenimiento' },
      items: [
        item(),
        item({
          id: 11,
          tipo: 'MANO_OBRA',
          descripcion: 'Mano de obra: service',
          cantidad: '1.00',
          repuestoId: null,
        }),
      ],
    },
  ],
  garantia: { estado: 'VIGENTE', venceEl: '2027-01-02' },
  totalAdjuntos: 0,
  ...datos,
});

const historial = (datos: Partial<HistorialVehiculoDTO> = {}): HistorialVehiculoDTO => ({
  vehiculo: { id: 5, patente: 'AB123CD', marca: 'Volkswagen', modelo: 'Gol Trend', anio: 2017 },
  titular: { nombre: 'Marcos', apellido: 'Ledesma' },
  kmActual: 118_500,
  servicios: [
    servicio(),
    servicio({
      otId: 89,
      entregadoEn: '2025-03-14T15:00:00.000Z',
      kmIngreso: 62_400,
      motivoIngreso: 'Cambio de correa de distribución y tensores',
      responsable: { id: 4, nombre: 'Martín', apellido: 'Gómez' },
      trabajos: [
        {
          subsistema: { id: 2, codigo: 'MOTOR', nombre: 'Motor' },
          items: [item({ id: 20, descripcion: 'Kit de distribución' })],
        },
      ],
      garantia: { estado: 'VENCIDA', venceEl: '2026-03-14' },
    }),
    servicio({
      otId: 61,
      entregadoEn: '2023-11-21T15:00:00.000Z',
      kmIngreso: 48_900,
      motivoIngreso: 'Amortiguadores delanteros',
      responsable: null,
      garantia: null,
    }),
  ],
  ...datos,
});

const proximo = (datos: Partial<ProximoServicioDTO> = {}): ProximoServicioDTO => ({
  intervaloId: 1,
  nombre: 'Correa de distribución',
  subsistema: { id: 2, codigo: 'MOTOR', nombre: 'Motor' },
  exacto: true,
  nuncaRegistrado: false,
  ultimoKm: 62_400,
  ultimaFecha: '2025-03-14',
  proximoKm: 122_400,
  proximaFecha: '2029-03-14',
  faltanKm: 3_900,
  faltanDias: 900,
  vencido: false,
  progreso: 0.93,
  ...datos,
});

const proximos = (servicios: ProximoServicioDTO[] = [proximo()]) => ({ kmActual: 118_500, servicios });

afterEach(() => vi.restoreAllMocks());

describe('historial del taller (/taller/vehiculos/:id/historial)', () => {
  it('muestra la cabecera, la cronología de la más reciente a la más antigua y el responsable', async () => {
    simularApi({
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'MECANICO' });

    expect(await screen.findByRole('heading', { name: 'Volkswagen Gol Trend 2017' })).toBeInTheDocument();
    expect(
      screen.getByText(/Titular: Marcos Ledesma · 118\.500 km · 3 servicios registrados/),
    ).toBeInTheDocument();

    const cronologia = screen.getByRole('region', { name: 'Cronología de servicios' });
    const titulos = within(cronologia)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent);
    expect(titulos).toEqual([
      'Service de aceite y filtros',
      'Cambio de correa de distribución y tensores',
      'Amortiguadores delanteros',
    ]);
    expect(within(cronologia).getByText('02/07/2026')).toBeInTheDocument();
    expect(within(cronologia).getByText('113.000 km')).toBeInTheDocument();
    expect(within(cronologia).getByText(/· Diego Paz/)).toBeInTheDocument();
    expect(within(cronologia).getByText(/· Martín Gómez/)).toBeInTheDocument();
  });

  it('el primer servicio llega abierto, con los trabajos agrupados por subsistema', async () => {
    simularApi({
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'ADMIN' });

    const grupo = await screen.findByRole('region', { name: 'Mantenimiento' });
    expect(within(grupo).getByText('Aceite 5W-30 sintético (4 L)')).toBeInTheDocument();
    expect(within(grupo).getByText('Mano de obra: service')).toBeInTheDocument();
    const botones = screen.getAllByRole('button', { expanded: true });
    expect(botones).toHaveLength(1);
    // Los otros se abren con un clic.
    await userEvent.click(screen.getByRole('button', { name: /Cambio de correa de distribución/ }));
    expect(await screen.findByRole('region', { name: 'Motor' })).toBeVisible();
  });

  it('marca la garantía vigente con su fecha y la vencida como vencida', async () => {
    simularApi({
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'ADMIN' });

    expect(await screen.findAllByText('Garantía hasta 02/01/2027')).not.toHaveLength(0);
    expect(screen.getAllByText('Garantía vencida 14/03/2026')).not.toHaveLength(0);
  });

  it('próximos servicios: vencidos primero en tinta oscura, y aclara el match aproximado', async () => {
    simularApi({
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: {
        status: 200,
        body: proximos([
          proximo({
            intervaloId: 2,
            nombre: 'Service de aceite',
            vencido: true,
            faltanKm: -1_200,
            faltanDias: -10,
            progreso: 1,
            exacto: false,
          }),
          proximo({ intervaloId: 1 }),
          proximo({
            intervaloId: 3,
            nombre: 'Líquido de frenos',
            nuncaRegistrado: true,
            ultimoKm: null,
            proximoKm: null,
            faltanKm: null,
            faltanDias: null,
            progreso: null,
          }),
        ]),
      },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'ADMIN' });

    const tarjeta = await screen.findByRole('region', { name: 'Próximos servicios' });
    await within(tarjeta).findByText('Vencido');
    const nombres = within(tarjeta)
      .getAllByRole('listitem')
      .map((fila) => fila.querySelector('p')?.textContent);
    expect(nombres).toEqual(['Service de aceite', 'Correa de distribución', 'Líquido de frenos']);
    expect(within(tarjeta).getByText('Pasó por 1.200 km.')).toBeInTheDocument();
    expect(within(tarjeta).getByText(/Aproximado: se calculó por subsistema y texto/)).toBeInTheDocument();
    expect(within(tarjeta).getByText('Faltan 3.900 km · 900 días')).toBeInTheDocument();
    expect(within(tarjeta).getByText('Sin registros')).toBeInTheDocument();
    expect(within(tarjeta).getAllByRole('progressbar')).toHaveLength(2);
    expect(within(tarjeta).getByText(/Sin intervalo cargado, no hay sugerencia/)).toBeInTheDocument();
  });

  it('sin intervalos cargados lo dice, y el ADMIN ve el acceso al catálogo', async () => {
    simularApi({
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos([]) },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'ADMIN' });

    expect(
      await screen.findByText(/Todavía no hay intervalos de mantenimiento cargados/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Cargar intervalos' })).toHaveAttribute(
      'href',
      '/admin/catalogo/intervalos',
    );
  });

  it('el MECANICO no ve el acceso al catálogo ni agrega notas de corrección', async () => {
    simularApi({
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos([]) },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'MECANICO' });

    await screen.findByRole('heading', { name: 'Volkswagen Gol Trend 2017' });
    expect(screen.queryByRole('link', { name: 'Cargar intervalos' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Agregar nota de corrección' })).not.toBeInTheDocument();
  });

  it('Exportar PDF descarga el documento del vehículo', async () => {
    const crearUrl = vi.fn(() => 'blob:historial');
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crearUrl, revokeObjectURL: vi.fn() }));
    const clics = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const fetchFalso = vi.fn();
    simularApi({
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    const respuestaBase = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      if (url === '/api/v1/vehiculos/5/historial.pdf') {
        fetchFalso(url);
        return new Response(new Blob(['%PDF-1.7']), {
          status: 200,
          headers: { 'Content-Type': 'application/pdf' },
        });
      }
      return respuestaBase(url, init);
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'ADMIN' });

    await userEvent.click(await screen.findByRole('button', { name: 'Exportar PDF' }));

    await waitFor(() => expect(clics).toHaveBeenCalled());
    expect(fetchFalso).toHaveBeenCalledWith('/api/v1/vehiculos/5/historial.pdf');
    expect(crearUrl).toHaveBeenCalled();
  });

  it('cargando: esqueleto con aria-busy, sin pantalla en blanco', () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'ADMIN' });

    expect(screen.getByRole('status', { name: 'Cargando el historial' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
  });

  it('vacío: explica cuándo se completa y ofrece ir a las órdenes', async () => {
    simularApi({
      [HISTORIAL(5)]: { status: 200, body: historial({ servicios: [], kmActual: null }) },
      [PROXIMOS(5)]: { status: 200, body: proximos([]) },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'ADMIN' });

    expect(
      await screen.findByRole('heading', { name: 'Este vehículo aún no tiene servicios' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/se completa cuando se entrega la primera orden de trabajo/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver órdenes de trabajo' })).toHaveAttribute(
      'href',
      '/taller/ordenes',
    );
  });

  it('error: muestra code y X-Request-Id, y Reintentar vuelve a pedirlo', async () => {
    let intento = 0;
    simularApi({
      [HISTORIAL(5)]: () =>
        ++intento === 1
          ? { status: 500, body: { status: 500, code: 'ERROR_INTERNO', message: 'x', details: null } }
          : { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'ADMIN' });

    expect(
      await screen.findByRole('heading', { name: 'No pudimos cargar el historial' }),
    ).toBeInTheDocument();
    expect(screen.getByText('ERROR_INTERNO · X-Request-Id: req-de-prueba')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('heading', { name: 'Volkswagen Gol Trend 2017' })).toBeInTheDocument();
  });
});

describe('fotos y notas de corrección', () => {
  const conFotos = () =>
    historial({
      servicios: [
        servicio({
          totalAdjuntos: 2,
          trabajos: [
            {
              subsistema: { id: 1, codigo: 'MANTENIMIENTO', nombre: 'Mantenimiento' },
              items: [
                item({
                  adjuntos: [
                    foto({ id: 1 }),
                    foto({
                      id: 2,
                      tipo: 'FOTO_DESPUES',
                      url: 'https://almacenamiento.test/foto-2.jpg?firma=def',
                    }),
                  ],
                  notasCorreccion: [
                    {
                      id: 9,
                      otItemId: 10,
                      texto: 'Eran 4,5 litros de aceite.',
                      creadoEn: '2026-07-10T15:00:00.000Z',
                    },
                  ],
                }),
              ],
            },
          ],
        }),
      ],
    });

  it('la nota de corrección se lee junto al original y la galería cuenta las fotos', async () => {
    simularApi({
      [HISTORIAL(5)]: { status: 200, body: conFotos() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'MECANICO' });

    expect(await screen.findByText('Aceite 5W-30 sintético (4 L)')).toBeInTheDocument();
    expect(screen.getByText('Nota de corrección · 10/07/2026:')).toBeInTheDocument();
    expect(screen.getByText(/Eran 4,5 litros de aceite\./)).toBeInTheDocument();
    expect(screen.getByText('2 fotos adjuntas')).toBeInTheDocument();
  });

  it('abre la foto en un visor, navega con los botones y cierra', async () => {
    simularApi({
      [HISTORIAL(5)]: { status: 200, body: conFotos() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'MECANICO' });

    await userEvent.click(
      await screen.findByRole('button', { name: 'Ver la foto antes de Aceite 5W-30 sintético (4 L)' }),
    );
    const visor = await screen.findByRole('dialog');
    expect(within(visor).getByRole('img', { name: 'Antes: Aceite 5W-30 sintético (4 L)' })).toHaveAttribute(
      'src',
      'https://almacenamiento.test/foto-1.jpg?firma=abc',
    );
    expect(within(visor).getByText(/1 de 2/)).toBeInTheDocument();

    await userEvent.click(within(visor).getByRole('button', { name: 'Foto siguiente' }));
    expect(
      within(visor).getByRole('img', { name: 'Después: Aceite 5W-30 sintético (4 L)' }),
    ).toBeInTheDocument();
    expect(within(visor).getByText(/2 de 2/)).toBeInTheDocument();

    await userEvent.click(within(visor).getByRole('button', { name: 'Cerrar la foto' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('si la URL firmada venció, el visor lo explica y permite actualizar', async () => {
    const fetchFalso = simularApi({
      [HISTORIAL(5)]: { status: 200, body: conFotos() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'MECANICO' });

    await userEvent.click(await screen.findByRole('button', { name: /Ver la foto antes/ }));
    const visor = await screen.findByRole('dialog');
    const imagen = within(visor).getByRole('img');
    imagen.dispatchEvent(new Event('error'));

    expect(await within(visor).findByText(/el enlace venció/)).toBeInTheDocument();
    const antes = fetchFalso.mock.calls.filter(([url]) => url === '/api/v1/vehiculos/5/historial').length;
    await userEvent.click(within(visor).getByRole('button', { name: 'Actualizar' }));
    await waitFor(() =>
      expect(
        fetchFalso.mock.calls.filter(([url]) => url === '/api/v1/vehiculos/5/historial').length,
      ).toBeGreaterThan(antes),
    );
  });

  it('el ADMIN agrega una nota de corrección sobre el ítem', async () => {
    const fetchFalso = simularApi({
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
      'POST /api/v1/ordenes-trabajo/118/items/10/notas-correccion': {
        status: 201,
        body: { id: 1, otItemId: 10, texto: 'Eran 4,5 litros.', creadoEn: '2026-07-10T15:00:00.000Z' },
      },
    });
    renderizarEn('/taller/vehiculos/5/historial', { sesion: 'ADMIN' });

    const botones = await screen.findAllByRole('button', { name: 'Agregar nota de corrección' });
    await userEvent.click(botones[0] as HTMLElement);
    const dialogo = within(await screen.findByRole('dialog', { name: 'Nota de corrección' }));
    await userEvent.click(dialogo.getByRole('button', { name: 'Agregar nota' }));
    expect(await dialogo.findByText('Este campo es obligatorio.')).toBeInTheDocument();
    await userEvent.type(dialogo.getByLabelText('Qué hay que corregir o aclarar'), '  Eran 4,5 litros.  ');
    await userEvent.click(dialogo.getByRole('button', { name: 'Agregar nota' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Nota de corrección' })).not.toBeInTheDocument(),
    );
    expect(bodyEnviado(fetchFalso, 'POST /api/v1/ordenes-trabajo/118/items/10/notas-correccion')).toEqual({
      texto: 'Eran 4,5 litros.',
    });
    expect(await screen.findByText('Nota de corrección agregada.')).toBeInTheDocument();
  });
});

describe('historial del cliente (/cliente/historial)', () => {
  const vehiculo = (id: number, patente: string): VehiculoDTO => ({
    id,
    patente,
    vin: null,
    nroMotor: null,
    marca: 'Volkswagen',
    modelo: 'Gol Trend',
    anio: 2017,
    titular: { clienteId: 7, nombre: 'Marcos', apellido: 'Ledesma' },
    kmActual: 118_500,
    resumenHistorial: { otsEntregadas: 3, ultimaEntregaEn: '2026-07-02T15:00:00.000Z' },
    historialTitularidad: [],
    creadoEn: '2026-01-01T12:00:00Z',
    actualizadoEn: '2026-01-01T12:00:00Z',
  });

  it('en el celular: todos los servicios abiertos, "realizado por el taller" y la garantía sin fecha', async () => {
    simularAncho('movil');
    simularApi({
      'GET /api/v1/clientes/7/vehiculos': { status: 200, body: [vehiculo(5, 'AB123CD')] },
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    renderizarEn('/cliente/historial', { sesion: 'CLIENTE' });

    expect((await screen.findAllByText(/· realizado por el taller/)).length).toBe(3);
    // El cliente nunca ve el nombre del responsable (H-4 lo decide la API; la UI tampoco lo muestra).
    expect(screen.queryByText(/Diego Paz/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Titular:/)).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { expanded: true })).toHaveLength(3);
    expect(screen.getByText('Garantía vigente')).toBeInTheDocument();
    expect(screen.getByText('Garantía vencida')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Exportar PDF' })).toBeInTheDocument();
  });

  it('con dos vehículos permite pasar de uno al otro', async () => {
    simularApi({
      'GET /api/v1/clientes/7/vehiculos': {
        status: 200,
        body: [vehiculo(5, 'AB123CD'), vehiculo(6, 'AG907MN')],
      },
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
      [HISTORIAL(6)]: {
        status: 200,
        body: historial({
          vehiculo: { id: 6, patente: 'AG907MN', marca: 'Fiat', modelo: 'Cronos', anio: 2021 },
          servicios: [servicio({ otId: 200, motivoIngreso: 'Revisión de frenos' })],
        }),
      },
      [PROXIMOS(6)]: { status: 200, body: proximos([]) },
    });
    renderizarEn('/cliente/historial', { sesion: 'CLIENTE' });

    expect(await screen.findByRole('heading', { name: 'Volkswagen Gol Trend 2017' })).toBeInTheDocument();
    const selector = screen.getByRole('group', { name: 'Elegir vehículo' });
    expect(within(selector).getByRole('button', { name: 'AB123CD', pressed: true })).toBeInTheDocument();
    await userEvent.click(within(selector).getByRole('button', { name: 'AG907MN' }));

    expect(await screen.findByRole('heading', { name: 'Fiat Cronos 2021' })).toBeInTheDocument();
    expect(screen.getByText('Revisión de frenos')).toBeInTheDocument();
  });

  it('sin vehículos invita a ir a Mis vehículos', async () => {
    simularApi({ 'GET /api/v1/clientes/7/vehiculos': { status: 200, body: [] } });
    renderizarEn('/cliente/historial', { sesion: 'CLIENTE' });

    expect(await screen.findByRole('heading', { name: 'Todavía no tenés vehículos' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ir a mis vehículos' })).toHaveAttribute(
      'href',
      '/cliente/vehiculos',
    );
  });

  it('la ruta /cliente/vehiculos/:id/historial muestra el mismo historial', async () => {
    simularApi({
      'GET /api/v1/clientes/7/vehiculos': { status: 200, body: [vehiculo(5, 'AB123CD')] },
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    renderizarEn('/cliente/vehiculos/5/historial', { sesion: 'CLIENTE' });

    expect(await screen.findByText('Service de aceite y filtros')).toBeInTheDocument();
  });
});

describe('historial del taller: elegir el vehículo (/taller/historial)', () => {
  it('busca por patente y abre su historial', async () => {
    simularApi({
      'GET /api/v1/vehiculos?patente=AB123CD': {
        status: 200,
        body: {
          id: 5,
          patente: 'AB123CD',
          vin: null,
          nroMotor: null,
          marca: 'Volkswagen',
          modelo: 'Gol Trend',
          anio: 2017,
          titular: null,
          kmActual: null,
          resumenHistorial: { otsEntregadas: 0, ultimaEntregaEn: null },
          historialTitularidad: [],
          creadoEn: '2026-01-01T12:00:00Z',
          actualizadoEn: '2026-01-01T12:00:00Z',
        },
      },
      [HISTORIAL(5)]: { status: 200, body: historial() },
      [PROXIMOS(5)]: { status: 200, body: proximos() },
    });
    const { router } = renderizarEn('/taller/historial', { sesion: 'MECANICO' });

    await userEvent.type(await screen.findByLabelText('Patente del vehículo'), 'ab 123 cd');
    await userEvent.click(screen.getByRole('button', { name: 'Ver historial' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/taller/vehiculos/5/historial'));
    expect(await screen.findByRole('heading', { name: 'Volkswagen Gol Trend 2017' })).toBeInTheDocument();
  });
});
