import { useNoticeItems } from "@/lib/notification-selection";
import { useEffect, useState, type FormEvent } from "react";
import { AutoLinkText } from "@/components/auto-link-text";
import { useSearch } from "wouter";
import { matchesDashboardPeriod } from "@/lib/dashboard-record-filters";
import { invalidateResourceDashboardQueries } from "@/lib/resource-dashboard-cache";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListResources,
  useListCenters,
  useListModules,
  useCreateResource,
  useDeleteResource,
  getListResourcesQueryKey,
  type ListResourcesParams,
  type CreateResourceInput,
} from "@workspace/api-client-react";
import { useAuth } from "@/lib/auth";
import { useModuleParam } from "@/lib/use-module-param";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import {
  FolderOpen,
  Plus,
  Search,
  Download,
  Trash2,
  FileText,
  User as UserIcon,
  BookText,
  ChevronRight,
} from "lucide-react";
import { Link } from "wouter";
import {
  CurriculumMeta,
  CurriculumResourceDialog,
  canPublishCurriculum,
  useModuleOutcomes,
} from "@/components/curriculum-resources";
import { useForumCollaboration } from "@/components/forum-collaboration";
import { Link2 } from "lucide-react";
import { openResourceUrl } from "@/lib/protected-resource-link";
import type { Resource } from "@workspace/api-client-react";

function positiveParam(v: string | null): number | null {
  const n = Number(v);
  return v && Number.isInteger(n) && n > 0 ? n : null;
}

const ALL = "all";
const NONE = "none";

const RESOURCE_TYPES = [
  "Programación didáctica",
  "Material de aula",
  "Examen / prueba",
  "Documento",
  "Enlace",
];

