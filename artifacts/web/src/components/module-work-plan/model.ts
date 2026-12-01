import type {
  ModuleWorkLink,
  ModuleWorkSource,
  ModuleWorkTask,
  ModuleWorkTaskFields,
  ModuleWorkTaskFieldsStatus,
} from "@workspace/api-client-react";

export const STATUS_ORDER: ModuleWorkTaskFieldsStatus[] = [
  "pending", "preparation", "development", "review", "consultation", "finished", "postponed", "archived",
];

export const STATUS_LABEL: Record<ModuleWorkTaskFieldsStatus, string> = {
  pending: "Pendiente",
  preparation: "En preparación",
  development: "En desarrollo",
  review: "Pendiente de revisión",
  consultation: "En consulta",
  finished: "Finalizada",
  postponed: "Aplazada",
  archived: "Archivada",
};

export const STATUS_TONE: Record<ModuleWorkTaskFieldsStatus, string> = {
  pending: "bg-slate-500/10 text-slate-700 dark:text-slate-300",
  preparation: "bg-sky-500/10 text-sky-700 dark:text-sky-300",
  development: "bg-primary/10 text-primary",
  review: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  consultation: "bg-violet-500/10 text-violet-700 dark:text-violet-300",
  finished: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  postponed: "bg-orange-500/10 text-orange-700 dark:text-orange-300",
  archived: "bg-muted text-muted-foreground",
};

export const PRIORITY_LABEL = { low: "Baja", normal: "Normal", high: "Alta" } as const;
export const PHASE_LABEL = { absent: "Sin plan", proposal: "Propuesta", confirmed: "Confirmado" } as const;
export const SOURCE_KIND_LABEL = { resource: "Recurso", debate: "Debate", document: "Documento", reference: "Referencia" } as const;
export const DELEGATION_KIND_LABEL = { delegation: "Delegación", substitution: "Sustitución" } as const;

export function emptyTask(): ModuleWorkTaskFields {
  return {
    title: "", description: "", objective: "", priority: "normal", status: "pending",
    startDate: null, dueDate: null, deliverable: "", sectionKeys: [], links: [],
  };
}

export function taskFields(t: ModuleWorkTask): ModuleWorkTaskFields {
  return {
    title: t.title, description: t.description, objective: t.objective, priority: t.priority,
    status: t.status, startDate: t.startDate ?? null, dueDate: t.dueDate ?? null,
    deliverable: t.deliverable, sectionKeys: [...t.sectionKeys], links: t.links.map((l) => ({ ...l })),
  };
}

export const linkKey = (l: ModuleWorkLink) => `${l.kind}:${l.id}`;

export function resolveLink(l: ModuleWorkLink, sources: ModuleWorkSource[]) {
  return sources.find((s) => s.kind === l.kind && s.id === l.id) ?? null;
}

export function errorMessage(e: unknown): string {
  if (e && typeof e === "object") {
    const data = (e as { data?: unknown }).data;
    if (data && typeof data === "object") {
      const msg = (data as { error?: unknown; message?: unknown }).error ?? (data as { message?: unknown }).message;
      if (typeof msg === "string" && msg) return msg;
    }
    const status = (e as { status?: unknown }).status;
    if (status === 409) return "El plan ha cambiado mientras trabajabas. Se han cargado los datos actuales; revisa y vuelve a intentarlo.";
    if (status === 403) return "No tienes permiso para esta acción.";
    const m = (e as { message?: unknown }).message;
    if (typeof m === "string" && m) return m;
  }
  return "No se pudo completar la operación.";
}

export function fmtDate(d?: string | null) {
  if (!d) return "Sin fecha";
  const x = new Date(d.length === 10 ? `${d}T12:00:00` : d);
  return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" });
}
export function fmtDateTime(d: string) {
  const x = new Date(d);
  return Number.isNaN(x.getTime()) ? d : x.toLocaleString("es-ES", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
