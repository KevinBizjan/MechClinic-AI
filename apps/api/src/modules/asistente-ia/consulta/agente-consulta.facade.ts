import type { RedirigirAConsulta, RespuestaConsultaDTO } from '@taller/shared';
import type { Logger } from 'pino';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/app-error';
import type { ActorCliente, Db } from '../../../shared/types';
import type { CatalogoService } from '../../catalogo/catalogo.service';
import type { ClientesVehiculosService } from '../../clientes-vehiculos/clientes-vehiculos.service';
import type { CoincidenciaHistorial, HistorialService } from '../../historial/historial.service';
import type {
  CambiosConversacion,
  ConversacionesRepository,
  FilaConversacion,
} from '../conversaciones.repository';
import { type LlmClient, LlmError, type MensajeHistorial } from '../llm/llm-client';
import type { FilaMensajeIa, MensajesIaRepository } from '../mensajes-ia.repository';
import { type IntencionConsultaLlm, intencionConsultaLlmSchema } from './domain/intencion-llm.schema';
import { redaccionConsultaLlmSchema } from './domain/redaccion-llm.schema';
import { PROMPT_VERSION } from './prompts/consulta.v1';
import {
  construirSystemInstructionIntencion,
  construirSystemInstructionRedaccion,
} from './prompts/prompt-builder';

/** Sin vehículos no hay opciones que elegir: se le dice dónde cargar uno en vez de preguntar "¿cuál?" al aire. */
const MENSAJE_SIN_VEHICULOS =
  'Todavía no tenés ningún vehículo cargado. Agregalo en "Mis vehículos" y después volvemos a consultar.';

const MAX_MENSAJES_CLIENTE = 20;
const TEXTO_SIN_REGISTRO = 'No tengo registrado ese servicio para este vehículo.';

export interface VehiculoDisponibleConsulta {
  id: number;
  patente: string;
  marca: string;
  modelo: string;
}

export interface EstadoAsistenteConsulta {
  conversacion: FilaConversacion;
  mensajes: FilaMensajeIa[];
  vehiculosDisponibles: VehiculoDisponibleConsulta[];
  vehiculoId: number | null;
}

interface FichaConsulta {
  vehiculoId: number | null;
}

interface Dependencias {
  db: Db;
  conversaciones: ConversacionesRepository;
  mensajes: MensajesIaRepository;
  clientesVehiculos: ClientesVehiculosService;
  catalogo: CatalogoService;
  historial: HistorialService;
  llmIntencion: LlmClient;
  llmRedaccion: LlmClient;
  /** Nombre del modelo en uso (o `'fake'`): se guarda en `conversaciones_ia.modelo_llm`. */
  modeloLlm: string;
  logger: Logger;
  reloj: () => Date;
}

interface UsoLlm {
  tokensEntrada: number | null;
  tokensSalida: number | null;
  latenciaMs: number;
}

type ResultadoLlamada<T> =
  | { tipo: 'ok'; datos: T; uso: UsoLlm }
  | { tipo: 'error_transporte' }
  | { tipo: 'json_invalido'; detalle: string };

const conversacionInexistente = () => new NotFoundError('No existe esa conversación.');
const conversacionCerrada = () =>
  new BusinessRuleError('Esta conversación ya no admite más mensajes.', { code: 'CONVERSACION_CERRADA' });
const vehiculoAjeno = () =>
  new BusinessRuleError('Ese vehículo no es tuyo.', { code: 'VEHICULO_NO_ES_DEL_CLIENTE' });

const safeJsonParse = (texto: string): unknown => {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
};

const sumarUso = (a: UsoLlm, b: UsoLlm | null): UsoLlm => ({
  tokensEntrada: (a.tokensEntrada ?? 0) + (b?.tokensEntrada ?? 0),
  tokensSalida: (a.tokensSalida ?? 0) + (b?.tokensSalida ?? 0),
  latenciaMs: a.latenciaMs + (b?.latenciaMs ?? 0),
});

const textoFueraDeAlcance = (
  motivo: IntencionConsultaLlm['motivoFueraDeAlcance'],
  telefonoContacto: string,
): { respuesta: string; redirigirA: RedirigirAConsulta | null } => {
  switch (motivo) {
    case 'PRECIO':
      return {
        respuesta: `Los precios te los confirma el taller directamente. Comunicate al ${telefonoContacto}.`,
        redirigirA: 'CONTACTO_TALLER',
      };
    case 'SINTOMA_NUEVO':
      return {
        respuesta: 'Eso suena a algo nuevo para revisar. Te puedo ayudar a iniciar un triaje y sacar turno.',
        redirigirA: 'TRIAJE',
      };
    case 'OTRO_VEHICULO':
      return { respuesta: 'Sólo puedo responder sobre tus propios vehículos.', redirigirA: null };
    default:
      return {
        respuesta:
          'Desde este chat no puedo hacer esa acción. Hacelo desde la sección correspondiente de la app, o comunicate con el taller.',
        redirigirA: null,
      };
  }
};