function CreateResourceDialog() {
  const qc = useQueryClient();
  const { data: modules = [] } = useListModules({});
  const createMut = useCreateResource();

  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [type, setType] = useState(RESOURCE_TYPES[0]);
  const [description, setDescription] = useState("");
  const [fileUrl, setFileUrl] = useState("");
  const [moduleId, setModuleId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setTitle("");
      setType(RESOURCE_TYPES[0]);
      setDescription("");
      setFileUrl("");
      setModuleId(null);
      setError(null);
    }
  }, [open]);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError("El título es obligatorio.");
      return;
    }
    const payload: CreateResourceInput = {
      title: title.trim(),
      type,
      description: description.trim() || null,
      fileUrl: fileUrl.trim() || null,
      moduleId,
    };
    try {
      await createMut.mutateAsync({ data: payload });
      await Promise.all([
        qc.invalidateQueries({ queryKey: getListResourcesQueryKey() }),
        invalidateResourceDashboardQueries(qc),
      ]);
      toast({ title: "Recurso publicado", description: title.trim() });
      setOpen(false);
    } catch {
      setError("No se pudo publicar el recurso. Inténtalo de nuevo.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Plus className="w-4 h-4" /> Subir recurso
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Subir recurso</DialogTitle>
          <DialogDescription>
            Comparte programaciones y material con el profesorado.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="r-title">Título *</Label>
            <Input
              id="r-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Tipo *</Label>
            <Select value={type} onValueChange={setType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {RESOURCE_TYPES.map((t) => (
                  <SelectItem key={t} value={t}>
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="r-desc">Descripción</Label>
            <Textarea
              id="r-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="r-url">Enlace al archivo</Label>
            <Input
              id="r-url"
              value={fileUrl}
              onChange={(e) => setFileUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
          <div className="space-y-2">
            <Label>Módulo</Label>
            <Select
              value={moduleId != null ? String(moduleId) : NONE}
              onValueChange={(v) => setModuleId(v === NONE ? null : Number(v))}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sin módulo</SelectItem>
                {modules.map((m) => (
                  <SelectItem key={m.id} value={String(m.id)}>
                    {m.code ? `${m.code} · ` : ""}
                    {m.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {error && (
            <p className="text-sm font-medium text-destructive">{error}</p>
          )}
          <DialogFooter>
            <Button type="submit" disabled={createMut.isPending}>
              {createMut.isPending ? "Publicando..." : "Publicar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function RecursosPage() {
  const searchParams = new URLSearchParams(useSearch());
  const { user } = useAuth();
  const qc = useQueryClient();
  const deleteMut = useDeleteResource();

  const moduleParam = useModuleParam();
  const [search, setSearch] = useState("");
  const [moduleId, setModuleIdState] = useState<number | null>(moduleParam);
  const [outcomeId, setOutcomeId] = useState<number | null>(positiveParam(searchParams.get("outcomeId")));
  const [criterionId, setCriterionId] = useState<number | null>(positiveParam(searchParams.get("criterionId")));
  const setModuleId = (v: number | null) => {
    setModuleIdState(v);
    setOutcomeId(null);
    setCriterionId(null);
  };
  const { data: outcomes = [] } = useModuleOutcomes(moduleId);
  const { data: collab } = useForumCollaboration(moduleId);
  const [associating, setAssociating] = useState<Resource | null>(null);
  const [creatingCurricular, setCreatingCurricular] = useState(false);
  const curricularValue = criterionId != null ? `ce-${criterionId}` : outcomeId != null ? `ra-${outcomeId}` : ALL;
  const onCurricular = (v: string) => {
    setOutcomeId(v.startsWith("ra-") ? Number(v.slice(3)) : null);
    setCriterionId(v.startsWith("ce-") ? Number(v.slice(3)) : null);
  };
  const isManagerRole = user?.role === "superadmin" || user?.role === "coordinator" || user?.role === "department_head";
  const legacyDashboardFilter = searchParams.get("dashboard") === "resources";
  const requestedProvinceId = Number(searchParams.get("provinceId"));
  const provinceId =
    user?.role === "superadmin" &&
    Number.isInteger(requestedProvinceId) &&
    requestedProvinceId > 0
      ? requestedProvinceId
      : undefined;
  const month = searchParams.get("month")?.match(/^\d{4}-\d{2}$/)
    ? searchParams.get("month")!
    : null;
  const dashboardDrilldown =
    legacyDashboardFilter ||
    month != null ||
    searchParams.has("startDate") ||
    searchParams.has("endDate") ||
    provinceId != null;

  const { data: modules = [] } = useListModules({});
  const centersQuery = useListCenters(
    provinceId != null
      ? { provinceId, dashboardOnly: true }
      : { dashboardOnly: true },
    { query: { enabled: dashboardDrilldown } },
  );

  const params: ListResourcesParams = {};
  if (search.trim()) params.search = search.trim();
  if (moduleId != null) params.moduleId = moduleId;
  if (moduleId != null && criterionId != null) params.criterionId = criterionId;
  else if (moduleId != null && outcomeId != null) params.outcomeId = outcomeId;

  const { data: allResources = [], isLoading: resourcesLoading, isError: resourcesError, refetch: refetchResources } =
    useListResources(params, {
      query: { queryKey: getListResourcesQueryKey(params), refetchOnMount: "always", refetchOnWindowFocus: true },
    });
  const centerIds = new Set((centersQuery.data ?? []).map((center) => center.id));
  const datedResources = allResources.filter((resource) => {
    if (!matchesDashboardPeriod(resource.createdAt, searchParams)) return false;
    if (!month) return true;
    const date = resource.createdAt ? new Date(resource.createdAt) : null;
    return (
      date != null &&
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 7) === month
    );
  });
  const periodResources = useNoticeItems(datedResources);
  const resources = periodResources.filter((resource) =>
    !dashboardDrilldown ||
    (resource.centerId != null && centerIds.has(resource.centerId)),
  );
  const isLoading = resourcesLoading || (dashboardDrilldown && centersQuery.isLoading);

  const canDelete = (authorId: number | null | undefined) =>
    authorId === user?.id ||
    user?.role === "superadmin" ||
    user?.role === "coordinator" ||
    user?.role === "department_head";

  const onDelete = async (id: number) => {
    try {
      await deleteMut.mutateAsync({ id });
      await Promise.all([
        qc.invalidateQueries({ queryKey: getListResourcesQueryKey() }),
        invalidateResourceDashboardQueries(qc),
      ]);
      toast({ title: "Recurso eliminado" });
    } catch {
      toast({
        title: "No se pudo eliminar",
        description: "Comprueba tus permisos.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
          <FolderOpen className="w-5 h-5" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold tracking-tight">
            Repositorio de recursos
          </h1>
          <p className="text-sm text-muted-foreground">
            Programaciones y material compartido por el profesorado.
          </p>
        </div>
        <CreateResourceDialog />
      </div>

      <Link href="/documentacion">
        <Card className="hover:bg-accent transition-colors cursor-pointer">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="w-10 h-10 rounded-lg bg-teal-500/10 flex items-center justify-center text-teal-600 dark:text-teal-400 shrink-0">
              <BookText className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="font-semibold leading-tight">Documentación</h2>
              <p className="text-sm text-muted-foreground">
                Wiki colaborativa por módulo. Todo el profesorado puede leerla;
                solo las personas autorizadas pueden editarla.
              </p>
            </div>
            <ChevronRight className="w-5 h-5 text-muted-foreground shrink-0" />
          </CardContent>
        </Card>
      </Link>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por título o descripción..."
            className="pl-9"
          />
        </div>
        <Select
          value={moduleId != null ? String(moduleId) : ALL}
          onValueChange={(v) => setModuleId(v === ALL ? null : Number(v))}
        >
          <SelectTrigger className="w-full sm:w-64">
            <SelectValue placeholder="Todos los módulos" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Todos los módulos</SelectItem>
            {modules.map((m) => (
              <SelectItem key={m.id} value={String(m.id)}>
                {m.code ? `${m.code} · ` : ""}
                {m.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {moduleId != null && outcomes.length > 0 && (
          <Select value={curricularValue} onValueChange={onCurricular}>
            <SelectTrigger className="w-full sm:w-64" data-testid="select-curricular-filter">
              <SelectValue placeholder="Todos los RA/CE" />
            </SelectTrigger>
            <SelectContent className="max-h-[60vh]">
              <SelectItem value={ALL}>Todos los RA/CE</SelectItem>
              {outcomes.flatMap((o) => [
                <SelectItem key={`ra-${o.id}`} value={`ra-${o.id}`}>{o.code} (con sus CE)</SelectItem>,
                ...o.criteria.map((c) => (
                  <SelectItem key={`ce-${c.id}`} value={`ce-${c.id}`}>&nbsp;&nbsp;{o.code} · {c.code}</SelectItem>
                )),
              ])}
            </SelectContent>
          </Select>
        )}
        {moduleId != null && canPublishCurriculum(collab) && (
          <Button variant="outline" className="gap-2" onClick={() => setCreatingCurricular(true)} data-testid="button-new-curricular">
            <Plus className="w-4 h-4" /> Recurso curricular
          </Button>
        )}
      </div>

      {moduleId != null && (
        <>
          <CurriculumResourceDialog
            moduleId={moduleId}
            open={creatingCurricular}
            onOpenChange={setCreatingCurricular}
            defaultTargets={
              criterionId != null
                ? outcomes.flatMap((o) => o.criteria.filter((c) => c.id === criterionId).map((c) => ({ outcomeId: o.id, criterionId: c.id })))
                : outcomeId != null ? [{ outcomeId, criterionId: null }] : []
            }
          />
        </>
      )}
      {associating?.moduleId != null && (
        <CurriculumResourceDialog
          moduleId={associating.moduleId}
          open
          onOpenChange={(v) => !v && setAssociating(null)}
          resource={associating}
        />
      )}

      {(dashboardDrilldown || month) && (
        <div className="rounded-md border px-3 py-2 text-sm text-muted-foreground flex flex-wrap items-center justify-between gap-2">
          <span>
            {dashboardDrilldown && "Desglose de recursos contabilizados por el panel"}
            {dashboardDrilldown && month && " · "}
            {month && `Periodo: ${month}`}
            {dashboardDrilldown && searchParams.get("startDate") && searchParams.get("endDate") && (
              <> · {searchParams.get("startDate")} – {searchParams.get("endDate")}</>
            )}
          </span>
          {dashboardDrilldown && (
            <Button asChild variant="link" size="sm" className="h-auto p-0">
              <Link href="/recursos">Ver todos los recursos</Link>
            </Button>
          )}
        </div>
      )}

      {isLoading ? (
        <p className="text-muted-foreground py-8 text-center">Cargando...</p>
      ) : resourcesError ? (
        <Card>
          <CardContent className="py-10 text-center space-y-3">
            <p className="text-destructive">No se pudieron cargar los recursos.</p>
            <Button variant="outline" onClick={() => void refetchResources()}>Reintentar</Button>
          </CardContent>
        </Card>
      ) : resources.length === 0 && (outcomeId != null || criterionId != null) ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Ningún recurso está asociado a este {criterionId != null ? "criterio" : "resultado de aprendizaje"}.
          </CardContent>
        </Card>
      ) : resources.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            {dashboardDrilldown && allResources.length > 0 ? (
              <div className="space-y-3">
                <p>
                  {periodResources.length > 0
                    ? "Hay recursos en el repositorio, pero ninguno coincide con el ámbito que contabiliza esta tarjeta."
                    : "Hay recursos, pero no dentro del periodo seleccionado en el panel."}
                </p>
                <Button asChild variant="outline">
                  <Link href="/recursos">Ver todos los recursos</Link>
                </Button>
              </div>
            ) : (
              "No hay recursos. Sé el primero en compartir material."
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {resources.map((r) => {
            const moduleName = modules.find((m) => m.id === r.moduleId)?.name;
            const author = r.authorName ?? r.originalAuthorName;
            return (
              <Card key={r.id} className="flex flex-col">
                <CardContent className="p-4 flex flex-col gap-3 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-9 h-9 rounded-md bg-muted flex items-center justify-center text-muted-foreground shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <Badge variant="secondary" className="shrink-0">
                      {r.type}
                    </Badge>
                  </div>
                  <div className="flex-1">
                    <h3 className="font-semibold leading-tight">{r.title}</h3>
                    {r.description && (
                      <p className="text-sm text-muted-foreground mt-1 line-clamp-3">
                        <AutoLinkText text={r.description} />
                      </p>
                    )}
                  </div>
                  {moduleName && (
                    <Badge variant="outline" className="w-fit">
                      {moduleName}
                    </Badge>
                  )}
                  {r.curriculum && (
                    <CurriculumMeta
                      resource={r}
                      outcomes={r.curriculum.moduleId === moduleId ? outcomes : []}
                      currentFingerprint={r.curriculum.moduleId === moduleId ? collab?.fingerprint : null}
                    />
                  )}
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <UserIcon className="w-3 h-3" />
                    {author ? (
                      <span>
                        {author}
                        {r.authorName == null &&
                          r.originalAuthorName != null && (
                            <span className="italic"> (autor original)</span>
                          )}
                      </span>
                    ) : (
                      <span>Autor desconocido</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    {r.fileUrl ? (
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="gap-2 flex-1"
                      >
                        <a
                          href={r.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => {
                            e.preventDefault();
                            void openResourceUrl(r.fileUrl!).catch((err: unknown) =>
                              toast({ title: "No se pudo abrir", description: err instanceof Error ? err.message : "Inténtalo de nuevo.", variant: "destructive" }),
                            );
                          }}
                        >
                          <Download className="w-4 h-4" /> Abrir
                        </a>
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground flex-1">
                        Sin archivo adjunto
                      </span>
                    )}
                    {r.moduleId != null &&
                      (r.curriculum ? r.curriculum.canEdit : r.authorId === user?.id || isManagerRole) && (
                        <Button
                          size="sm"
                          variant="ghost"
                          title={r.curriculum ? "Editar asociación RA/CE" : "Asociar a RA/CE"}
                          onClick={() => setAssociating(r)}
                          data-testid={`button-associate-${r.id}`}
                        >
                          <Link2 className="w-4 h-4" />
                        </Button>
                      )}
                    {canDelete(r.authorId) && !r.curriculum && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>
                              ¿Eliminar recurso?
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                              Se eliminará «{r.title}». Esta acción no se puede
                              deshacer.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Cancelar</AlertDialogCancel>
                            <AlertDialogAction onClick={() => onDelete(r.id)}>
                              Eliminar
                            </AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    )}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
