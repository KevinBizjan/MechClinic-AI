import { z } from 'zod';
import { estadoTurnoSchema, tipoPuestoSchema } from '../enums';
import { idSmallintQuerySchema, idSmallintSchema } from './comun';

// Contrato de la configuración de la agenda (M4-P3, docs/02 §10.2): puestos, horarios hábiles y bloqueos.

const instanteSchema = z.iso.datetime({ offset: true });

const soloSiHayCambios = (cambios: object) => Object.values(cambios).some((valor) => valor !== undefined);
const MENSAJE_SIN_CAMBIOS = 'Enviá al menos un campo a modificar.';

// --- Puestos de trabajo ---

/** Código corto del puesto ('E1', 'BOX2'): mayúsculas, sin espacios. */
export const codigoPuestoSchema = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.string().regex(/^[A-Z0-9_-]{1,20}$/, 'Usá letras, números, guiones o guiones bajos (hasta 20).'));

const datosPuestoSchema = z.object({
  codigo: codigoPuestoSchema,
  nombre: z.string().trim().min(1, 'Ingresá el nombre.').max(100, 'No puede superar los 100 caracteres.'),
  tipo: tipoPuestoSchema,
  // smallint: orden de asignación y de visualización.
  orden: z.number().int().min(0).max(32767),
});

/** `orden` es opcional: sin él, el puesto nuevo va último. */
export const puestoAltaSchema = datosPuestoSchema.partial({ orden: true });
export type PuestoAltaInput = z.input<typeof puestoAltaSchema>;
export type PuestoAlta = z.output<typeof puestoAltaSchema>;

/** Los puestos no se borran: se desactivan con `activo: false`. */
export const puestoEdicionSchema = datosPuestoSchema
  .extend({ activo: z.boolean() })
  .partial()
  .refine(soloSiHayCambios, MENSAJE_SIN_CAMBIOS);
export type PuestoEdicionInput = z.input<typeof puestoEdicionSchema>;
export type PuestoEdicion = z.output<typeof puestoEdicionSchema>;

export const listarPuestosQuerySchema = z.object({
  activo: z
    .enum(['true', 'false'])
    .transform((valor) => valor === 'true')
    .optional(),
});
export type ListarPuestosQuery = z.output<typeof listarPuestosQuerySchema>;

export const puestoSchema = z.object({
  id: z.number().int(),
  codigo: z.string(),
  nombre: z.string(),
  tipo: tipoPuestoSchema,
  orden: z.number().int(),
  activo: z.boolean(),
  creadoEn: instanteSchema,
  actualizadoEn: instanteSchema,
});
export type PuestoDTO = z.infer<typeof puestoSchema>;
export const puestosSchema = z.array(puestoSchema);

// --- Horarios hábiles ---

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Hora local `HH:MM`. */
export const horaDesdeSchema = z.string().trim().regex(HORA, 'Ingresá una hora válida (HH:MM).');
/** Como `horaDesdeSchema`, más `24:00`: una franja que llega a la medianoche. */
export const horaHastaSchema = z
  .string()
  .trim()
  .refine((hora) => HORA.test(hora) || hora === '24:00', 'Ingresá una hora válida (HH:MM).');

/** Una franja semanal; un turno cortado son dos franjas del mismo día. El solapamiento lo valida el servicio (S8). */
export const horarioHabilAltaSchema = z
  .object({
    // ISO-8601: 1 = lunes.
    diaSemana: z.number().int().min(1, 'El día va de 1 (lunes) a 7 (domingo).').max(7),
    horaDesde: horaDesdeSchema,
    horaHasta: horaHastaSchema,
  })
  .refine((franja) => franja.horaHasta > franja.horaDesde, {
    path: ['horaHasta'],
    message: 'El cierre tiene que ser posterior a la apertura.',
  });
export type HorarioHabilAltaInput = z.input<typeof horarioHabilAltaSchema>;
export type HorarioHabilAlta = z.output<typeof horarioHabilAltaSchema>;

export const horarioHabilSchema = z.object({
  id: z.number().int(),
  diaSemana: z.number().int(),
  horaDesde: z.string(),
  horaHasta: z.string(),
});
export type HorarioHabilDTO = z.infer<typeof horarioHabilSchema>;
export const horariosHabilesSchema = z.array(horarioHabilSchema);

// --- Bloqueos ---

/**
 * Alta de un bloqueo: o `inicio` y `fin` (instantes con offset, para un tramo del día) o `desde` y `hasta`
 * (fechas locales, días enteros, `hasta` incluido). Sin `puestoId` bloquea todo el taller.
 */
const datosBloqueoSchema = z.object({
  puestoId: idSmallintSchema.nullable().optional(),
  motivo: z.string().trim().min(1, 'Ingresá el motivo.').max(200, 'No puede superar los 200 caracteres.'),
  inicio: instanteSchema.optional(),
  fin: instanteSchema.optional(),
  desde: z.iso.date().optional(),
  hasta: z.iso.date().optional(),
});

