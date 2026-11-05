import { hashClave } from '../../../shared/claves';
import type { Tx } from '../../../shared/types';
import { clientes, titularidades, usuarios, vehiculos } from '../../schema';
import {
  APELLIDOS,
  dniDesdeIndice,
  type Generador,
  MARCAS_MODELOS,
  NOMBRES,
  patenteDesdeIndice,
  telefono,
} from './datos';

export const CANTIDAD_CLIENTES = 2000;
export const CANTIDAD_VEHICULOS = 3000;

// El cliente 0 es el "ancla": tiene cuenta web con clave conocida, para loguear como CLIENTE en el medidor
// de p95 (apps/api/scripts/perf/). Su vehículo (el primero generado) es el que usan las rutas de historial.
export const EMAIL_ANCLA = 'ancla.volumen@example.com';
export const DNI_ANCLA = dniDesdeIndice(0);

// Tamaño de lote = Math.floor(65535 / columnas insertadas), el techo de parámetros por INSERT de `pg`.
const LOTE_CLIENTES = Math.floor(65535 / 6); // nombre, apellido, tipoDocumento, nroDocumento, telefono, email
const LOTE_VEHICULOS = Math.floor(65535 / 4); // patente, marca, modelo, anio
const LOTE_TITULARIDADES = Math.floor(65535 / 3); // vehiculoId, clienteId, desde

export interface ClientesVehiculos {
  idClienteAncla: number;
  idVehiculoAncla: number;
  idsCliente: number[];
  idsVehiculo: number[];
  /** vehiculoId → clienteId del titular vigente generado (la OT/turno de ese vehículo usan el mismo cliente). */
  titularDe: Map<number, number>;
}

/** Clientes (con el "ancla" logueable), vehículos y su titular vigente. Fase propia (transacción aparte). */
export async function sembrarClientesVehiculos(
  tx: Tx,
  gen: Generador,
  clave: string,
): Promise<ClientesVehiculos> {
  const [cuentaAncla] = await tx
    .insert(usuarios)
    .values({ email: EMAIL_ANCLA, passwordHash: await hashClave(clave), rol: 'CLIENTE' })
    .returning({ id: usuarios.id });
  if (!cuentaAncla) throw new Error('El seed de volumen no pudo crear la cuenta del cliente ancla.');

  const filasClientes = Array.from({ length: CANTIDAD_CLIENTES }, (_, i) => ({
    usuarioId: i === 0 ? cuentaAncla.id : undefined,
    nombre: gen.elegir(NOMBRES),
    apellido: gen.elegir(APELLIDOS),
    tipoDocumento: 'DNI' as const,
    nroDocumento: dniDesdeIndice(i),
    telefono: telefono(gen),
  }));

  const idsCliente: number[] = [];
  for (let i = 0; i < filasClientes.length; i += LOTE_CLIENTES) {
    const devueltas = await tx
      .insert(clientes)
      .values(filasClientes.slice(i, i + LOTE_CLIENTES))
      .returning({ id: clientes.id });
    idsCliente.push(...devueltas.map((f) => f.id));
  }
  const idClienteAncla = idsCliente[0];
  if (idClienteAncla === undefined) throw new Error('El seed de volumen no generó el cliente ancla.');

  const filasVehiculos = Array.from({ length: CANTIDAD_VEHICULOS }, (_, i) => {
    const { marca, modelo } = gen.elegir(MARCAS_MODELOS);
    return {
      patente: patenteDesdeIndice(i),
      marca,
      modelo,
      anio: gen.entero(2005, 2024),
    };
  });

  const idsVehiculo: number[] = [];
  for (let i = 0; i < filasVehiculos.length; i += LOTE_VEHICULOS) {
    const devueltas = await tx
      .insert(vehiculos)
      .values(filasVehiculos.slice(i, i + LOTE_VEHICULOS))
      .returning({ id: vehiculos.id });
    idsVehiculo.push(...devueltas.map((f) => f.id));
  }
  const idVehiculoAncla = idsVehiculo[0];
  if (idVehiculoAncla === undefined) throw new Error('El seed de volumen no generó el vehículo ancla.');

  // El vehículo ancla queda siempre a nombre del cliente ancla; el resto, titular al azar.
  const titularDe = new Map<number, number>();
  titularDe.set(idVehiculoAncla, idClienteAncla);
  const filasTitularidades = idsVehiculo.map((vehiculoId) => {
    const clienteId = vehiculoId === idVehiculoAncla ? idClienteAncla : gen.elegir(idsCliente);
    titularDe.set(vehiculoId, clienteId);
    return { vehiculoId, clienteId, desde: '2021-01-01' };
  });
  for (let i = 0; i < filasTitularidades.length; i += LOTE_TITULARIDADES) {
    await tx.insert(titularidades).values(filasTitularidades.slice(i, i + LOTE_TITULARIDADES));
  }

  return { idClienteAncla, idVehiculoAncla, idsCliente, idsVehiculo, titularDe };
}
