import type { disponibilidadQuerySchema, FranjaDisponibleDTO } from '@taller/shared';
import type { Response } from 'express';
import type { RequestValidado } from '../../shared/http/validate';
import type { AgendaService } from './agenda.service';

export class DisponibilidadController {
  constructor(private readonly agenda: AgendaService) {}

  consultar = async (req: RequestValidado<{ query: typeof disponibilidadQuerySchema }>, res: Response) => {
    const franjas = await this.agenda.consultarDisponibilidad(req.query);
    // Al cliente no se le muestra el puesto: sólo cuántos hay libres (docs/03 §6).
    res.json(
      franjas.map(
        ({ inicio, fin, puestosLibres }): FranjaDisponibleDTO => ({
          inicio: inicio.toISOString(),
          fin: fin.toISOString(),
          puestosLibres: puestosLibres.length,
        }),
      ),
    );
  };
}
