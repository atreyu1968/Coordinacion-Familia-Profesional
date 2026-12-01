import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "wouter";
import {
  getGetMyCollaborativeWorkQueryKey,
  useGetMyCollaborativeWork,
  type CollaborativeWorkItem,
  type CollaborativeWorkItemState,
  type CollaborativeWorkModule,
  type CollaborativeWorkSource,
  type GetMyCollaborativeWorkParams,
} from "@workspace/api-client-react";
import { AlertTriangle, ChevronLeft, ChevronRight, RefreshCw, Search, Users, Building2, Ban } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const STATES = [
  { value: "all", label: "Todo" },
  { value: "new", label: "Nuevo" },
  { value: "pending", label: "Pendiente" },
  { value: "read", label: "Leído" },
  { value: "recent", label: "Actividad reciente" },
] as const;
type StateFilter = (typeof STATES)[number]["value"];

const STATE_STYLE: Record<CollaborativeWorkItemState, { label: string; cls: string }> = {
  new: { label: "Nuevo", cls: "bg-primary text-primary-foreground" },
  pending: { label: "Pendiente", cls: "bg-secondary text-secondary-foreground" },
  read: { label: "Leído", cls: "bg-muted text-muted-foreground" },
  recent: { label: "Actividad reciente", cls: "border border-primary/40 text-primary" },
};

const MODULE_PAGE = 12;
const ACTIVITY_PAGE = 12;

function num(v: string | null): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

