import { and, eq } from 'drizzle-orm';
import { hashClave } from '../../shared/claves';
import type { Tx } from '../../shared/types';
import {
  clientes,
  configuracionTaller,
  empleados,
  ordenesTrabajo,
  otInspeccionesIngreso,
  otItems,
  repuestos,
  titularidades,
  usuarios,
  vehiculos,
} from '../schema';
import { idsDeSubsistemas, requerir } from './catalogo';

// Datos ficticios solo para desarrollo: documentos, teléfonos y patentes no corresponden a personas ni autos reales.

// El DNI del primer cliente marca que el seed demo ya se cargó.
const DOCUMENTO_MARCA = '30111001';
const [LUCIA, MARTIN, VALERIA, TRANSPORTES, DIEGO] = [0, 1, 2, 3, 4] as const;

const CLIENTES = [
  // Con cuenta web: es el usuario CLIENTE de la demo.
  {
    nombre: 'Lucía',
    apellido: 'Fernández',
    tipoDocumento: 'DNI',
    nroDocumento: DOCUMENTO_MARCA,
    telefono: '1155550101',
    email: 'lucia.fernandez@example.com',
  },
  {
    nombre: 'Martín',
    apellido: 'Gómez',
    tipoDocumento: 'DNI',
    nroDocumento: '27222002',
    telefono: '1155550102',
    email: 'martin.gomez@example.com',
  },
  {
    nombre: 'Valeria',
    apellido: 'Ríos',
    tipoDocumento: 'DNI',
    nroDocumento: '33333003',
    telefono: '1155550103',
  },
  // Persona jurídica: la razón social va en `nombre` y no tiene apellido.
  {
    nombre: 'Transportes del Sur S.R.L.',
    tipoDocumento: 'CUIT',
    nroDocumento: '30712345678',
    telefono: '1155550104',
    email: 'flota@example.com',
  },
  {
    nombre: 'Diego',
    apellido: 'Benítez',
    tipoDocumento: 'DNI',
    nroDocumento: '35444005',
    telefono: '1155550105',
  },
] satisfies (typeof clientes.$inferInsert)[];

const MECANICOS = [
  { email: 'mecanico1@taller.local', nombre: 'Julián', apellido: 'Acosta', telefono: '1155550201' },
  { email: 'mecanico2@taller.local', nombre: 'Sofía', apellido: 'Herrera', telefono: '1155550202' },
];

// El primero es el vehículo de las tres OT y cambió de titular en 2023.
const VEHICULOS = [
  {
    titular: LUCIA,
    datos: {
      patente: 'HJK482',
      vin: '9BWAB45U8EP123456',
      nroMotor: 'CFZ123456',
      marca: 'Volkswagen',
      modelo: 'Gol Trend',
      anio: 2014,
    },
  },
  {
    titular: MARTIN,
    datos: { patente: 'PQR215', vin: '8AJBA3CD5G0123456', marca: 'Toyota', modelo: 'Corolla', anio: 2016 },
  },
  { titular: VALERIA, datos: { patente: 'AB412CD', marca: 'Ford', modelo: 'Fiesta', anio: 2018 } },
  { titular: VALERIA, datos: { patente: 'AD517FG', marca: 'Renault', modelo: 'Sandero', anio: 2019 } },
  { titular: DIEGO, datos: { patente: 'AE901HJ', marca: 'Fiat', modelo: 'Cronos', anio: 2021 } },
  { titular: TRANSPORTES, datos: { patente: 'AC330KL', marca: 'Chevrolet', modelo: 'Cruze', anio: 2017 } },
  { titular: TRANSPORTES, datos: { patente: 'AD778MN', marca: 'Peugeot', modelo: '208', anio: 2020 } },
  {
    titular: TRANSPORTES,
    datos: { patente: 'OPQ654', vin: '8AJFB3CD6F0654321', marca: 'Toyota', modelo: 'Hilux', anio: 2015 },
  },
] satisfies { titular: number; datos: Omit<typeof vehiculos.$inferInsert, 'id'> }[];

type ItemTrabajo = { subsistema: string; garantia?: { meses: number; km: number } } & (
  | { repuesto: string; cantidad: string }
  | { manoObra: string; horas: string }
);

interface Trabajo {
  ingreso: string;
  finalizado: string;
  entregado: string;
  km: number;
  titular: number;
  mecanico: number;
  motivo: string;
  diagnostico: string;
  observaciones?: string;
  motor: Omit<typeof otInspeccionesIngreso.$inferInsert, 'otId' | 'registradoPor'>;
  items: ItemTrabajo[];
}

const GARANTIA_12M_20MKM = { meses: 12, km: 20_000 };

