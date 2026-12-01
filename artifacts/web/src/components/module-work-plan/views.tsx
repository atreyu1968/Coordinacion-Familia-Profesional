import { useMemo, useState } from "react";
import type { ModuleWorkTask, ModuleWorkTaskFieldsStatus } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { CalendarDays, ChevronLeft, ChevronRight, Flag, Users } from "lucide-react";
import { PRIORITY_LABEL, STATUS_LABEL, STATUS_ORDER, STATUS_TONE, fmtDate } from "./model";
import { selectClass } from "./task-dialog";

export function StatusPill({ status }: { status: ModuleWorkTaskFieldsStatus }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS_TONE[status]}`}>{STATUS_LABEL[status]}</span>;
}

function Meta({ t }: { t: ModuleWorkTask }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      <span className="inline-flex items-center gap-1"><CalendarDays className="w-3 h-3" />{t.dueDate ? fmtDate(t.dueDate) : "Sin fecha de entrega"}</span>
      {t.priority === "high" && <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400"><Flag className="w-3 h-3" />Prioridad alta</span>}
      <span className="inline-flex items-center gap-1"><Users className="w-3 h-3" />{t.participants.length}</span>
    </div>
  );
}

export function ListView({ tasks, onOpen }: { tasks: ModuleWorkTask[]; onOpen: (id: number) => void }) {
  return (
    <ul className="divide-y rounded-lg border bg-card">
      {tasks.map((t) => (
        <li key={t.id}>
          <button type="button" onClick={() => onOpen(t.id)} className="w-full text-left px-4 py-3 hover:bg-accent/40 focus-visible:bg-accent/40 focus-visible:outline-none flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-4" data-testid={`row-task-${t.id}`}>
            <div className="min-w-0 flex-1">
              <p className="font-medium truncate">{t.title}</p>
              <Meta t={t} />
            </div>
            <span className="text-xs text-muted-foreground sm:w-16">{PRIORITY_LABEL[t.priority]}</span>
            <StatusPill status={t.status} />
          </button>
        </li>
      ))}
    </ul>
  );
}

const WEEKDAYS = ["L", "M", "X", "J", "V", "S", "D"];
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function CalendarView({ tasks, onOpen }: { tasks: ModuleWorkTask[]; onOpen: (id: number) => void }) {
  const first = useMemo(() => {
    const dated = tasks.map((t) => t.dueDate ?? t.startDate).filter(Boolean).sort() as string[];
    const today = iso(new Date());
    const pick = dated.find((d) => d >= today) ?? dated[0] ?? today;
    return new Date(Number(pick.slice(0, 4)), Number(pick.slice(5, 7)) - 1, 1);
  }, [tasks]);
  const [cursor, setCursor] = useState<Date | null>(null);
  const month = cursor ?? first;
  const start = new Date(month);
  start.setDate(1 - ((month.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i));
  const byDay = new Map<string, ModuleWorkTask[]>();
  for (const t of tasks) {
    const d = t.dueDate ?? t.startDate;
    if (d) byDay.set(d, [...(byDay.get(d) ?? []), t]);
  }
  const undated = tasks.filter((t) => !t.dueDate && !t.startDate);
  const shift = (n: number) => setCursor(new Date(month.getFullYear(), month.getMonth() + n, 1));
  const today = iso(new Date());
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <p className="font-medium capitalize" aria-live="polite">{month.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</p>
        <div className="flex gap-1">
          <Button size="icon" variant="outline" aria-label="Mes anterior" onClick={() => shift(-1)}><ChevronLeft className="w-4 h-4" /></Button>
          <Button size="sm" variant="outline" onClick={() => setCursor(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>Hoy</Button>
          <Button size="icon" variant="outline" aria-label="Mes siguiente" onClick={() => shift(1)}><ChevronRight className="w-4 h-4" /></Button>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-px rounded-lg border bg-border overflow-hidden text-xs" role="grid">
        {WEEKDAYS.map((w) => <div key={w} className="bg-muted px-2 py-1 font-medium text-muted-foreground">{w}</div>)}
        {days.map((d) => {
          const key = iso(d);
          const items = byDay.get(key) ?? [];
          const inMonth = d.getMonth() === month.getMonth();
          return (
            <div key={key} role="gridcell" aria-label={d.toLocaleDateString("es-ES")} className={`min-h-20 bg-card p-1 space-y-1 ${inMonth ? "" : "opacity-50"}`}>
              <span className={`inline-flex w-5 h-5 items-center justify-center rounded-full ${key === today ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}>{d.getDate()}</span>
              {items.map((t) => (
                <button key={t.id} type="button" onClick={() => onOpen(t.id)} className={`block w-full truncate rounded px-1 py-0.5 text-left ${STATUS_TONE[t.status]}`} title={`${t.title} (${t.dueDate === key ? "entrega" : "inicio"})`} data-testid={`calendar-task-${t.id}`}>
                  {t.title}
                </button>
              ))}
            </div>
          );
        })}
      </div>
      {undated.length > 0 && (
        <div className="text-sm"><p className="text-muted-foreground mb-1">Sin fecha ({undated.length})</p>
          <div className="flex flex-wrap gap-1.5">{undated.map((t) => <Button key={t.id} size="sm" variant="outline" onClick={() => onOpen(t.id)}>{t.title}</Button>)}</div>
        </div>
      )}
    </div>
  );
}

export function KanbanView({ tasks, onOpen, canMove, busy, onMove }: {
  tasks: ModuleWorkTask[]; onOpen: (id: number) => void; canMove: (t: ModuleWorkTask) => boolean; busy: boolean;
  onMove: (t: ModuleWorkTask, s: ModuleWorkTaskFieldsStatus) => void;
}) {
  return (
    <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
      {STATUS_ORDER.map((s) => {
        const col = tasks.filter((t) => t.status === s);
        return (
          <section key={s} aria-label={STATUS_LABEL[s]} className="w-64 shrink-0 snap-start rounded-lg bg-muted/60 p-2 space-y-2">
            <header className="flex items-center justify-between px-1"><StatusPill status={s} /><span className="text-xs text-muted-foreground">{col.length}</span></header>
            {col.map((t) => (
              <div key={t.id} className="rounded-md border bg-card p-2.5 space-y-2 shadow-sm" data-testid={`kanban-task-${t.id}`}>
                <button type="button" onClick={() => onOpen(t.id)} className="text-left text-sm font-medium hover:underline">{t.title}</button>
                <Meta t={t} />
                {canMove(t) && (
                  <select aria-label={`Mover "${t.title}" a otro estado`} className={`${selectClass} h-8 text-xs`} value={t.status} disabled={busy} onChange={(e) => onMove(t, e.target.value as ModuleWorkTaskFieldsStatus)}>
                    {STATUS_ORDER.map((x) => <option key={x} value={x}>{STATUS_LABEL[x]}</option>)}
                  </select>
                )}
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}