function fmt(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function MiTrabajoPage() {
  const { user } = useAuth();
  const [search, setSearch] = useSearchParams();
  const q = search.get("q") ?? "";
  const rawState = search.get("state");
  const state: StateFilter = STATES.some((s) => s.value === rawState) ? (rawState as StateFilter) : "all";
  const offset = num(search.get("offset"));
  const activityOffset = num(search.get("activityOffset"));
  const [draft, setDraft] = useState(q);
  useEffect(() => setDraft(q), [q]);

  useEffect(() => {
    const prev = document.title;
    document.title = "Mi trabajo colaborativo · Coordina ADG";
    return () => { document.title = prev; };
  }, []);

  const params: GetMyCollaborativeWorkParams = {
    offset,
    activityOffset,
    state,
    ...(q ? { q } : {}),
  } as GetMyCollaborativeWorkParams;

  const query = useGetMyCollaborativeWork(params, {
    query: {
      queryKey: [...getGetMyCollaborativeWorkQueryKey(params), { userId: user?.id ?? null }],
      enabled: !!user,
      refetchInterval: 30_000,
      refetchIntervalInBackground: false,
      refetchOnWindowFocus: "always",
      refetchOnReconnect: "always",
      refetchOnMount: "always",
      gcTime: 0,
    },
  });

  const update = (patch: Record<string, string | number | null>) => {
    setSearch((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === "" || v === 0 || v === "all") next.delete(k);
        else next.set(k, String(v));
      }
      return next;
    });
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    update({ q: draft.trim(), offset: 0, activityOffset: 0 });
  };

  const showData = !query.isFetching && !query.isError && query.data;
  const data = showData ? query.data : undefined;
  const filtered = !!q || state !== "all";

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">Red y docencia</p>
          <h1 className="text-2xl font-bold">Mi trabajo colaborativo</h1>
          <p className="text-sm text-muted-foreground" data-testid="text-scope">
            {data
              ? `${data.scopeLabel}${data.academicYear ? ` · Curso ${data.academicYear}` : " · Sin curso activo"}`
              : "Actividad de tus módulos en el curso activo"}
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
          data-testid="button-refresh"
          aria-label="Actualizar actividad"
        >
          <RefreshCw className={`mr-2 h-4 w-4 ${query.isFetching ? "animate-spin" : ""}`} />
          {query.isFetching ? "Actualizando" : "Actualizar"}
        </Button>
      </header>

      <div className="space-y-3 rounded-xl border bg-card p-3">
        <form onSubmit={submit} role="search" className="flex gap-2">
          <label htmlFor="mt-search" className="sr-only">Buscar en módulos y actividad</label>
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="mt-search"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Buscar módulo, código o actividad"
              className="pl-9"
              data-testid="input-search"
            />
          </div>
          <Button type="submit" data-testid="button-search">Buscar</Button>
          {filtered && (
            <Button type="button" variant="ghost" onClick={() => { setDraft(""); update({ q: null, state: null, offset: 0, activityOffset: 0 }); }} data-testid="button-clear">
              Limpiar
            </Button>
          )}
        </form>
        <div role="radiogroup" aria-label="Filtrar por estado" className="flex flex-wrap gap-1.5">
          {STATES.map((s) => (
            <button
              key={s.value}
              type="button"
              role="radio"
              aria-checked={state === s.value}
              onClick={() => update({ state: s.value, activityOffset: 0 })}
              data-testid={`filter-state-${s.value}`}
              className={`rounded-full px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                state === s.value ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:bg-accent"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {query.isError ? (
        <div role="alert" className="flex flex-col items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5" data-testid="status-error">
          <div className="flex items-center gap-2 font-semibold text-destructive"><AlertTriangle className="h-4 w-4" /> No se pudo cargar tu trabajo colaborativo</div>
          <p className="text-sm text-muted-foreground">{query.error?.message ?? "Inténtalo de nuevo en unos segundos."} No se muestran datos anteriores por seguridad.</p>
          <Button size="sm" onClick={() => void query.refetch()} data-testid="button-retry">Reintentar</Button>
        </div>
      ) : !data ? (
        <LoadingSkeleton />
      ) : (
        <>
          <section aria-labelledby="mt-modules" className="space-y-3">
            <div className="flex items-baseline justify-between">
              <h2 id="mt-modules" className="text-lg font-semibold">Mis módulos</h2>
              <span className="text-xs text-muted-foreground" data-testid="text-module-total">
                {data.moduleTotal} {data.moduleTotal === 1 ? "módulo" : "módulos"}
              </span>
            </div>
            {data.modules.length === 0 ? (
              <Empty
                title={filtered ? "Sin resultados" : "Sin módulos asignados"}
                text={filtered ? "Ningún módulo coincide con la búsqueda." : "No participas en ningún módulo del curso activo."}
              />
            ) : (
              <ul className="grid gap-3 md:grid-cols-2">
                {data.modules.map((m) => <ModuleCard key={m.id} m={m} />)}
              </ul>
            )}
            <Pager
              label="módulos"
              offset={offset}
              size={MODULE_PAGE}
              hasMore={data.hasMoreModules}
              onChange={(o) => update({ offset: o })}
              testid="modules"
            />
          </section>

          <section aria-labelledby="mt-activity" className="space-y-3">
            <h2 id="mt-activity" className="text-lg font-semibold">Actividad</h2>
            {data.sources.length === 0 ? (
              <Empty title="Sin fuentes de actividad" text="No hay fuentes disponibles para tu perfil." />
            ) : (
              <div className="grid gap-3 lg:grid-cols-2">
                {data.sources.map((s) => (
                  <SourceCard key={s.key} s={s} modules={data.modules} filtered={filtered} />
                ))}
              </div>
            )}
            {data.sources.length > 0 && (
              <Pager
                label="actividad"
                offset={activityOffset}
                size={ACTIVITY_PAGE}
                hasMore={data.sources.some((s) => s.hasMore)}
                onChange={(o) => update({ activityOffset: o })}
                testid="activity"
              />
            )}
          </section>

          {data.unavailableCapabilities.length > 0 && (
            <section aria-labelledby="mt-unavailable" className="rounded-xl border border-dashed p-4">
              <h2 id="mt-unavailable" className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                <Ban className="h-4 w-4" /> Todavía no disponible
              </h2>
              <ul className="flex flex-wrap gap-2">
                {data.unavailableCapabilities.map((c) => (
                  <li key={c} className="rounded-md bg-muted px-2 py-1 text-xs text-muted-foreground" data-testid="text-unavailable">{c}</li>
                ))}
              </ul>
            </section>
          )}
          <p className="text-right text-xs text-muted-foreground">Actualizado {fmt(data.generatedAt)}</p>
        </>
      )}
    </div>
  );
}

function ModuleCard({ m }: { m: CollaborativeWorkModule }) {
  return (
    <li className="rounded-xl border bg-card p-4" data-testid={`card-module-${m.id}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {m.code && <span className="font-mono text-xs text-primary">{m.code}</span>}
          <h3 className="font-semibold leading-tight">{m.name}</h3>
          {m.cycleName && <p className="text-xs text-muted-foreground">{m.cycleName}</p>}
        </div>
      </div>
      <dl className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <div className="flex items-center gap-1"><Users className="h-3.5 w-3.5" /><dt className="sr-only">Personas</dt><dd>{m.people} {m.people === 1 ? "persona" : "personas"}</dd></div>
        <div className="flex items-center gap-1"><Building2 className="h-3.5 w-3.5" /><dt className="sr-only">Centros</dt><dd>{m.centers} {m.centers === 1 ? "centro" : "centros"}</dd></div>
        <div><dt className="inline">Coordinación: </dt><dd className="inline">{m.coordinators.length ? m.coordinators.join(", ") : m.links.length ? "Sin asignar" : "Acceso personal requerido"}</dd></div>
      </dl>
      {m.links.length === 0 ? (
        <p className="mt-3 text-xs text-muted-foreground" data-testid={`text-module-scope-${m.id}`}>
          Los recuentos reflejan las asignaciones de tu ámbito. Las conversaciones del módulo requieren acceso personal al módulo.
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          {m.links.map((l) => (
            <Link key={l.href + l.label} href={l.href} className="rounded-md border px-2 py-1 text-xs font-medium hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {l.label}
            </Link>
          ))}
        </div>
      )}
    </li>
  );
}

function SourceCard({ s, modules, filtered }: { s: CollaborativeWorkSource; modules: CollaborativeWorkModule[]; filtered: boolean }) {
  const moduleName = (id: number | null) => (id == null ? null : modules.find((m) => m.id === id)?.name ?? null);
  return (
    <article className="rounded-xl border bg-card" data-testid={`card-source-${s.key}`}>
      <header className="flex items-center justify-between border-b px-4 py-2.5">
        <h3 className="text-sm font-semibold">{s.label}</h3>
        <Link href={s.href} className="text-xs font-medium text-primary hover:underline" data-testid={`link-source-${s.key}`}>Ver todo</Link>
      </header>
      {s.status === "error" ? (
        <p role="alert" className="flex items-center gap-2 px-4 py-4 text-sm text-destructive" data-testid={`status-source-error-${s.key}`}>
          <AlertTriangle className="h-4 w-4" /> No se pudo consultar esta fuente. Su actividad no aparece aquí.
        </p>
      ) : s.items.length === 0 ? (
        <p className="px-4 py-4 text-sm text-muted-foreground">{filtered ? "Sin resultados con estos filtros." : "Sin actividad en este curso."}</p>
      ) : (
        <ul className="divide-y">
          {s.items.map((it) => <ItemRow key={it.id} it={it} moduleName={moduleName(it.moduleId)} />)}
        </ul>
      )}
    </article>
  );
}

function ItemRow({ it, moduleName }: { it: CollaborativeWorkItem; moduleName: string | null }) {
  const st = STATE_STYLE[it.state];
  return (
    <li>
      <Link href={it.href} className="flex items-start gap-3 px-4 py-2.5 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring" data-testid={`link-item-${it.id}`}>
        <span className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${st.cls}`}>{st.label}</span>
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-sm ${it.state === "read" ? "text-muted-foreground" : "font-medium"}`}>{it.title}</span>
          <span className="block text-xs text-muted-foreground">
            {fmt(it.occurredAt)}{moduleName ? ` · ${moduleName}` : ""}
            {it.workStatus ? ` · ${it.workStatus}` : ""}
            {it.planPhase ? ` · ${it.planPhase}` : ""}
            {it.dueDate ? ` · Vence: ${it.dueDate}` : ""}
          </span>
        </span>
      </Link>
    </li>
  );
}

function Pager({ label, offset, size, hasMore, onChange, testid }: { label: string; offset: number; size: number; hasMore: boolean; onChange: (o: number) => void; testid: string }) {
  if (offset === 0 && !hasMore) return null;
  return (
    <nav aria-label={`Paginación de ${label}`} className="flex items-center justify-end gap-2">
      <Button variant="outline" size="sm" disabled={offset === 0} onClick={() => onChange(Math.max(0, offset - size))} data-testid={`button-prev-${testid}`} aria-label={`Página anterior de ${label}`}>
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <span className="text-xs text-muted-foreground">Página {Math.floor(offset / size) + 1}</span>
      <Button variant="outline" size="sm" disabled={!hasMore} onClick={() => onChange(offset + size)} data-testid={`button-next-${testid}`} aria-label={`Página siguiente de ${label}`}>
        <ChevronRight className="h-4 w-4" />
      </Button>
    </nav>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="rounded-xl border border-dashed px-4 py-6 text-center">
      <p className="text-sm font-semibold">{title}</p>
      <p className="text-sm text-muted-foreground">{text}</p>
    </div>
  );
}

function LoadingSkeleton() {
  return (
    <div role="status" aria-live="polite" className="space-y-3" data-testid="status-loading">
      <span className="sr-only">Cargando tu trabajo colaborativo</span>
      <div className="grid gap-3 md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />)}
      </div>
      <div className="h-40 animate-pulse rounded-xl bg-muted" />
    </div>
  );
}