// Tres OT ENTREGADAS del primer vehículo: km creciente y fechas en orden (docs/03 I10, S5). La primera es
// anterior a la transferencia (mayo de 2023), así que su responsable es el titular de entonces.
const TRABAJOS: Trabajo[] = [
  {
    ingreso: '2022-11-14T12:30:00Z',
    finalizado: '2022-11-14T17:00:00Z',
    entregado: '2022-11-14T18:00:00Z',
    km: 48_200,
    titular: DIEGO,
    mecanico: 0,
    motivo: 'Service programado: cambio de aceite y filtros',
    diagnostico:
      'Service completo sin novedades. Se recomienda revisar la correa de distribución en el próximo ingreso.',
    motor: { temperaturaRefrigeranteC: 88, presionAceiteBar: '3.2', voltajeBateriaV: '12.6', codigosObd: [] },
    items: [
      { subsistema: 'MANTENIMIENTO', repuesto: 'ACE-5W30', cantidad: '4.00' },
      { subsistema: 'MANTENIMIENTO', repuesto: 'FIL-ACEITE', cantidad: '1.00' },
      { subsistema: 'MANTENIMIENTO', repuesto: 'FIL-AIRE', cantidad: '1.00' },
      { subsistema: 'MANTENIMIENTO', manoObra: 'Mano de obra del service', horas: '1.00' },
    ],
  },
  {
    ingreso: '2023-09-18T12:00:00Z',
    finalizado: '2023-09-19T20:00:00Z',
    entregado: '2023-09-20T13:00:00Z',
    km: 61_500,
    titular: LUCIA,
    mecanico: 1,
    motivo: 'Ruido de correa al arrancar en frío',
    diagnostico:
      'Correa de distribución con fisuras superficiales. Se reemplazó el kit completo y la bomba de agua.',
    motor: { temperaturaRefrigeranteC: 91, presionAceiteBar: '3.4', voltajeBateriaV: '12.4', codigosObd: [] },
    items: [
      { subsistema: 'MOTOR', repuesto: 'KIT-DISTRIBUCION', cantidad: '1.00', garantia: GARANTIA_12M_20MKM },
      { subsistema: 'MOTOR', repuesto: 'BOMBA-AGUA', cantidad: '1.00', garantia: GARANTIA_12M_20MKM },
      {
        subsistema: 'MOTOR',
        manoObra: 'Reemplazo del kit de distribución y la bomba de agua',
        horas: '4.00',
      },
    ],
  },
  {
    ingreso: '2024-06-03T12:15:00Z',
    finalizado: '2024-06-05T19:00:00Z',
    entregado: '2024-06-06T12:00:00Z',
    km: 74_800,
    titular: LUCIA,
    mecanico: 0,
    motivo: 'Patina el embrague y se enciende el testigo de check engine',
    diagnostico: 'Disco de embrague desgastado. Código P0810 (error de control de posición del embrague).',
    observaciones: 'Evitar los arranques en pendiente con el embrague a medio soltar.',
    motor: {
      temperaturaRefrigeranteC: 95,
      presionAceiteBar: '3.0',
      voltajeBateriaV: '12.3',
      codigosObd: ['P0810'],
    },
    items: [
      { subsistema: 'TRANSMISION', repuesto: 'KIT-EMBRAGUE', cantidad: '1.00', garantia: GARANTIA_12M_20MKM },
      { subsistema: 'TRANSMISION', manoObra: 'Reemplazo del kit de embrague', horas: '5.00' },
    ],
  },
];

function requeridoDe<T>(fila: T | undefined, que: string): T {
  if (!fila) throw new Error(`El seed demo no pudo obtener ${que}.`);
  return fila;
}

/**
 * Carga clientes, vehículos, mecánicos y el historial clínico de un vehículo. Necesita el seed base y un
 * administrador. Devuelve `false` si ya estaba cargado. Los usuarios demo comparten `clave`.
 */
