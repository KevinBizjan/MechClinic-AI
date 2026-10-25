import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

export type FiltroTablero = 'TODAS' | 'MIS_ORDENES' | 'CON_TRIAJE';

const ITEM =
  'h-9 rounded-[10px] px-3.5 text-[13px] font-semibold text-ink-2 data-[state=on]:bg-surface data-[state=on]:text-ink data-[state=on]:shadow-card';

interface FiltrosOrdenesProps {
  valor: FiltroTablero;
  onCambiar: (valor: FiltroTablero) => void;
  puedeFiltrarPorMi: boolean;
}

/** Control segmentado "Todas / Mis órdenes / Con triaje IA" (app/ordenes-tablero.png). */
export function FiltrosOrdenes({ valor, onCambiar, puedeFiltrarPorMi }: FiltrosOrdenesProps) {
  return (
    <ToggleGroup
      type="single"
      value={valor}
      onValueChange={(nuevo) => nuevo && onCambiar(nuevo as FiltroTablero)}
      spacing={2}
      className="rounded-[12px] bg-segmentado p-1"
    >
      <ToggleGroupItem value="TODAS" className={ITEM}>
        Todas
      </ToggleGroupItem>
      {puedeFiltrarPorMi && (
        <ToggleGroupItem value="MIS_ORDENES" className={ITEM}>
          Mis órdenes
        </ToggleGroupItem>
      )}
      <ToggleGroupItem value="CON_TRIAJE" className={ITEM}>
        Con triaje IA
      </ToggleGroupItem>
    </ToggleGroup>
  );
}
