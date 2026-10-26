import type {
  ConfiguracionEdicion,
  ListarRepuestosQuery,
  RepuestoAlta,
  RepuestoEdicion,
} from '@taller/shared';
import { ConflictError, NotFoundError } from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import type { Db, DbExecutor } from '../../shared/types';
import type { ConfiguracionRepository, FilaConfiguracion } from './configuracion.repository';
import type { FilaRepuesto, RepuestosRepository } from './repuestos.repository';
import type { FilaSubsistema, SubsistemasRepository } from './subsistemas.repository';

// La fila la crea el seed: sin ella el sistema no puede calcular una agenda, así que es un error de despliegue.
const sinConfiguracion = () =>
  new Error('Integridad: falta la fila única de configuracion_taller (corré `pnpm --filter api db:seed`).');

const repuestoInexistente = () => new NotFoundError('No existe ese repuesto.');
const codigoRepuestoEnUso = () =>
  new ConflictError('Ya existe un repuesto con ese código.', { code: 'CODIGO_EN_USO' });

/** Lo mínimo de un subsistema para mostrarlo en el listado de otro módulo (turnos, presupuestos…). */
export interface ResumenSubsistema {
  id: number;
  codigo: string;
  nombre: string;
}

/** API pública del módulo catalogo (docs/02 §4): la configuración del taller, los subsistemas y los repuestos. */
export class CatalogoService {
  constructor(
    private readonly db: Db,
    private readonly configuracion: ConfiguracionRepository,
    private readonly subsistemas: SubsistemasRepository,
    private readonly repuestos: RepuestosRepository,
  ) {}

  async obtenerConfiguracion(ex: DbExecutor = this.db): Promise<FilaConfiguracion> {
    const fila = await this.configuracion.obtener(ex);
    if (!fila) throw sinConfiguracion();
    return fila;
  }

  async actualizarConfiguracion(cambios: ConfiguracionEdicion): Promise<FilaConfiguracion> {
    const fila = await this.configuracion.actualizar(cambios);
    if (!fila) throw sinConfiguracion();
    return fila;
  }

  listarSubsistemasActivos(): Promise<FilaSubsistema[]> {
    return this.subsistemas.listarActivos();
  }

  /** El subsistema si existe y está activo (uno desactivado ya no se ofrece para turnos nuevos); si no, `null`. */
  async obtenerSubsistemaActivo(id: number, ex: DbExecutor = this.db): Promise<FilaSubsistema | null> {
    const fila = await this.subsistemas.buscarPorId(id, ex);
    return fila?.activo ? fila : null;
  }

  /** Los subsistemas que existan entre `ids`, activos o no: lo ya agendado sigue mostrándose aunque se desactive. */
  async resumenesDeSubsistemas(
    ids: number[],
    ex: DbExecutor = this.db,
  ): Promise<Map<number, ResumenSubsistema>> {
    const filas = await this.subsistemas.buscarPorIds(ids, ex);
    return new Map(filas.map(({ id, codigo, nombre }) => [id, { id, codigo, nombre }]));
  }

  // --- Repuestos (M5-P4, docs/requisitos/02 PR-1/PR-4): no se borran, se desactivan ---

  listarRepuestos(filtros: ListarRepuestosQuery): Promise<FilaRepuesto[]> {
    return this.repuestos.listar(filtros);
  }

  async crearRepuesto(datos: RepuestoAlta): Promise<FilaRepuesto> {
    try {
      return await this.repuestos.crear(datos);
    } catch (error) {
      if (datosErrorPostgres(error).code === '23505') throw codigoRepuestoEnUso();
      throw error;
    }
  }

  async editarRepuesto(id: number, cambios: RepuestoEdicion): Promise<FilaRepuesto> {
    try {
      return await this.db.transaction(async (tx) => {
        if (!(await this.repuestos.buscarPorId(id, tx, { bloquear: true }))) throw repuestoInexistente();
        await this.repuestos.actualizar(id, cambios, tx);
        const editado = await this.repuestos.buscarPorId(id, tx);
        if (!editado) throw new Error(`Integridad: el repuesto ${id} desapareció dentro de su transacción.`);
        return editado;
      });
    } catch (error) {
      if (datosErrorPostgres(error).code === '23505') throw codigoRepuestoEnUso();
      throw error;
    }
  }

  /** El repuesto si existe y está activo (uno desactivado no se puede elegir para un ítem nuevo); si no, `null`. */
  async obtenerRepuestoActivo(id: number, ex: DbExecutor = this.db): Promise<FilaRepuesto | null> {
    const fila = await this.repuestos.buscarPorId(id, ex);
    return fila?.activo ? fila : null;
  }
}