export async function sembrarDemo(tx: Tx, clave: string): Promise<boolean> {
  const [cargado] = await tx
    .select({ id: clientes.id })
    .from(clientes)
    .where(and(eq(clientes.tipoDocumento, 'DNI'), eq(clientes.nroDocumento, DOCUMENTO_MARCA)))
    .limit(1);
  if (cargado) return false;

  const [admin] = await tx
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(eq(usuarios.rol, 'ADMIN'))
    .orderBy(usuarios.id)
    .limit(1);
  const adminId = requeridoDe(admin, 'un administrador (¿corrió el seed base?)').id;
  const [configuracion] = await tx
    .select({ tarifa: configuracionTaller.tarifaHoraManoObra })
    .from(configuracionTaller);
  const tarifa = requeridoDe(configuracion, 'la configuración del taller').tarifa;
  const idsSubsistema = await idsDeSubsistemas(tx);
  const catalogo = new Map(
    (await tx.select().from(repuestos)).map((repuesto) => [repuesto.codigo, repuesto]),
  );

  const hash = await hashClave(clave);
  const [cuentaCliente] = await tx
    .insert(usuarios)
    .values({ email: 'lucia.fernandez@example.com', passwordHash: hash, rol: 'CLIENTE' })
    .returning({ id: usuarios.id });
  const idsCliente = (
    await tx
      .insert(clientes)
      .values(
        CLIENTES.map((cliente, i) =>
          i === LUCIA
            ? { ...cliente, usuarioId: requeridoDe(cuentaCliente, 'la cuenta del cliente').id }
            : cliente,
        ),
      )
      .returning({ id: clientes.id })
  ).map(({ id }) => id);

  const mecanicos = [];
  for (const { email, ...perfil } of MECANICOS) {
    const [usuario] = await tx
      .insert(usuarios)
      .values({ email, passwordHash: hash, rol: 'MECANICO' })
      .returning({ id: usuarios.id });
    const usuarioId = requeridoDe(usuario, 'un mecánico').id;
    const [empleado] = await tx
      .insert(empleados)
      .values({ usuarioId, ...perfil })
      .returning({ id: empleados.id });
    mecanicos.push({ usuarioId, empleadoId: requeridoDe(empleado, 'un empleado').id });
  }

  const idsVehiculo = (
    await tx
      .insert(vehiculos)
      .values(VEHICULOS.map(({ datos }) => datos))
      .returning({ id: vehiculos.id })
  ).map(({ id }) => id);

  // Titulares vigentes y la transferencia del primer vehículo (el rango es semiabierto: [desde, hasta)).
  const [primerVehiculo] = idsVehiculo;
  await tx.insert(titularidades).values([
    {
      vehiculoId: requeridoDe(primerVehiculo, 'el vehículo'),
      clienteId: requeridoDe(idsCliente[DIEGO], 'un cliente'),
      desde: '2019-03-01',
      hasta: '2023-05-10',
    },
    ...VEHICULOS.map(({ titular }, i) => ({
      vehiculoId: requeridoDe(idsVehiculo[i], 'un vehículo'),
      clienteId: requeridoDe(idsCliente[titular], 'un cliente'),
      desde: i === 0 ? '2023-05-10' : '2021-08-20',
    })),
  ]);

  for (const trabajo of TRABAJOS) {
    const mecanico = requeridoDe(mecanicos[trabajo.mecanico], 'un mecánico');
    const [ot] = await tx
      .insert(ordenesTrabajo)
      .values({
        vehiculoId: requeridoDe(primerVehiculo, 'el vehículo'),
        clienteId: requeridoDe(idsCliente[trabajo.titular], 'un cliente'),
        mecanicoId: mecanico.empleadoId,
        estado: 'ENTREGADO',
        kmIngreso: trabajo.km,
        motivoIngreso: trabajo.motivo,
        diagnostico: trabajo.diagnostico,
        observaciones: trabajo.observaciones,
        ingresadoEn: new Date(trabajo.ingreso),
        finalizadoEn: new Date(trabajo.finalizado),
        entregadoEn: new Date(trabajo.entregado),
        creadoPor: adminId,
      })
      .returning({ id: ordenesTrabajo.id });
    const otId = requeridoDe(ot, 'una OT').id;

    await tx
      .insert(otInspeccionesIngreso)
      .values({ otId, registradoPor: mecanico.usuarioId, ...trabajo.motor });
    await tx.insert(otItems).values(
      trabajo.items.map((item) => {
        const base = {
          otId,
          subsistemaId: requerir(idsSubsistema, item.subsistema),
          registradoPor: mecanico.usuarioId,
        };
        const garantia = { garantiaMeses: item.garantia?.meses, garantiaKm: item.garantia?.km };
        if ('repuesto' in item) {
          const repuesto = requeridoDe(catalogo.get(item.repuesto), `el repuesto ${item.repuesto}`);
          return {
            ...base,
            ...garantia,
            tipo: 'REPUESTO' as const,
            repuestoId: repuesto.id,
            descripcion: repuesto.descripcion,
            cantidad: item.cantidad,
            precioUnitario: repuesto.precioReferencia,
          };
        }
        return {
          ...base,
          ...garantia,
          tipo: 'MANO_OBRA' as const,
          descripcion: item.manoObra,
          cantidad: item.horas,
          precioUnitario: tarifa,
        };
      }),
    );
  }
  return true;
}
