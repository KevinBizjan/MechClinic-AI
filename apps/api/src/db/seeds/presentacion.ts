import { and, eq, isNull } from 'drizzle-orm';
import { instanteLocal } from '../../shared/time/zona-horaria';
import type { Tx } from '../../shared/types';
import {
  configuracionTaller,
  conversacionesIa,
  empleados,
  mensajesIa,
  ordenesTrabajo,
  otInspeccionesIngreso,
  otItems,
  presupuestoItems,
  presupuestoRenglones,
  presupuestos,
  puestosTrabajo,
  repuestos,
  titularidades,
  triajes,
  turnos,
  usuarios,
  vehiculos,
} from '../schema';
import { idsDeSubsistemas, requerir } from './catalogo';

// Datos ficticios solo para desarrollo/demo: documentos, teléfonos y patentes no corresponden a personas ni
// autos reales. Requiere que `sembrarBase` y `sembrarDemo` ya hayan corrido (usa sus clientes/vehículos/
// mecánicos: Lucía Fernández y HJK482 quedan intactos, reservados para la demo en vivo del guion).

function requeridoDe<T>(fila: T | undefined, que: string): T {
  if (!fila) throw new Error(`El seed de presentación no pudo obtener ${que}.`);
  return fila;
}

async function vehiculoConTitular(
  tx: Tx,
  patente: string,
): Promise<{ vehiculoId: number; clienteId: number }> {
  const [vehiculo] = await tx
    .select({ id: vehiculos.id })
    .from(vehiculos)
    .where(eq(vehiculos.patente, patente));
  const vehiculoId = requeridoDe(vehiculo, `el vehículo ${patente} (¿corrió sembrarDemo?)`).id;
  const [titular] = await tx
    .select({ clienteId: titularidades.clienteId })
    .from(titularidades)
    .where(and(eq(titularidades.vehiculoId, vehiculoId), isNull(titularidades.hasta)));
  return { vehiculoId, clienteId: requeridoDe(titular, `el titular vigente de ${patente}`).clienteId };
}

interface ItemSeed {
  subsistema: string;
  repuesto?: string;
  cantidad?: string;
  manoObra?: string;
  horas?: string;
}

/** Ítems de OT: igual forma que demo.ts, pero en una función aparte porque acá se insertan sueltos (no por OT). */
async function itemsDeOt(
  tx: Tx,
  items: ItemSeed[],
  ctx: {
    otId: number;
    idsSubsistema: Map<string, number>;
    catalogo: Map<string, { id: number; descripcion: string; precioReferencia: string }>;
    tarifa: string;
    registradoPor: number;
  },
): Promise<void> {
  await tx.insert(otItems).values(
    items.map((item) => {
      const base = {
        otId: ctx.otId,
        subsistemaId: requerir(ctx.idsSubsistema, item.subsistema),
        registradoPor: ctx.registradoPor,
      };
      if (item.repuesto) {
        const repuesto = requeridoDe(ctx.catalogo.get(item.repuesto), `el repuesto ${item.repuesto}`);
        return {
          ...base,
          tipo: 'REPUESTO' as const,
          repuestoId: repuesto.id,
          descripcion: repuesto.descripcion,
          cantidad: item.cantidad ?? '1.00',
          precioUnitario: repuesto.precioReferencia,
        };
      }
      return {
        ...base,
        tipo: 'MANO_OBRA' as const,
        descripcion: item.manoObra ?? 'Mano de obra',
        cantidad: item.horas ?? '1.00',
        precioUnitario: ctx.tarifa,
      };
    }),
  );
}

interface RenglonSeed {
  descripcion: string;
  subsistema: string;
  criticidad: 'ROJO' | 'AMARILLO' | 'VERDE';
  decision?: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
  items: ItemSeed[];
}

interface PresupuestoSeed {
  otId: number;
  mecanicoId: number;
  estado: 'BORRADOR' | 'EMITIDO' | 'APROBADO' | 'APROBADO_PARCIAL' | 'RECHAZADO' | 'VENCIDO' | 'ANULADO';
  emitidoHaceDias?: number;
  validoDias?: number;
  respondidoPor?: number;
  renglones: RenglonSeed[];
}

