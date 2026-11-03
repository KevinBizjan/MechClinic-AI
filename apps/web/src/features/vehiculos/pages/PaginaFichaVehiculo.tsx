import { ArrowRightLeft, Car, History, Pencil } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { EstadoError } from '@/components/estados/EstadoError';
import { EstadoVacio } from '@/components/estados/EstadoVacio';
import { PatenteBadge } from '@/components/PatenteBadge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { nombreCompleto } from '@/features/clientes/components/DialogoCliente';
import { ErrorApi } from '@/lib/http';
import { useUsuarioActual } from '@/lib/sesion';
import { useVehiculo } from '../api';
import { DialogoTransferencia } from '../components/DialogoTransferencia';
import { DialogoVehiculo } from '../components/DialogoVehiculo';

function CargandoFicha() {
  return (
    <div className="flex flex-col gap-4" role="status" aria-busy="true" aria-label="Cargando el vehículo">
      <Skeleton className="h-[150px] rounded-card" />
      <Skeleton className="h-[200px] rounded-card" />
    </div>
  );
}

const Dato = ({ etiqueta, valor }: { etiqueta: string; valor: string }) => (
  <div>
    <p className="text-[11.5px] font-bold tracking-[.08em] text-ink-2 uppercase">{etiqueta}</p>
    <p className="mt-0.5 text-[14.5px] text-ink">{valor}</p>
  </div>
);

/** /taller/vehiculos/:id (M3-P5): ficha técnica, titular y trazabilidad (docs/requisitos/01 §2 y §4). */
export function PaginaFichaVehiculo() {
  const { id } = useParams();
  const vehiculoId = Number(id);
  const yo = useUsuarioActual();
  const puedeEscribir = yo.rol === 'ADMIN';
  const vehiculo = useVehiculo(vehiculoId);

  const [editando, setEditando] = useState(false);
  const [transfiriendo, setTransfiriendo] = useState(false);

  if (vehiculo.isPending) return <CargandoFicha />;
  if (vehiculo.isError) {
    const error = vehiculo.error;
    return (
      <EstadoError
        titulo="No pudimos cargar el vehículo"
        code={error instanceof ErrorApi ? error.code : 'ERROR_INESPERADO'}
        requestId={error instanceof ErrorApi ? error.requestId : null}
        onReintentar={() => vehiculo.refetch()}
      />
    );
  }

  const v = vehiculo.data;

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-card border border-line bg-surface p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <span
              className="grid size-14 shrink-0 place-items-center rounded-full bg-ink text-white"
              aria-hidden="true"
            >
              <Car className="size-6" />
            </span>
            <div>
              <h2 className="font-display text-xl font-semibold text-ink">
                {v.marca} {v.modelo} {v.anio}
              </h2>
              <div className="mt-1.5 flex items-center gap-2">
                <PatenteBadge patente={v.patente} />
                {/* Un CLIENTE no tiene acceso a /taller/clientes/:id (es siempre su propia ficha): no hay
                    adónde linkear, y mostrar su propio nombre acá no aporta nada. */}
                {v.titular && yo.rol !== 'CLIENTE' && (
                  <Link
                    to={`/taller/clientes/${v.titular.clienteId}`}
                    className="text-[13px] font-medium text-brand-ink hover:underline"
                  >
                    {nombreCompleto(v.titular)}
                  </Link>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" size="sm">
              <Link to={`${yo.rol === 'CLIENTE' ? '/cliente' : '/taller'}/vehiculos/${v.id}/historial`}>
                <History aria-hidden="true" />
                Historial clínico
              </Link>
            </Button>
            {puedeEscribir && (
              <>
                <Button variant="outline" size="sm" onClick={() => setTransfiriendo(true)}>
                  <ArrowRightLeft aria-hidden="true" />
                  Transferir
                </Button>
                <Button variant="outline" size="sm" onClick={() => setEditando(true)}>
                  <Pencil aria-hidden="true" />
                  Editar
                </Button>
              </>
            )}
          </div>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line-soft pt-4 sm:grid-cols-4">
          <Dato etiqueta="Chasis (VIN)" valor={v.vin ?? '—'} />
          <Dato etiqueta="Motor" valor={v.nroMotor ?? '—'} />
          <Dato
            etiqueta="Último kilometraje"
            valor={v.kmActual !== null ? `${v.kmActual.toLocaleString('es-AR')} km` : 'Sin registros'}
          />
          <Dato
            etiqueta="Órdenes entregadas"
            valor={
              v.resumenHistorial.otsEntregadas > 0 ? String(v.resumenHistorial.otsEntregadas) : 'Ninguna'
            }
          />
        </div>
      </div>

      {/* Un CLIENTE sólo recibe su propia entrada vigente (docs/requisitos/01 §4): no aporta nada mostrarle
          su propio nombre como "trazabilidad". */}
      {v.historialTitularidad.length > 0 && yo.rol !== 'CLIENTE' && (
        <section
          aria-label="Trazabilidad de titularidad"
          className="rounded-card border border-line bg-surface p-5"
        >
          <h3 className="font-display text-[15px] font-semibold text-ink">Trazabilidad de titularidad</h3>
          <ul className="mt-3 flex flex-col gap-2.5">
            {v.historialTitularidad.map((titularidad) => (
              <li key={`${titularidad.clienteId}-${titularidad.desde}`} className="flex items-start gap-2.5">
                <span
                  className={
                    titularidad.hasta === null
                      ? 'mt-1.5 size-2 shrink-0 rounded-full bg-brand'
                      : 'mt-1.5 size-2 shrink-0 rounded-full bg-ink-3'
                  }
                  aria-hidden="true"
                />
                <p className="text-[13.5px] text-ink-2">
                  <span className="font-semibold text-ink">{nombreCompleto(titularidad)}</span>{' '}
                  {titularidad.hasta === null
                    ? `titular desde ${titularidad.desde}.`
                    : `titular de ${titularidad.desde} a ${titularidad.hasta}.`}
                </p>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12.5px] text-ink-2">
            Un vehículo tiene un solo titular vigente a la vez; los anteriores quedan en el historial.
          </p>
        </section>
      )}

      {v.resumenHistorial.otsEntregadas === 0 && (
        <EstadoVacio
          icono={Car}
          titulo="Todavía no hay historial de órdenes"
          texto={
            yo.rol === 'CLIENTE'
              ? 'Cuando tengas órdenes de trabajo entregadas, tu historial clínico va a aparecer acá.'
              : 'Cuando este vehículo tenga órdenes de trabajo entregadas, su historial clínico va a aparecer acá.'
          }
        />
      )}

      <DialogoVehiculo abierto={editando} vehiculo={v} onCerrar={() => setEditando(false)} />
      <DialogoTransferencia
        vehiculo={transfiriendo ? v : null}
        onCerrar={() => setTransfiriendo(false)}
        onTransferido={() => setTransfiriendo(false)}
      />
    </div>
  );
}
