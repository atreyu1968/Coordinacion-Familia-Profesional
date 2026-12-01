import { Router } from "express";
import { GetModuleWorkPlanParams, GetModuleWorkPlanResponse, OperateModuleWorkPlanBody } from "@workspace/api-zod";
import { requireAuth } from "../middlewares/auth";
import { WorkError } from "../lib/moduleWorkAccess";
import { operateWorkPlan, workPlanWorkspace } from "../lib/moduleWorkPlans";
const router = Router();
router.get("/modules/:moduleId/work-plan", requireAuth, async (req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  const params = GetModuleWorkPlanParams.safeParse(req.params);
  if (!params.success) { res.status(400).json({ message: "Módulo no válido." }); return; }
  try { res.json(GetModuleWorkPlanResponse.parse(await workPlanWorkspace(req.user!.id, params.data.moduleId))); }
  catch (e) { if (!(e instanceof WorkError)) throw e; res.status(e.status).json({ message: e.message }); }
});
router.post("/modules/:moduleId/work-plan", requireAuth, async (req, res): Promise<void> => {
  res.set("Cache-Control", "no-store");
  const params = GetModuleWorkPlanParams.safeParse(req.params), input = OperateModuleWorkPlanBody.safeParse(req.body);
  if (!params.success || !input.success) { res.status(400).json({ message: "Revisa los campos de la operación." }); return; }
  try { res.json(GetModuleWorkPlanResponse.parse(await operateWorkPlan(req.user!.id, params.data.moduleId, input.data))); }
  catch (e) { if (!(e instanceof WorkError)) throw e; res.status(e.status).json({ message: e.message }); }
});
export default router;
