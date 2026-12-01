import { Router } from "express";
import {
  GetMyCollaborativeWorkQueryParams, GetMyCollaborativeWorkResponse,
  type CollaborativeWorkItem, type CollaborativeWorkSource,
} from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { getActiveAcademicYear, getActiveFamily } from "../lib/settings";
import { workModules, workScopeLabel, WORK_FAMILY, WORK_PAGE_SIZE } from "../lib/collaborativeWork";
import { workSourceReaders } from "../lib/collaborativeWorkSources";

const router = Router();
router.get("/my-collaborative-work", requireAuth, async (req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  const parsed = GetMyCollaborativeWorkQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ message: "Filtros no válidos" }); return; }
  if (await getActiveFamily() !== WORK_FAMILY) {
    res.status(403).json({ message: "Mi trabajo colaborativo se limita a Administración y Gestión." }); return;
  }
  const user = req.user!, query = parsed.data;
  const academicYear = await getActiveAcademicYear();
  const { cards, forumIds } = await workModules(user, academicYear);
  const term = (query.q ?? "").trim().toLocaleLowerCase("es");
  const matches = (text: string) => !term || text.toLocaleLowerCase("es").includes(term);
  const modules = cards.filter(m => matches(`${m.code ?? ""} ${m.name} ${m.cycleName ?? ""}`));
  const sources: CollaborativeWorkSource[] = [];
  // An origin failure is not zero activity. Never retain its last cached data.
  for (const source of workSourceReaders) {
    try {
      const items: CollaborativeWorkItem[] = (await source.read(user, forumIds, academicYear))
        .filter(i => matches(i.title) && (query.state === "all" || i.state === query.state))
        .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime() || a.id.localeCompare(b.id));
      const offset = query.activityOffset ?? 0;
      sources.push({ key: source.key, label: source.label, href: source.href, status: "ok",
        hasMore: items.length > offset + WORK_PAGE_SIZE, items: items.slice(offset, offset + WORK_PAGE_SIZE) });
    } catch (error) {
      req.log.warn({ err: error, source: source.key }, "Collaborative work source unavailable");
      sources.push({ key: source.key, label: source.label, href: source.href, status: "error", hasMore: false, items: [] });
    }
  }
  const offset = query.offset ?? 0;
  res.json(GetMyCollaborativeWorkResponse.parse({
    generatedAt: new Date(), academicYear, scopeLabel: workScopeLabel(user),
    modules: modules.slice(offset, offset + WORK_PAGE_SIZE), moduleTotal: modules.length,
    hasMoreModules: modules.length > offset + WORK_PAGE_SIZE, sources,
    unavailableCapabilities: ["Planes de trabajo y documentos colaborativos: se incorporarán cuando estén disponibles, sin pendientes ni métricas provisionales."],
  }));
});
export default router;
