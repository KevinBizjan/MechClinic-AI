import { db } from '../src/db/client';
import {
  clientes,
  configuracionTaller,
  conversacionesIa,
  empleados,
  intervalosMantenimiento,
  ordenesTrabajo,
  otInspeccionesIngreso,
  otItems,
  presupuestoItems,
  presupuestoRenglones,
  presupuestos,
  puestosTrabajo,
  repuestos,
  subsistemas,
  titularidades,
  triajes,
  turnos,
  usuarios,
  vehiculos,
} from '../src/db/schema';
import type { Rango } from '../src/shared/time';

// Cada factory inserta una fila válida con lo mínimo y crea sus dependencias si no se le pasan; `datos`
// pisa cualquier columna, incluso para armar la fila inválida que un test necesita.

type Nuevo<T extends { $inferInsert: object }> = Partial<T['$inferInsert']>;

let contador = 0;
const siguiente = () => ++contador;

function unica<T>(filas: T[]): T {
  const [fila] = filas;
  if (!fila) throw new Error('El INSERT no devolvió ninguna fila.');
  return fila;
}

// Los rangos y fechas son fijos: un `new Date()` haría depender los tests del reloj del servidor.
const BASE = Date.UTC(2030, 0, 7, 12);

/** Instante `horas` después de un origen fijo; admite fracciones (9.5 = 9:30). */
export const hora = (horas: number): Date => new Date(BASE + horas * 3_600_000);
export const rangoHoras = (desde: number, hasta: number): Rango => ({
  inicio: hora(desde),
  fin: hora(hasta),
});
/** Día `n` de enero de 2030, a medianoche UTC. */
export const dia = (n: number): Date => new Date(Date.UTC(2030, 0, n));

export async function crearUsuario(datos: Nuevo<typeof usuarios> = {}) {
  const i = siguiente();
  return unica(
    await db
      .insert(usuarios)
      .values({
        email: `usuario${i}@taller.test`,
        passwordHash: `hash-de-prueba-${i}`,
        rol: 'ADMIN',
        ...datos,
      })
      .returning(),
  );
}

export async function crearEmpleado(datos: Nuevo<typeof empleados> = {}) {
  const usuarioId = datos.usuarioId ?? (await crearUsuario({ rol: 'MECANICO' })).id;
  return unica(
    await db
      .insert(empleados)
      .values({ usuarioId, nombre: 'Mecánico', apellido: 'De Prueba', ...datos })
      .returning(),
  );
}

export async function crearCliente(datos: Nuevo<typeof clientes> = {}) {
  const i = siguiente();
  return unica(
    await db
      .insert(clientes)
      .values({
        nombre: `Cliente ${i}`,
        tipoDocumento: 'DNI',
        nroDocumento: String(20_000_000 + i),
        telefono: '1155550000',
        ...datos,
      })
      .returning(),
  );
}

export async function crearVehiculo(datos: Nuevo<typeof vehiculos> = {}) {
  const i = siguiente();
  return unica(
    await db
      .insert(vehiculos)
      .values({
        patente: `TST${String(i).padStart(3, '0')}`,
        marca: 'Ford',
        modelo: 'Fiesta',
        anio: 2020,
        ...datos,
      })
      .returning(),
  );
}

export async function crearTitularidad(datos: Nuevo<typeof titularidades> = {}) {
  const vehiculoId = datos.vehiculoId ?? (await crearVehiculo()).id;
  const clienteId = datos.clienteId ?? (await crearCliente()).id;
  return unica(
    await db
      .insert(titularidades)
      .values({ vehiculoId, clienteId, desde: '2030-01-01', ...datos })
      .returning(),
  );
}

export async function crearPuesto(datos: Nuevo<typeof puestosTrabajo> = {}) {
  const i = siguiente();
  return unica(
    await db
      .insert(puestosTrabajo)
      .values({ codigo: `P${i}`, nombre: `Puesto ${i}`, tipo: 'ELEVADOR', ...datos })
      .returning(),
  );
}

// El código admite solo letras y guiones bajos: se codifica el contador en base 26.
const letras = (n: number): string =>
  n <= 0 ? '' : letras(Math.floor((n - 1) / 26)) + String.fromCharCode(65 + ((n - 1) % 26));

export async function crearSubsistema(datos: Nuevo<typeof subsistemas> = {}) {
  const i = siguiente();
  return unica(
    await db
      .insert(subsistemas)
      .values({
        codigo: `SUBSISTEMA_${letras(i)}`,
        nombre: `Subsistema ${i}`,
        descripcion: 'Síntomas típicos de prueba',
        duracionEstimadaMin: 60,
        ...datos,
      })
      .returning(),
  );
}

export async function crearRepuesto(datos: Nuevo<typeof repuestos> = {}) {
  const i = siguiente();
  return unica(
    await db
      .insert(repuestos)
      .values({ codigo: `REP-${i}`, descripcion: `Repuesto ${i}`, precioReferencia: '100.00', ...datos })
      .returning(),
  );
}

export async function crearConfiguracion(datos: Nuevo<typeof configuracionTaller> = {}) {
  return unica(
    await db
      .insert(configuracionTaller)
      .values({
        nombreTaller: 'Taller de prueba',
        telefonoContacto: '1155550000',
        tarifaHoraManoObra: '25000.00',
        ...datos,
      })
      .returning(),
  );
}

export async function crearConversacion(datos: Nuevo<typeof conversacionesIa> = {}) {
  const clienteId = datos.clienteId ?? (await crearCliente()).id;
  return unica(
    await db
      .insert(conversacionesIa)
      .values({ clienteId, modeloLlm: 'fake', promptVersion: 'v1', ...datos })
      .returning(),
  );
}

