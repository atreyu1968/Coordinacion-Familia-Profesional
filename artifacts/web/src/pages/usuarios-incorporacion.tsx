import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetOnboarding,
  getGetOnboardingQueryKey,
  usePreviewOnboardingReminder,
  useConfirmOnboardingReminder,
  useGetOnboardingReminder,
  getGetOnboardingReminderQueryKey,
  useListAcademicYears,
  useListProvinces,
  useListIslands,
  useListMunicipalities,
  type GetOnboardingParams,
  type GetOnboardingState,
  type OnboardingCenter,
  type OnboardingPerson,
  type OnboardingOperation,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { getApiErrorMessage } from "@/lib/user-management";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { ArrowLeft, CalendarDays } from "lucide-react";
import {
  ErrorBox, MAX_CENTERS, OnboardingForbidden, OPERATION_DRAFT, formatCalendarDate, positiveInt, type Option,
} from "@/components/onboarding/shared";
import { OnboardingFilters } from "@/components/onboarding/filters";
import { MetricsGrid, DefinitionsPanel } from "@/components/onboarding/metrics";
import { CenterList } from "@/components/onboarding/center-list";
import { CenterDetail } from "@/components/onboarding/center-detail";
import { ReminderComposer } from "@/components/onboarding/reminder-composer";
import { OperationPanel } from "@/components/onboarding/operation-panel";
import { ContactDialog } from "@/components/onboarding/contact-dialog";
import { PersonDialog } from "@/components/onboarding/person-dialog";
import { ReferenceDialog } from "@/components/onboarding/reference-dialog";

