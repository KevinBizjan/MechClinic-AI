import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LayoutDashboard } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import { CargandoPanel } from '../EstadoCargando';
import { EstadoError } from '../EstadoError';
import { EstadoVacio } from '../EstadoVacio';

describe('EstadoError', () => {
  it('muestra el code y el X-Request-Id, y reintenta', async () => {
    const onReintentar = vi.fn();
    render(
      <EstadoError
        titulo="No pudimos cargar el panel"
        code="ERROR_INTERNO"
        requestId="8f2c1a94"
        onReintentar={onReintentar}
      />,
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('ERROR_INTERNO · X-Request-Id: 8f2c1a94')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(onReintentar).toHaveBeenCalledOnce();
  });

  it('sin requestId (no llegó al servidor) muestra sólo el code', () => {
    render(<EstadoError titulo="Sin conexión" code="SIN_CONEXION" onReintentar={() => undefined} />);
    expect(screen.getByText('SIN_CONEXION')).toBeInTheDocument();
  });
});

describe('EstadoVacio', () => {
  it('sin acción no muestra botones', () => {
    render(<EstadoVacio icono={LayoutDashboard} titulo="Todavía no hay actividad hoy" texto="…" />);
    expect(screen.getByRole('heading', { name: 'Todavía no hay actividad hoy' })).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('CargandoPanel', () => {
  it('se anuncia como carga en curso', () => {
    render(<CargandoPanel />);
    expect(screen.getByRole('status', { name: 'Cargando el panel' })).toHaveAttribute('aria-busy', 'true');
  });
});