/**
 * API pública del subsistema de consulta (patrón Facade, ADR-018, docs/requisitos/04). Estrictamente de
 * sólo lectura: nunca abre una transacción de escritura sobre otra cosa que `conversaciones_ia`/`mensajes_ia`
 * (IA-1). El LLM clasifica (paso 1) y redacta sobre filas ya filtradas (paso 2); el backend decide qué filas
 * son esas, nunca al revés (IA-2 e IA-3).
 */
export class AgenteConsultaFacade {
  constructor(private readonly deps: Dependencias) {}

  async iniciar(actor: ActorCliente, vehiculoId?: number): Promise<EstadoAsistenteConsulta> {
    if (
      vehiculoId !== undefined &&
      !(await this.deps.clientesVehiculos.verificarTitularVigente(vehiculoId, actor.clienteId))
    ) {
      throw vehiculoAjeno();
    }
    const vehiculos = await this.deps.clientesVehiculos.vehiculosDeCliente(actor, actor.clienteId);
    const resuelto = vehiculoId ?? (vehiculos.length === 1 ? (vehiculos[0]?.vehiculo.id ?? null) : null);

    const conversacion = await this.deps.conversaciones.crear({
      clienteId: actor.clienteId,
      tipo: 'CONSULTA',
      estado: 'ACTIVA',
      ficha: { vehiculoId: resuelto } satisfies FichaConsulta,
      modeloLlm: this.deps.modeloLlm,
      promptVersion: PROMPT_VERSION,
      creadoEn: this.deps.reloj(),
    });
    await this.deps.mensajes.crear({
      conversacionId: conversacion.id,
      autor: 'AGENTE',
      contenido:
        resuelto !== null
          ? 'Preguntame sobre el historial de tu vehículo, o si tiene algún service pendiente.'
          : vehiculos.length === 0
            ? MENSAJE_SIN_VEHICULOS
            : '¿Sobre cuál de tus vehículos querés consultar?',
    });

    return this.estadoDe(conversacion, vehiculos);
  }

  async obtener(actor: ActorCliente, id: number): Promise<EstadoAsistenteConsulta> {
    const conversacion = await this.conversacionDelCliente(actor, id);
    return this.estadoDe(
      conversacion,
      await this.deps.clientesVehiculos.vehiculosDeCliente(actor, actor.clienteId),
    );
  }

  async procesarMensaje(
    actor: ActorCliente,
    id: number,
    entrada: { tipo: 'TEXTO'; texto: string } | { tipo: 'VEHICULO'; vehiculoId: number },
  ): Promise<EstadoAsistenteConsulta> {
    const conversacion = await this.conversacionDelCliente(actor, id);
    if (conversacion.estado !== 'ACTIVA') throw conversacionCerrada();

    if (entrada.tipo === 'VEHICULO') return this.elegirVehiculo(actor, conversacion, entrada.vehiculoId);
    return this.procesarTexto(actor, conversacion, entrada.texto);
  }

  // --- Elegir vehículo: determinista, sin llamar al LLM (mismo criterio que el triaje) ---

  private async elegirVehiculo(
    actor: ActorCliente,
    conversacion: FilaConversacion,
    vehiculoId: number,
  ): Promise<EstadoAsistenteConsulta> {
    if (!(await this.deps.clientesVehiculos.verificarTitularVigente(vehiculoId, actor.clienteId))) {
      throw vehiculoAjeno();
    }
    const vehiculos = await this.deps.clientesVehiculos.vehiculosDeCliente(actor, actor.clienteId);
    const elegido = vehiculos.find((v) => v.vehiculo.id === vehiculoId)?.vehiculo;
    await this.guardarFicha(conversacion, { vehiculoId });
    await this.deps.mensajes.crear({
      conversacionId: conversacion.id,
      autor: 'CLIENTE',
      contenido: elegido ? `${elegido.marca} ${elegido.modelo} · ${elegido.patente}` : 'Elegí mi vehículo.',
    });
    await this.deps.mensajes.crear({
      conversacionId: conversacion.id,
      autor: 'AGENTE',
      contenido: 'Perfecto. ¿Qué querés saber de tu vehículo?',
    });
    return this.estadoDe(conversacion, vehiculos);
  }

