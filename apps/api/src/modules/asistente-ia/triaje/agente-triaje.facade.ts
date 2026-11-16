import type { MensajeTriaje } from '@taller/shared';
import type { Logger } from 'pino';
import { BusinessRuleError, NotFoundError } from '../../../shared/errors/app-error';
import type { EventBus } from '../../../shared/events';
import { fechaLocalDe, sumarDias } from '../../../shared/time';
import type { ActorCliente, Db, DbExecutor } from '../../../shared/types';
import type { AgendaService, DatosReserva } from '../../agenda/agenda.service';
import type { FranjaDisponible } from '../../agenda/domain/disponibilidad';
import type { CatalogoService } from '../../catalogo/catalogo.service';
import type { ClientesVehiculosService } from '../../clientes-vehiculos/clientes-vehiculos.service';
import type {
  CambiosConversacion,
  ConversacionesRepository,
  FilaConversacion,
} from '../conversaciones.repository';
import { type LlmClient, LlmError, type MensajeHistorial } from '../llm/llm-client';
import type { FilaMensajeIa, MensajesIaRepository } from '../mensajes-ia.repository';
import { conversacionAbierta, siguienteEstado } from './domain/conversacion-estados';
import {
  evaluarCompletitud,
  type FichaAcumulada,
  fichaComoJson,
  fichaVacia,
  listaParaAgendar,
  mergearFicha,
  parecePedirHorario,
  preguntaPorLoQueFalta,
} from './domain/ficha';
import { contieneMontoOPrecio } from './domain/filtro-salida';
import { aplicarReglasSeguridad, avisoDeSeguridad } from './domain/reglas-seguridad';
import { crearSalidaTriajeSchema, type SalidaTriaje } from './domain/salida-llm.schema';
import {
  construirHistorial,
  construirSystemInstruction,
  type SubsistemaTaxonomia,
  type VehiculoConocido,
} from './prompts/prompt-builder';
import { PROMPT_VERSION } from './prompts/triaje.v2';
import type { TriajesRepository } from './triajes.repository';

const MAX_MENSAJES_CLIENTE = 12;
const MAX_CONVERSACIONES_POR_DIA = 3;
// "Priorizar según la severidad" (docs/04 §4): una ventana corta y cercana si es crítico, una normal si no.
const DIAS_VENTANA_CRITICA = 2;
const DIAS_VENTANA_NORMAL = 9;

export interface VehiculoDisponible {
  id: number;
  patente: string;
  marca: string;
  modelo: string;
}

/** Lo que devuelve cada acción de la Facade: el estado completo para que la UI se pinte entera de nuevo. */
export interface EstadoAsistente {
  conversacion: FilaConversacion;
  mensajes: FilaMensajeIa[];
  ficha: FichaAcumulada;
  vehiculosDisponibles: VehiculoDisponible[];
  franjas: FranjaDisponible[] | null;
  turnoId: number | null;
}

interface Dependencias {
  db: Db;
  conversaciones: ConversacionesRepository;
  mensajes: MensajesIaRepository;
  triajes: TriajesRepository;
  clientesVehiculos: ClientesVehiculosService;
  catalogo: CatalogoService;
  agenda: AgendaService;
  llm: LlmClient;
  /** Nombre del modelo en uso (o `'fake'`): se guarda en `conversaciones_ia.modelo_llm`. */
  modeloLlm: string;
  eventos: EventBus;
  logger: Logger;
  reloj: () => Date;
}

type ResultadoLlamadaLlm =
  | {
      tipo: 'ok';
      datos: SalidaTriaje;
      tokensEntrada: number | null;
      tokensSalida: number | null;
      latenciaMs: number;
    }
  | { tipo: 'error_transporte' }
  | { tipo: 'json_invalido'; detalle: string };

const conversacionInexistente = () => new NotFoundError('No existe esa conversación.');
const limiteDiario = () =>
  new BusinessRuleError(
    'Llegaste al máximo de conversaciones por día. Probá de nuevo mañana o contactate con el taller.',
    { code: 'LIMITE_CONVERSACIONES_DIARIO' },
  );
const conversacionCerrada = () =>
  new BusinessRuleError('Esta conversación ya no admite más mensajes.', { code: 'CONVERSACION_CERRADA' });
const vehiculoAjeno = () =>
  new BusinessRuleError('Ese vehículo no es tuyo.', { code: 'VEHICULO_NO_ES_DEL_CLIENTE' });