export async function crearTriaje(datos: Nuevo<typeof triajes> = {}) {
  const conversacionId = datos.conversacionId ?? (await crearConversacion()).id;
  const vehiculoId = datos.vehiculoId ?? (await crearVehiculo()).id;
  const subsistemaId = datos.subsistemaId ?? (await crearSubsistema()).id;
  return unica(
    await db
      .insert(triajes)
      .values({
        conversacionId,
        vehiculoId,
        subsistemaId,
        severidad: 'MEDIA',
        confianza: '0.80',
        sintomas: ['ruido al frenar'],
        resumenTecnico: 'Resumen de prueba',
        ...datos,
      })
      .returning(),
  );
}

export async function crearTurno(datos: Nuevo<typeof turnos> = {}) {
  const clienteId = datos.clienteId ?? (await crearCliente()).id;
  const vehiculoId = datos.vehiculoId ?? (await crearVehiculo()).id;
  const puestoId = datos.puestoId ?? (await crearPuesto()).id;
  const creadoPor = datos.creadoPor ?? (await crearUsuario()).id;
  return unica(
    await db
      .insert(turnos)
      .values({
        clienteId,
        vehiculoId,
        puestoId,
        creadoPor,
        rango: rangoHoras(9, 10),
        estado: 'CONFIRMADO',
        origen: 'MOSTRADOR',
        ...datos,
      })
      .returning(),
  );
}

export async function crearOt(datos: Nuevo<typeof ordenesTrabajo> = {}) {
  const vehiculoId = datos.vehiculoId ?? (await crearVehiculo()).id;
  const clienteId = datos.clienteId ?? (await crearCliente()).id;
  const creadoPor = datos.creadoPor ?? (await crearUsuario()).id;
  return unica(
    await db
      .insert(ordenesTrabajo)
      .values({
        vehiculoId,
        clienteId,
        creadoPor,
        kmIngreso: 1000,
        motivoIngreso: 'Ruido al frenar',
        // Reloj de la app, no el default now() de la BD: igual que OrdenesTrabajoService, para que
        // finalizar()/entregar() (que sí usan el reloj de la app) no puedan quedar "antes" por un desfasaje
        // de reloj entre el proceso de Node y el contenedor de Postgres y violen ck_ot_cronologia.
        ingresadoEn: new Date(),
        ...datos,
      })
      .returning(),
  );
}

export async function crearInspeccion(datos: Nuevo<typeof otInspeccionesIngreso> = {}) {
  const otId = datos.otId ?? (await crearOt()).id;
  const registradoPor = datos.registradoPor ?? (await crearUsuario()).id;
  return unica(
    await db
      .insert(otInspeccionesIngreso)
      .values({
        otId,
        registradoPor,
        temperaturaRefrigeranteC: 90,
        presionAceiteBar: '3.5',
        voltajeBateriaV: '12.6',
        codigosObd: [],
        ...datos,
      })
      .returning(),
  );
}

export async function crearPresupuesto(datos: Nuevo<typeof presupuestos> = {}) {
  const otId = datos.otId ?? (await crearOt()).id;
  const mecanicoId = datos.mecanicoId ?? (await crearEmpleado()).id;
  return unica(
    await db
      .insert(presupuestos)
      .values({ otId, mecanicoId, ...datos })
      .returning(),
  );
}

export async function crearRenglon(datos: Nuevo<typeof presupuestoRenglones> = {}) {
  const presupuestoId = datos.presupuestoId ?? (await crearPresupuesto()).id;
  const subsistemaId = datos.subsistemaId ?? (await crearSubsistema()).id;
  return unica(
    await db
      .insert(presupuestoRenglones)
      .values({
        presupuestoId,
        subsistemaId,
        orden: siguiente(),
        descripcion: 'Renglón de prueba',
        criticidad: 'AMARILLO',
        ...datos,
      })
      .returning(),
  );
}

export async function crearItemPresupuesto(datos: Nuevo<typeof presupuestoItems> = {}) {
  const renglonId = datos.renglonId ?? (await crearRenglon()).id;
  return unica(
    await db
      .insert(presupuestoItems)
      .values({
        renglonId,
        tipo: 'MANO_OBRA',
        descripcion: 'Mano de obra',
        cantidad: '1.00',
        precioUnitario: '100.00',
        ...datos,
      })
      .returning(),
  );
}

export async function crearOtItem(datos: Nuevo<typeof otItems> = {}) {
  const otId = datos.otId ?? (await crearOt()).id;
  const subsistemaId = datos.subsistemaId ?? (await crearSubsistema()).id;
  const registradoPor = datos.registradoPor ?? (await crearUsuario()).id;
  return unica(
    await db
      .insert(otItems)
      .values({
        otId,
        subsistemaId,
        registradoPor,
        tipo: 'MANO_OBRA',
        descripcion: 'Mano de obra',
        cantidad: '1.00',
        precioUnitario: '100.00',
        ...datos,
      })
      .returning(),
  );
}

export async function crearIntervalo(datos: Nuevo<typeof intervalosMantenimiento> = {}) {
  const i = siguiente();
  const subsistemaId = datos.subsistemaId ?? (await crearSubsistema()).id;
  return unica(
    await db
      .insert(intervalosMantenimiento)
      .values({ subsistemaId, nombre: `Servicio ${i}`, intervaloKm: 10_000, ...datos })
      .returning(),
  );
}
