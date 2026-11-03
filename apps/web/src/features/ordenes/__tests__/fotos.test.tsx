import type { AdjuntoDTO, OrdenTrabajoDetalleDTO, OtItemDTO, OtItemsDTO } from '@taller/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Toaster } from '@/components/ui/sonner';
import { guardarSesion } from '@/lib/sesion';
import { simularApi } from '@/test/api-falsa';
import { sesionDe } from '@/test/renderizar';
import { FotosDelItem } from '../components/FotosDelItem';
import { ModalDetalleOt } from '../components/ModalDetalleOt';

// M6-P7: observaciones y fotos por ítem (dialogos/fotos-tablet.png y fotos-tablet-errores.png), y la pestaña
// Consumos del detalle de la OT que abre esa pantalla.

const reducirFoto = vi.hoisted(() => vi.fn());
vi.mock('@/lib/imagenes', async (original) => ({
  ...(await original<typeof import('@/lib/imagenes')>()),
  reducirFoto,
}));

const ITEMS = 'GET /api/v1/ordenes-trabajo/140/items';
const ADJUNTOS = (itemId: number) => `GET /api/v1/ordenes-trabajo/140/items/${itemId}/adjuntos`;

const ot = (datos: Partial<OrdenTrabajoDetalleDTO> = {}): OrdenTrabajoDetalleDTO => ({
  id: 140,
  estado: 'EN_REPARACION',
  estadoVisible: 'EN_REPARACION',
  vehiculo: { id: 9, patente: 'AD560QR', marca: 'Chevrolet', modelo: 'Cruze' },
  cliente: { id: 7, nombre: 'Julián', apellido: 'Acosta' },
  presupuestoVigenteId: null,
  turnoId: null,
  mecanicoId: 2,
  kmIngreso: 87_300,
  motivoIngreso: 'El embrague patina en subida',
  diagnostico: null,
  observaciones: null,
  ingresadoEn: '2026-09-14T13:00:00.000Z',
  finalizadoEn: null,
  entregadoEn: null,
  creadoPor: 1,
  creadoEn: '2026-09-14T13:00:00.000Z',
  actualizadoEn: '2026-09-14T13:00:00.000Z',
  historialEstados: [],
  estadoMotor: null,
  ...datos,
});

const item = (datos: Partial<OtItemDTO> = {}): OtItemDTO => ({
  id: 1,
  otId: 140,
  subsistema: { id: 3, codigo: 'TRANSMISION', nombre: 'Transmisión' },
  tipo: 'REPUESTO',
  descripcion: 'Kit de embrague (disco, plato y rodamiento)',
  cantidad: '1.00',
  garantiaMeses: null,
  garantiaKm: null,
  adjuntosCount: 3,
  ...datos,
});

const items = (datos: Partial<OtItemsDTO> = {}): OtItemsDTO => ({
  otEstado: 'EN_REPARACION',
  editable: true,
  items: [
    item(),
    item({
      id: 2,
      tipo: 'MANO_OBRA',
      descripcion: 'Mano de obra: desarme de caja y montaje',
      cantidad: '4.50',
      adjuntosCount: 0,
    }),
    item({ id: 3, descripcion: 'Aceite de caja de cambios', adjuntosCount: 1 }),
  ],
  ...datos,
});

const foto = (id: number, tipo: AdjuntoDTO['tipo']): AdjuntoDTO => ({
  id,
  otItemId: 1,
  tipo,
  contentType: 'image/jpeg',
  tamanioBytes: 1000,
  descripcion: null,
  url: `https://almacenamiento.test/${id}.jpg?firma=x`,
  urlVenceEn: '2026-09-14T13:05:00.000Z',
  creadoEn: '2026-09-14T13:00:00.000Z',
});

