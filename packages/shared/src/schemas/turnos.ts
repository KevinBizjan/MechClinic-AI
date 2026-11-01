import { z } from 'zod';
import { estadoTurnoSchema, origenTurnoSchema, severidadSchema } from '../enums';
import {
  idSmallintQuerySchema,
  idSmallintSchema,
  paginacionQuerySchema,
  paginado,
  siVacioAusente,
} from './comun';

// Contrato de disponibilidad y turnos (M4-P4, docs/03 §6 y §7.1, docs/02 §10.2).

const instanteSchema = z.iso.datetime({ offset: true });

/** Cuántos días abarca como máximo una consulta de disponibilidad: acota el cálculo y los resultados. */
export const MAX_DIAS_DISPONIBILIDAD = 62;

const MS_POR_DIA = 86_400_000;
// Dos fechas ISO `YYYY-MM-DD`: la diferencia en días calendario, sin zona horaria.
const diasEntreFechas = (desde: string, hasta: string) =>
  (Date.parse(hasta) - Date.parse(desde)) / MS_POR_DIA;

/** `GET /disponibilidad`: la duración del turno sale del subsistema; `hasta` (incluido) por defecto es `desde`. */
export const disponibilidadQuerySchema = z
  .object({
    desde: z.iso.date('Ingresá una fecha válida.'),
    hasta: z.iso.date('Ingresá una fecha válida.').optional(),
    subsistemaId: idSmallintQuerySchema,
  })
  .refine((consulta) => !consulta.hasta || consulta.hasta >= consulta.desde, {
    path: ['hasta'],
    message: 'El último día no puede ser anterior al primero.',
  })
  .refine(
    (consulta) =>
      !consulta.hasta || diasEntreFechas(consulta.desde, consulta.hasta) < MAX_DIAS_DISPONIBILIDAD,
    {
      path: ['hasta'],
      message: `Podés consultar hasta ${MAX_DIAS_DISPONIBILIDAD} días por vez.`,
    },
  );
export type DisponibilidadQuery = z.output<typeof disponibilidadQuerySchema>;

/** Un horario ofrecido. Al cliente no se le muestra el puesto, sólo cuántos hay libres (docs/03 §6). */
export const franjaDisponibleSchema = z.object({
  inicio: instanteSchema,
  fin: instanteSchema,
  puestosLibres: z.number().int().positive(),
});
export type FranjaDisponibleDTO = z.infer<typeof franjaDisponibleSchema>;
export const franjasDisponiblesSchema = z.array(franjaDisponibleSchema);

/**
 * `POST /turnos`. `clienteId` lo manda el ADMIN en el mostrador; si lo manda un CLIENTE el servicio lo ignora:
 * el titular es siempre quien está autenticado, nunca un id del body (CLAUDE.md §6).
 */
export const turnoAltaSchema = z.object({
  clienteId: z.number().int().positive().optional(),
  vehiculoId: z.number().int().positive(),
  subsistemaId: idSmallintSchema,
  /** Uno de los inicios que ofrece `GET /disponibilidad`. */
  inicio: instanteSchema,
  /** Puesto que el mostrador prefiere (el hueco que tocó en la grilla); un CLIENTE no elige: el servicio lo ignora. */
  puestoId: idSmallintSchema.optional(),
  motivo: siVacioAusente(z.string().trim().max(500, 'No puede superar los 500 caracteres.').optional()),
});
export type TurnoAltaInput = z.input<typeof turnoAltaSchema>;
export type TurnoAlta = z.output<typeof turnoAltaSchema>;

export const reprogramarTurnoSchema = z.object({ inicio: instanteSchema });
export type ReprogramarTurnoInput = z.input<typeof reprogramarTurnoSchema>;
export type ReprogramarTurno = z.output<typeof reprogramarTurnoSchema>;

/**
 * `POST /turnos/:id/cancelar`. El motivo es opcional y le llega al cliente en el aviso. Sin cuerpo se acepta: en
 * Express 5 `req.body` queda sin definir, de ahí el `default`.
 */
export const cancelarTurnoSchema = z
  .object({
    motivo: siVacioAusente(z.string().trim().max(300, 'No puede superar los 300 caracteres.').optional()),
  })
  .default({});
export type CancelarTurnoInput = z.input<typeof cancelarTurnoSchema>;
export type CancelarTurno = z.output<typeof cancelarTurnoSchema>;

/** Estados separados por coma: `?estado=PRE_RESERVADO,CONFIRMADO`. */
const estadosQuerySchema = z
  .string()
  .transform((texto) => texto.split(',').map((estado) => estado.trim()))
  .pipe(z.array(estadoTurnoSchema).min(1));

/**
 * `GET /turnos`. Los días son locales y `hasta` va incluido; sin ellos no se acota por fecha. Un CLIENTE sólo ve
 * sus turnos: el servicio ignora `clienteId` si lo manda.
 */
export const listarTurnosQuerySchema = paginacionQuerySchema
  .extend({
    pageSize: z.coerce.number().int().min(1).max(200).default(50),
    desde: z.iso.date().optional(),
    hasta: z.iso.date().optional(),
    estado: estadosQuerySchema.optional(),
    puestoId: idSmallintQuerySchema.optional(),
    clienteId: z.coerce.number().int().positive().optional(),
    vehiculoId: z.coerce.number().int().positive().optional(),
    orden: z.enum(['asc', 'desc']).default('asc'),
  })
  .refine((filtros) => !(filtros.desde && filtros.hasta) || filtros.hasta >= filtros.desde, {
    path: ['hasta'],
    message: 'El último día no puede ser anterior al primero.',
  });
export type ListarTurnosQuery = z.output<typeof listarTurnosQuerySchema>;

export const turnoSchema = z.object({
  id: z.number().int(),
  estado: estadoTurnoSchema,
  origen: origenTurnoSchema,
  inicio: instanteSchema,
  fin: instanteSchema,
  motivo: z.string().nullable(),
  /** Sólo una pre-reserva vence: pasado ese instante se libera sola. */
  expiraEn: instanteSchema.nullable(),
  puesto: z.object({ id: z.number().int(), codigo: z.string(), nombre: z.string() }),
  subsistema: z.object({ id: z.number().int(), codigo: z.string(), nombre: z.string() }).nullable(),
  vehiculo: z.object({
    id: z.number().int(),
    patente: z.string(),
    marca: z.string(),
    modelo: z.string(),
  }),
  cliente: z.object({ id: z.number().int(), nombre: z.string(), apellido: z.string().nullable() }),
  /** Informe de triaje del asistente (M7); `null` en los turnos de mostrador y de la web. */
  triajeId: z.number().int().nullable(),
  severidad: severidadSchema.nullable(),
  /** 0 a 1. */
  confianza: z.number().min(0).max(1).nullable(),
  resumenTecnico: z.string().nullable(),
  creadoEn: instanteSchema,
  actualizadoEn: instanteSchema,
});
export type TurnoDTO = z.infer<typeof turnoSchema>;

export const paginaTurnosSchema = paginado(turnoSchema);
export type PaginaTurnosDTO = z.infer<typeof paginaTurnosSchema>;