const horarioNoOfrecido = () =>
  new BusinessRuleError('Ese horario no es uno de los que se ofrecieron.', { code: 'HORARIO_NO_OFRECIDO' });

const safeJsonParse = (texto: string): unknown => {
  try {
    return JSON.parse(texto);
  } catch {
    return undefined;
  }
};

/**
 * API pública del subsistema de triaje (patrón Facade, docs/02 §9.2, docs/04 §3, §4, §7, §8 y §9, ADR-011).
 * El LLM interpreta, este Facade decide: valida con Zod, aplica las reglas deterministas en el orden fijo de
 * docs/04 §7 y es la única puerta de entrada del módulo para los controladores.
 */
export class AgenteTriajeFacade {
  constructor(private readonly deps: Dependencias) {}

  async iniciar(actor: ActorCliente): Promise<EstadoAsistente> {
    const hoy = inicioDeHoy(this.deps.reloj());
    const creadasHoy = await this.deps.conversaciones.contarCreadasDesde(actor.clienteId, hoy);
    if (creadasHoy >= MAX_CONVERSACIONES_POR_DIA) throw limiteDiario();

    const conversacion = await this.deps.conversaciones.crear({
      clienteId: actor.clienteId,
      tipo: 'TRIAJE',
      estado: 'ACTIVA',
      ficha: fichaComoJson(fichaVacia()),
      modeloLlm: this.deps.modeloLlm,
      promptVersion: PROMPT_VERSION,
      // Reloj de la app, no el default now() de la BD: si no, contarCreadasDesde() compara contra un reloj
      // distinto del que fijan los tests (igual al bug de ingresadoEn en OrdenesTrabajoService, M5).
      creadoEn: this.deps.reloj(),
    });
    await this.deps.mensajes.crear({
      conversacionId: conversacion.id,
      autor: 'AGENTE',
      contenido:
        '¡Hola! Contame qué le pasa a tu vehículo. Elegí uno de los tuyos, o "Otro vehículo" si es uno nuevo.',
    });

    return this.estadoDe(actor, conversacion);
  }

  async obtener(actor: ActorCliente, id: number): Promise<EstadoAsistente> {
    return this.estadoDe(actor, await this.conversacionDelCliente(actor, id));
  }

  async procesarMensaje(actor: ActorCliente, id: number, entrada: MensajeTriaje): Promise<EstadoAsistente> {
    const conversacion = await this.conversacionDelCliente(actor, id);
    if (!conversacionAbierta(conversacion.estado)) throw conversacionCerrada();

    if (entrada.tipo === 'VEHICULO') return this.elegirVehiculo(actor, conversacion, entrada.vehiculoId);
    if (entrada.tipo === 'OTRO_VEHICULO') return this.elegirOtroVehiculo(actor, conversacion);
    return this.procesarTexto(actor, conversacion, entrada.texto);
  }

  // --- Elegir vehículo (deterministas, sin llamar al LLM: docs/04 §2) ---

  private async elegirVehiculo(
    actor: ActorCliente,
    conversacion: FilaConversacion,
    vehiculoId: number,
  ): Promise<EstadoAsistente> {
    if (!(await this.deps.clientesVehiculos.verificarTitularVigente(vehiculoId, actor.clienteId))) {
      throw vehiculoAjeno();
    }
    const vehiculos = await this.deps.clientesVehiculos.vehiculosDeCliente(actor, actor.clienteId);
    const elegido = vehiculos.find((v) => v.vehiculo.id === vehiculoId)?.vehiculo;
    const ficha: FichaAcumulada = { ...this.fichaDe(conversacion), vehiculoId, vehiculoNuevo: null };
    await this.transicion(conversacion, { ficha });
    await this.deps.mensajes.crear({
      conversacionId: conversacion.id,
      autor: 'CLIENTE',
      contenido: elegido ? `${elegido.marca} ${elegido.modelo} · ${elegido.patente}` : 'Elegí mi vehículo.',
    });
    await this.deps.mensajes.crear({
      conversacionId: conversacion.id,
      autor: 'AGENTE',
      contenido: 'Perfecto, anotado. Contame qué le pasa.',
    });
    return this.estadoDe(actor, conversacion, { ficha });
  }

