import { useEffect, useRef, useState } from "react";
import type { ModuleWorkLink, ModuleWorkSource, ModuleWorkTaskFields } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { AlertTriangle, X } from "lucide-react";
import type { EditBase } from "./use-work-plan";
import { PRIORITY_LABEL, SOURCE_KIND_LABEL, STATUS_LABEL, STATUS_ORDER, emptyTask, linkKey, resolveLink } from "./model";

export const selectClass =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  draftKey: string;
  initial: ModuleWorkTaskFields | null;
  current: EditBase | null;
  sources: ModuleWorkSource[];
  title: string;
  busy: boolean;
  onSubmit: (fields: ModuleWorkTaskFields, base: EditBase) => Promise<boolean>;
};

type Draft = { fields: ModuleWorkTaskFields; revision: number; academicYear: string };
function loadDraft(key: string): Draft | null {
  try {
    const raw = localStorage.getItem(key);
    const d = raw ? (JSON.parse(raw) as Draft) : null;
    return d && d.fields && typeof d.revision === "number" && typeof d.academicYear === "string" ? d : null;
  } catch {
    return null;
  }
}

export function TaskDialog({ open, onOpenChange, draftKey, initial, current, sources, title, busy, onSubmit }: Props) {
  const [base, setBase] = useState<EditBase>(current ?? { revision: 0, academicYear: "" });
  const yearChanged = !!current && base.academicYear !== current.academicYear;
  const [form, setForm] = useState<ModuleWorkTaskFields>(emptyTask());
  const [sections, setSections] = useState("");
  const [restored, setRestored] = useState(false);
  const [err, setErr] = useState("");
  const openedFor = useRef<string | null>(null);

  // Initialise once per opening; background refetches never overwrite edits.
  useEffect(() => {
    if (!open) { openedFor.current = null; return; }
    // Initialise only when the dialog opens. A later key change (new revision or course) must not reset the draft.
    if (openedFor.current !== null) return;
    openedFor.current = draftKey;
    const draft = loadDraft(draftKey);
    const base = draft?.fields ?? initial ?? emptyTask();
    // Keep the revision the edit started from so a stale draft cannot silently overwrite newer work.
    setBase(draft ? { revision: draft.revision, academicYear: draft.academicYear } : current ?? { revision: 0, academicYear: "" });
    setForm(base);
    setSections(base.sectionKeys.join(", "));
    setRestored(!!draft);
    setErr("");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, draftKey]);

  useEffect(() => {
    const key = openedFor.current;
    if (!open || !key) return;
    try {
      localStorage.setItem(key, JSON.stringify({ fields: { ...form, sectionKeys: parseSections(sections) }, revision: base.revision, academicYear: base.academicYear }));
    } catch { /* storage full or disabled */ }
  }, [form, sections, open, base]);

  const set = <K extends keyof ModuleWorkTaskFields>(k: K, v: ModuleWorkTaskFields[K]) => setForm((f) => ({ ...f, [k]: v }));
  const toggleLink = (l: ModuleWorkLink, on: boolean) =>
    set("links", on ? [...form.links, l] : form.links.filter((x) => linkKey(x) !== linkKey(l)));
  const unavailable = form.links.filter((l) => !resolveLink(l, sources));

  const discard = () => {
    if (openedFor.current) localStorage.removeItem(openedFor.current);
    openedFor.current = draftKey;
    const fresh = initial ?? emptyTask();
    setForm(fresh); setSections(fresh.sectionKeys.join(", ")); setRestored(false); if (current) setBase(current);
  };

  const submit = async () => {
    const fields = { ...form, title: form.title.trim(), sectionKeys: parseSections(sections) };
    if (!fields.title) { setErr("El título es obligatorio."); return; }
    if (fields.startDate && fields.dueDate && fields.startDate > fields.dueDate) { setErr("La fecha de inicio no puede ser posterior a la de entrega."); return; }
    if (fields.sectionKeys.length > 16) { setErr("Máximo 16 apartados."); return; }
    setErr("");
    if (!current || yearChanged) return;
    if (await onSubmit(fields, base) && openedFor.current) localStorage.removeItem(openedFor.current);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Los cambios se guardan como borrador en este navegador hasta que los envíes.</DialogDescription>
        </DialogHeader>
        {restored && (
          <div className="flex items-center justify-between gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
            <span>Se ha recuperado un borrador sin enviar.</span>
            <Button size="sm" variant="ghost" onClick={discard} data-testid="button-discard-task-draft">Descartar borrador</Button>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Título" id="wt-title" full>
            <Input id="wt-title" maxLength={240} value={form.title} onChange={(e) => set("title", e.target.value)} data-testid="input-task-title" />
          </Field>
          <Field label="Objetivo" id="wt-objective" full>
            <Textarea id="wt-objective" rows={2} maxLength={4000} value={form.objective} onChange={(e) => set("objective", e.target.value)} data-testid="input-task-objective" />
          </Field>
          <Field label="Descripción" id="wt-desc" full>
            <Textarea id="wt-desc" rows={4} maxLength={12000} value={form.description} onChange={(e) => set("description", e.target.value)} data-testid="input-task-description" />
          </Field>
          <Field label="Estado" id="wt-status">
            <select id="wt-status" className={selectClass} value={form.status} onChange={(e) => set("status", e.target.value as ModuleWorkTaskFields["status"])} data-testid="select-task-status">
              {STATUS_ORDER.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </Field>
          <Field label="Prioridad" id="wt-priority">
            <select id="wt-priority" className={selectClass} value={form.priority} onChange={(e) => set("priority", e.target.value as ModuleWorkTaskFields["priority"])} data-testid="select-task-priority">
              {(Object.keys(PRIORITY_LABEL) as (keyof typeof PRIORITY_LABEL)[]).map((p) => <option key={p} value={p}>{PRIORITY_LABEL[p]}</option>)}
            </select>
          </Field>
          <Field label="Fecha de inicio" id="wt-start">
            <Input id="wt-start" type="date" value={form.startDate ?? ""} onChange={(e) => set("startDate", e.target.value || null)} data-testid="input-task-start" />
          </Field>
          <Field label="Fecha de entrega" id="wt-due">
            <Input id="wt-due" type="date" value={form.dueDate ?? ""} onChange={(e) => set("dueDate", e.target.value || null)} data-testid="input-task-due" />
          </Field>
          <Field label="Entregable" id="wt-deliverable" full>
            <Textarea id="wt-deliverable" rows={2} maxLength={12000} value={form.deliverable} onChange={(e) => set("deliverable", e.target.value)} data-testid="input-task-deliverable" />
          </Field>
          <Field label="Apartados curriculares (separados por comas)" id="wt-sections" full>
            <Input id="wt-sections" value={sections} onChange={(e) => setSections(e.target.value)} placeholder="PD-01, PD-02" data-testid="input-task-sections" />
          </Field>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Fuentes vinculadas</legend>
          {sources.length === 0 && <p className="text-xs text-muted-foreground">No hay fuentes autorizadas disponibles para este módulo.</p>}
          <div className="max-h-48 overflow-y-auto rounded-md border divide-y">
            {sources.map((s) => {
              const l = { kind: s.kind, id: s.id };
              const checked = form.links.some((x) => linkKey(x) === linkKey(l));
              const id = `wt-src-${linkKey(l)}`;
              return (
                <label key={id} htmlFor={id} className="flex items-center gap-2 px-3 py-2 text-sm cursor-pointer hover:bg-accent/40">
                  <Checkbox id={id} checked={checked} onCheckedChange={(v) => toggleLink(l, v === true)} data-testid={`checkbox-source-${s.kind}-${s.id}`} />
                  <span className="text-[10px] uppercase tracking-wide text-muted-foreground w-20 shrink-0">{SOURCE_KIND_LABEL[s.kind]}</span>
                  <span className="truncate">{s.title}</span>
                </label>
              );
            })}
          </div>
          {unavailable.map((l) => (
            <div key={linkKey(l)} className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-1.5 text-xs text-destructive">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span className="flex-1">{SOURCE_KIND_LABEL[l.kind]} #{l.id}: no disponible o sin acceso</span>
              <button type="button" aria-label="Quitar vínculo no disponible" onClick={() => toggleLink(l, false)}><X className="w-3.5 h-3.5" /></button>
            </div>
          ))}
        </fieldset>
        {!current ? (
          <p role="alert" className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs" data-testid="text-plan-unavailable">No hay datos actualizados del plan (error de carga o recarga en curso). Tus cambios se conservan; podrás guardar cuando el plan vuelva a cargarse.</p>
        ) : yearChanged ? (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive" data-testid="text-draft-year-mismatch">
            Este borrador es del curso {base.academicYear} y el curso activo ahora es {current.academicYear}. No se puede guardar en el curso nuevo; copia lo que necesites o descarta el borrador.
          </p>
        ) : base.revision !== current.revision && (
          <p role="status" className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs">
            El plan ha cambiado desde que empezaste a editar (rev. {base.revision} frente a {current.revision}). Al guardar, el servidor rechazará el cambio si hay conflicto; descarta el borrador para partir de los datos actuales.
          </p>
        )}
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cerrar</Button>
          <Button onClick={submit} disabled={busy || !current || yearChanged} data-testid="button-save-task">{busy ? "Guardando…" : "Guardar tarea"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function parseSections(s: string) {
  return Array.from(new Set(s.split(",").map((x) => x.trim().slice(0, 80)).filter(Boolean)));
}

function Field({ label, id, full, children }: { label: string; id: string; full?: boolean; children: React.ReactNode }) {
  return (
    <div className={`space-y-1.5 ${full ? "sm:col-span-2" : ""}`}>
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}
