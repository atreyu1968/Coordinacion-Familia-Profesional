import type { ReactNode } from "react";
import { Link } from "wouter";
import type { OnboardingContactInputCapacity, OnboardingPerson } from "@workspace/api-client-react";
import { ROLE_LABELS } from "@/lib/user-management";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertCircle, Check, RotateCw, ShieldOff } from "lucide-react";

export const ALL = "all";
export const OPERATION_DRAFT = "draft";
export const MAX_CENTERS = 100;

export const CAPACITY_LABELS: Record<OnboardingContactInputCapacity, string> = {
  family_lead: "Responsable de familia",
  sole_teacher: "Docente único del centro",
  adapted_fp: "FP adaptada",
  liaison: "Enlace del centro",
};
export const STATE_LABELS: Record<string, string> = {
  none: "Sin participación",
  incomplete: "Incompleto",
  incorporated: "Incorporado",
};
const STATE_STYLES: Record<string, string> = {
  none: "bg-destructive/10 text-destructive border-destructive/30",
  incomplete: "bg-secondary/25 text-foreground border-secondary/60",
  incorporated: "bg-primary/10 text-primary border-primary/30",
};
export const DELIVERY_LABELS: Record<string, string> = {
  preview: "Previsto",
  sending: "Enviando",
  accepted: "Aceptado por el servidor de correo",
  pending: "Pendiente",
  failed: "Fallido",
  skipped: "Omitido",
};

export type Option = { id: number; name: string };

export function positiveInt(v: string | null): number | undefined {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : undefined;
}

/** Formats a YYYY-MM-DD calendar string without timezone conversion. */
export function formatCalendarDate(value: string | null | undefined): string {
  if (!value) return "Sin fijar";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value;
}

export function capacityLabel(capacity: string | null): string | null {
  if (!capacity) return null;
  return CAPACITY_LABELS[capacity as OnboardingContactInputCapacity] ?? capacity;
}

export function personRoleLabel(p: OnboardingPerson): string {
  if (p.role === "department_head" && !p.registeredHead) return "Jefatura de otro centro (docente aquí)";
  if (p.registeredHead) return "Jefatura registrada en este centro";
  return ROLE_LABELS[p.role] ?? p.role;
}

export function StateBadge({ state }: { state: string }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATE_STYLES[state] ?? ""}`}>
      {STATE_LABELS[state] ?? state}
    </span>
  );
}

export function ErrorBox({ message, onRetry, testId }: { message: ReactNode; onRetry?: () => void; testId: string }) {
  return (
    <div role="alert" data-testid={testId} className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm">
      <AlertCircle className="h-4 w-4 text-destructive" />
      <span className="flex-1">{message}</span>
      {onRetry && (
        <Button size="sm" variant="outline" className="gap-1" onClick={onRetry} data-testid={`${testId}-retry`}>
          <RotateCw className="h-3.5 w-3.5" /> Reintentar
        </Button>
      )}
    </div>
  );
}

export function YesNo({ v }: { v: boolean }) {
  return v
    ? <span className="inline-flex items-center gap-1 text-primary"><Check className="h-3.5 w-3.5" />Sí</span>
    : <span className="text-muted-foreground">No</span>;
}

export function FilterSelect({ label, value, options, onChange, testId }: {
  label: string; value: number | undefined; options: Option[];
  onChange: (v: string | null) => void; testId: string;
}) {
  return (
    <Select value={value ? String(value) : ALL} onValueChange={(v) => onChange(v === ALL ? null : v)}>
      <SelectTrigger aria-label={label} data-testid={testId}><SelectValue placeholder={label} /></SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL}>{label}: todos</SelectItem>
        {options.map((o) => <SelectItem key={o.id} value={String(o.id)}>{o.name}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

export function OnboardingForbidden() {
  return (
    <div className="mx-auto max-w-lg space-y-3 py-16 text-center" data-testid="status-forbidden">
      <ShieldOff className="mx-auto h-8 w-8 text-muted-foreground" />
      <h1 className="text-xl font-semibold">Acceso restringido</h1>
      <p className="text-sm text-muted-foreground">El seguimiento de incorporación está disponible para superadministración, coordinación y jefaturas de departamento.</p>
      <Button variant="outline" asChild><Link href="/usuarios">Volver a Usuarios</Link></Button>
    </div>
  );
}