  private async elegirOtroVehiculo(
    actor: ActorCliente,
    conversacion: FilaConversacion,
  ): Promise<EstadoAsistente> {
    const ficha: FichaAcumulada = {
      ...this.fichaDe(conversacion),
      vehiculoId: null,
      vehiculoNuevo: { patente: null, marca: null, modelo: null, anio: null },
    };
    await this.transicion(conversacion, { ficha });
    await this.deps.mensajes.crear({
      conversacionId: conversacion.id,
      autor: 'CLIENTE',
      contenido: 'Otro vehículo.',
    });
    await this.deps.mensajes.crear({
      conversacionId: conversacion.id,
      autor: 'AGENTE',
      contenido: 'Contame la patente, marca, modelo y año, y qué problema tiene.',
    });
    return this.estadoDe(actor, conversacion, { ficha });
  }

  // --- Texto libre: el único camino que llama al LLM (docs/04 §7) ---

  private async procesarTexto(
    actor: ActorCliente,
    conversacion: FilaConversacion,
    texto: string,
  ): Promise<EstadoAsistente> {
    const cantidadPrevia = await this.deps.mensajes.contarDelCliente(conversacion.id);
    if (cantidadPrevia >= MAX_MENSAJES_CLIENTE) {
      const { telefonoContacto } = await this.deps.catalogo.obtenerConfiguracion();
      return this.derivar(
        actor,
        conversacion,
        this.fichaDe(conversacion),
        `Llegaste al límite de mensajes de esta conversación. La derivamos a una persona del taller: ${telefonoContacto}.`,
      );
    }
    await this.deps.mensajes.crear({ conversacionId: conversacion.id, autor: 'CLIENTE', contenido: texto });

    const fichaActual = this.fichaDe(conversacion);
    const subsistemas = await this.deps.catalogo.listarSubsistemasActivos();
    const codigos = subsistemas.map((s) => s.codigo);
    if (codigos.length === 0) throw new Error('Integridad: no hay subsistemas activos (corré el seed).');
    const schema = crearSalidaTriajeSchema(codigos as [string, ...string[]]);

    const vehiculoConocido = await this.vehiculoConocidoDe(actor, fichaActual);
    const taxonomia: SubsistemaTaxonomia[] = subsistemas.map((s) => ({
      codigo: s.codigo,
      nombre: s.nombre,
      descripcion: s.descripcion,
    }));
    const systemInstruction = construirSystemInstruction(taxonomia, fichaActual, vehiculoConocido);
    const historialLlm = construirHistorial(
      (await this.deps.mensajes.listarDeConversacion(conversacion.id))
        .filter((m) => m.autor !== 'SISTEMA')
        .map(
          (m): MensajeHistorial => ({ rol: m.autor === 'CLIENTE' ? 'user' : 'model', texto: m.contenido }),
        ),
    );

    let resultado = await this.llamarYParsear(schema, systemInstruction, historialLlm);
    if (resultado.tipo === 'error_transporte') {
      await this.deps.mensajes.crear({
        conversacionId: conversacion.id,
        autor: 'SISTEMA',
        contenido: 'Estamos con demoras para responder. Probá de nuevo en un minuto.',
      });
      this.deps.logger.warn({ conversacionId: conversacion.id }, 'El asistente de triaje no pudo responder');
      return this.estadoDe(actor, conversacion);
    }
    if (resultado.tipo === 'json_invalido') {
      const segundoIntento = await this.llamarYParsear(
        schema,
        `${systemInstruction}\n\nTu respuesta anterior no cumplió el formato esperado (${resultado.detalle}). Respondé de nuevo, SÓLO el JSON del esquema.`,
        historialLlm,
      );
      if (segundoIntento.tipo !== 'ok') {
        const { telefonoContacto } = await this.deps.catalogo.obtenerConfiguracion();
        return this.derivar(
          actor,
          conversacion,
          fichaActual,
          `Tuvimos un problema técnico para entender tu consulta. La derivamos a una persona del taller: ${telefonoContacto}.`,
        );
      }
      resultado = segundoIntento;
    }

    const salida = resultado.datos;
    const fichaMergeada = mergearFicha(fichaActual, salida);
    const config = await this.deps.catalogo.obtenerConfiguracion();
    const reglas = aplicarReglasSeguridad({
      textoCliente: texto,
      severidadPrevia: fichaActual.severidad,
      severidadNueva: fichaMergeada.severidad,
    });
    const fichaFinal: FichaAcumulada = { ...fichaMergeada, severidad: reglas.severidad };
    let mensajeAgente = salida.mensaje;

    if (contieneMontoOPrecio(mensajeAgente)) {
      const sinPrecio = await this.llamarYParsear(
        schema,
        `${systemInstruction}\n\nNUNCA menciones precios ni montos en "mensaje". Reformulá tu respuesta anterior sin esa información.`,
        historialLlm,
      );
      mensajeAgente =
        sinPrecio.tipo === 'ok' && !contieneMontoOPrecio(sinPrecio.datos.mensaje)
          ? sinPrecio.datos.mensaje
          : 'Eso lo vas a poder consultar directamente con el mecánico cuando revise el vehículo.';
      if (sinPrecio.tipo !== 'ok') {
        this.deps.logger.warn(
          { conversacionId: conversacion.id },
          'El asistente mencionó un precio dos veces',
        );
      }
    }

    // Si el modelo cierra pero el backend no va a ofrecer horarios, se pregunta lo que falta en vez de dejar al cliente esperando.
    if (
      !salida.pideHumano &&
      !listaParaAgendar(fichaFinal, cantidadPrevia + 1) &&
      parecePedirHorario(mensajeAgente)
    ) {
      mensajeAgente = preguntaPorLoQueFalta(fichaFinal) ?? mensajeAgente;
    }

    await this.deps.mensajes.crear({
      conversacionId: conversacion.id,
      autor: 'AGENTE',
      contenido: mensajeAgente,
      salidaLlm: salida,
      tokensEntrada: resultado.tokensEntrada,
      tokensSalida: resultado.tokensSalida,
      latenciaMs: resultado.latenciaMs,
    });
    // Aviso fijo aparte, nunca redactado por el LLM (docs/04 §7.4; app/asistente-critico.png).
    if (reglas.activada) {
      await this.deps.mensajes.crear({
        conversacionId: conversacion.id,
        autor: 'SISTEMA',
        contenido: avisoDeSeguridad(config.telefonoContacto),
      });
    }

    if (salida.pideHumano) return this.derivar(actor, conversacion, fichaFinal, null);

    // Completa la ficha y, además, ya preguntó lo que faltaba (docs/04 §7.5): si no, el agente sigue repreguntando.
    const completitud = evaluarCompletitud(fichaFinal);
    if (!listaParaAgendar(fichaFinal, cantidadPrevia + 1)) {
      // Si ya se habían ofrecido horarios, se retiran hasta que vuelva a estar lista (máquina de estados, CORREGIR).
      const estadoCorregido = siguienteEstado(conversacion.estado, 'CORREGIR');
      await this.transicion(conversacion, {
        ficha: fichaFinal,
        ...(estadoCorregido ? { estado: estadoCorregido } : {}),
      });
      return this.estadoDe(actor, conversacion, {
        ficha: fichaFinal,
        ...(estadoCorregido ? { estado: estadoCorregido } : {}),
      });
    }

    const subsistemaId = subsistemas.find((s) => s.codigo === completitud.subsistemaEfectivo)?.id;
    if (subsistemaId === undefined) {
      throw new Error(`Integridad: no existe el subsistema activo "${completitud.subsistemaEfectivo}".`);
    }
    const franjas = await this.franjasPara(subsistemaId, fichaFinal.severidad);
    const nuevoEstado = siguienteEstado(conversacion.estado, 'COMPLETAR_TRIAJE') ?? conversacion.estado;
    const actualizada = await this.transicion(conversacion, { ficha: fichaFinal, estado: nuevoEstado });
    return { ...(await this.estadoDe(actor, actualizada)), franjas };
  }