export type BloqueoAlta = { puestoId: number | null; motivo: string } & (
  | { tipo: 'HORAS'; inicio: string; fin: string }
  | { tipo: 'DIAS'; desde: string; hasta: string }
);

export const bloqueoAltaSchema = datosBloqueoSchema.transform((datos, ctx): BloqueoAlta => {
  const { motivo, puestoId = null } = datos;
  const porHoras = datos.inicio !== undefined || datos.fin !== undefined;
  const porDias = datos.desde !== undefined || datos.hasta !== undefined;

  if (porHoras === porDias) {
    ctx.addIssue({
      code: 'custom',
      message: 'Indicá desde y hasta (días completos) o inicio y fin (con hora), pero no ambos.',
    });
    return z.NEVER;
  }

  if (porHoras) {
    const { inicio, fin } = datos;
    if (inicio === undefined || fin === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: [inicio === undefined ? 'inicio' : 'fin'],
        message: 'Indicá el inicio y el fin.',
      });
      return z.NEVER;
    }
    if (Date.parse(fin) <= Date.parse(inicio)) {
      ctx.addIssue({ code: 'custom', path: ['fin'], message: 'El fin tiene que ser posterior al inicio.' });
      return z.NEVER;
    }
    return { puestoId, motivo, tipo: 'HORAS', inicio, fin };
  }

  const { desde, hasta } = datos;
  if (desde === undefined || hasta === undefined) {
    ctx.addIssue({
      code: 'custom',
      path: [desde === undefined ? 'desde' : 'hasta'],
      message: 'Indicá el primer y el último día.',
    });
    return z.NEVER;
  }
  // Las fechas ISO se ordenan como texto.
  if (hasta < desde) {
    ctx.addIssue({
      code: 'custom',
      path: ['hasta'],
      message: 'El último día no puede ser anterior al primero.',
    });
    return z.NEVER;
  }
  return { puestoId, motivo, tipo: 'DIAS', desde, hasta };
});
export type BloqueoAltaInput = z.input<typeof bloqueoAltaSchema>;

/** `GET /bloqueos`: sin `desde`, los que siguen vigentes hoy o empiezan después. */
export const listarBloqueosQuerySchema = z
  .object({
    desde: z.iso.date().optional(),
    hasta: z.iso.date().optional(),
    // Un puesto: sus bloqueos más los de todo el taller.
    puestoId: idSmallintQuerySchema.optional(),
  })
  .refine((filtros) => !(filtros.desde && filtros.hasta) || filtros.hasta >= filtros.desde, {
    path: ['hasta'],
    message: 'El último día no puede ser anterior al primero.',
  });
export type ListarBloqueosQuery = z.output<typeof listarBloqueosQuerySchema>;

export const bloqueoSchema = z.object({
  id: z.number().int(),
  /** `null`: todo el taller. */
  puestoId: z.number().int().nullable(),
  inicio: instanteSchema,
  fin: instanteSchema,
  motivo: z.string(),
  creadoPor: z.number().int(),
  creadoEn: instanteSchema,
});
export type BloqueoDTO = z.infer<typeof bloqueoSchema>;
export const bloqueosSchema = z.array(bloqueoSchema);

/** Un turno activo que cae dentro de un bloqueo: el taller lo tiene que reprogramar. */
export const turnoAfectadoSchema = z.object({
  id: z.number().int(),
  estado: estadoTurnoSchema,
  inicio: instanteSchema,
  fin: instanteSchema,
  puesto: z.object({ id: z.number().int(), codigo: z.string(), nombre: z.string() }),
  vehiculo: z.object({
    id: z.number().int(),
    patente: z.string(),
    marca: z.string(),
    modelo: z.string(),
  }),
  cliente: z.object({ id: z.number().int(), nombre: z.string(), apellido: z.string().nullable() }),
});
export type TurnoAfectadoDTO = z.infer<typeof turnoAfectadoSchema>;

/** `POST /bloqueos`: el bloqueo creado y los turnos que quedaron adentro. */
export const bloqueoCreadoSchema = z.object({
  bloqueo: bloqueoSchema,
  turnosAfectados: z.array(turnoAfectadoSchema),
});
export type BloqueoCreadoDTO = z.infer<typeof bloqueoCreadoSchema>;

/** `POST /bloqueos/vista-previa`: lo mismo, sin crear nada (app/config-bloqueo.png). */
export const vistaPreviaBloqueoSchema = z.object({
  inicio: instanteSchema,
  fin: instanteSchema,
  turnosAfectados: z.array(turnoAfectadoSchema),
});
export type VistaPreviaBloqueoDTO = z.infer<typeof vistaPreviaBloqueoSchema>;