async function crearPresupuesto(
  tx: Tx,
  datos: PresupuestoSeed,
  ctx: {
    idsSubsistema: Map<string, number>;
    catalogo: Map<string, { id: number; descripcion: string; precioReferencia: string }>;
    tarifa: string;
  },
): Promise<void> {
  const ahora = Date.now();
  const emitido = datos.emitidoHaceDias === undefined ? null : ahora - datos.emitidoHaceDias * 86_400_000;
  const [presupuesto] = await tx
    .insert(presupuestos)
    .values({
      otId: datos.otId,
      mecanicoId: datos.mecanicoId,
      estado: datos.estado,
      emitidoEn: emitido === null ? null : new Date(emitido),
      validoHasta:
        emitido === null
          ? null
          : new Date(emitido + (datos.validoDias ?? 7) * 86_400_000).toISOString().slice(0, 10),
      respondidoEn: datos.respondidoPor === undefined ? null : new Date((emitido ?? ahora) + 86_400_000),
      respondidoPor: datos.respondidoPor ?? null,
    })
    .returning({ id: presupuestos.id });
  const presupuestoId = requeridoDe(presupuesto, 'un presupuesto').id;

  for (const [i, renglon] of datos.renglones.entries()) {
    const [fila] = await tx
      .insert(presupuestoRenglones)
      .values({
        presupuestoId,
        orden: i + 1,
        descripcion: renglon.descripcion,
        subsistemaId: requerir(ctx.idsSubsistema, renglon.subsistema),
        criticidad: renglon.criticidad,
        decision: renglon.decision ?? 'PENDIENTE',
      })
      .returning({ id: presupuestoRenglones.id });
    const renglonId = requeridoDe(fila, 'un renglón').id;

    await tx.insert(presupuestoItems).values(
      renglon.items.map((item) => {
        if (item.repuesto) {
          const repuesto = requeridoDe(ctx.catalogo.get(item.repuesto), `el repuesto ${item.repuesto}`);
          return {
            renglonId,
            tipo: 'REPUESTO' as const,
            repuestoId: repuesto.id,
            descripcion: repuesto.descripcion,
            cantidad: item.cantidad ?? '1.00',
            precioUnitario: repuesto.precioReferencia,
          };
        }
        return {
          renglonId,
          tipo: 'MANO_OBRA' as const,
          descripcion: item.manoObra ?? 'Mano de obra',
          cantidad: item.horas ?? '1.00',
          precioUnitario: ctx.tarifa,
        };
      }),
    );
  }
}

interface PreReservaIaSeed {
  patente: string;
  diaOffset: number;
  hora: string;
  puesto: string;
  subsistema: string;
  sintoma: string;
  resumenTecnico: string;
  severidad: 'BAJA' | 'MEDIA' | 'ALTA' | 'CRITICA';
}

/** Pre-reserva del asistente: cadena completa conversación → mensajes → triaje → turno (ck_turno_origen_ia). */
async function crearPreReservaIa(
  tx: Tx,
  datos: PreReservaIaSeed,
  ctx: { idsSubsistema: Map<string, number>; zona: string; adminId: number },
): Promise<void> {
  const { vehiculoId, clienteId } = await vehiculoConTitular(tx, datos.patente);
  const subsistemaId = requerir(ctx.idsSubsistema, datos.subsistema);

  const [conversacion] = await tx
    .insert(conversacionesIa)
    .values({
      clienteId,
      tipo: 'TRIAJE',
      estado: 'RESERVADA',
      modeloLlm: 'gemini-2.5-flash',
      promptVersion: 'v1',
    })
    .returning({ id: conversacionesIa.id });
  const conversacionId = requeridoDe(conversacion, 'una conversación').id;

  await tx.insert(mensajesIa).values([
    { conversacionId, autor: 'CLIENTE', contenido: datos.sintoma },
    {
      conversacionId,
      autor: 'AGENTE',
      contenido: `Anotado. Te dejo una pre-reserva para que lo revise un mecánico.`,
    },
  ]);

  const [triaje] = await tx
    .insert(triajes)
    .values({
      conversacionId,
      vehiculoId,
      subsistemaId,
      severidad: datos.severidad,
      confianza: '0.80',
      sintomas: [datos.sintoma],
      resumenTecnico: datos.resumenTecnico,
    })
    .returning({ id: triajes.id });
  const triajeId = requeridoDe(triaje, 'un triaje').id;

  const [puesto] = await tx
    .select({ id: puestosTrabajo.id })
    .from(puestosTrabajo)
    .where(eq(puestosTrabajo.codigo, datos.puesto));
  const puestoId = requeridoDe(puesto, `el puesto ${datos.puesto}`).id;

  const fecha = instanteLocal(
    new Date(Date.now() + datos.diaOffset * 86_400_000).toISOString().slice(0, 10),
    datos.hora,
    ctx.zona,
  );
  const fin = new Date(fecha.getTime() + 60 * 60_000);

  await tx.insert(turnos).values({
    clienteId,
    vehiculoId,
    puestoId,
    subsistemaId,
    triajeId,
    rango: { inicio: fecha, fin },
    estado: 'PRE_RESERVADO',
    origen: 'AGENTE_IA',
    motivo: datos.sintoma,
    expiraEn: new Date(Date.now() + 24 * 60 * 60_000),
    creadoPor: ctx.adminId,
  });
}