  private async llamarYParsear(
    schema: ReturnType<typeof crearSalidaTriajeSchema>,
    systemInstruction: string,
    historial: MensajeHistorial[],
  ): Promise<ResultadoLlamadaLlm> {
    try {
      const respuesta = await this.deps.llm.generarJson({
        systemInstruction,
        historial,
        schema,
        temperatura: 0.2,
      });
      const parseado = schema.safeParse(safeJsonParse(respuesta.texto));
      if (!parseado.success) {
        return { tipo: 'json_invalido', detalle: parseado.error.issues.map((i) => i.message).join('; ') };
      }
      return {
        tipo: 'ok',
        datos: parseado.data,
        tokensEntrada: respuesta.tokensEntrada,
        tokensSalida: respuesta.tokensSalida,
        latenciaMs: respuesta.latenciaMs,
      };
    } catch (error) {
      if (error instanceof LlmError) return { tipo: 'error_transporte' };
      throw error;
    }
  }

  private async derivar(
    actor: ActorCliente,
    conversacion: FilaConversacion,
    ficha: FichaAcumulada,
    mensajeSistema: string | null,
  ): Promise<EstadoAsistente> {
    if (mensajeSistema) {
      await this.deps.mensajes.crear({
        conversacionId: conversacion.id,
        autor: 'SISTEMA',
        contenido: mensajeSistema,
      });
    }
    const estado = siguienteEstado(conversacion.estado, 'DERIVAR') ?? 'DERIVADA';
    const actualizada = await this.transicion(conversacion, { ficha, estado });
    this.deps.eventos.publicar({ tipo: 'triaje.derivado', conversacionId: conversacion.id });
    return this.estadoDe(actor, actualizada);
  }

