import type {
  ConfiguracionEdicion,
  IntervaloAlta,
  IntervaloEdicion,
  ListarIntervalosQuery,
  ListarRepuestosQuery,
  RepuestoAlta,
  RepuestoEdicion,
} from '@taller/shared';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../shared/errors/app-error';
import { datosErrorPostgres } from '../../shared/errors/postgres';
import type { Db, DbExecutor } from '../../shared/types';
import type { ConfiguracionRepository, FilaConfiguracion } from './configuracion.repository';
import type { IntervaloConReferencias, IntervalosRepository } from './intervalos.repository';
import type { FilaRepuesto, RepuestosRepository } from './repuestos.repository';
import type { FilaSubsistema, SubsistemasRepository } from './subsistemas.repository';

// La fila la crea el seed: sin ella el sistema no puede calcular una agenda, así que es un error de despliegue.
const sinConfiguracion = () =>
  new Error('Integridad: falta la fila única de configuracion_taller (corré `pnpm --filter api db:seed`).');

const repuestoInexistente = () => new NotFoundError('No existe ese repuesto.');
const intervaloInexistente = () => new NotFoundError('No existe ese intervalo de mantenimiento.');
const intervaloSinMedida = () =>
  new BusinessRuleError('Completá al menos uno: km o meses.', { code: 'REGLA_VIOLADA' });
const codigoRepuestoEnUso = () =>
  new ConflictError('Ya existe un repuesto con ese código.', { code: 'CODIGO_EN_USO' });

/** Lo mínimo de un subsistema para mostrarlo en el listado de otro módulo (turnos, presupuestos…). */
export interface ResumenSubsistema {
  id: number;
  codigo: string;
  nombre: string;
}

/** API pública del módulo catalogo (docs/02 §4): configuración del taller, subsistemas, repuestos e intervalos. */
export class CatalogoService {
  constructor(
    private readonly db: Db,
    private readonly configuracion: ConfiguracionRepository,
    private readonly subsistemas: SubsistemasRepository,
    private readonly repuestos: RepuestosRepository,
    private readonly intervalos: IntervalosRepository,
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

  listarRepuestos(filtros: ListarRepuestosQuery): Promise<{ filas: FilaRepuesto[]; total: number }> {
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
  // --- Intervalos de mantenimiento (M6-P4, docs/requisitos/03 §1 y H-5): no se borran, se desactivan ---

  listarIntervalos(filtros: ListarIntervalosQuery): Promise<IntervaloConReferencias[]> {
    return this.intervalos.listar(filtros);
  }

  /** Los intervalos vigentes, de los que sale "próximos servicios" (H-5: sin intervalo activo no hay sugerencia). */
  listarIntervalosActivos(ex: DbExecutor = this.db): Promise<IntervaloConReferencias[]> {
    return this.intervalos.listar({ activo: true }, ex);
  }

  /** Un subsistema o repuesto inexistente lo rechaza la FK (422 REFERENCIA_INVALIDA en el errorHandler). */
  async crearIntervalo(datos: IntervaloAlta): Promise<IntervaloConReferencias> {
    const id = await this.intervalos.crear({
      nombre: datos.nombre,
      subsistemaId: datos.subsistemaId,
      repuestoId: datos.repuestoId ?? null,
      intervaloKm: datos.intervaloKm ?? null,
      intervaloMeses: datos.intervaloMeses ?? null,
    });
    const creado = await this.intervalos.buscarPorId(id);
    if (!creado) throw new Error(`Integridad: el intervalo ${id} no se encontró después de crearlo.`);
    return creado;
  }

  async editarIntervalo(id: number, cambios: IntervaloEdicion): Promise<IntervaloConReferencias> {
    return this.db.transaction(async (tx) => {
      const actual = await this.intervalos.buscarPorId(id, tx, { bloquear: true });
      if (!actual) throw intervaloInexistente();
      // El PATCH es parcial: la regla "al menos km o meses" se valida sobre el resultado final.
      const km = cambios.intervaloKm === undefined ? actual.intervalo.intervaloKm : cambios.intervaloKm;
      const meses =
        cambios.intervaloMeses === undefined ? actual.intervalo.intervaloMeses : cambios.intervaloMeses;
      if (km === null && meses === null) throw intervaloSinMedida();

      await this.intervalos.actualizar(
        id,
        {
          ...(cambios.nombre === undefined ? {} : { nombre: cambios.nombre }),
          ...(cambios.subsistemaId === undefined ? {} : { subsistemaId: cambios.subsistemaId }),
          ...(cambios.repuestoId === undefined ? {} : { repuestoId: cambios.repuestoId }),
          ...(cambios.intervaloKm === undefined ? {} : { intervaloKm: cambios.intervaloKm }),
          ...(cambios.intervaloMeses === undefined ? {} : { intervaloMeses: cambios.intervaloMeses }),
          ...(cambios.activo === undefined ? {} : { activo: cambios.activo }),
        },
        tx,
      );
      const editado = await this.intervalos.buscarPorId(id, tx);
      if (!editado) throw new Error(`Integridad: el intervalo ${id} desapareció dentro de su transacción.`);
      return editado;
    });
  }
}
