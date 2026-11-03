import type { TipoAdjunto } from '@taller/shared';
import { partesEnElTaller } from '@/lib/fechas';

/** `2027-01-02` → `02/01/2027` (un día calendario, sin zona). */
export const formatearDia = (dia: string): string => dia.split('-').reverse().join('/');

/** Instante ISO → `02/07/2026`, en la hora del taller. */
export const formatearFechaDeInstante = (iso: string): string => formatearDia(partesEnElTaller(iso).dia);

export const formatearKm = (km: number): string => `${km.toLocaleString('es-AR')} km`;

/** `OT-000118`. */
export const codigoDeOt = (id: number): string => `OT-${String(id).padStart(6, '0')}`;

export const ETIQUETA_TIPO_ADJUNTO: Record<TipoAdjunto, string> = {
  FOTO_ANTES: 'Antes',
  FOTO_DESPUES: 'Después',
  FOTO_PIEZA: 'Pieza',
  OTRO: 'Otro',
};

export const ETIQUETA_TIPO_ITEM = { REPUESTO: 'Repuesto', MANO_OBRA: 'Mano de obra' } as const;

/** "Faltan 3.900 km", "Faltan 120 días" o ambos, según lo que tenga el intervalo. */
export function textoDeFaltante(faltanKm: number | null, faltanDias: number | null): string {
  const partes: string[] = [];
  if (faltanKm !== null) partes.push(formatearKm(faltanKm));
  if (faltanDias !== null)
    partes.push(`${faltanDias.toLocaleString('es-AR')} ${faltanDias === 1 ? 'día' : 'días'}`);
  return `Faltan ${partes.join(' · ')}`;
}