  // --- Lectura del estado ---

  private fichaDe(conversacion: FilaConversacion): FichaAcumulada {
    const ficha = conversacion.ficha as Partial<FichaAcumulada>;
    return { ...fichaVacia(), ...ficha };
  }

  private async vehiculoConocidoDe(
    actor: ActorCliente,
    ficha: FichaAcumulada,
  ): Promise<VehiculoConocido | null> {
    if (ficha.vehiculoId !== null) {
      const vehiculos = await this.deps.clientesVehiculos.vehiculosDeCliente(actor, actor.clienteId);
      const elegido = vehiculos.find((v) => v.vehiculo.id === ficha.vehiculoId);
      return elegido
        ? { marca: elegido.vehiculo.marca, modelo: elegido.vehiculo.modelo, anio: elegido.vehiculo.anio }
        : null;
    }
    const nuevo = ficha.vehiculoNuevo;
    if (nuevo?.marca && nuevo.modelo && nuevo.anio) {
      return { marca: nuevo.marca, modelo: nuevo.modelo, anio: nuevo.anio };
    }
    return null;
  }

  private async franjasPara(
    subsistemaId: number,
    severidad: FichaAcumulada['severidad'],
  ): Promise<FranjaDisponible[]> {
    const config = await this.deps.catalogo.obtenerConfiguracion();
    const desde = fechaLocalDe(this.deps.reloj(), config.zonaHoraria);
    const dias = severidad === 'CRITICA' ? DIAS_VENTANA_CRITICA : DIAS_VENTANA_NORMAL;
    const hasta = sumarDias(desde, dias);
    return this.deps.agenda.consultarDisponibilidad({ desde, hasta, subsistemaId });
  }

  private async conversacionDelCliente(
    actor: ActorCliente,
    id: number,
    ex: DbExecutor = this.deps.db,
    bloquear = false,
  ): Promise<FilaConversacion> {
    const conversacion = await this.deps.conversaciones.buscarPorId(id, ex, { bloquear });
    if (!conversacion || conversacion.clienteId !== actor.clienteId) throw conversacionInexistente();
    return conversacion;
  }

  /** Lee con lock, valida la máquina de estados y escribe, dentro de una transacción (CLAUDE.md §4). */
  private async transicion(
    conversacion: FilaConversacion,
    cambios: { ficha: FichaAcumulada; estado?: FilaConversacion['estado'] },
  ): Promise<FilaConversacion> {
    return this.deps.db.transaction(async (tx) => {
      await this.deps.conversaciones.buscarPorId(conversacion.id, tx, { bloquear: true });
      const datos: CambiosConversacion = { ficha: fichaComoJson(cambios.ficha) };
      if (cambios.estado) datos.estado = cambios.estado;
      return this.deps.conversaciones.actualizar(conversacion.id, datos, tx);
    });
  }

  /**
   * `overrides` evita tener que mezclar una `FichaAcumulada` ya tipada con la fila cruda de la BD (cuyo
   * `ficha` es un `jsonb` sin forma fija) sólo para pintar el estado que ya se tiene en memoria.
   */
  private async estadoDe(
    actor: ActorCliente,
    conversacion: FilaConversacion,
    overrides?: { ficha?: FichaAcumulada; estado?: FilaConversacion['estado'] },
  ): Promise<EstadoAsistente> {
    const ficha = overrides?.ficha ?? this.fichaDe(conversacion);
    const estado = overrides?.estado ?? conversacion.estado;
    const mensajes = await this.deps.mensajes.listarDeConversacion(conversacion.id);
    const vehiculos = await this.deps.clientesVehiculos.vehiculosDeCliente(actor, actor.clienteId);
    const vehiculosDisponibles =
      ficha.vehiculoId === null && ficha.vehiculoNuevo === null
        ? vehiculos.map(({ vehiculo }) => ({
            id: vehiculo.id,
            patente: vehiculo.patente,
            marca: vehiculo.marca,
            modelo: vehiculo.modelo,
          }))
        : [];

    let franjas: FranjaDisponible[] | null = null;
    if (estado === 'TRIAJE_COMPLETO') {
      const completitud = evaluarCompletitud(ficha);
      const subsistemas = await this.deps.catalogo.listarSubsistemasActivos();
      const subsistemaId = subsistemas.find((s) => s.codigo === completitud.subsistemaEfectivo)?.id;
      franjas = subsistemaId !== undefined ? await this.franjasPara(subsistemaId, ficha.severidad) : [];
    }

    return {
      conversacion: estado === conversacion.estado ? conversacion : { ...conversacion, estado },
      mensajes,
      ficha,
      vehiculosDisponibles,
      franjas,
      turnoId: null,
    };
  }