interface TurnoMostradorSeed {
  patente: string;
  diaOffset: number;
  hora: string;
  puesto: string;
  subsistema: string;
  motivo: string;
  origen: 'MOSTRADOR' | 'WEB_CLIENTE';
}

async function crearTurnoConfirmado(
  tx: Tx,
  datos: TurnoMostradorSeed,
  ctx: { idsSubsistema: Map<string, number>; zona: string; adminId: number },
): Promise<void> {
  const { vehiculoId, clienteId } = await vehiculoConTitular(tx, datos.patente);
  const [puesto] = await tx
    .select({ id: puestosTrabajo.id })
    .from(puestosTrabajo)
    .where(eq(puestosTrabajo.codigo, datos.puesto));
  const puestoId = requeridoDe(puesto, `el puesto ${datos.puesto}`).id;
  const fecha = instanteLocal(
    new Date(Date.now() + datos.diaOffset * 86_400_000).toISOString().slice(0, 10),
    datos.hora,
    ctx.zona,
  );
  const fin = new Date(fecha.getTime() + 60 * 60_000);

  await tx.insert(turnos).values({
    clienteId,
    vehiculoId,
    puestoId,
    subsistemaId: requerir(ctx.idsSubsistema, datos.subsistema),
    rango: { inicio: fecha, fin },
    estado: 'CONFIRMADO',
    origen: datos.origen,
    motivo: datos.motivo,
    creadoPor: ctx.adminId,
  });
}

interface OtSeed {
  patente: string;
  mecanico: 0 | 1;
  estado: 'PENDIENTE' | 'EN_REPARACION' | 'ESPERA_REPUESTOS' | 'FINALIZADO' | 'ENTREGADO' | 'CANCELADA';
  km: number;
  motivo: string;
  diagnostico?: string;
  conMotor: boolean;
  items: ItemSeed[];
  presupuesto?: Omit<PresupuestoSeed, 'otId' | 'mecanicoId'>;
}

/**
 * Carga sobre los clientes/vehículos de `sembrarDemo`: una OT nueva por cada estado que falta mostrar
 * (`PENDIENTE`/`EN_REPARACION`/`ESPERA_REPUESTOS`/`FINALIZADO`/`CANCELADA`, más dos `ENTREGADO` extra para
 * variedad de presupuestos), con el estado del motor cargado en todas menos una, y presupuestos en distintos
 * estados (`BORRADOR`/`APROBADO_PARCIAL`/`APROBADO`/`ANULADO`/`RECHAZADO`/`VENCIDO`; `EMITIDO` lo deja ver el
 * propio guion en vivo, pasos 7-8). También siembra la agenda de la semana (confirmados + pre-reservas del
 * asistente). No toca HJK482/Lucía: esa combinación queda libre para el flujo en vivo del guion.
 */
