import type { OrdenTrabajoDetalleDTO, PresupuestoDetalleDTO } from '@taller/shared';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { simularApi } from '@/test/api-falsa';
import { renderizarEn } from '@/test/renderizar';

const ISO = '2030-01-07T10:00:00.000Z';

const presupuesto = (estado: PresupuestoDetalleDTO['estado']): PresupuestoDetalleDTO => ({
  id: 5,
  otId: 2,
  mecanicoId: 2,
  estado,
  observaciones: null,
  emitidoEn: ISO,
  validoHasta: '2030-01-20',
  respondidoEn: null,
  respondidoPor: null,
  creadoEn: ISO,
  actualizadoEn: ISO,
  renglones: [],
  totales: {
    totalGeneral: '0.00',
    totalRojo: '0.00',
    totalAmarillo: '0.00',
    totalVerde: '0.00',
    totalRepuestos: '0.00',
    totalManoObra: '0.00',
    totalAprobado: '0.00',
  },
});

const ot: OrdenTrabajoDetalleDTO = {
  id: 2,
  estado: 'PENDIENTE',
  estadoVisible: 'PRESUPUESTADO',
  vehiculo: { id: 11, patente: 'AB123CD', marca: 'Volkswagen', modelo: 'Gol Trend' },
  cliente: { id: 7, nombre: 'Marcos', apellido: 'Ledesma' },
  presupuestoVigenteId: 5,
  turnoId: null,
  mecanicoId: 2,
  kmIngreso: 118500,
  motivoIngreso: 'Ruido al frenar',
  diagnostico: null,
  observaciones: null,
  ingresadoEn: ISO,
  finalizadoEn: null,
  entregadoEn: null,
  creadoPor: 1,
  creadoEn: ISO,
  actualizadoEn: ISO,
  historialEstados: [],
  estadoMotor: null,
};

const rutas = (estado: PresupuestoDetalleDTO['estado']) => ({
  'GET /api/v1/presupuestos/5': { status: 200, body: presupuesto(estado) },
  'GET /api/v1/ordenes-trabajo/2': { status: 200, body: ot },
});

describe('Anular un presupuesto emitido', () => {
  it('pide confirmación, anula y deja el presupuesto sin validez', async () => {
    const fetchFalso = simularApi({
      ...rutas('EMITIDO'),
      'POST /api/v1/presupuestos/5/anular': { status: 200, body: presupuesto('ANULADO') },
    });
    renderizarEn('/taller/presupuestos/5', { sesion: 'MECANICO' });

    await userEvent.click(await screen.findByRole('button', { name: 'Anular presupuesto' }));
    expect(await screen.findByRole('alertdialog', { name: '¿Anular este presupuesto?' })).toBeVisible();
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Anular presupuesto' }).at(-1) as HTMLElement,
    );

    await waitFor(() =>
      expect(fetchFalso).toHaveBeenCalledWith('/api/v1/presupuestos/5/anular', expect.anything()),
    );
    expect(await screen.findByText(/Presupuesto anulado: ya no tiene validez/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Anular presupuesto' })).not.toBeInTheDocument();
  });

  it('cancelar la confirmación no anula nada', async () => {
    const fetchFalso = simularApi(rutas('EMITIDO'));
    renderizarEn('/taller/presupuestos/5', { sesion: 'ADMIN' });

    await userEvent.click(await screen.findByRole('button', { name: 'Anular presupuesto' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));

    expect(fetchFalso).not.toHaveBeenCalledWith('/api/v1/presupuestos/5/anular', expect.anything());
  });

  it('un presupuesto ya respondido no se puede anular', async () => {
    simularApi(rutas('APROBADO'));
    renderizarEn('/taller/presupuestos/5', { sesion: 'MECANICO' });

    expect(await screen.findByText(/Presupuesto respondido por el cliente/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Anular presupuesto' })).not.toBeInTheDocument();
  });
});
