import type { ConfiguracionEdicion } from '@taller/shared';
import type { Db, DbExecutor } from '../../shared/types';
import type { ConfiguracionRepository, FilaConfiguracion } from './configuracion.repository';

// La fila la crea el seed: sin ella el sistema no puede calcular una agenda, así que es un error de despliegue.
const sinConfiguracion = () =>
  new Error('Integridad: falta la fila única de configuracion_taller (corré `pnpm --filter api db:seed`).');

/** API pública del módulo catalogo (docs/02 §4). Por ahora, la configuración del taller que usan agenda y presupuestos. */
export class CatalogoService {
  constructor(
    private readonly db: Db,
    private readonly configuracion: ConfiguracionRepository,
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
}
