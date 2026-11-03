import { type FechaLocal, fechaLocalDe } from '../../shared/time';
import type { Actor } from '../../shared/types';
import type { CatalogoService, ResumenSubsistema } from '../catalogo/catalogo.service';
import type {
  ClientesVehiculosService,
  ResumenCliente,
} from '../clientes-vehiculos/clientes-vehiculos.service';
import type { FilaOT } from '../ordenes-trabajo/ordenes-trabajo.repository';
import type { AdjuntoConUrl, ItemDeServicio, OtItemsService } from '../ordenes-trabajo/ot-items.service';
import type { FilaNotaCorreccion } from '../ordenes-trabajo/ot-notas-correccion.repository';
import { type EstadoGarantia, evaluarGarantia, type GarantiaEvaluada } from './domain/garantias';
import {
  calcularProximosServicios,
  type ItemEjecutado,
  type ProximoServicio,
} from './domain/proximos-servicios';
import { contieneTodas } from './domain/texto';

export interface ItemHistorial {
  id: number;
  tipo: ItemDeServicio['item']['tipo'];
  descripcion: string;
  cantidad: string;
  repuestoId: number | null;
  garantia: GarantiaEvaluada | null;
  adjuntos: AdjuntoConUrl[];
  notasCorreccion: FilaNotaCorreccion[];
}

export interface TrabajoSubsistema {
  subsistema: ResumenSubsistema;
  items: ItemHistorial[];
}

export interface ServicioHistorial {
  ot: Pick<FilaOT, 'id' | 'ingresadoEn' | 'kmIngreso' | 'motivoIngreso' | 'diagnostico' | 'observaciones'> & {
    /** Una OT del historial siempre está entregada (H-1): nunca es `null`. */
    entregadoEn: Date;
  };
  /** `null` para un CLIENTE en las OTs que no son suyas (H-4). */
  responsable: ResumenCliente | null;
  trabajos: TrabajoSubsistema[];
  /** La que más tarda en vencer entre los ítems; `null` si ninguno tiene garantía. */
  garantia: { estado: EstadoGarantia; venceEl: FechaLocal | null } | null;
  totalAdjuntos: number;
}

export interface HistorialVehiculo {
  vehiculo: { id: number; patente: string; marca: string; modelo: string; anio: number | null };
  titular: { nombre: string; apellido: string | null } | null;
  kmActual: number | null;
  servicios: ServicioHistorial[];
}

export interface ProximosServicios {
  kmActual: number | null;
  servicios: (ProximoServicio & { subsistema: ResumenSubsistema })[];
}

export interface FiltrosBusquedaHistorial {
  subsistemaId?: number | undefined;
  texto?: string | undefined;
  repuestoId?: number | undefined;
}

export interface CoincidenciaHistorial {
  otId: number;
  fecha: Date;
  kmIngreso: number;
  subsistema: ResumenSubsistema;
  tipo: ItemHistorial['tipo'];
  descripcion: string;
  repuestoId: number | null;
}

const fechaDe = (fila: { entregadoEn: Date | null }): Date => {
  if (!fila.entregadoEn) throw new Error('Integridad: una OT ENTREGADO sin entregado_en.');
  return fila.entregadoEn;
};

/**
 * Historial clínico de un vehículo (M6-P3 y P4, docs/requisitos/03 H-1, H-4 y H-5). Es de sólo lectura: arma la
 * cronología y los próximos servicios con la API pública de `ordenes-trabajo`, `clientes-vehiculos` y `catalogo`,
 * nunca con sus repositorios. Las reglas por rol viven acá para que el JSON y el PDF muestren exactamente lo mismo.
 */
export class HistorialService {
  constructor(
    private readonly otItems: OtItemsService,
    private readonly clientesVehiculos: ClientesVehiculosService,
    private readonly catalogo: CatalogoService,
    // El reloj entra por constructor para fijar "hoy" en los tests (mismo patrón que el resto de los servicios).
    private readonly reloj: () => Date = () => new Date(),
  ) {}