  // --- Texto libre: el único camino que llama al LLM ---

  private async procesarTexto(
    actor: ActorCliente,
    conversacion: FilaConversacion,
    texto: string,
  ): Promise<EstadoAsistenteConsulta> {
    const vehiculos = await this.deps.clientesVehiculos.vehiculosDeCliente(actor, actor.clienteId);
    const cantidadPrevia = await this.deps.mensajes.contarDelCliente(conversacion.id);
    if (cantidadPrevia >= MAX_MENSAJES_CLIENTE) {
      await this.deps.mensajes.crear({ conversacionId: conversacion.id, autor: 'CLIENTE', contenido: texto });
      await this.deps.mensajes.crear({
        conversacionId: conversacion.id,
        autor: 'SISTEMA',
        contenido:
          'Llegaste al límite de mensajes de esta conversación. Iniciá una nueva para seguir preguntando.',
      });
      return this.estadoDe(conversacion, vehiculos);
    }
    await this.deps.mensajes.crear({ conversacionId: conversacion.id, autor: 'CLIENTE', contenido: texto });

    const ficha = this.fichaDe(conversacion);
    if (ficha.vehiculoId === null) {
      await this.deps.mensajes.crear({
        conversacionId: conversacion.id,
        autor: 'AGENTE',
        contenido:
          vehiculos.length === 0
            ? MENSAJE_SIN_VEHICULOS
            : 'Antes, decime sobre cuál de tus vehículos: elegilo entre las opciones.',
      });
      return this.estadoDe(conversacion, vehiculos);
    }

    const resultadoIntencion = await this.llamarIntencion(texto);
    if (resultadoIntencion.tipo === 'error_transporte') {
      await this.deps.mensajes.crear({
        conversacionId: conversacion.id,
        autor: 'SISTEMA',
        contenido: 'Estamos con demoras para responder. Probá de nuevo en un minuto.',
      });
      this.deps.logger.warn(
        { conversacionId: conversacion.id },
        'El asistente de consulta no pudo responder',
      );
      return this.estadoDe(conversacion, vehiculos);
    }
    if (resultadoIntencion.tipo === 'json_invalido') {
      this.deps.logger.warn(
        { conversacionId: conversacion.id, detalle: resultadoIntencion.detalle },
        'El asistente de consulta recibió un JSON inválido en el paso de intención',
      );
      await this.deps.mensajes.crear({
        conversacionId: conversacion.id,
        autor: 'SISTEMA',
        contenido:
          'Tuvimos un problema técnico para entender tu consulta. Probá de nuevo con otras palabras.',
      });
      return this.estadoDe(conversacion, vehiculos);
    }

    const intencion = resultadoIntencion.datos;
    const config = await this.deps.catalogo.obtenerConfiguracion();

    if (intencion.tipo === 'FUERA_DE_ALCANCE') {
      const { respuesta, redirigirA } = textoFueraDeAlcance(
        intencion.motivoFueraDeAlcance,
        config.telefonoContacto,
      );
      await this.guardarRespuesta(
        conversacion,
        { respuesta, fuentes: [], sugerenciasMantenimiento: [], sinRegistro: false, redirigirA },
        resultadoIntencion.uso,
      );
      return this.estadoDe(conversacion, vehiculos);
    }

    if (intencion.tipo === 'HISTORIAL_ITEM') {
      const filas = await this.deps.historial.buscarEnHistorial(ficha.vehiculoId, {
        texto: intencion.subsistemaOItem ?? undefined,
      });
      if (filas.length === 0) {
        await this.guardarRespuesta(
          conversacion,
          {
            respuesta: TEXTO_SIN_REGISTRO,
            fuentes: [],
            sugerenciasMantenimiento: [],
            sinRegistro: true,
            redirigirA: null,
          },
          resultadoIntencion.uso,
        );
        return this.estadoDe(conversacion, vehiculos);
      }
      await this.responderConHistorial(conversacion, texto, filas, resultadoIntencion.uso);
      return this.estadoDe(conversacion, vehiculos);
    }

    // SUGERENCIA_MANTENIMIENTO
    const { servicios } = await this.deps.historial.proximosServicios(actor, ficha.vehiculoId);
    const filtrados = intencion.subsistemaOItem
      ? servicios.filter((s) =>
          coincideConItem(s.nombre, s.subsistema.nombre, intencion.subsistemaOItem as string),
        )
      : servicios;
    if (filtrados.length === 0) {
      await this.guardarRespuesta(
        conversacion,
        {
          respuesta: TEXTO_SIN_REGISTRO,
          fuentes: [],
          sugerenciasMantenimiento: [],
          sinRegistro: true,
          redirigirA: null,
        },
        resultadoIntencion.uso,
      );
      return this.estadoDe(conversacion, vehiculos);
    }
    await this.responderConSugerencias(conversacion, texto, filtrados, resultadoIntencion.uso);
    return this.estadoDe(conversacion, vehiculos);
  }