/** XMLHttpRequest de mentira: deja inspeccionar lo enviado y simular el avance y la respuesta. */
class XhrFalso {
  static instancias: XhrFalso[] = [];
  upload: {
    onprogress: ((evento: { lengthComputable: boolean; loaded: number; total: number }) => void) | null;
  } = {
    onprogress: null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onabort: (() => void) | null = null;
  status = 0;
  responseText = '';
  metodo = '';
  url = '';
  cabeceras: Record<string, string> = {};
  cuerpo: FormData | null = null;

  open(metodo: string, url: string) {
    this.metodo = metodo;
    this.url = url;
  }
  setRequestHeader(clave: string, valor: string) {
    this.cabeceras[clave] = valor;
  }
  getResponseHeader(clave: string) {
    return clave === 'X-Request-Id' ? 'req-de-prueba' : null;
  }
  send(cuerpo: FormData) {
    this.cuerpo = cuerpo;
    XhrFalso.instancias.push(this);
  }
  abort() {
    this.onabort?.();
  }
  avanzar(loaded: number, total: number) {
    this.upload.onprogress?.({ lengthComputable: true, loaded, total });
  }
  responder(status: number, cuerpo: unknown) {
    this.status = status;
    this.responseText = JSON.stringify(cuerpo);
    this.onload?.();
  }
}

const imagen = (nombre = 'IMG_2041.jpg', bytes = 2048, tipo = 'image/jpeg') =>
  new File([new Uint8Array(bytes)], nombre, { type: tipo });

function renderizarPantalla(detalle = ot()) {
  guardarSesion(sesionDe('MECANICO'));
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <FotosDelItem ot={detalle} itemInicial={1} onCerrar={() => {}} />
      <Toaster />
    </QueryClientProvider>,
  );
}

const errorApi = (status: number, code: string, message: string) => ({
  status,
  body: { status, code, message, details: null },
});

beforeEach(() => {
  XhrFalso.instancias = [];
  vi.stubGlobal('XMLHttpRequest', XhrFalso);
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:vista'), revokeObjectURL: vi.fn() }),
  );
  reducirFoto.mockReset();
});

async function elegirDeLaGaleria(archivo: File, opciones: { applyAccept?: boolean } = {}) {
  const entrada = await screen.findByLabelText('Elegir fotos de la galería');
  await userEvent.setup({ applyAccept: opciones.applyAccept ?? true }).upload(entrada, archivo);
}

