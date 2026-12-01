import type { ModuleWorkSource, ModuleWorkTask } from "@workspace/api-client-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, ExternalLink, HandHeart, LogOut, Pencil, ShieldCheck } from "lucide-react";
import { PRIORITY_LABEL, SOURCE_KIND_LABEL, fmtDate, linkKey, resolveLink } from "./model";
import { StatusPill } from "./views";

export function TaskDetail({ task, sources, userId, confirmed, canOrganize, busy, onClose, onEdit, onAction }: {
  task: ModuleWorkTask | null; sources: ModuleWorkSource[]; userId: number | null; confirmed: boolean; canOrganize: boolean; busy: boolean;
  onClose: () => void; onEdit: () => void; onAction: (a: "volunteer" | "accept_responsibility" | "leave_task") => void;
}) {
  const mine = task?.participants.find((p) => p.userId === userId);
  return (
    <Sheet open={!!task} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="w-full sm:max-w-lg overflow-y-auto">
        {task && (
          <>
            <SheetHeader>
              <SheetTitle className="pr-6">{task.title}</SheetTitle>
              <SheetDescription className="flex flex-wrap items-center gap-2">
                <StatusPill status={task.status} />
                <span>Prioridad {PRIORITY_LABEL[task.priority].toLowerCase()}</span>
              </SheetDescription>
            </SheetHeader>
            <div className="mt-4 space-y-5 text-sm">
              <dl className="grid grid-cols-2 gap-3">
                <div><dt className="text-xs text-muted-foreground">Inicio</dt><dd>{fmtDate(task.startDate)}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Entrega</dt><dd>{fmtDate(task.dueDate)}</dd></div>
              </dl>
              <Block label="Objetivo" text={task.objective} />
              <Block label="Descripción" text={task.description} />
              <Block label="Entregable" text={task.deliverable} />
              <div><p className="text-xs text-muted-foreground mb-1">Apartados</p>
                {task.sectionKeys.length ? <div className="flex flex-wrap gap-1">{task.sectionKeys.map((s) => <Badge key={s} variant="secondary" className="font-mono">{s}</Badge>)}</div> : <p className="text-muted-foreground">Sin apartados</p>}
              </div>
              <div><p className="text-xs text-muted-foreground mb-1">Fuentes</p>
                {task.links.length === 0 && <p className="text-muted-foreground">Sin fuentes vinculadas</p>}
                <ul className="space-y-1">
                  {task.links.map((l) => {
                    const s = resolveLink(l, sources);
                    return (
                      <li key={linkKey(l)}>
                        {s ? (
                          <a href={s.href} className="inline-flex items-center gap-1.5 text-primary hover:underline"><span className="text-[10px] uppercase text-muted-foreground">{SOURCE_KIND_LABEL[s.kind]}</span>{s.title}<ExternalLink className="w-3 h-3" /></a>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-destructive"><AlertTriangle className="w-3.5 h-3.5" />{SOURCE_KIND_LABEL[l.kind]} no disponible</span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div><p className="text-xs text-muted-foreground mb-1">Participantes</p>
                {task.participants.length === 0 && <p className="text-muted-foreground">Todavía nadie se ha sumado. Participar es voluntario.</p>}
                <ul className="space-y-1">{task.participants.map((p) => (
                  <li key={p.userId} className="flex items-center justify-between"><span>{p.name}{p.userId === userId ? " (tú)" : ""}</span>
                    <Badge variant={p.role === "responsible" ? "default" : "outline"}>{p.role === "responsible" ? "Responsable" : "Voluntario"}</Badge></li>
                ))}</ul>
              </div>
              <div className="flex flex-wrap gap-2 border-t pt-4">
                {!confirmed && <p className="w-full text-xs text-muted-foreground">Podrás sumarte cuando el plan esté confirmado.</p>}
                {confirmed && !mine && <Button size="sm" disabled={busy} onClick={() => onAction("volunteer")} className="gap-1.5" data-testid="button-volunteer"><HandHeart className="w-4 h-4" />Me ofrezco</Button>}
                {confirmed && mine?.role !== "responsible" && <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction("accept_responsibility")} className="gap-1.5" data-testid="button-accept-responsibility"><ShieldCheck className="w-4 h-4" />Asumo la responsabilidad</Button>}
                {mine && <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAction("leave_task")} className="gap-1.5" data-testid="button-leave-task"><LogOut className="w-4 h-4" />Dejar la tarea</Button>}
                {canOrganize && <Button size="sm" variant="outline" onClick={onEdit} className="gap-1.5 ml-auto" data-testid="button-edit-task"><Pencil className="w-4 h-4" />Editar</Button>}
              </div>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Block({ label, text }: { label: string; text: string }) {
  return <div><p className="text-xs text-muted-foreground mb-1">{label}</p><p className="whitespace-pre-wrap">{text || <span className="text-muted-foreground">Sin indicar</span>}</p></div>;
}