  /**
   * `GET /vehiculos/:id/historial`: cronología de OTs `ENTREGADO`, de la más reciente a la más antigua. Un CLIENTE ve
   * el historial técnico completo si es el titular vigente (404 si no), pero no a nombre de quién estaba cada OT
   * anterior a su titularidad (H-4); ADMIN y MECANICO ven el dato completo.
   */
  async obtenerHistorial(actor: Actor, vehiculoId: number): Promise<HistorialVehiculo> {
    // Autoriza por propiedad y trae el vehículo: un vehículo ajeno o inexistente es 404 (CLAUDE.md §6).
    const ficha = await this.clientesVehiculos.fichaTecnicaPorId(actor, vehiculoId);
    const [{ kmActual, servicios }, hoy] = await Promise.all([
      this.otItems.historialDeVehiculo(vehiculoId),
      this.hoy(),
    ]);

    const idsResponsables = [...new Set(servicios.map(({ ot }) => ot.clienteId))].filter(
      (id) => actor.rol !== 'CLIENTE' || id === actor.clienteId,
    );
    const responsables = await this.clientesVehiculos.resumenesDeClientes(idsResponsables);
    const { zona } = hoy;

    return {
      vehiculo: {
        id: ficha.vehiculo.id,
        patente: ficha.vehiculo.patente,
        marca: ficha.vehiculo.marca,
        modelo: ficha.vehiculo.modelo,
        anio: ficha.vehiculo.anio,
      },
      titular: ficha.titular && { nombre: ficha.titular.nombre, apellido: ficha.titular.apellido },
      kmActual,
      servicios: servicios.map(({ ot, items }) => {
        const entregadoEl = fechaLocalDe(fechaDe(ot), zona);
        const trabajos = this.agruparPorSubsistema(
          items.map((entrada) => ({
            subsistema: entrada.subsistema,
            item: this.aItemHistorial(entrada, { ot, entregadoEl, kmActual, hoy: hoy.fecha }),
          })),
        );
        return {
          ot: {
            id: ot.id,
            ingresadoEn: ot.ingresadoEn,
            entregadoEn: fechaDe(ot),
            kmIngreso: ot.kmIngreso,
            motivoIngreso: ot.motivoIngreso,
            diagnostico: ot.diagnostico,
            observaciones: ot.observaciones,
          },
          // H-4: la omisión por rol es esta línea; sin ella se filtraría el nombre del dueño anterior.
          responsable:
            actor.rol === 'CLIENTE' && ot.clienteId !== actor.clienteId
              ? null
              : (responsables.get(ot.clienteId) ?? null),
          trabajos,
          garantia: this.garantiaDelServicio(trabajos),
          totalAdjuntos: trabajos.reduce(
            (total, trabajo) => total + trabajo.items.reduce((suma, item) => suma + item.adjuntos.length, 0),
            0,
          ),
        };
      }),
    };
  }

  /** `GET /vehiculos/:id/proximos-servicios` (H-5): sólo lo que tiene un intervalo activo cargado. */
  async proximosServicios(actor: Actor, vehiculoId: number): Promise<ProximosServicios> {
    await this.clientesVehiculos.fichaTecnicaPorId(actor, vehiculoId);
    const [{ kmActual, servicios }, intervalos, hoy] = await Promise.all([
      this.otItems.historialDeVehiculo(vehiculoId),
      this.catalogo.listarIntervalosActivos(),
      this.hoy(),
    ]);

    const items: ItemEjecutado[] = servicios.flatMap(({ ot, items: itemsDeOt }) =>
      itemsDeOt.map(({ item }) => ({
        descripcion: item.descripcion,
        subsistemaId: item.subsistemaId,
        repuestoId: item.repuestoId,
        kmIngreso: ot.kmIngreso,
        fecha: fechaLocalDe(fechaDe(ot), hoy.zona),
      })),
    );
    const calculados = calcularProximosServicios({
      intervalos: intervalos.map(({ intervalo }) => ({
        id: intervalo.id,
        nombre: intervalo.nombre,
        subsistemaId: intervalo.subsistemaId,
        repuestoId: intervalo.repuestoId,
        intervaloKm: intervalo.intervaloKm,
        intervaloMeses: intervalo.intervaloMeses,
      })),
      items,
      kmActual,
      hoy: hoy.fecha,
    });

    const subsistemas = new Map(intervalos.map(({ subsistema }) => [subsistema.id, subsistema]));
    return {
      kmActual,
      servicios: calculados.map((servicio) => {
        const subsistema = subsistemas.get(servicio.subsistemaId);
        if (!subsistema) throw new Error(`Integridad: el intervalo ${servicio.intervaloId} sin subsistema.`);
        return { ...servicio, subsistema };
      }),
    };
  }