describe('pantalla de fotos de un ítem (tablet)', () => {
  it('muestra los ítems con su cantidad de fotos, las observaciones y las fotos guardadas', async () => {
    simularApi({
      [ITEMS]: { status: 200, body: items() },
      [ADJUNTOS(1)]: {
        status: 200,
        body: [foto(1, 'FOTO_ANTES'), foto(2, 'FOTO_PIEZA'), foto(3, 'FOTO_DESPUES')],
      },
    });
    renderizarPantalla();

    expect(await screen.findByText('OT-000140 · Chevrolet Cruze')).toBeInTheDocument();
    expect(screen.getByText('Consumos y fotos por ítem')).toBeInTheDocument();
    expect(screen.getByText('AD560QR')).toBeInTheDocument();

    const lista = await screen.findByRole('navigation', { name: 'Ítems de la orden' });
    expect(within(lista).getByRole('button', { name: /Kit de embrague/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
    expect(within(lista).getByText('3 fotos')).toBeInTheDocument();
    expect(within(lista).getByText('0 fotos')).toBeInTheDocument();

    expect(screen.getByText('OT abierta: se puede editar')).toBeInTheDocument();
    expect(screen.getByLabelText('Observaciones del ítem', { selector: 'textarea' })).toHaveValue(
      'Kit de embrague (disco, plato y rodamiento)',
    );
    expect(await screen.findByText('3 guardadas · JPG, PNG o WebP · hasta 5 MB')).toBeInTheDocument();
    for (const etiqueta of ['Antes', 'Pieza', 'Después'])
      expect(screen.getByText(etiqueta)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sacar foto' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Elegir de la galería' })).toBeInTheDocument();
  });

  it('la cámara se pide con capture: abre la cámara trasera de la tablet', async () => {
    simularApi({ [ITEMS]: { status: 200, body: items() }, [ADJUNTOS(1)]: { status: 200, body: [] } });
    renderizarPantalla();

    const camara = await screen.findByLabelText('Sacar foto con la cámara');
    expect(camara).toHaveAttribute('accept', 'image/*');
    expect(camara).toHaveAttribute('capture', 'environment');
  });

  it('guarda las observaciones y ya no ofrece guardar sin cambios', async () => {
    let cuerpo: unknown;
    simularApi({
      [ITEMS]: { status: 200, body: items() },
      [ADJUNTOS(1)]: { status: 200, body: [] },
      'PATCH /api/v1/ordenes-trabajo/140/items/1': (init) => {
        cuerpo = JSON.parse(String(init.body));
        return { status: 200, body: item({ descripcion: 'Disco con desgaste dispar' }) };
      },
    });
    renderizarPantalla();

    const guardar = await screen.findByRole('button', { name: 'Guardar observaciones' });
    expect(guardar).toBeDisabled();
    const campo = screen.getByLabelText('Observaciones del ítem', { selector: 'textarea' });
    await userEvent.clear(campo);
    await userEvent.type(campo, '  Disco con desgaste dispar  ');
    await userEvent.click(guardar);

    expect(await screen.findByText('Observaciones guardadas.')).toBeInTheDocument();
    expect(cuerpo).toEqual({ descripcion: 'Disco con desgaste dispar' });
  });

  it('sube una foto: elige el tipo, muestra el progreso y la marca como subida', async () => {
    let subida = false;
    simularApi({
      [ITEMS]: { status: 200, body: items() },
      [ADJUNTOS(1)]: () => ({ status: 200, body: subida ? [foto(7, 'FOTO_PIEZA')] : [] }),
    });
    renderizarPantalla();

    await elegirDeLaGaleria(imagen('IMG_2042.jpg', 3 * 1024));
    const entrada = (await screen.findByText('IMG_2042.jpg')).closest('li') as HTMLElement;
    expect(within(entrada).getByText('3 KB · Lista para subir')).toBeInTheDocument();
    await userEvent.click(within(entrada).getByRole('button', { name: 'Pieza' }));
    expect(within(entrada).getByRole('button', { name: 'Pieza', pressed: true })).toBeInTheDocument();
    await userEvent.click(within(entrada).getByRole('button', { name: 'Subir' }));

    await waitFor(() => expect(XhrFalso.instancias).toHaveLength(1));
    const xhr = XhrFalso.instancias[0] as XhrFalso;
    expect(xhr.metodo).toBe('POST');
    expect(xhr.url).toBe('/api/v1/ordenes-trabajo/140/items/1/adjuntos');
    expect(xhr.cabeceras.Authorization).toBe('Bearer token-MECANICO');
    expect(xhr.cabeceras).not.toHaveProperty('Content-Type');
    expect(xhr.cuerpo?.get('tipo')).toBe('FOTO_PIEZA');
    expect(((xhr.cuerpo as FormData).get('archivo') as File).name).toBe('IMG_2042.jpg');

    xhr.avanzar(62, 100);
    expect(await within(entrada).findByText('3 KB · Subiendo 62 %')).toBeInTheDocument();
    expect(within(entrada).getByRole('progressbar', { name: 'Subiendo IMG_2042.jpg' })).toHaveAttribute(
      'aria-valuenow',
      '62',
    );

    subida = true;
    xhr.responder(201, foto(7, 'FOTO_PIEZA'));
    expect(await within(entrada).findByText('3 KB · Subida')).toBeInTheDocument();
    expect(within(entrada).getByRole('img', { name: 'Subida' })).toBeInTheDocument();
    // La foto guardada se suma a la grilla.
    expect(await screen.findByText('1 guardada · JPG, PNG o WebP · hasta 5 MB')).toBeInTheDocument();
  });

  it('una imagen de más de 5 MB se rechaza antes de subir, con "Reducir y reintentar"', async () => {
    simularApi({ [ITEMS]: { status: 200, body: items() }, [ADJUNTOS(1)]: { status: 200, body: [] } });
    renderizarPantalla();

    await elegirDeLaGaleria(imagen('IMG_2043.jpg', 6 * 1024 * 1024));

    const entrada = (await screen.findByText('IMG_2043.jpg')).closest('li') as HTMLElement;
    expect(within(entrada).getByText(/La imagen supera los 5 MB/)).toBeInTheDocument();
    expect(within(entrada).queryByRole('button', { name: 'Subir' })).not.toBeInTheDocument();
    expect(XhrFalso.instancias).toHaveLength(0);

    reducirFoto.mockResolvedValue(new Blob([new Uint8Array(1024 * 1024)], { type: 'image/jpeg' }));
    await userEvent.click(within(entrada).getByRole('button', { name: 'Reducir y reintentar' }));

    await waitFor(() => expect(XhrFalso.instancias).toHaveLength(1));
    const enviada = XhrFalso.instancias[0] as XhrFalso;
    expect(((enviada.cuerpo as FormData).get('archivo') as File).size).toBe(1024 * 1024);
  });

  it('si no se puede reducir, lo dice y no sube nada', async () => {
    simularApi({ [ITEMS]: { status: 200, body: items() }, [ADJUNTOS(1)]: { status: 200, body: [] } });
    renderizarPantalla();
    reducirFoto.mockResolvedValue(null);

    await elegirDeLaGaleria(imagen('IMG_9.jpg', 6 * 1024 * 1024));
    await userEvent.click(await screen.findByRole('button', { name: 'Reducir y reintentar' }));

    expect(await screen.findByText(/No pudimos reducir la imagen/)).toBeInTheDocument();
    expect(XhrFalso.instancias).toHaveLength(0);
  });

  it('un archivo que no es JPG, PNG ni WebP se rechaza sin ofrecer reintentar', async () => {
    simularApi({ [ITEMS]: { status: 200, body: items() }, [ADJUNTOS(1)]: { status: 200, body: [] } });
    renderizarPantalla();

    await elegirDeLaGaleria(imagen('informe.pdf', 1024, 'application/pdf'), { applyAccept: false });

    const entrada = (await screen.findByText('informe.pdf')).closest('li') as HTMLElement;
    expect(within(entrada).getByText(/Sólo se aceptan imágenes JPG, PNG o WebP\./)).toBeInTheDocument();
    expect(
      within(entrada).queryByRole('button', { name: /Subir|Reintentar|Reducir/ }),
    ).not.toBeInTheDocument();
    expect(within(entrada).getByRole('button', { name: 'Quitar' })).toBeInTheDocument();
  });

  it('un rechazo del servidor por tamaño ofrece reducir; uno por límite de fotos no ofrece reintentar', async () => {
    simularApi({ [ITEMS]: { status: 200, body: items() }, [ADJUNTOS(1)]: { status: 200, body: [] } });
    renderizarPantalla();

    await elegirDeLaGaleria(imagen('IMG_A.jpg'));
    const a = (await screen.findByText('IMG_A.jpg')).closest('li') as HTMLElement;
    await userEvent.click(within(a).getByRole('button', { name: 'Subir' }));
    await waitFor(() => expect(XhrFalso.instancias).toHaveLength(1));
    XhrFalso.instancias[0]?.responder(413, {
      status: 413,
      code: 'ARCHIVO_DEMASIADO_GRANDE',
      message: 'El archivo supera los 5 MB.',
      details: null,
    });
    expect(await within(a).findByText(/El archivo supera los 5 MB\./)).toBeInTheDocument();
    expect(within(a).getByRole('button', { name: 'Reducir y reintentar' })).toBeInTheDocument();

    await elegirDeLaGaleria(imagen('IMG_B.jpg'));
    const b = (await screen.findByText('IMG_B.jpg')).closest('li') as HTMLElement;
    await userEvent.click(within(b).getByRole('button', { name: 'Subir' }));
    await waitFor(() => expect(XhrFalso.instancias).toHaveLength(2));
    XhrFalso.instancias[1]?.responder(422, {
      status: 422,
      code: 'LIMITE_ADJUNTOS',
      message: 'Un ítem admite hasta 10 fotos.',
      details: null,
    });
    expect(await within(b).findByText(/Un ítem admite hasta 10 fotos\./)).toBeInTheDocument();
    expect(within(b).queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
  });

  it('un error de red se puede reintentar', async () => {
    simularApi({ [ITEMS]: { status: 200, body: items() }, [ADJUNTOS(1)]: { status: 200, body: [] } });
    renderizarPantalla();

    await elegirDeLaGaleria(imagen('IMG_C.jpg'));
    const entrada = (await screen.findByText('IMG_C.jpg')).closest('li') as HTMLElement;
    await userEvent.click(within(entrada).getByRole('button', { name: 'Subir' }));
    await waitFor(() => expect(XhrFalso.instancias).toHaveLength(1));
    XhrFalso.instancias[0]?.onerror?.();

    expect(await within(entrada).findByText(/No pudimos conectar con el servidor/)).toBeInTheDocument();
    await userEvent.click(within(entrada).getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(XhrFalso.instancias).toHaveLength(2));
  });

  it('con la OT entregada es sólo lectura: sin cámara, sin galería y sin guardar', async () => {
    simularApi({
      [ITEMS]: { status: 200, body: items({ otEstado: 'ENTREGADO', editable: false }) },
      [ADJUNTOS(1)]: { status: 200, body: [] },
    });
    renderizarPantalla(ot({ estado: 'ENTREGADO', estadoVisible: 'ENTREGADO' }));

    expect(await screen.findByText('OT cerrada: sólo lectura')).toBeInTheDocument();
    expect(screen.getByLabelText('Observaciones del ítem', { selector: 'textarea' })).toHaveAttribute(
      'readonly',
    );
    expect(screen.queryByRole('button', { name: 'Sacar foto' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Guardar observaciones' })).not.toBeInTheDocument();
    expect(screen.getByText(/La orden ya no admite fotos nuevas/)).toBeInTheDocument();
  });

  it('error al cargar los ítems: code, X-Request-Id y Reintentar', async () => {
    let intento = 0;
    simularApi({
      [ITEMS]: () => (++intento === 1 ? errorApi(500, 'ERROR_INTERNO', 'x') : { status: 200, body: items() }),
      [ADJUNTOS(1)]: { status: 200, body: [] },
    });
    renderizarPantalla();

    expect(await screen.findByRole('heading', { name: 'No pudimos cargar los ítems' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('Observaciones del ítem', { selector: 'h3' })).toBeInTheDocument();
  });
});

describe('pestaña Consumos del detalle de la OT', () => {
  function renderizarModal() {
    guardarSesion(sesionDe('MECANICO'));
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <ModalDetalleOt otId={140} onCerrar={() => {}} />
        </MemoryRouter>
        <Toaster />
      </QueryClientProvider>,
    );
  }

  it('lista los consumos con sus fotos y abre la pantalla de fotos del ítem', async () => {
    simularApi({
      'GET /api/v1/ordenes-trabajo/140': { status: 200, body: ot() },
      [ITEMS]: { status: 200, body: items() },
      [ADJUNTOS(3)]: { status: 200, body: [] },
    });
    renderizarModal();

    await userEvent.click(await screen.findByRole('tab', { name: 'Consumos' }));
    const tabla = await screen.findByRole('table');
    expect(within(tabla).getByText('Kit de embrague (disco, plato y rodamiento)')).toBeInTheDocument();
    expect(within(tabla).getByText('4,5 h')).toBeInTheDocument();

    await userEvent.click(
      within(tabla).getByRole('button', { name: 'Fotos y observaciones de Aceite de caja de cambios' }),
    );
    // La pantalla abre sobre el ítem elegido.
    const pantalla = await screen.findByRole('dialog', { name: /OT-000140 · Chevrolet Cruze/ });
    expect(within(pantalla).getByRole('button', { name: /Aceite de caja de cambios/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  it('sin ítems cargados mantiene el estado vacío', async () => {
    simularApi({
      'GET /api/v1/ordenes-trabajo/140': { status: 200, body: ot() },
      [ITEMS]: { status: 200, body: items({ items: [] }) },
    });
    renderizarModal();

    await userEvent.click(await screen.findByRole('tab', { name: 'Consumos' }));
    expect(await screen.findByRole('heading', { name: 'Sin consumos cargados' })).toBeInTheDocument();
  });
});
