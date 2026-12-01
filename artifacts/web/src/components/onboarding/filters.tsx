import type { GetOnboardingState } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FilterX } from "lucide-react";
import { ALL, FilterSelect, type Option } from "./shared";

export type OnboardingFilterValues = {
  provinceId?: number; islandId?: number; municipalityId?: number; centerId?: number;
  cycleId?: number; moduleId?: number; state: GetOnboardingState;
};

export type OnboardingFiltersProps = {
  values: OnboardingFilterValues;
  provinces: Option[]; islands: Option[]; municipalities: Option[];
  centers: Option[]; cycles: Option[]; modules: Option[];
  onChange: (patch: Record<string, string | null>) => void;
};

export function OnboardingFilters({ values, provinces, islands, municipalities, centers, cycles, modules, onChange }: OnboardingFiltersProps) {
  const active = !!(values.provinceId || values.islandId || values.municipalityId || values.centerId || values.cycleId || values.moduleId || values.state !== "all");
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
        <FilterSelect label="Provincia" value={values.provinceId} testId="select-province" options={provinces}
          onChange={(v) => onChange({ provincia: v, isla: null, municipio: null, centro: null })} />
        <FilterSelect label="Isla" value={values.islandId} testId="select-island" options={islands}
          onChange={(v) => onChange({ isla: v, municipio: null, centro: null })} />
        <FilterSelect label="Municipio" value={values.municipalityId} testId="select-municipality" options={municipalities}
          onChange={(v) => onChange({ municipio: v, centro: null })} />
        <FilterSelect label="Centro" value={values.centerId} testId="select-center" options={centers} onChange={(v) => onChange({ centro: v })} />
        <FilterSelect label="Ciclo" value={values.cycleId} testId="select-cycle" options={cycles} onChange={(v) => onChange({ ciclo: v })} />
        <FilterSelect label="Módulo" value={values.moduleId} testId="select-module" options={modules} onChange={(v) => onChange({ modulo: v })} />
        <Select value={values.state} onValueChange={(v) => onChange({ estado: v })}>
          <SelectTrigger aria-label="Estado" data-testid="select-state"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos los estados</SelectItem>
            <SelectItem value="none">Sin participación</SelectItem>
            <SelectItem value="incomplete">Incompleto</SelectItem>
            <SelectItem value="incorporated">Incorporado</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {active && (
        <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs" data-testid="button-clear-filters"
          onClick={() => onChange({ provincia: null, isla: null, municipio: null, centro: null, ciclo: null, modulo: null, estado: null })}>
          <FilterX className="h-3.5 w-3.5" /> Limpiar filtros
        </Button>
      )}
    </>
  );
}
