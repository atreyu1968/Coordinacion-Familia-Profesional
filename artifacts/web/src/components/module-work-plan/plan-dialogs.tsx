import { useEffect, useState } from "react";
import type { ModuleWorkOperationKind } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { selectClass } from "./task-dialog";
import type { EditBase } from "./use-work-plan";

const blocked = (base: EditBase, current: EditBase | null) => !current || base.academicYear !== current.academicYear;

function YearNotice({ base, current }: { base: EditBase; current: EditBase | null }) {
  if (!current) return <p role="alert" className="text-sm text-amber-700 dark:text-amber-400" data-testid="text-plan-unavailable">No hay datos actualizados del plan (error de carga o recarga en curso). Tus cambios se conservan; podrás guardar cuando el plan vuelva a cargarse.</p>;
  if (base.academicYear === current.academicYear) return null;
  return <p role="alert" className="text-sm text-destructive">El curso activo ha cambiado de {base.academicYear} a {current.academicYear}. Estos datos no pueden guardarse en el curso nuevo; cierra y vuelve a abrir el formulario.</p>;
}

export function PlanEditDialog({ open, onOpenChange, initialTitle, initialObjective, current, busy, onSubmit }: {
  open: boolean; onOpenChange: (o: boolean) => void; initialTitle: string; initialObjective: string; current: EditBase | null; busy: boolean;
  onSubmit: (title: string, objective: string, base: EditBase) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("");
  const [objective, setObjective] = useState("");
  const [err, setErr] = useState("");
  const [base, setBase] = useState<EditBase>(current ?? { revision: 0, academicYear: "" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) { setTitle(initialTitle); setObjective(initialObjective); setErr(""); if (current) setBase(current); } }, [open]);
  const submit = async () => {
    if (blocked(base, current)) return;
    if (!title.trim()) { setErr("El título es obligatorio."); return; }
    if (await onSubmit(title.trim(), objective, base)) onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Editar plan</DialogTitle>
          <DialogDescription>Título y objetivo común del plan de trabajo del módulo.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5"><Label htmlFor="wp-title">Título</Label>
            <Input id="wp-title" maxLength={240} value={title} onChange={(e) => setTitle(e.target.value)} data-testid="input-plan-title" /></div>
          <div className="space-y-1.5"><Label htmlFor="wp-obj">Objetivo</Label>
            <Textarea id="wp-obj" rows={4} maxLength={4000} value={objective} onChange={(e) => setObjective(e.target.value)} data-testid="input-plan-objective" /></div>
          <YearNotice base={base} current={current} />
          {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={submit} disabled={busy || blocked(base, current)} data-testid="button-save-plan">{busy ? "Guardando…" : "Guardar"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export type DelegationDraft = { userId: number; kind: ModuleWorkOperationKind; reason: string; startsAt: string; endsAt: string };

export function DelegationDialog({ open, onOpenChange, people, current, busy, onSubmit }: {
  open: boolean; onOpenChange: (o: boolean) => void; people: { userId: number; name: string }[]; current: EditBase | null; busy: boolean;
  onSubmit: (d: DelegationDraft, base: EditBase) => Promise<boolean>;
}) {
  const [userId, setUserId] = useState("");
  const [kind, setKind] = useState<ModuleWorkOperationKind>("delegation");
  const [reason, setReason] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [err, setErr] = useState("");
  const [base, setBase] = useState<EditBase>(current ?? { revision: 0, academicYear: "" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (open) { setErr(""); if (current) setBase(current); } }, [open]);
  const submit = async () => {
    if (blocked(base, current)) return;
    const id = Number(userId);
    if (!Number.isInteger(id) || id < 1) { setErr("Indica la persona destinataria."); return; }
    if (!reason.trim()) { setErr("El motivo es obligatorio."); return; }
    if (!startsAt || !endsAt) { setErr("Indica el inicio y el fin."); return; }
    if (startsAt > endsAt) { setErr("El inicio debe ser anterior al fin."); return; }
    const ok = await onSubmit({ userId: id, kind, reason: reason.trim(), startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString() }, base);
    if (ok) { setUserId(""); setReason(""); setStartsAt(""); setEndsAt(""); onOpenChange(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delegación o sustitución</DialogTitle>
          <DialogDescription>La persona indicada deberá aceptarla. Puedes revocarla en cualquier momento.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="wd-user">Persona (ID de usuario)</Label>
            <Input id="wd-user" list="wd-people" inputMode="numeric" value={userId} onChange={(e) => setUserId(e.target.value)} data-testid="input-delegation-user" />
            <datalist id="wd-people">{people.map((p) => <option key={p.userId} value={p.userId}>{p.name}</option>)}</datalist>
            {people.length > 0 && <p className="text-xs text-muted-foreground">Participantes: {people.map((p) => `${p.name} (${p.userId})`).join(", ")}</p>}
          </div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="wd-kind">Tipo</Label>
            <select id="wd-kind" className={selectClass} value={kind} onChange={(e) => setKind(e.target.value as ModuleWorkOperationKind)} data-testid="select-delegation-kind">
              <option value="delegation">Delegación</option><option value="substitution">Sustitución</option>
            </select></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="wd-reason">Motivo</Label>
            <Textarea id="wd-reason" rows={3} maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} data-testid="input-delegation-reason" /></div>
          <div className="space-y-1.5"><Label htmlFor="wd-start">Desde</Label>
            <Input id="wd-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} data-testid="input-delegation-start" /></div>
          <div className="space-y-1.5"><Label htmlFor="wd-end">Hasta</Label>
            <Input id="wd-end" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} data-testid="input-delegation-end" /></div>
        </div>
        <YearNotice base={base} current={current} />
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={submit} disabled={busy || blocked(base, current)} data-testid="button-save-delegation">{busy ? "Enviando…" : "Crear"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