  private async responderConHistorial(
    conversacion: FilaConversacion,
    pregunta: string,
    filas: CoincidenciaHistorial[],
    usoIntencion: UsoLlm,
  ): Promise<void> {
    const datosParaLlm = filas.map((f) => ({
      fecha: f.fecha.toISOString().slice(0, 10),
      kmIngreso: f.kmIngreso,
      subsistema: f.subsistema.nombre,
      descripcion: f.descripcion,
    }));
    const resultado = await this.llamarRedaccion(pregunta, datosParaLlm);
    const respuesta = resultado.tipo === 'ok' ? resultado.datos.respuesta : respaldoHistorial(filas);
    await this.guardarRespuesta(
      conversacion,
      {
        respuesta,
        fuentes: filas.map((f) => ({
          otId: f.otId,
          fecha: f.fecha.toISOString(),
          descripcion: f.descripcion,
        })),
        sugerenciasMantenimiento: [],
        sinRegistro: false,
        redirigirA: null,
      },
      sumarUso(usoIntencion, resultado.tipo === 'ok' ? resultado.uso : null),
    );
  }

  private async responderConSugerencias(
    conversacion: FilaConversacion,
    pregunta: string,
    servicios: Awaited<ReturnType<HistorialService['proximosServicios']>>['servicios'],
    usoIntencion: UsoLlm,
  ): Promise<void> {
    const sugerencias = servicios.map((s) => ({
      item: s.nombre,
      ultimoKm: s.ultimoKm,
      ultimaFecha: s.ultimaFecha,
      proximoKm: s.proximoKm,
      proximaFecha: s.proximaFecha,
      vencido: s.vencido,
      exacto: s.exacto,
    }));
    const datosParaLlm = sugerencias.map(
      ({ item, ultimoKm, ultimaFecha, proximoKm, proximaFecha, vencido }) => ({
        item,
        ultimoKm,
        ultimaFecha,
        proximoKm,
        proximaFecha,
        vencido,
      }),
    );
    const resultado = await this.llamarRedaccion(pregunta, datosParaLlm);
    const respuesta = resultado.tipo === 'ok' ? resultado.datos.respuesta : respaldoSugerencias(sugerencias);
    await this.guardarRespuesta(
      conversacion,
      { respuesta, fuentes: [], sugerenciasMantenimiento: sugerencias, sinRegistro: false, redirigirA: null },
      sumarUso(usoIntencion, resultado.tipo === 'ok' ? resultado.uso : null),
    );
  }

  private async llamarIntencion(texto: string): Promise<ResultadoLlamada<IntencionConsultaLlm>> {
    const historial: MensajeHistorial[] = [{ rol: 'user', texto }];
    try {
      const respuesta = await this.deps.llmIntencion.generarJson({
        systemInstruction: construirSystemInstructionIntencion(),
        historial,
        schema: intencionConsultaLlmSchema,
        temperatura: 0.1,
      });
      const parseado = intencionConsultaLlmSchema.safeParse(safeJsonParse(respuesta.texto));
      if (!parseado.success) {
        return { tipo: 'json_invalido', detalle: parseado.error.issues.map((i) => i.message).join('; ') };
      }
      return {
        tipo: 'ok',
        datos: parseado.data,
        uso: {
          tokensEntrada: respuesta.tokensEntrada,
          tokensSalida: respuesta.tokensSalida,
          latenciaMs: respuesta.latenciaMs,
        },
      };
    } catch (error) {
      if (error instanceof LlmError) return { tipo: 'error_transporte' };
      throw error;
    }
  }

