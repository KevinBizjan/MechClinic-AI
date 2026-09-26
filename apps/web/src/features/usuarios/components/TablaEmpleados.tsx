import type { EmpleadoDTO } from '@taller/shared';
import { type ColumnDef, flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table';
import { useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { iniciales } from '@/features/auth/components/MenuUsuario';
import { formatearUltimoAcceso } from '@/lib/fechas';
import { cn } from '@/lib/utils';
import { nombreCompleto } from './DialogoEmpleado';

interface TablaEmpleadosProps {
  empleados: EmpleadoDTO[];
  idPropio: number;
  onEditar: (empleado: EmpleadoDTO) => void;
  onCambiarActivo: (empleado: EmpleadoDTO) => void;
}

const Pastilla = ({ className, children }: { className: string; children: string }) => (
  <span className={cn('inline-flex rounded-full px-3 py-1 text-[12.5px] font-semibold', className)}>
    {children}
  </span>
);

/** Tabla de empleados (app/usuarios.png) sobre TanStack Table, el Data Table de shadcn (docs/01). */
export function TablaEmpleados({ empleados, idPropio, onEditar, onCambiarActivo }: TablaEmpleadosProps) {
  const columnas = useMemo<ColumnDef<EmpleadoDTO>[]>(
    () => [
      {
        id: 'empleado',
        header: 'Empleado',
        cell: ({ row: { original: e } }) => (
          <div className="flex items-center gap-3">
            <span
              className={cn(
                'grid size-[38px] shrink-0 place-items-center rounded-full text-[13px] font-bold',
                e.activo ? 'bg-aviso text-white' : 'bg-segmentado text-ink-2',
              )}
              aria-hidden="true"
            >
              {iniciales(e.nombre, e.apellido)}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-semibold text-ink">{nombreCompleto(e)}</span>
              <span className="block truncate text-[13px] text-ink-2">{e.email}</span>
            </span>
          </div>
        ),
      },
      {
        id: 'rol',
        header: 'Rol',
        cell: ({ row: { original: e } }) =>
          e.rol === 'ADMIN' ? (
            <Pastilla className="bg-aviso text-white">Admin</Pastilla>
          ) : (
            <Pastilla className="bg-brand-soft-2 text-brand-hover">Mecánico</Pastilla>
          ),
      },
      {
        id: 'estado',
        header: 'Estado',
        cell: ({ row: { original: e } }) =>
          e.activo ? (
            <Pastilla className="bg-cuenta-activa text-cuenta-activa-texto">Activo</Pastilla>
          ) : (
            <Pastilla className="bg-cuenta-inactiva text-cuenta-inactiva-texto">Inactivo</Pastilla>
          ),
      },
      {
        id: 'ultimoAcceso',
        header: 'Último acceso',
        cell: ({ row: { original: e } }) => (
          <span className="text-ink-2">{formatearUltimoAcceso(e.ultimoLoginEn)}</span>
        ),
      },
      {
        id: 'acciones',
        header: () => <span className="block text-right">Acciones</span>,
        cell: ({ row: { original: e } }) => {
          const propio = e.id === idPropio;
          return (
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onEditar(e)}
                aria-label={`Editar a ${nombreCompleto(e)}`}
              >
                Editar
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={propio}
                // El motivo queda a la vista (design-tokens §4 "Deshabilitado").
                title={propio ? 'No podés desactivar tu propia cuenta.' : undefined}
                onClick={() => onCambiarActivo(e)}
                aria-label={`${e.activo ? 'Desactivar' : 'Activar'} a ${nombreCompleto(e)}`}
              >
                {e.activo ? 'Desactivar' : 'Activar'}
              </Button>
            </div>
          );
        },
      },
    ],
    [idPropio, onEditar, onCambiarActivo],
  );

  const tabla = useReactTable({ data: empleados, columns: columnas, getCoreRowModel: getCoreRowModel() });

  return (
    <Table className="min-w-[760px]">
      <TableHeader className="bg-surface-2">
        {tabla.getHeaderGroups().map((grupo) => (
          <TableRow key={grupo.id} className="hover:bg-transparent">
            {grupo.headers.map((encabezado) => (
              <TableHead
                key={encabezado.id}
                className="h-11 px-5 text-[11.5px] font-bold tracking-[.08em] text-ink-2 uppercase"
              >
                {flexRender(encabezado.column.columnDef.header, encabezado.getContext())}
              </TableHead>
            ))}
          </TableRow>
        ))}
      </TableHeader>
      <TableBody>
        {tabla.getRowModel().rows.length === 0 ? (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={columnas.length} className="px-5 py-10 text-center text-ink-2">
              Ningún empleado coincide con la búsqueda.
            </TableCell>
          </TableRow>
        ) : (
          tabla.getRowModel().rows.map((fila) => (
            <TableRow key={fila.id} className="border-line-soft hover:bg-surface-2/60">
              {fila.getVisibleCells().map((celda) => (
                <TableCell key={celda.id} className="px-5 py-3">
                  {flexRender(celda.column.columnDef.cell, celda.getContext())}
                </TableCell>
              ))}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );
}