  // --- Reserva (M7-P6) ---

  async reservar(actor: ActorCliente, id: number, inicio: Date): Promise<EstadoAsistente> {
    const conversacion = await this.conversacionDelCliente(actor, id);
    if (conversacion.estado !== 'TRIAJE_COMPLETO') throw conversacionCerrada();
    const ficha = this.fichaDe(conversacion);
    const completitud = evaluarCompletitud(ficha);
    const subsistemas = await this.deps.catalogo.listarSubsistemasActivos();
    const subsistema = subsistemas.find((s) => s.codigo === completitud.subsistemaEfectivo);
    if (!subsistema) throw new Error('Integridad: la ficha completa no tiene un subsistema válido.');

    const franjasOfrecidas = await this.franjasPara(subsistema.id, ficha.severidad);
    if (!franjasOfrecidas.some((franja) => franja.inicio.getTime() === inicio.getTime())) {
      throw horarioNoOfrecido();
    }

    const { turno } = await this.deps.db.transaction(async (tx) => {
      const vehiculoId = ficha.vehiculoId ?? (await this.altaDeVehiculoNuevo(actor, ficha, tx));

      // El triaje se crea primero: `turnos.triaje_id` lo referencia por FK (`ck_turno_origen_ia` exige que
      // todo turno AGENTE_IA tenga uno), así que tiene que existir antes del INSERT del turno.
      const triaje = await this.deps.triajes.crear(
        {
          conversacionId: conversacion.id,
          vehiculoId,
          subsistemaId: subsistema.id,
          severidad: ficha.severidad ?? 'MEDIA',
          confianza: String(ficha.confianza ?? 0),
          sintomas: ficha.sintomas,
          senalesAlerta: ficha.senalesAlerta,
          resumenTecnico: ficha.resumenTecnico ?? 'Sin resumen técnico.',
        },
        tx,
      );

      const datosReserva: DatosReserva = {
        clienteId: actor.clienteId,
        vehiculoId,
        subsistemaId: subsistema.id,
        inicio,
        motivo: ficha.sintomas[0]?.descripcion ?? null,
        origen: 'AGENTE_IA',
        creadoPor: actor.usuarioId,
        triajeId: triaje.id,
        puestoPreferidoId: undefined,
      };
      const turnoReservado = await this.deps.agenda.reservarTurno(datosReserva, tx);
      await this.deps.conversaciones.actualizar(
        conversacion.id,
        { estado: 'RESERVADA', ficha: fichaComoJson(ficha) },
        tx,
      );
      return { turno: turnoReservado };
    });

    this.deps.eventos.publicar({
      tipo: 'turno.prereservado',
      turnoId: turno.turno.id,
      severidad: ficha.severidad,
    });
    return {
      ...(await this.estadoDe(actor, conversacion, { ficha, estado: 'RESERVADA' })),
      turnoId: turno.turno.id,
    };
  }

  private async altaDeVehiculoNuevo(
    actor: ActorCliente,
    ficha: FichaAcumulada,
    tx: DbExecutor,
  ): Promise<number> {
    const nuevo = ficha.vehiculoNuevo;
    if (!nuevo?.patente || !nuevo.marca || !nuevo.modelo || !nuevo.anio) {
      throw new Error('Integridad: la ficha completa no tiene un vehículo nuevo con todos los datos.');
    }
    const alta = await this.deps.clientesVehiculos.altaVehiculoYTitularidad(
      actor.clienteId,
      {
        patente: nuevo.patente,
        vin: null,
        nroMotor: null,
        marca: nuevo.marca,
        modelo: nuevo.modelo,
        anio: nuevo.anio,
      },
      true,
      tx,
    );
    return alta.vehiculo.id;
  }
}

const inicioDeHoy = (ahora: Date): Date => new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