export async function sembrarPresentacion(tx: Tx): Promise<boolean> {
  const [yaCargado] = await tx.select({ id: turnos.id }).from(turnos).limit(1);
  if (yaCargado) return false;

  const [admin] = await tx
    .select({ id: usuarios.id })
    .from(usuarios)
    .where(eq(usuarios.rol, 'ADMIN'))
    .orderBy(usuarios.id)
    .limit(1);
  const adminId = requeridoDe(admin, 'un administrador (¿corrió el seed base?)').id;
  const [config] = await tx
    .select({ tarifa: configuracionTaller.tarifaHoraManoObra, zona: configuracionTaller.zonaHoraria })
    .from(configuracionTaller);
  const { tarifa, zona } = requeridoDe(config, 'la configuración del taller');
  const idsSubsistema = await idsDeSubsistemas(tx);
  const catalogo = new Map(
    (await tx.select().from(repuestos)).map((r) => [
      r.codigo,
      { id: r.id, descripcion: r.descripcion, precioReferencia: r.precioReferencia },
    ]),
  );
  const mecanicos = await Promise.all(
    ['mecanico1@taller.local', 'mecanico2@taller.local'].map(async (email) => {
      const [usuario] = await tx.select({ id: usuarios.id }).from(usuarios).where(eq(usuarios.email, email));
      const usuarioId = requeridoDe(usuario, `el usuario ${email}`).id;
      const [empleado] = await tx
        .select({ id: empleados.id })
        .from(empleados)
        .where(eq(empleados.usuarioId, usuarioId));
      return { usuarioId, empleadoId: requeridoDe(empleado, `el empleado de ${email}`).id };
    }),
  );

  const ctx = { idsSubsistema, zona, adminId };

  const OTS: OtSeed[] = [
    {
      patente: 'PQR215',
      mecanico: 0,
      estado: 'PENDIENTE',
      km: 68_000,
      motivo: 'Ruido metálico al frenar, más fuerte en frío',
      conMotor: true,
      items: [{ subsistema: 'FRENOS', repuesto: 'PASTILLAS-DEL', cantidad: '1.00' }],
      presupuesto: {
        estado: 'BORRADOR',
        renglones: [
          {
            descripcion: 'Cambio de pastillas delanteras',
            subsistema: 'FRENOS',
            criticidad: 'AMARILLO',
            items: [{ subsistema: 'FRENOS', repuesto: 'PASTILLAS-DEL' }],
          },
        ],
      },
    },
    {
      patente: 'AB412CD',
      mecanico: 1,
      estado: 'EN_REPARACION',
      km: 52_000,
      motivo: 'Service de los 50.000 km + ruido de suspensión delantera',
      conMotor: true,
      items: [{ subsistema: 'MANTENIMIENTO', repuesto: 'ACE-5W30', cantidad: '4.00' }],
      presupuesto: {
        estado: 'APROBADO_PARCIAL',
        emitidoHaceDias: 2,
        respondidoPor: adminId,
        renglones: [
          {
            descripcion: 'Amortiguador delantero izquierdo con pérdida de aceite',
            subsistema: 'SUSPENSION',
            criticidad: 'ROJO',
            decision: 'APROBADO',
            items: [{ subsistema: 'SUSPENSION', repuesto: 'AMORTIGUADOR-DEL' }],
          },
          {
            descripcion: 'Service de aceite y filtros',
            subsistema: 'MANTENIMIENTO',
            criticidad: 'AMARILLO',
            decision: 'APROBADO',
            items: [
              { subsistema: 'MANTENIMIENTO', repuesto: 'ACE-5W30', cantidad: '4.00' },
              { subsistema: 'MANTENIMIENTO', repuesto: 'FIL-ACEITE' },
            ],
          },
          {
            descripcion: 'Batería con baja carga, conviene cambiarla',
            subsistema: 'ENCENDIDO_ELECTRICO',
            criticidad: 'VERDE',
            decision: 'RECHAZADO',
            items: [{ subsistema: 'ENCENDIDO_ELECTRICO', repuesto: 'BATERIA-60AH' }],
          },
        ],
      },
    },
    {
      patente: 'AD517FG',
      mecanico: 0,
      estado: 'ESPERA_REPUESTOS',
      km: 41_500,
      motivo: 'Pierde líquido refrigerante, hay que revisar la bomba de agua',
      conMotor: true,
      items: [{ subsistema: 'REFRIGERACION', repuesto: 'BOMBA-AGUA' }],
      presupuesto: {
        estado: 'APROBADO',
        emitidoHaceDias: 3,
        respondidoPor: adminId,
        renglones: [
          {
            descripcion: 'Bomba de agua con pérdida',
            subsistema: 'REFRIGERACION',
            criticidad: 'ROJO',
            decision: 'APROBADO',
            items: [
              { subsistema: 'REFRIGERACION', repuesto: 'BOMBA-AGUA' },
              { subsistema: 'REFRIGERACION', manoObra: 'Reemplazo de bomba de agua', horas: '2.00' },
            ],
          },
        ],
      },
    },
    {
      patente: 'AE901HJ',
      mecanico: 1,
      estado: 'FINALIZADO',
      km: 29_800,
      motivo: 'Cambio de kit de distribución por kilometraje',
      conMotor: true,
      items: [{ subsistema: 'MOTOR', repuesto: 'KIT-DISTRIBUCION' }],
      presupuesto: {
        estado: 'APROBADO',
        emitidoHaceDias: 4,
        respondidoPor: adminId,
        renglones: [
          {
            descripcion: 'Kit de distribución preventivo (60.000 km)',
            subsistema: 'MOTOR',
            criticidad: 'AMARILLO',
            decision: 'APROBADO',
            items: [
              { subsistema: 'MOTOR', repuesto: 'KIT-DISTRIBUCION' },
              { subsistema: 'MOTOR', manoObra: 'Reemplazo del kit de distribución', horas: '4.00' },
            ],
          },
        ],
      },
    },
    {
      patente: 'AC330KL',
      mecanico: 0,
      estado: 'CANCELADA',
      km: 95_200,
      motivo: 'Testigo de check engine encendido',
      conMotor: false,
      items: [],
      presupuesto: {
        estado: 'ANULADO',
        emitidoHaceDias: 6,
        renglones: [
          {
            descripcion: 'Diagnóstico de la falla del testigo',
            subsistema: 'ENCENDIDO_ELECTRICO',
            criticidad: 'AMARILLO',
            items: [{ subsistema: 'ENCENDIDO_ELECTRICO', manoObra: 'Diagnóstico', horas: '1.00' }],
          },
        ],
      },
    },
    {
      patente: 'AD778MN',
      mecanico: 1,
      estado: 'ENTREGADO',
      km: 18_300,
      motivo: 'Cambio de amortiguadores delanteros',
      conMotor: true,
      items: [{ subsistema: 'SUSPENSION', repuesto: 'AMORTIGUADOR-DEL', cantidad: '2.00' }],
      presupuesto: {
        estado: 'RECHAZADO',
        emitidoHaceDias: 20,
        respondidoPor: adminId,
        renglones: [
          {
            descripcion: 'Discos de freno traseros (preventivo)',
            subsistema: 'FRENOS',
            criticidad: 'VERDE',
            decision: 'RECHAZADO',
            items: [{ subsistema: 'FRENOS', repuesto: 'DISCOS-DEL' }],
          },
        ],
      },
    },
    {
      patente: 'OPQ654',
      mecanico: 0,
      estado: 'ENTREGADO',
      km: 112_000,
      motivo: 'Cambio de líquido de frenos y revisión general',
      conMotor: true,
      items: [{ subsistema: 'FRENOS', repuesto: 'LIQ-FRENOS' }],
      presupuesto: {
        estado: 'VENCIDO',
        emitidoHaceDias: 15,
        validoDias: 7,
        renglones: [
          {
            descripcion: 'Correa de distribución (se acerca al intervalo)',
            subsistema: 'MOTOR',
            criticidad: 'AMARILLO',
            items: [{ subsistema: 'MOTOR', repuesto: 'KIT-DISTRIBUCION' }],
          },
        ],
      },
    },
  ];

  for (const ot of OTS) {
    const { vehiculoId, clienteId } = await vehiculoConTitular(tx, ot.patente);
    const mecanico = requeridoDe(mecanicos[ot.mecanico], 'un mecánico');

    const cerrada = ot.estado === 'ENTREGADO';
    const ahora = Date.now();
    const ingresadoEn = new Date(ahora - 10 * 86_400_000);
    const finalizadoEn =
      ot.estado === 'FINALIZADO' || ot.estado === 'ENTREGADO'
        ? new Date(ingresadoEn.getTime() + 2 * 86_400_000)
        : null;
    const entregadoEn = cerrada ? new Date((finalizadoEn ?? ingresadoEn).getTime() + 86_400_000) : null;

    const [fila] = await tx
      .insert(ordenesTrabajo)
      .values({
        vehiculoId,
        clienteId,
        mecanicoId: mecanico.empleadoId,
        estado: ot.estado,
        kmIngreso: ot.km,
        motivoIngreso: ot.motivo,
        diagnostico: ot.diagnostico ?? null,
        ingresadoEn,
        finalizadoEn,
        entregadoEn,
        creadoPor: adminId,
      })
      .returning({ id: ordenesTrabajo.id });
    const otId = requeridoDe(fila, 'una OT').id;

    if (ot.conMotor) {
      await tx.insert(otInspeccionesIngreso).values({
        otId,
        temperaturaRefrigeranteC: 90,
        presionAceiteBar: '3.2',
        voltajeBateriaV: '12.5',
        registradoPor: mecanico.usuarioId,
      });
    }

    if (ot.items.length > 0) {
      await itemsDeOt(tx, ot.items, {
        otId,
        idsSubsistema,
        catalogo,
        tarifa,
        registradoPor: mecanico.usuarioId,
      });
    }

    if (ot.presupuesto) {
      await crearPresupuesto(
        tx,
        { ...ot.presupuesto, otId, mecanicoId: mecanico.empleadoId },
        { idsSubsistema, catalogo, tarifa },
      );
    }
  }

  const PRE_RESERVAS: PreReservaIaSeed[] = [
    {
      patente: 'AE901HJ',
      diaOffset: 1,
      hora: '09:00',
      puesto: 'E2',
      subsistema: 'MOTOR',
      sintoma: 'Pierde potencia al acelerar y a veces se apaga en ralentí',
      resumenTecnico: 'Posible falla de alimentación/inyección: pérdida de potencia y calado en ralentí.',
      severidad: 'MEDIA',
    },
    {
      patente: 'AD778MN',
      diaOffset: 2,
      hora: '09:30',
      puesto: 'E1',
      subsistema: 'ENCENDIDO_ELECTRICO',
      sintoma: 'Cuesta arrancar a la mañana, el motor de arranque gira lento',
      resumenTecnico: 'Arranque lento en frío: candidato batería/motor de arranque.',
      severidad: 'MEDIA',
    },
    {
      patente: 'PQR215',
      diaOffset: 3,
      hora: '14:00',
      puesto: 'E1',
      subsistema: 'TRANSMISION',
      sintoma: 'La caja patina al cambiar de marcha desde hace unos días',
      resumenTecnico: 'Patinado de caja al cambiar: candidato embrague/transmisión.',
      severidad: 'ALTA',
    },
  ];
  for (const pre of PRE_RESERVAS) await crearPreReservaIa(tx, pre, ctx);

  const TURNOS_CONFIRMADOS: TurnoMostradorSeed[] = [
    {
      patente: 'PQR215',
      diaOffset: 0,
      hora: '10:00',
      puesto: 'E1',
      subsistema: 'FRENOS',
      motivo: 'Ruido al frenar',
      origen: 'MOSTRADOR',
    },
    {
      patente: 'AD517FG',
      diaOffset: 0,
      hora: '15:00',
      puesto: 'B1',
      subsistema: 'SUSPENSION',
      motivo: 'Ruido en la suspensión',
      origen: 'WEB_CLIENTE',
    },
    {
      patente: 'OPQ654',
      diaOffset: 1,
      hora: '14:30',
      puesto: 'F1',
      subsistema: 'MANTENIMIENTO',
      motivo: 'Service programado',
      origen: 'MOSTRADOR',
    },
    {
      patente: 'AB412CD',
      diaOffset: 2,
      hora: '15:30',
      puesto: 'E2',
      subsistema: 'FRENOS',
      motivo: 'Chillido al frenar',
      origen: 'WEB_CLIENTE',
    },
    {
      patente: 'AC330KL',
      diaOffset: 3,
      hora: '10:00',
      puesto: 'B1',
      subsistema: 'MANTENIMIENTO',
      motivo: 'Cambio de aceite',
      origen: 'MOSTRADOR',
    },
    {
      patente: 'AD517FG',
      diaOffset: 4,
      hora: '09:00',
      puesto: 'F1',
      subsistema: 'MOTOR',
      motivo: 'Consumo alto de combustible',
      origen: 'MOSTRADOR',
    },
    {
      patente: 'OPQ654',
      diaOffset: 4,
      hora: '15:00',
      puesto: 'E2',
      subsistema: 'LUBRICACION',
      motivo: 'Pérdida de aceite',
      origen: 'WEB_CLIENTE',
    },
    {
      patente: 'AC330KL',
      diaOffset: 5,
      hora: '10:30',
      puesto: 'E1',
      subsistema: 'FRENOS',
      motivo: 'Revisión de frenos',
      origen: 'MOSTRADOR',
    },
  ];
  for (const t of TURNOS_CONFIRMADOS) await crearTurnoConfirmado(tx, t, ctx);

  return true;
}