  private async llamarRedaccion(
    pregunta: string,
    filas: readonly unknown[],
  ): Promise<ResultadoLlamada<{ respuesta: string }>> {
    const historial: MensajeHistorial[] = [{ rol: 'user', texto: pregunta }];
    try {
      const respuesta = await this.deps.llmRedaccion.generarJson({
        systemInstruction: construirSystemInstructionRedaccion(pregunta, filas),
        historial,
        schema: redaccionConsultaLlmSchema,
        temperatura: 0.3,
      });
      const parseado = redaccionConsultaLlmSchema.safeParse(safeJsonParse(respuesta.texto));
      if (!parseado.success) {
        return { tipo: 'json_invalido', detalle: parseado.error.issues.map((i) => i.message).join('; ') };
      }
      return {
        tipo: 'ok',
        datos: parseado.data,
        uso: {
          tokensEntrada: respuesta.tokensEntrada,
          tokensSalida: respuesta.tokensSalida,
          latenciaMs: respuesta.latenciaMs,
        },
      };
    } catch (error) {
      if (error instanceof LlmError) return { tipo: 'error_transporte' };
      throw error;
    }
  }

  private async guardarRespuesta(
    conversacion: FilaConversacion,
    respuesta: RespuestaConsultaDTO,
    uso: UsoLlm,
  ): Promise<void> {
    await this.deps.mensajes.crear({
      conversacionId: conversacion.id,
      autor: 'AGENTE',
      contenido: respuesta.respuesta,
      salidaLlm: respuesta,
      tokensEntrada: uso.tokensEntrada,
      tokensSalida: uso.tokensSalida,
      latenciaMs: uso.latenciaMs,
    });
  }

  // --- Lectura del estado ---

  private fichaDe(conversacion: FilaConversacion): FichaConsulta {
    const ficha = conversacion.ficha as Partial<FichaConsulta>;
    return { vehiculoId: ficha.vehiculoId ?? null };
  }

  private async guardarFicha(conversacion: FilaConversacion, ficha: FichaConsulta): Promise<void> {
    await this.deps.db.transaction(async (tx) => {
      await this.deps.conversaciones.buscarPorId(conversacion.id, tx, { bloquear: true });
      const datos: CambiosConversacion = { ficha: { ...ficha } };
      await this.deps.conversaciones.actualizar(conversacion.id, datos, tx);
    });
  }

  private async conversacionDelCliente(actor: ActorCliente, id: number): Promise<FilaConversacion> {
    const conversacion = await this.deps.conversaciones.buscarPorId(id);
    if (!conversacion || conversacion.clienteId !== actor.clienteId || conversacion.tipo !== 'CONSULTA') {
      throw conversacionInexistente();
    }
    return conversacion;
  }

  private async estadoDe(
    conversacion: FilaConversacion,
    vehiculos: Awaited<ReturnType<ClientesVehiculosService['vehiculosDeCliente']>>,
  ): Promise<EstadoAsistenteConsulta> {
    const actualizada = await this.deps.conversaciones.buscarPorId(conversacion.id);
    const fila = actualizada ?? conversacion;
    const ficha = this.fichaDe(fila);
    const mensajes = await this.deps.mensajes.listarDeConversacion(fila.id);
    const vehiculosDisponibles =
      ficha.vehiculoId === null
        ? vehiculos.map(({ vehiculo }) => ({
            id: vehiculo.id,
            patente: vehiculo.patente,
            marca: vehiculo.marca,
            modelo: vehiculo.modelo,
          }))
        : [];
    return { conversacion: fila, mensajes, vehiculosDisponibles, vehiculoId: ficha.vehiculoId };
  }
}

/** Heurística simple: el texto del cliente nombra el ítem o el subsistema de la sugerencia (sin tildes/mayúsculas). */
function coincideConItem(nombreItem: string, nombreSubsistema: string, buscado: string): boolean {
  const normalizar = (t: string) =>
    t
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase();
  const objetivo = normalizar(buscado);
  return (
    normalizar(nombreItem).includes(objetivo) ||
    normalizar(nombreSubsistema).includes(objetivo) ||
    objetivo.includes(normalizar(nombreItem))
  );
}

/** Nunca se usa con el modelo real salvo que falle dos veces: sólo reformatea los datos ya autorizados (IA-3). */
function respaldoHistorial(filas: CoincidenciaHistorial[]): string {
  const partes = filas
    .slice(0, 3)
    .map((f) => `${f.descripcion} (${f.fecha.toISOString().slice(0, 10)}, ${f.kmIngreso} km)`);
  return `Encontré esto en tu historial: ${partes.join('; ')}.`;
}

function respaldoSugerencias(
  sugerencias: { item: string; vencido: boolean; proximoKm: number | null; proximaFecha: string | null }[],
): string {
  const vencidas = sugerencias.filter((s) => s.vencido).map((s) => s.item);
  if (vencidas.length > 0) return `Tenés vencido: ${vencidas.join(', ')}.`;
  return 'Por ahora no tenés nada vencido según el kilometraje registrado.';
}
