import type { OnboardingMetric } from "@workspace/api-client-react";
import { Info } from "lucide-react";

export function MetricsGrid({ metrics }: { metrics: OnboardingMetric[] }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4" data-testid="grid-metrics">
      {metrics.map((m) => (
        <div key={m.key} className="rounded-lg border bg-card p-3 transition-colors hover:border-primary/40" data-testid={`metric-${m.key}`}>
          <div className="text-xs font-medium text-muted-foreground">{m.label}</div>
          <div className="mt-0.5 text-2xl font-bold tabular-nums">{m.value.toLocaleString("es-ES")}</div>
          <p className="mt-1 text-[11px] leading-snug text-muted-foreground">{m.definition}</p>
        </div>
      ))}
    </div>
  );
}

export function DefinitionsPanel({ metrics }: { metrics: OnboardingMetric[] }) {
  return (
    <details className="rounded-lg border bg-card px-4 py-2 text-sm" data-testid="panel-definitions">
      <summary className="flex cursor-pointer items-center gap-2 font-medium"><Info className="h-4 w-4 text-primary" /> Definiciones</summary>
      <dl className="mt-2 grid gap-2 pb-2 text-xs sm:grid-cols-2">
        <div><dt className="font-semibold">Sin participación</dt><dd className="text-muted-foreground">No hay asignaciones válidas de personas activas a módulos del curso y filtro, aunque haya cuentas registradas.</dd></div>
        <div><dt className="font-semibold">Incompleto</dt><dd className="text-muted-foreground">Hay participantes, pero ninguno tiene a la vez perfil completo y confirmación anual en este centro.</dd></div>
        <div><dt className="font-semibold">Incorporado</dt><dd className="text-muted-foreground">Al menos un participante tiene perfil completo y confirmación anual en este centro. No significa que todo su profesorado se haya incorporado ni exige jefatura o interlocución.</dd></div>
        <div><dt className="font-semibold">Jefatura registrada</dt><dd className="text-muted-foreground">Jefatura de departamento asignada a este centro; una jefatura que solo imparte aquí no cuenta.</dd></div>
        <div><dt className="font-semibold">Contacto autorizado</dt><dd className="text-muted-foreground">Persona del centro autorizada con evidencia para recibir comunicaciones de coordinación (no es un rol global).</dd></div>
        {metrics.map((m) => (
          <div key={m.key}><dt className="font-semibold">{m.label}</dt><dd className="text-muted-foreground">{m.definition}</dd></div>
        ))}
      </dl>
    </details>
  );
}
