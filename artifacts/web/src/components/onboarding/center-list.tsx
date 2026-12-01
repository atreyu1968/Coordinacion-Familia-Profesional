import type { OnboardingCenter } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Building2, ChevronRight } from "lucide-react";
import { StateBadge } from "./shared";

export type CenterListProps = {
  centers: OnboardingCenter[];
  pendingCount: number;
  selected: ReadonlySet<number>;
  selectedCount: number;
  detailId: number | undefined;
  geo: (c: OnboardingCenter) => string;
  onToggle: (id: number, on: boolean) => void;
  onSelectPending: () => void;
  onClearSelection: () => void;
  onOpen: (id: number | null) => void;
};

export function CenterList({
  centers, pendingCount, selected, selectedCount, detailId, geo, onToggle, onSelectPending, onClearSelection, onOpen,
}: CenterListProps) {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="flex flex-wrap items-center gap-2 border-b px-3 py-2 text-xs">
        <span className="font-medium" data-testid="text-center-count">{centers.length} centros</span>
        <span className="text-muted-foreground">· {pendingCount} pendientes · {selectedCount} seleccionados</span>
        <div className="ml-auto flex gap-1">
          <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={pendingCount === 0} onClick={onSelectPending} data-testid="button-select-pending">Seleccionar pendientes</Button>
          <Button size="sm" variant="ghost" className="h-7 text-xs" disabled={selectedCount === 0} onClick={onClearSelection} data-testid="button-clear-selection">Quitar selección</Button>
        </div>
      </div>
      {centers.length === 0 ? (
        <div className="flex flex-col items-center gap-2 p-10 text-center text-sm text-muted-foreground" data-testid="status-empty-centers">
          <Building2 className="h-6 w-6" />
          Ningún centro coincide con estos filtros.
        </div>
      ) : (
        <ul className="max-h-[560px] divide-y overflow-y-auto">
          {centers.map((c) => {
            const pending = c.state !== "incorporated";
            const active = c.id === detailId;
            return (
              <li key={c.id} className={`flex items-center gap-3 px-3 py-2 text-sm transition-colors ${active ? "bg-primary/5" : "hover:bg-muted/50"}`} data-testid={`row-center-${c.id}`}>
                <Checkbox checked={selected.has(c.id)} disabled={!pending} aria-label={`Seleccionar ${c.name}`}
                  onCheckedChange={(v) => onToggle(c.id, v === true)} data-testid={`checkbox-center-${c.id}`} />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onOpen(active ? null : c.id)} data-testid={`button-center-${c.id}`}>
                  <div className="truncate font-medium">{c.name}</div>
                  <div className="truncate text-xs text-muted-foreground">{geo(c)}</div>
                </button>
                <div className="hidden gap-3 text-xs tabular-nums text-muted-foreground sm:flex">
                  <span title="Jefaturas registradas">J {c.heads}</span>
                  <span title="Contactos autorizados">C {c.contacts}</span>
                  <span title="Participantes">P {c.participants}</span>
                </div>
                <StateBadge state={c.state} />
                <ChevronRight className={`h-4 w-4 text-muted-foreground transition-transform ${active ? "rotate-90" : ""}`} />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
