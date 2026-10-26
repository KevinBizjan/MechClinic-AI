import type { EstadoMotorDTO } from '@taller/shared';
import { useState } from 'react';
import { CodigoObd } from '@/components/CodigoObd';
import { MedidorLectura } from '@/components/MedidorLectura';
import { Button } from '@/components/ui/button';
import { DialogoEstadoMotor } from './DialogoEstadoMotor';

interface EstadoDelMotorProps {
  otId: number;
  estadoMotor: EstadoMotorDTO | null;
  /** `false` con la OT `ENTREGADO` o `CANCELADA` (OT-7): ADMIN y MECANICO ya no pueden cargarlo ni corregirlo. */
  editable: boolean;
}

/**
 * Bloque "Estado del motor" del detalle de OT (OT-7, docs/requisitos/02 §4; design-tokens §4). Sin cargar, la
 * caja punteada de `docs/wireframes/README.md` "Sin dibujar"; con datos, los tres medidores y los códigos OBD.
 */
export function EstadoDelMotor({ otId, estadoMotor, editable }: EstadoDelMotorProps) {
  const [abierto, setAbierto] = useState(false);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[13px] font-semibold text-ink">Estado del motor</h3>
        {editable && estadoMotor && (
          <button
            type="button"
            onClick={() => setAbierto(true)}
            className="text-[12.5px] font-semibold text-brand hover:underline"
          >
            Inspección de ingreso
          </button>
        )}
      </div>

      {estadoMotor ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            <MedidorLectura
              lectura="temperaturaRefrigeranteC"
              valor={estadoMotor.temperaturaRefrigerante.valor}
              enRango={estadoMotor.temperaturaRefrigerante.enRango}
            />
            <MedidorLectura
              lectura="presionAceiteBar"
              valor={estadoMotor.presionAceite.valor}
              enRango={estadoMotor.presionAceite.enRango}
            />
            <MedidorLectura
              lectura="voltajeBateriaV"
              valor={estadoMotor.voltajeBateria.valor}
              enRango={estadoMotor.voltajeBateria.enRango}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="text-[11px] font-semibold tracking-[.07em] text-ink-2 uppercase">Códigos OBD-II</p>
            <div className="flex flex-wrap gap-1.5">
              {estadoMotor.codigosObd.length === 0 ? (
                <CodigoObd codigo="Sin códigos" />
              ) : (
                estadoMotor.codigosObd.map((codigo) => <CodigoObd key={codigo} codigo={codigo} />)
              )}
            </div>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-[14px] border-[1.5px] border-dashed border-interruptor p-4 text-center">
          <p className="text-[13px] leading-relaxed text-ink-2">
            Inspección en fosa pendiente. El mecánico carga temperatura, presión de aceite, batería y códigos
            OBD al recibir el vehículo.
          </p>
          {editable && (
            <Button type="button" size="sm" variant="outline" onClick={() => setAbierto(true)}>
              Cargar inspección
            </Button>
          )}
        </div>
      )}

      <DialogoEstadoMotor
        otId={otId}
        estadoMotor={estadoMotor}
        abierto={abierto}
        onCerrar={() => setAbierto(false)}
      />
    </div>
  );
}