  /**
   * Búsqueda sobre los ítems del historial de un vehículo, para el asistente de consulta (M8). No chequea
   * propiedad: quien la llama ya autorizó el acceso al vehículo (p. ej. con `obtenerHistorial`). Todos los filtros
   * se combinan con AND; el texto exige cada palabra, sin importar tildes ni mayúsculas.
   */
  async buscarEnHistorial(
    vehiculoId: number,
    filtros: FiltrosBusquedaHistorial,
  ): Promise<CoincidenciaHistorial[]> {
    const { servicios } = await this.otItems.historialDeVehiculo(vehiculoId);
    const coincidencias: CoincidenciaHistorial[] = [];
    for (const { ot, items } of servicios) {
      for (const { item, subsistema } of items) {
        if (filtros.subsistemaId !== undefined && item.subsistemaId !== filtros.subsistemaId) continue;
        if (filtros.repuestoId !== undefined && item.repuestoId !== filtros.repuestoId) continue;
        if (filtros.texto && !contieneTodas(item.descripcion, filtros.texto)) continue;
        coincidencias.push({
          otId: ot.id,
          fecha: fechaDe(ot),
          kmIngreso: ot.kmIngreso,
          subsistema,
          tipo: item.tipo,
          descripcion: item.descripcion,
          repuestoId: item.repuestoId,
        });
      }
    }
    return coincidencias;
  }

  private async hoy(): Promise<{ fecha: FechaLocal; zona: string }> {
    const { zonaHoraria } = await this.catalogo.obtenerConfiguracion();
    return { fecha: fechaLocalDe(this.reloj(), zonaHoraria), zona: zonaHoraria };
  }

  private aItemHistorial(
    { item, adjuntos, notasCorreccion }: ItemDeServicio,
    contexto: { ot: FilaOT; entregadoEl: FechaLocal; kmActual: number | null; hoy: FechaLocal },
  ): ItemHistorial {
    return {
      id: item.id,
      tipo: item.tipo,
      descripcion: item.descripcion,
      cantidad: item.cantidad,
      repuestoId: item.repuestoId,
      garantia: evaluarGarantia({
        garantiaMeses: item.garantiaMeses,
        garantiaKm: item.garantiaKm,
        entregadoEl: contexto.entregadoEl,
        kmIngreso: contexto.ot.kmIngreso,
        kmActual: contexto.kmActual ?? contexto.ot.kmIngreso,
        hoy: contexto.hoy,
      }),
      adjuntos,
      notasCorreccion,
    };
  }

  /** Un grupo por subsistema, en el orden en que aparece cada uno entre los ítems de la orden. */
  private agruparPorSubsistema(
    entradas: { subsistema: ResumenSubsistema; item: ItemHistorial }[],
  ): TrabajoSubsistema[] {
    const grupos = new Map<number, TrabajoSubsistema>();
    for (const { subsistema, item } of entradas) {
      const grupo = grupos.get(subsistema.id) ?? { subsistema, items: [] };
      grupo.items.push(item);
      grupos.set(subsistema.id, grupo);
    }
    return [...grupos.values()];
  }

  private garantiaDelServicio(trabajos: TrabajoSubsistema[]): ServicioHistorial['garantia'] {
    const garantias = trabajos.flatMap((trabajo) =>
      trabajo.items.flatMap((item) => (item.garantia ? [item.garantia] : [])),
    );
    if (garantias.length === 0) return null;
    const vigentes = garantias.filter((garantia) => garantia.estado === 'VIGENTE');
    const consideradas = vigentes.length > 0 ? vigentes : garantias;
    const fechas = consideradas.flatMap((garantia) => (garantia.venceEl ? [garantia.venceEl] : []));
    return {
      estado: vigentes.length > 0 ? 'VIGENTE' : 'VENCIDA',
      venceEl: fechas.length === 0 ? null : fechas.reduce((a, b) => (a >= b ? a : b)),
    };
  }
}
