import { fechaLocalDe } from '../../shared/time';
import type { CatalogoService } from '../catalogo/catalogo.service';
import type { PresupuestosRepository } from './presupuestos.repository';

/** API pública del módulo presupuestos (docs/02 §4). M5 suma el editor, la emisión y la respuesta del cliente. */
export class PresupuestosService {
  constructor(
    private readonly presupuestos: PresupuestosRepository,
    private readonly catalogo: CatalogoService,
    // El reloj entra por constructor para fijarlo en los tests.
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  /**
   * Un presupuesto vale hasta el final de su `valido_hasta`. "Hoy" es el día del taller, no el de la base: entre
   * las 21:00 y la medianoche locales en UTC ya es mañana, y se vencería con horas de anticipación.
   */
  async vencerPresupuestosVencidos(): Promise<number> {
    const { zonaHoraria } = await this.catalogo.obtenerConfiguracion();
    return this.presupuestos.vencerEmitidosVencidos(fechaLocalDe(this.reloj(), zonaHoraria));
  }
}
