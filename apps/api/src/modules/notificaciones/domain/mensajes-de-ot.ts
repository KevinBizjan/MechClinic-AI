/** Lo que un aviso de OT o presupuesto necesita saber del vehículo. */
export interface DatosDeOt {
  vehiculo: { marca: string; modelo: string; patente: string };
  otId: number;
}

export interface Aviso {
  titulo: string;
  cuerpo: string;
  /** Ruta de la SPA a la que lleva el aviso. */
  ruta: string;
}

const RUTA_ORDENES_DEL_CLIENTE = '/cliente/ordenes';

const descripcionDelVehiculo = ({ vehiculo }: DatosDeOt) =>
  `${vehiculo.marca} ${vehiculo.modelo} (${vehiculo.patente})`;

const formatearMonto = (valor: string): string =>
  `$ ${Number(valor).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

/** M5-P8 (docs/plan/M5-ordenes-presupuestos.md): avisa al cliente que tiene un presupuesto para revisar. */
export function avisoDePresupuestoListo(ot: DatosDeOt, presupuestoId: number, totalGeneral: string): Aviso {
  return {
    titulo: 'Presupuesto listo',
    cuerpo: `El presupuesto de ${descripcionDelVehiculo(ot)} está listo: ${formatearMonto(totalGeneral)}. Revisalo para aprobar o rechazar cada ítem.`,
    ruta: `/cliente/presupuestos/${presupuestoId}`,
  };
}

/** M5-P8: avisa al cliente que el vehículo está listo para retirar (OT en FINALIZADO). */
export function avisoDeVehiculoListo(ot: DatosDeOt): Aviso {
  return {
    titulo: 'Tu vehículo está listo',
    cuerpo: `${descripcionDelVehiculo(ot)} está listo para retirar.`,
    ruta: RUTA_ORDENES_DEL_CLIENTE,
  };
}

/** Cuerpo del correo: el aviso más el vínculo a la pantalla, para quien lo abre fuera de la app. */
export function textoDeCorreo(aviso: Aviso, appUrl: string, nombreTaller: string): string {
  const vinculo = `${appUrl.replace(/\/+$/, '')}${aviso.ruta}`;
  return `${aviso.cuerpo}\n\nVer en la app: ${vinculo}\n\n${nombreTaller}`;
}
