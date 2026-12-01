import { Fragment, useMemo, useRef, useState } from "react";
import type { ModuleWorkOperation, ModuleWorkTask, ModuleWorkTaskFields } from "@workspace/api-client-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, CalendarRange, CheckCircle2, ClipboardCheck, Columns3, History, List, Pencil, Plus, RefreshCw, Sparkles, UserCheck } from "lucide-react";
import { useWorkPlan, type EditBase } from "./use-work-plan";
import { DELEGATION_KIND_LABEL, PHASE_LABEL, errorMessage, fmtDateTime, taskFields } from "./model";
import { CalendarView, KanbanView, ListView } from "./views";
import { TaskDialog } from "./task-dialog";
import { TaskDetail } from "./task-detail";
import { DelegationDialog, PlanEditDialog } from "./plan-dialogs";
import { PlanMeetingDialog } from "./meeting-dialog";

type View = "list" | "calendar" | "kanban";

export function ModuleWorkPlan({ moduleId }: { moduleId: number }) {
  const { query, data: ws, operate, pending, userId } = useWorkPlan(moduleId);
  const { toast } = useToast();
  const [view, setView] = useState<View>("list");
  const [openTaskId, setOpenTaskId] = useState<number | null>(null);
  const [editing, setEditing] = useState<"new" | number | null>(null);
  const [planOpen, setPlanOpen] = useState(false);
  const [delegOpen, setDelegOpen] = useState(false);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);

  const run = async (op: Omit<ModuleWorkOperation, "revision" | "academicYear">, ok: string, base?: EditBase | { revision: number }) => {
    try {
      await operate(op, base);
      toast({ title: ok });
      return true;
    } catch (e) {
      toast({ title: "No se pudo completar", description: errorMessage(e), variant: "destructive" });
      return false;
    }
  };

  // Last good workspace: used ONLY to keep open editors mounted with their props.
  // The main body never renders it, and `current` is null whenever there is no fresh data, which blocks saves.
  const lastGood = useRef<typeof ws>(undefined);
  if (ws) lastGood.current = ws;
  const meta = ws ?? lastGood.current;
  const current: EditBase | null = ws ? { revision: ws.revision, academicYear: ws.academicYear } : null;

  const participants = useMemo(() => {
    const m = new Map<number, { userId: number; name: string; tasks: number; responsible: number }>();
    for (const t of meta?.tasks ?? []) for (const p of t.participants) {
      const e = m.get(p.userId) ?? { userId: p.userId, name: p.name, tasks: 0, responsible: 0 };
      e.tasks++; if (p.role === "responsible") e.responsible++;
      m.set(p.userId, e);
    }
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [meta]);

  const editTask = typeof editing === "number" ? meta?.tasks.find((t) => t.id === editing) ?? null : null;
  const draftKey = `coordina-work-plan-draft:${userId}:${moduleId}:${meta?.academicYear ?? ""}:${editing === "new" ? "new" : `task-${editing}`}`;
  const saveTask = async (fields: ModuleWorkTaskFields, base: EditBase) => {
    const ok = editing === "new"
      ? await run({ action: "create_task", task: fields }, "Tarea creada", base)
      : await run({ action: "edit_task", taskId: editing as number, task: fields }, "Tarea actualizada", base);
    if (ok) setEditing(null);
    return ok;
  };
  // Keyed so React keeps the same dialog instances (and their form state) across loading/error/ready branches.
  const dialogs = meta ? (
    <Fragment key="work-plan-dialogs">
      <PlanMeetingDialog open={meetingOpen} onOpenChange={setMeetingOpen} moduleId={moduleId}
        moduleName={meta.moduleName} academicYear={ws?.academicYear ?? ""} canOrganize={!!ws?.canOrganize} />
      <TaskDialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)} draftKey={draftKey}
        initial={editTask ? taskFields(editTask) : null} current={current} sources={meta?.sources ?? []} busy={pending}
        title={editing === "new" ? "Nueva tarea" : "Editar tarea"} onSubmit={saveTask} />
      <PlanEditDialog open={planOpen} onOpenChange={setPlanOpen} initialTitle={meta?.title ?? ""} initialObjective={meta?.objective ?? ""} current={current} busy={pending}
        onSubmit={(title, objective, base) => run({ action: "edit_plan", title, objective }, "Plan actualizado", base)} />
      <DelegationDialog open={delegOpen} onOpenChange={setDelegOpen} people={participants} current={current} busy={pending}
        onSubmit={(d, base) => run({ action: "delegate", ...d }, "Delegación creada", base)} />
    </Fragment>
  ) : null;

  if (query.isLoading || (!ws && query.isFetching)) {
    return <Card><CardContent className="p-5 space-y-3"><Skeleton className="h-5 w-48" /><Skeleton className="h-4 w-full" /><Skeleton className="h-24 w-full" /></CardContent>{dialogs}</Card>;
  }
  if (query.isError || !ws) {
    return (
      <Card><CardContent className="p-5 flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground" role="alert">No se ha podido cargar el plan de trabajo. {query.error ? errorMessage(query.error) : ""}</p>
        <Button variant="outline" size="sm" onClick={() => query.refetch()} className="gap-1.5" data-testid="button-retry-work-plan"><RefreshCw className="w-4 h-4" />Reintentar</Button>
      </CardContent>{dialogs}</Card>
    );
  }

  const confirmed = ws.phase === "confirmed";
  const openTask = ws.tasks.find((t) => t.id === openTaskId) ?? null;

  const isResponsible = (t: ModuleWorkTask | null) =>
    !!t && t.participants.some((p) => p.userId === userId && p.role === "responsible");

  const moveTask = (t: ModuleWorkTask, status: ModuleWorkTaskFields["status"]) =>
    void run({ action: "edit_task", taskId: t.id, task: { ...taskFields(t), status } }, "Estado actualizado");

  return (
    <Card id="plan-trabajo" className="scroll-mt-20" data-testid="card-module-work-plan">
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <CardTitle className="text-base flex items-center gap-2"><ClipboardCheck className="w-4 h-4 text-primary" />Plan de trabajo compartido</CardTitle>
            <p className="text-sm font-medium mt-1" data-testid="text-plan-title">{ws.title || "Sin título"}</p>
            {ws.objective && <p className="text-sm text-muted-foreground whitespace-pre-wrap mt-0.5">{ws.objective}</p>}
            <div className="flex flex-wrap items-center gap-1.5 mt-2 text-xs">
              <Badge variant={confirmed ? "default" : "secondary"} data-testid="status-plan-phase">{PHASE_LABEL[ws.phase]}</Badge>
              <Badge variant="outline">Curso {ws.academicYear}</Badge>
              <Badge variant="outline" className="font-mono">Rev. {ws.revision}</Badge>
              {query.isFetching && <span className="text-muted-foreground">Actualizando…</span>}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {ws.canOrganize && ws.phase === "absent" && (
              <Button size="sm" disabled={pending} className="gap-1.5" data-testid="button-generate-plan"
                onClick={() => void run({ action: "generate" }, "Propuesta inicial generada", { revision: 0 })}>
                <Sparkles className="w-4 h-4" />Generar propuesta inicial
              </Button>
            )}
            {ws.canOrganize && ws.phase !== "absent" && <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setPlanOpen(true)} data-testid="button-edit-plan"><Pencil className="w-4 h-4" />Editar plan</Button>}
            {ws.canConfirm && ws.phase === "proposal" && (
              <Button size="sm" disabled={pending} className="gap-1.5" data-testid="button-confirm-plan"
                onClick={() => window.confirm("Confirmar el plan permitirá que el profesorado se sume a las tareas. ¿Continuar?") && void run({ action: "confirm" }, "Plan confirmado")}>
                <CheckCircle2 className="w-4 h-4" />Confirmar plan
              </Button>
            )}
            {ws.canOrganize && ws.phase !== "absent" && <Button size="sm" className="gap-1.5" onClick={() => setEditing("new")} data-testid="button-create-task"><Plus className="w-4 h-4" />Nueva tarea</Button>}
            {ws.canOrganize && <Button size="sm" variant="outline" onClick={() => setMeetingOpen(true)}>Convocar reunión</Button>}
          </div>
        </div>
        {ws.curriculumChanged && (
          <div role="status" className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm">
            <AlertTriangle className="w-4 h-4 mt-0.5 text-amber-600 shrink-0" />
            <span className="flex-1">El currículo del módulo ha cambiado desde que se generó el plan. Revisa los apartados vinculados.</span>
            {ws.canConfirm && (
              <Button size="sm" variant="outline" className="shrink-0" disabled={pending} data-testid="button-review-curriculum"
                onClick={() => window.confirm("Marcar como revisado el currículo actual. Las tareas y sus ediciones no se modificarán. ¿Continuar?") && void run({ action: "review_curriculum" }, "Currículo marcado como revisado")}>
                Marcar currículo revisado
              </Button>
            )}
          </div>
        )}
        {ws.diagnostics.length > 0 && (
          <ul className="rounded-md bg-muted/70 px-3 py-2 text-xs text-muted-foreground space-y-0.5 list-disc pl-6" aria-label="Diagnóstico">
            {ws.diagnostics.map((d, i) => <li key={i}>{d}</li>)}
          </ul>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        {ws.phase === "absent" ? (
          <div className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">
            Este módulo aún no tiene plan para el curso {ws.academicYear}.
            {ws.canOrganize ? " Genera una propuesta inicial a partir del currículo y ajústala con el equipo. La generación solo se hace una vez y nunca sobrescribe ediciones posteriores." : " La coordinación lo preparará; participar será siempre voluntario."}
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <Tabs value={view} onValueChange={(v) => setView(v as View)}>
                <TabsList aria-label="Vista de tareas">
                  <TabsTrigger value="list" className="gap-1.5" data-testid="tab-list"><List className="w-4 h-4" />Lista</TabsTrigger>
                  <TabsTrigger value="calendar" className="gap-1.5" data-testid="tab-calendar"><CalendarRange className="w-4 h-4" />Calendario</TabsTrigger>
                  <TabsTrigger value="kanban" className="gap-1.5" data-testid="tab-kanban"><Columns3 className="w-4 h-4" />Tablero</TabsTrigger>
                </TabsList>
              </Tabs>
              <span className="text-xs text-muted-foreground">{ws.tasks.length} tareas</span>
            </div>
            {ws.tasks.length === 0 ? (
              <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">El plan todavía no tiene tareas.</p>
            ) : view === "list" ? <ListView tasks={ws.tasks} onOpen={setOpenTaskId} />
              : view === "calendar" ? <CalendarView tasks={ws.tasks} onOpen={setOpenTaskId} />
              : <KanbanView tasks={ws.tasks} onOpen={setOpenTaskId} canMove={(t) => ws.canOrganize || isResponsible(t)} busy={pending} onMove={moveTask} />}
          </>
        )}

        <div className="grid gap-4 md:grid-cols-2">
          <section aria-labelledby="wp-people">
            <h3 id="wp-people" className="text-sm font-semibold text-muted-foreground mb-2">Participantes</h3>
            {participants.length === 0 ? <p className="text-sm text-muted-foreground">Nadie se ha sumado todavía.</p> : (
              <ul className="text-sm space-y-1">{participants.map((p) => (
                <li key={p.userId} className="flex justify-between gap-2"><span>{p.name}</span><span className="text-xs text-muted-foreground">{p.tasks} {p.tasks === 1 ? "tarea" : "tareas"}{p.responsible ? ` · responsable en ${p.responsible}` : ""}</span></li>
              ))}</ul>
            )}
          </section>
          <section aria-labelledby="wp-deleg">
            <div className="flex items-center justify-between mb-2">
              <h3 id="wp-deleg" className="text-sm font-semibold text-muted-foreground">Delegaciones y sustituciones</h3>
              {ws.canConfirm && <Button size="sm" variant="ghost" className="h-7 gap-1" onClick={() => setDelegOpen(true)} data-testid="button-new-delegation"><Plus className="w-3.5 h-3.5" />Nueva</Button>}
            </div>
            {ws.delegations.length === 0 ? <p className="text-sm text-muted-foreground">No hay delegaciones.</p> : (
              <ul className="space-y-2">{ws.delegations.map((d) => (
                <li key={d.id} className="rounded-md border px-3 py-2 text-sm" data-testid={`row-delegation-${d.id}`}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium">{d.name}</span>
                    <Badge variant="outline">{DELEGATION_KIND_LABEL[d.kind]}</Badge>
                    <Badge variant={d.revoked ? "destructive" : d.accepted ? "default" : "secondary"}>{d.revoked ? "Revocada" : d.accepted ? "Aceptada" : "Pendiente de aceptar"}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">{fmtDateTime(d.startsAt)} – {fmtDateTime(d.endsAt)}</p>
                  <p className="text-xs mt-1 whitespace-pre-wrap">{d.reason}</p>
                  <div className="flex gap-2 mt-2">
                    {d.userId === userId && !d.accepted && !d.revoked && <Button size="sm" className="h-7 gap-1" disabled={pending} onClick={() => void run({ action: "accept_delegation", delegationId: d.id }, "Delegación aceptada")} data-testid={`button-accept-delegation-${d.id}`}><UserCheck className="w-3.5 h-3.5" />Aceptar</Button>}
                    {ws.canConfirm && !d.revoked && <Button size="sm" variant="outline" className="h-7" disabled={pending} onClick={() => window.confirm("¿Revocar esta delegación?") && void run({ action: "revoke_delegation", delegationId: d.id }, "Delegación revocada")} data-testid={`button-revoke-delegation-${d.id}`}>Revocar</Button>}
                  </div>
                </li>
              ))}</ul>
            )}
          </section>
        </div>

        <section>
          <Button variant="ghost" size="sm" className="gap-1.5 -ml-2" aria-expanded={showHistory} onClick={() => setShowHistory((v) => !v)} data-testid="button-toggle-history">
            <History className="w-4 h-4" />Historial ({ws.history.length})
          </Button>
          {showHistory && (
            <ol className="mt-2 space-y-2 border-l pl-4">
              {ws.history.length === 0 && <li className="text-sm text-muted-foreground">Sin cambios registrados.</li>}
              {ws.history.map((h) => (
                <li key={h.id} className="text-sm">
                  <p><span className="font-medium">{h.actorName}</span> <span className="text-muted-foreground">· {h.action} · {fmtDateTime(h.createdAt)}</span></p>
                  {h.detail && <pre className="mt-1 max-h-40 overflow-auto rounded bg-muted px-2 py-1 text-[11px] font-mono whitespace-pre-wrap break-all">{prettyJson(h.detail)}</pre>}
                </li>
              ))}
            </ol>
          )}
        </section>
      </CardContent>

      <TaskDetail task={openTask} sources={ws.sources} userId={userId} confirmed={confirmed} canOrganize={ws.canOrganize || isResponsible(openTask)} busy={pending}
        onClose={() => setOpenTaskId(null)}
        onEdit={() => { if (openTask) { setEditing(openTask.id); setOpenTaskId(null); } }}
        onAction={(a) => openTask && void run({ action: a, taskId: openTask.id }, a === "leave_task" ? "Has dejado la tarea" : a === "volunteer" ? "Te has sumado a la tarea" : "Has asumido la responsabilidad")} />
      {dialogs}
    </Card>
  );
}

function prettyJson(s: string) {
  try { return JSON.stringify(JSON.parse(s), null, 2); } catch { return s; }
}
