import type {
  ClienteAlta,
  ClienteEdicion,
  ListarClientesQuery,
  TipoDocumento,
  Transferencia,
  VehiculoAlta,
  VehiculoEdicion,
} from '@taller/shared';
import { generarPasswordTemporal } from '../../shared/claves';
import {
  BusinessRuleError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import type { Actor, Db, DbExecutor } from '../../shared/types';
import type { UsuariosService } from '../usuarios/usuarios.service';
import type { ClientesRepository, FilaCliente } from './clientes.repository';
import type {
  FilaTitularidad,
  TitularidadConCliente,
  TitularidadesRepository,
} from './titularidades.repository';
import type { FichaVehiculo, VehiculosRepository } from './vehiculos.repository';

export interface DatosNuevoCliente {
  usuarioId: number | null;
  nombre: string;
  apellido: string | null;
  tipoDocumento: TipoDocumento;
  nroDocumento: string;
  telefono: string;
  email: string | null;
}

export interface PerfilCliente {
  clienteId: number;
  nombre: string;
  apellido: string | null;
}

/** Lo mínimo de un cliente o un vehículo para mostrarlo en el listado de otro módulo (turnos, bloqueos…). */
export interface ResumenCliente {
  id: number;
  nombre: string;
  apellido: string | null;
}

/** Cómo avisarle a un cliente: su cuenta web, si tiene, y un email, el de contacto o, si no, el de la cuenta. */
export interface ContactoCliente {
  usuarioId: number | null;
  email: string | null;
}

export interface ResumenVehiculo {
  id: number;
  patente: string;
  marca: string;
  modelo: string;
}

/** Vehículo y su titular vigente, para el snapshot de `cliente_id` al recibir una OT (M5, S3 de docs/03 §5.2). */
export interface VehiculoConTitular {
  vehiculo: ResumenVehiculo;
  titular: ResumenCliente | null;
}

const clienteInexistente = () => new NotFoundError('No existe ese cliente.');
const documentoEnUso = () =>
  new ConflictError('Ya existe un cliente con ese documento. Buscalo en vez de crearlo de nuevo.', {
    code: 'DOCUMENTO_EN_USO',
  });
const emailEnUso = () => new ConflictError('Ya hay un usuario con ese email.', { code: 'EMAIL_EN_USO' });
const accesoYaHabilitado = () =>
  new ConflictError('Este cliente ya tiene acceso web habilitado.', { code: 'ACCESO_YA_HABILITADO' });

const vehiculoInexistente = () => new NotFoundError('No existe ese vehículo.');
const patenteEnUso = () =>
  new ConflictError('Ya existe un vehículo con esa patente. Buscalo en vez de crearlo de nuevo.', {
    code: 'PATENTE_EN_USO',
  });
const vinEnUso = () => new ConflictError('Ya existe un vehículo con ese VIN.', { code: 'VIN_EN_USO' });
// V-6: nunca se le dice al cliente que la patente ya tiene otro titular, ni quién es.
const patenteRechazada = () =>
  new ConflictError('Esa patente ya está registrada. Contactate con el taller para resolverlo.', {
    code: 'PATENTE_RECHAZADA',
  });

/**
 * API pública del módulo clientes-vehiculos (docs/02 §4: otros módulos sólo llaman a este servicio).
 * M3 suma el alta en mostrador, la búsqueda, la edición y "habilitar acceso web" sobre lo que ya
 * usaba el registro web (M2-P2); P3 suma vehículos y titularidades.
 */
export class ClientesVehiculosService {
  constructor(
    private readonly db: Db,
    private readonly clientes: ClientesRepository,
    // Módulo usuarios: la cuenta de "habilitar acceso web" se crea por su servicio público, nunca por su repositorio.
    private readonly usuarios: UsuariosService,
    private readonly vehiculos: VehiculosRepository,
    private readonly titularidades: TitularidadesRepository,
  ) {}

  existeClienteConDocumento(
    tipoDocumento: TipoDocumento,
    nroDocumento: string,
    ex: DbExecutor = this.db,
  ): Promise<boolean> {
    return this.clientes.existePorDocumento(tipoDocumento, nroDocumento, ex);
  }

  async crearCliente(datos: DatosNuevoCliente, ex: DbExecutor = this.db): Promise<{ id: number }> {
    const { id } = await this.clientes.crear(datos, ex);
    return { id };
  }

  async perfilPorUsuario(usuarioId: number, ex: DbExecutor = this.db): Promise<PerfilCliente | null> {
    const cliente = await this.clientes.buscarPorUsuario(usuarioId, ex);
    return cliente && { clienteId: cliente.id, nombre: cliente.nombre, apellido: cliente.apellido };
  }

  /** Los clientes que existan entre `ids`, por id (agenda arma sus listados sin leer estas tablas). */
  async resumenesDeClientes(ids: number[], ex: DbExecutor = this.db): Promise<Map<number, ResumenCliente>> {
    const filas = await this.clientes.buscarPorIds(ids, ex);
    return new Map(filas.map(({ id, nombre, apellido }) => [id, { id, nombre, apellido }]));
  }

  async resumenesDeVehiculos(ids: number[], ex: DbExecutor = this.db): Promise<Map<number, ResumenVehiculo>> {
    const filas = await this.vehiculos.buscarPorIds(ids, ex);
    return new Map(filas.map(({ id, patente, marca, modelo }) => [id, { id, patente, marca, modelo }]));
  }

  /** `null` si el cliente no existe. Sin cuenta web ni email, no hay forma de avisarle: ambos campos son `null`. */
  async contactoDeCliente(id: number, ex: DbExecutor = this.db): Promise<ContactoCliente | null> {
    const cliente = await this.clientes.buscarPorId(id, ex);
    if (!cliente) return null;
    const cuenta =
      cliente.usuarioId === null ? null : await this.usuarios.buscarActiva(cliente.usuarioId, ex);
    return { usuarioId: cuenta?.id ?? null, email: cliente.email ?? cuenta?.email ?? null };
  }

  // --- Gestión de clientes en mostrador (M3-P2) ---

  buscarClientes(filtros: ListarClientesQuery): Promise<{ filas: FilaCliente[]; total: number }> {
    return this.clientes.buscar(filtros);
  }

  /** CLIENTE sólo puede leer su propio registro; uno ajeno es 404, no 403 (CLAUDE.md §6). */
  async obtenerCliente(actor: Actor, id: number): Promise<FilaCliente> {
    const cliente = await this.clientes.buscarPorId(id);
    if (!cliente || (actor.rol === 'CLIENTE' && actor.clienteId !== cliente.id)) throw clienteInexistente();
    return cliente;
  }

  /** Alta en mostrador (V-4): documento único entre clientes. */
  async crearClienteEnMostrador(datos: ClienteAlta): Promise<FilaCliente> {
    if (await this.clientes.existePorDocumento(datos.tipoDocumento, datos.nroDocumento)) {
      throw documentoEnUso();
    }
    try {
      return await this.clientes.crear({
        usuarioId: null,
        nombre: datos.nombre,
        apellido: datos.apellido ?? null,
        tipoDocumento: datos.tipoDocumento,
        nroDocumento: datos.nroDocumento,
        telefono: datos.telefono,
        email: datos.email ?? null,
      });
    } catch (error) {
      // Dos altas simultáneas con el mismo documento: la segunda choca con `uq_clientes_documento`.
      if (datosErrorPostgres(error).code === '23505') throw documentoEnUso();
      throw error;
    }
  }

  async editarCliente(id: number, cambios: ClienteEdicion): Promise<FilaCliente> {
    try {
      return await this.db.transaction(async (tx) => {
        await this.clienteBloqueado(id, tx);
        await this.clientes.actualizar(id, cambios, tx);
        return this.clienteBloqueado(id, tx);
      });
    } catch (error) {
      if (datosErrorPostgres(error).code === '23505') throw documentoEnUso();
      throw error;
    }
  }

  /**
   * "Habilitar acceso web" (decisión #3 de docs/plan/README.md §5): crea la cuenta CLIENTE con una temporal
   * que se devuelve una sola vez y vincula `clientes.usuario_id`, todo en una transacción.
   */
  async habilitarAccesoWeb(
    clienteId: number,
    email: string,
  ): Promise<{ cliente: FilaCliente; passwordTemporal: string }> {
    const passwordTemporal = generarPasswordTemporal();
    try {
      const cliente = await this.db.transaction(async (tx) => {
        const actual = await this.clienteBloqueado(clienteId, tx);
        if (actual.usuarioId !== null) throw accesoYaHabilitado();
        const cuenta = await this.usuarios.crearCuenta(
          { email, password: passwordTemporal, rol: 'CLIENTE' },
          tx,
        );
        await this.clientes.guardarUsuarioId(clienteId, cuenta.id, tx);
        return this.clienteBloqueado(clienteId, tx);
      });
      return { cliente, passwordTemporal };
    } catch (error) {
      // Dos habilitaciones simultáneas con el mismo email: la segunda choca con el UNIQUE de usuarios.email.
      if (datosErrorPostgres(error).code === '23505') throw emailEnUso();
      throw error;
    }
  }

  /** Cliente con `FOR UPDATE`; un id inexistente es 404. */
  private async clienteBloqueado(id: number, tx: DbExecutor): Promise<FilaCliente> {
    const cliente = await this.clientes.buscarPorId(id, tx, { bloquear: true });
    if (!cliente) throw clienteInexistente();
    return cliente;
  }

  // --- Vehículos y titularidades (M3-P3) ---

  /** Titular vigente o no, según el vehículo exista o no; lo usarán agenda/OT/IA para autorizar por propiedad. */
  async verificarTitularVigente(vehiculoId: number, clienteId: number): Promise<boolean> {
    const vigente = await this.titularidades.vigenteDe(vehiculoId);
    return vigente?.clienteId === clienteId;
  }

  /** CLIENTE sólo ve sus propios vehículos; ajeno o inexistente es 404 (reusa `obtenerCliente`). */
  async vehiculosDeCliente(actor: Actor, clienteId: number): Promise<FichaVehiculo[]> {
    const cliente = await this.obtenerCliente(actor, clienteId);
    const titular = { clienteId: cliente.id, nombre: cliente.nombre, apellido: cliente.apellido };
    return (await this.vehiculos.listarDeCliente(cliente.id)).map((vehiculo) => ({ vehiculo, titular }));
  }

  /**
   * Ficha técnica por id; CLIENTE sólo si es el titular vigente (ajeno o inexistente es 404). La trazabilidad
   * de titularidad va completa para ADMIN/MECANICO; un CLIENTE sólo ve su propia entrada vigente, nunca el
   * titular anterior (docs/requisitos/01 §4).
   */
  async fichaTecnicaPorId(
    actor: Actor,
    id: number,
  ): Promise<FichaVehiculo & { historialTitularidad: TitularidadConCliente[] }> {
    const ficha = await this.vehiculos.conTitularVigente(id);
    if (!ficha || (actor.rol === 'CLIENTE' && ficha.titular?.clienteId !== actor.clienteId)) {
      throw vehiculoInexistente();
    }
    const historial = await this.titularidades.historialDe(id);
    return {
      ...ficha,
      historialTitularidad: actor.rol === 'CLIENTE' ? historial.filter((t) => t.hasta === null) : historial,
    };
  }

  /** Vehículo y su titular vigente para una recepción de OT (M5); `null` si el vehículo no existe. */
  async vehiculoConTitularVigente(id: number, ex: DbExecutor = this.db): Promise<VehiculoConTitular | null> {
    const ficha = await this.vehiculos.conTitularVigente(id, ex);
    if (!ficha) return null;
    const { vehiculo, titular } = ficha;
    return {
      vehiculo: {
        id: vehiculo.id,
        patente: vehiculo.patente,
        marca: vehiculo.marca,
        modelo: vehiculo.modelo,
      },
      titular: titular && { id: titular.clienteId, nombre: titular.nombre, apellido: titular.apellido },
    };
  }

  fichaTecnicaPorPatente(
    actor: Actor,
    patente: string,
  ): Promise<FichaVehiculo & { historialTitularidad: TitularidadConCliente[] }> {
    return this.vehiculos.buscarPorPatente(patente).then((vehiculo) => {
      if (!vehiculo) throw vehiculoInexistente();
      return this.fichaTecnicaPorId(actor, vehiculo.id);
    });
  }

  /**
   * Alta de vehículo + titularidad inicial. Recibe `ex` para poder correr dentro de una transacción ajena (el
   * asistente de triaje da de alta el vehículo nuevo y la pre-reserva juntos, M7-P6); `crearVehiculo` es el
   * caso de uso HTTP, que abre su propia transacción.
   */
  async altaVehiculoYTitularidad(
    clienteId: number,
    datos: Pick<VehiculoAlta, 'patente' | 'vin' | 'nroMotor' | 'marca' | 'modelo' | 'anio'>,
    comoCliente: boolean,
    ex: DbExecutor = this.db,
  ): Promise<FichaVehiculo> {
    // V-1/V-6: se comprueba antes de intentar el INSERT para poder distinguir el mensaje según quién pregunta.
    if (await this.vehiculos.buscarPorPatente(datos.patente, ex)) {
      throw comoCliente ? patenteRechazada() : patenteEnUso();
    }
    try {
      const vehiculo = await this.vehiculos.crear(
        {
          patente: datos.patente,
          vin: datos.vin ?? null,
          nroMotor: datos.nroMotor ?? null,
          marca: datos.marca,
          modelo: datos.modelo,
          anio: datos.anio,
        },
        ex,
      );
      await this.titularidades.crear({ vehiculoId: vehiculo.id, clienteId }, ex);
      return this.fichaCompleta(vehiculo.id, ex);
    } catch (error) {
      // Dos altas simultáneas con la misma patente: la segunda choca con `vehiculos_patente_key`.
      if (datosErrorPostgres(error).code === '23505') throw comoCliente ? patenteRechazada() : patenteEnUso();
      throw error;
    }
  }

  /**
   * Alta de vehículo + titularidad inicial, en una transacción. El titular es `actor.clienteId` si lo da de
   * alta un CLIENTE (V-6: nunca un id del body); un ADMIN tiene que elegirlo.
   */
  async crearVehiculo(actor: Actor, datos: VehiculoAlta): Promise<FichaVehiculo> {
    const clienteId = actor.rol === 'CLIENTE' ? actor.clienteId : datos.clienteId;
    if (clienteId === undefined) {
      throw new ValidationError('Elegí el titular del vehículo.', {
        details: [{ campo: 'body.clienteId', mensaje: 'Elegí el titular del vehículo.' }],
      });
    }
    return this.db.transaction((tx) =>
      this.altaVehiculoYTitularidad(clienteId, datos, actor.rol === 'CLIENTE', tx),
    );
  }

  async editarVehiculo(id: number, cambios: VehiculoEdicion): Promise<FichaVehiculo> {
    try {
      return await this.db.transaction(async (tx) => {
        await this.vehiculoBloqueado(id, tx);
        await this.vehiculos.actualizar(id, cambios, tx);
        return this.fichaCompleta(id, tx);
      });
    } catch (error) {
      const { code, constraint } = datosErrorPostgres(error);
      if (code === '23505') throw constraint === 'vehiculos_vin_key' ? vinEnUso() : patenteEnUso();
      throw error;
    }
  }

  /**
   * Transferencia atómica (V-2): bloquea la titularidad vigente, la cierra y abre la nueva en la misma
   * transacción — nunca dos llamadas separadas. V-2 (no reescribir el pasado) y V-5 (no transferir con una OT
   * abierta) dependen de las órdenes de trabajo: no hay nada que validar hasta que exista ese módulo (M5).
   */
  async transferir(vehiculoId: number, datos: Transferencia): Promise<FichaVehiculo> {
    return this.db.transaction(async (tx) => {
      await this.vehiculoBloqueado(vehiculoId, tx);
      const vigente = await this.titularidadVigenteBloqueada(vehiculoId, tx);
      if (vigente.clienteId === datos.clienteId) {
        throw new BusinessRuleError('El vehículo ya es de ese cliente.', { code: 'MISMO_TITULAR' });
      }
      if (datos.desde <= vigente.desde) {
        throw new BusinessRuleError(
          'La fecha de transferencia tiene que ser posterior al inicio de la titularidad actual.',
          { code: 'FECHA_INVALIDA' },
        );
      }
      await this.titularidades.cerrar(vigente.id, datos.desde, tx);
      await this.titularidades.crear({ vehiculoId, clienteId: datos.clienteId, desde: datos.desde }, tx);
      return this.fichaCompleta(vehiculoId, tx);
    });
  }

  /** Vehículo con `FOR UPDATE`; un id inexistente es 404. */
  private async vehiculoBloqueado(id: number, tx: DbExecutor): Promise<void> {
    if (!(await this.vehiculos.buscarPorId(id, tx, { bloquear: true }))) throw vehiculoInexistente();
  }

  /** Titularidad vigente con `FOR UPDATE`, para serializar transferencias concurrentes del mismo vehículo. */
  private async titularidadVigenteBloqueada(vehiculoId: number, tx: DbExecutor): Promise<FilaTitularidad> {
    const vigente = await this.titularidades.vigenteDe(vehiculoId, tx, { bloquear: true });
    if (!vigente) throw new Error(`Integridad: el vehículo ${vehiculoId} no tiene titular vigente.`);
    return vigente;
  }

  private async fichaCompleta(vehiculoId: number, tx: DbExecutor): Promise<FichaVehiculo> {
    const ficha = await this.vehiculos.conTitularVigente(vehiculoId, tx);
    if (!ficha) throw new Error(`Integridad: no se encontró la ficha del vehículo ${vehiculoId}.`);
    return ficha;
  }
}