const ALLOWED = ["superadmin", "coordinator", "department_head"];
const REFRESH_MS = 60_000;
export default function UsuariosIncorporacionPage() {
  const { user } = useAuth();
  const search = useSearch();
  const [location, navigate] = useLocation();
  const sp = useMemo(() => new URLSearchParams(search), [search]);
  const qc = useQueryClient();
  const allowed = ALLOWED.includes(user?.role ?? "");

  const setParams = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(search);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null || v === "" || v === "all") next.delete(k);
      else next.set(k, v);
    }
    const qs = next.toString();
    navigate(`${location}${qs ? `?${qs}` : ""}`, { replace: true });
  };

  const yearsQ = useListAcademicYears();
  const provincesQ = useListProvinces();
  const islandsQ = useListIslands(undefined);
  const municipalitiesQ = useListMunicipalities(undefined);

  const schoolYear = sp.get("curso") ?? yearsQ.data?.activeYear ?? yearsQ.data?.years.find((y) => y.active)?.name ?? "";
  const stateParam = sp.get("estado");
  const filters = {
    provinceId: positiveInt(sp.get("provincia")),
    islandId: positiveInt(sp.get("isla")),
    municipalityId: positiveInt(sp.get("municipio")),
    centerId: positiveInt(sp.get("centro")),
    cycleId: positiveInt(sp.get("ciclo")),
    moduleId: positiveInt(sp.get("modulo")),
    state: (stateParam === "none" || stateParam === "incomplete" || stateParam === "incorporated" ? stateParam : "all") as GetOnboardingState,
  };
  const detailCenterId = positiveInt(sp.get("detalle"));
  const opId = sp.get("op") ?? "";

  const params: GetOnboardingParams = { schoolYear };
  if (filters.provinceId) params.provinceId = filters.provinceId;
  if (filters.islandId) params.islandId = filters.islandId;
  if (filters.municipalityId) params.municipalityId = filters.municipalityId;
  if (filters.centerId) params.centerId = filters.centerId;
  if (filters.cycleId) params.cycleId = filters.cycleId;
  if (filters.moduleId) params.moduleId = filters.moduleId;
  if (filters.state !== "all") params.state = filters.state;

  const reportQ = useGetOnboarding(params, {
    query: {
      queryKey: getGetOnboardingQueryKey(params),
      enabled: allowed && !!schoolYear,
      refetchOnMount: "always",
      refetchInterval: REFRESH_MS,
    },
  });
  const report = reportQ.data;

  const opQ = useGetOnboardingReminder(opId, {
    query: {
      queryKey: getGetOnboardingReminderQueryKey(opId),
      enabled: allowed && !!opId,
      refetchOnMount: "always",
      refetchInterval: (q) => (q.state.data?.status === "sending" ? REFRESH_MS : false),
    },
  });
  const operation = opQ.data;
  const isDraftOp = operation?.status === OPERATION_DRAFT;

  const provinceName = useMemo(() => new Map((provincesQ.data ?? []).map((p) => [p.id, p.name])), [provincesQ.data]);
  const islandName = useMemo(() => new Map((islandsQ.data ?? []).map((p) => [p.id, p.name])), [islandsQ.data]);
  const muniName = useMemo(() => new Map((municipalitiesQ.data ?? []).map((p) => [p.id, p.name])), [municipalitiesQ.data]);
  const islandOptions = useMemo(
    () => (islandsQ.data ?? []).filter((i) => !filters.provinceId || i.provinceId === filters.provinceId),
    [islandsQ.data, filters.provinceId],
  );
  const muniOptions = useMemo(
    () => (municipalitiesQ.data ?? []).filter((m) => !filters.islandId || m.islandId === filters.islandId),
    [municipalitiesQ.data, filters.islandId],
  );

  // Stable center catalog: captured from reports not filtered by center, so selecting one keeps the others listed.
  const [centerCatalog, setCenterCatalog] = useState<Option[]>([]);
  const catalogSource = filters.centerId ? null : report?.centers;
  const catalogKey = catalogSource ? catalogSource.map((c) => c.id).join(",") : null;
  useEffect(() => {
    if (catalogSource && catalogKey !== null) {
      setCenterCatalog(catalogSource.map((c) => ({ id: c.id, name: c.name })));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogKey]);

  // Composer
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [refOpen, setRefOpen] = useState(false);
  const [contactTarget, setContactTarget] = useState<{ center: OnboardingCenter; person: OnboardingPerson } | null>(null);
  const [personDetail, setPersonDetail] = useState<OnboardingPerson | null>(null);

  const pendingCenters = useMemo(() => (report?.centers ?? []).filter((c) => c.state !== "incorporated"), [report]);
  const selectedIds = useMemo(
    () => [...selected].filter((id) => pendingCenters.some((c) => c.id === id)).sort((a, b) => a - b),
    [selected, pendingCenters],
  );
  const composerKey = JSON.stringify([schoolYear, selectedIds, subject.trim(), message.trim()]);
  // A draft is stale when it was prepared here and the inputs no longer match it.
  const stale = !!opId && isDraftOp && previewKey !== null && previewKey !== composerKey;

  /** Discards an unsent draft. Sent/sending operations stay visible. Returns the op param to keep. */
  const dropDraft = (): string | null => {
    setPreviewError(null);
    setConfirmError(null);
    setPreviewKey(null);
    const keep = opId && operation && !isDraftOp ? opId : null;
    return keep;
  };
  const resetPreview = () => {
    const keep = dropDraft();
    if (opId && keep !== opId) setParams({ op: null });
  };

  const changeFilter = (patch: Record<string, string | null>) => {
    setSelected(new Set());
    setParams({ ...patch, op: dropDraft() });
  };

  const toggle = (id: number, on: boolean) => {
    if (on && !selected.has(id) && selected.size >= MAX_CENTERS) {
      toast({ title: `Límite de ${MAX_CENTERS} centros por recordatorio` });
      return;
    }
    resetPreview();
    setSelected((prev) => {
      const next = new Set(prev);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const selectAllPending = () => {
    resetPreview();
    setSelected(new Set(pendingCenters.slice(0, MAX_CENTERS).map((c) => c.id)));
    if (pendingCenters.length > MAX_CENTERS) toast({ title: `Solo se han seleccionado los ${MAX_CENTERS} primeros centros pendientes` });
  };

  const previewMut = usePreviewOnboardingReminder();
  const confirmMut = useConfirmOnboardingReminder();

  const runPreview = () => {
    setPreviewError(null);
    setConfirmError(null);
    const keyAtRequest = composerKey;
    previewMut.mutate(
      { data: { schoolYear, centerIds: selectedIds, subject: subject.trim(), message: message.trim() } },
      {
        onSuccess: (op) => {
          qc.setQueryData(getGetOnboardingReminderQueryKey(op.id), op);
          setPreviewKey(keyAtRequest);
          setParams({ op: op.id });
        },
        onError: (e) => setPreviewError(getApiErrorMessage(e) ?? "No se pudo preparar la vista previa."),
      },
    );
  };

  const runConfirm = () => {
    if (!operation || operation.status !== OPERATION_DRAFT || stale) {
      setConfirmOpen(false);
      setConfirmError("Este borrador ya no se puede enviar. Prepara una nueva vista previa.");
      return;
    }
    const id = operation.id;
    setConfirmError(null);
    confirmMut.mutate(
      { id, data: { confirmed: true } },
      {
        onSuccess: (op) => {
          setConfirmOpen(false);
          if (op && typeof op === "object" && "deliveries" in op) {
            qc.setQueryData(getGetOnboardingReminderQueryKey(id), op as OnboardingOperation);
          }
          void qc.invalidateQueries({ queryKey: getGetOnboardingReminderQueryKey(id) });
          setPreviewKey(null);
          setSelected(new Set());
          toast({ title: "Envío procesado", description: "Revisa el resultado de cada destinatario." });
        },
        onError: (e) => {
          setConfirmOpen(false);
          setConfirmError(`${getApiErrorMessage(e) ?? "No se pudo confirmar el envío."} Recarga el resultado antes de repetir para evitar duplicados.`);
          void opQ.refetch();
        },
      },
    );
  };

  if (!user) return null;
  if (!allowed) return <OnboardingForbidden />;

  const detailCenter = report?.centers.find((c) => c.id === detailCenterId) ?? null;
  const geo = (c: OnboardingCenter) =>
    [c.municipalityId ? muniName.get(c.municipalityId) : null, c.islandId ? islandName.get(c.islandId) : null, c.provinceId ? provinceName.get(c.provinceId) : null]
      .filter(Boolean).join(" · ") || "Ubicación sin asignar";
  const canPreview = selectedIds.length > 0 && !!subject.trim() && !!message.trim() && !previewMut.isPending && !!schoolYear;
  const draftRecipients = operation?.deliveries.filter((d) => d.status === "preview").length ?? 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href="/usuarios" className="mb-1 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground" data-testid="link-back-usuarios">
            <ArrowLeft className="h-3 w-3" /> Usuarios
          </Link>
          <h1 className="text-2xl font-bold tracking-tight">Incorporación del profesorado</h1>
          <p className="text-sm text-muted-foreground">Qué centros ya participan, cuáles están a medias y a quién se puede escribir en cada uno, haya o no jefatura de departamento.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label className="text-xs text-muted-foreground">Curso</Label>
            {yearsQ.isLoading ? <Skeleton className="h-9 w-36" /> : (
              <Select value={schoolYear || undefined} onValueChange={(v) => changeFilter({ curso: v, detalle: null })}>
                <SelectTrigger className="w-40" aria-label="Curso académico" data-testid="select-year"><SelectValue placeholder="Curso" /></SelectTrigger>
                <SelectContent>
                  {(yearsQ.data?.years ?? []).map((y) => (
                    <SelectItem key={y.id} value={y.name}>{y.name}{y.active ? " (activo)" : ""}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <Button variant="outline" asChild><Link href="/invitaciones" data-testid="link-invitaciones">Invitaciones</Link></Button>
        </div>
      </div>

      {yearsQ.isError && <ErrorBox testId="error-years" message="No se pudieron cargar los cursos académicos." onRetry={() => void yearsQ.refetch()} />}
      {(provincesQ.isError || islandsQ.isError || municipalitiesQ.isError) && (
        <ErrorBox testId="error-geo" message="No se pudieron cargar provincias, islas o municipios; los nombres de ubicación pueden faltar."
          onRetry={() => { void provincesQ.refetch(); void islandsQ.refetch(); void municipalitiesQ.refetch(); }} />
      )}
      {!yearsQ.isLoading && !schoolYear && !yearsQ.isError && (
        <div className="rounded-lg border bg-card p-4 text-sm" data-testid="status-no-year">No hay curso activo configurado. Elige un curso para ver el informe.</div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-card px-4 py-2.5 text-sm" data-testid="panel-reference">
        <CalendarDays className="h-4 w-4 text-primary" />
        <span className="text-muted-foreground">Fecha de referencia:</span>
        <span className="font-medium" data-testid="text-reference-date">{reportQ.isLoading ? "…" : formatCalendarDate(report?.referenceDate)}</span>
        <span className="text-xs text-muted-foreground">Orientativa: sirve para leer el avance, no bloquea registros ni envíos.</span>
        {user.role === "superadmin" && report && (
          <Button size="sm" variant="ghost" className="ml-auto h-7" data-testid="button-edit-reference" onClick={() => setRefOpen(true)}>Editar</Button>
        )}
      </div>

      <OnboardingFilters
        values={filters}
        provinces={provincesQ.data ?? []} islands={islandOptions} municipalities={muniOptions}
        centers={centerCatalog} cycles={report?.cycles ?? []} modules={report?.modules ?? []}
        onChange={changeFilter}
      />

      {reportQ.isError ? (
        <ErrorBox testId="error-report" message={getApiErrorMessage(reportQ.error) ?? "No se pudo cargar el informe de incorporación."} onRetry={() => void reportQ.refetch()} />
      ) : reportQ.isLoading && schoolYear ? (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : report ? (
        <>
          <MetricsGrid metrics={report.metrics} />
          <DefinitionsPanel metrics={report.metrics} />
        </>
      ) : null}

      {report && (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <CenterList
            centers={report.centers}
            pendingCount={pendingCenters.length}
            selected={selected}
            selectedCount={selectedIds.length}
            detailId={detailCenterId}
            geo={geo}
            onToggle={toggle}
            onSelectPending={selectAllPending}
            onClearSelection={() => { resetPreview(); setSelected(new Set()); }}
            onOpen={(id) => setParams({ detalle: id ? String(id) : null })}
          />
          <div className="space-y-4">
            {detailCenter && (
              <CenterDetail
                center={detailCenter}
                geo={geo(detailCenter)}
                onClose={() => setParams({ detalle: null })}
                onPerson={setPersonDetail}
                onContact={(p) => setContactTarget({ center: detailCenter, person: p })}
              />
            )}
            <ReminderComposer
              subject={subject} message={message} centerCount={selectedIds.length}
              pending={previewMut.isPending} canPreview={canPreview} error={previewError}
              onSubject={(v) => { setSubject(v); resetPreview(); }}
              onMessage={(v) => { setMessage(v); resetPreview(); }}
              onPreview={runPreview}
            />
            {opId && (
              <OperationPanel
                loading={opQ.isLoading}
                error={opQ.isError ? getApiErrorMessage(opQ.error) ?? "No se pudo recuperar la operación." : null}
                onRetry={() => void opQ.refetch()}
                operation={operation}
                centerName={(id) => report.centers.find((c) => c.id === id)?.name ?? centerCatalog.find((c) => c.id === id)?.name ?? `Centro ${id}`}
                confirmError={confirmError}
                confirming={confirmMut.isPending}
                stale={stale}
                onConfirm={() => setConfirmOpen(true)}
                onDismiss={() => { setPreviewKey(null); setConfirmError(null); setParams({ op: null }); }}
              />
            )}
          </div>
        </div>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={(o) => { if (!confirmMut.isPending) setConfirmOpen(o); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Enviar el recordatorio?</AlertDialogTitle>
            <AlertDialogDescription>Se enviará a {draftRecipients} destinatarios. Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={confirmMut.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction disabled={confirmMut.isPending || stale || !isDraftOp} onClick={(e) => { e.preventDefault(); runConfirm(); }} data-testid="button-confirm-send">
              {confirmMut.isPending ? "Enviando…" : "Confirmar envío"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {refOpen && <ReferenceDialog schoolYear={schoolYear} initial={report?.referenceDate ?? null} onClose={() => setRefOpen(false)} />}
      <PersonDialog person={personDetail} onClose={() => setPersonDetail(null)} />
      {contactTarget && (
        <ContactDialog
          key={`${contactTarget.center.id}-${contactTarget.person.id}`}
          schoolYear={schoolYear}
          center={contactTarget.center}
          person={contactTarget.person}
          onClose={() => setContactTarget(null)}
          onSaved={() => { setContactTarget(null); resetPreview(); void qc.invalidateQueries({ queryKey: getGetOnboardingQueryKey() }); }}
        />
      )}
    </div>
  );
}
