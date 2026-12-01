import { and, asc, eq, isNull, sql } from "drizzle-orm";
import {
  db, withTransactionConnection, moduleWorkPlansTable as plans, moduleWorkTasksTable as tasks,
  moduleWorkParticipantsTable as participants, moduleWorkDelegationsTable as delegations,
  moduleWorkHistoryTable as history, usersTable, type ModuleWorkPlan,
} from "@workspace/db";
import type { ModuleWorkOperation, ModuleWorkWorkspace, ModuleWorkTaskFields } from "@workspace/api-zod";
import { currentWorkUser, requireWorkAccess, workVisible, workCanConfirm, workCanOrganize, WorkError } from "./moduleWorkAccess";
import { workCurriculum, proposeWorkTasks, type WorkStore } from "./moduleWorkProposal";
import { workSources } from "./moduleWorkSources";

export async function workPlanWorkspace(userId: number, moduleId: number): Promise<ModuleWorkWorkspace> {
  const { user, year } = await requireWorkAccess(userId, moduleId);
  const curriculum = await workCurriculum(db, moduleId);
  const sources = await workSources(user, moduleId);
  const [plan] = await db.select().from(plans).where(and(eq(plans.moduleId, moduleId), eq(plans.schoolYear, year)));
  const taskRows = plan ? await db.select().from(tasks).where(eq(tasks.planId, plan.id)).orderBy(asc(tasks.id)) : [];
  const people = plan ? await db.select({ person: participants, name: usersTable.name }).from(participants)
    .innerJoin(tasks, eq(tasks.id, participants.taskId))
    .innerJoin(usersTable, eq(usersTable.id, participants.userId))
    .where(and(eq(tasks.planId, plan.id), isNull(participants.leftAt))) : [];
  const validUsers = new Set<number>();
  for (const row of people) {
    if (validUsers.has(row.person.userId)) continue;
    const candidate = await currentWorkUser(row.person.userId);
    if (candidate && await workVisible(candidate, moduleId)) validUsers.add(candidate.id);
  }
  const delegationRows = plan ? await db.select({ entry: delegations, name: usersTable.name })
    .from(delegations).innerJoin(usersTable, eq(usersTable.id, delegations.userId))
    .where(eq(delegations.planId, plan.id)).orderBy(asc(delegations.id)) : [];
  const historyRows = plan ? await db.select({ entry: history, name: usersTable.name })
    .from(history).innerJoin(usersTable, eq(usersTable.id, history.actorId))
    .where(eq(history.planId, plan.id)).orderBy(asc(history.id)) : [];
  return {
    moduleId, moduleName: curriculum.snapshot.module.name, academicYear: year,
    revision: plan?.revision ?? 0, phase: (plan?.phase ?? "absent") as ModuleWorkWorkspace["phase"],
    title: plan?.title ?? "", objective: plan?.objective ?? "",
    canOrganize: await workCanOrganize(user, moduleId), canConfirm: await workCanConfirm(user, moduleId),
    curriculumChanged: !!plan && plan.fingerprint !== curriculum.fingerprint,
    diagnostics: curriculum.diagnostics,
    tasks: taskRows.map(t => ({ ...t, priority: t.priority as ModuleWorkTaskFields["priority"],
      status: t.status as ModuleWorkTaskFields["status"],
      participants: people.filter(p => p.person.taskId === t.id && validUsers.has(p.person.userId))
        .map(p => ({ userId: p.person.userId, name: p.name, role: p.person.role as "volunteer" | "responsible" })),
    })),
    delegations: delegationRows.map(({ entry: d, name }) => ({ id: d.id, userId: d.userId, name,
      kind: d.kind as "delegation" | "substitution", reason: d.reason, startsAt: d.startsAt.toISOString(),
      endsAt: d.endsAt.toISOString(), accepted: !!d.acceptedAt, revoked: !!d.revokedAt })),
    history: historyRows.map(({ entry: h, name }) => ({ id: h.id, actorName: name,
      action: h.action, createdAt: h.createdAt.toISOString(), detail: JSON.stringify(h.detail) })),
    sources,
  };
}

function validateTask(input: ModuleWorkTaskFields, sources: Awaited<ReturnType<typeof workSources>>, sections: string[]) {
  if (!input.title.trim()) throw new WorkError(400, "El título no puede estar vacío.");
  const dateValid = (d: string | null | undefined) => !d || (!Number.isNaN(Date.parse(`${d}T12:00:00Z`))
    && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d);
  if (!dateValid(input.startDate) || !dateValid(input.dueDate)
    || input.startDate && input.dueDate && input.startDate > input.dueDate)
    throw new WorkError(400, "Revisa las fechas previstas de inicio y finalización.");
  if (input.sectionKeys.some(k => !sections.includes(k)) || new Set(input.sectionKeys).size !== input.sectionKeys.length)
    throw new WorkError(400, "Selecciona apartados existentes sin duplicarlos.");
  if (input.links.some(l => !sources.some(s => s.kind === l.kind && s.id === l.id)))
    throw new WorkError(403, "Alguna referencia ya no está disponible en este módulo o no tienes permiso para leerla.");
  return { ...input, title: input.title.trim(), startDate: input.startDate ?? null, dueDate: input.dueDate ?? null };
}
async function audit(store: WorkStore, planId: number, actorId: number, action: string, detail: Record<string, unknown>) {
  await store.insert(history).values({ planId, actorId, action, detail });
}

export async function operateWorkPlan(userId: number, moduleId: number, input: ModuleWorkOperation) {
  await db.transaction(tx => withTransactionConnection(tx, async () => {
    // Per-module/year serialization and the same curriculum lock order as reviews.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('coordina:adg-ra-ce-curriculum'))`);
    await tx.execute(sql`select pg_advisory_xact_lock(1947, ${moduleId})`);
    await tx.execute(sql`select id from modules where id=${moduleId} for update`);
    await tx.execute(sql`select id from module_learning_outcomes where module_id=${moduleId} order by id for update`);
    await tx.execute(sql`select c.id from module_evaluation_criteria c join module_learning_outcomes o on o.id=c.outcome_id
      where o.module_id=${moduleId} order by c.id for update of c`);
    const { user, year } = await requireWorkAccess(userId, moduleId);
    if (input.academicYear !== year) throw new WorkError(409, "El curso activo cambió. Conserva tu borrador y vuelve a abrir el plan del curso actual.");
    let [plan] = await tx.select().from(plans).where(and(eq(plans.moduleId, moduleId), eq(plans.schoolYear, year)));
    const organize = await workCanOrganize(user, moduleId), confirm = await workCanConfirm(user, moduleId);
    const curriculum = await workCurriculum(tx, moduleId);
    if (input.action === "generate") {
      if (!organize) throw new WorkError(403, "Solo la coordinación, moderación o delegación vigente puede preparar el plan.");
      if (plan) return; // Idempotent even with concurrent requests and stale revision.
      if (input.revision !== 0) throw new WorkError(409, "El curso activo ha cambiado; vuelve a abrir el módulo.");
      [plan] = await tx.insert(plans).values({ moduleId, schoolYear: year,
        title: `Plan de trabajo · ${curriculum.snapshot.module.name}`, fingerprint: curriculum.fingerprint }).returning();
      const sources = await workSources(user, moduleId);
      for (const proposed of proposeWorkTasks(curriculum)) {
        // Sources remain references. No text or files are copied to new documents.
        if (proposed.stableKey === "v1:materials") proposed.links = sources.filter(s => s.kind === "resource").slice(0, 60).map(({ kind, id }) => ({ kind, id }));
        if (proposed.stableKey === "v1:collect" || proposed.stableKey === "v1:references")
          proposed.links = sources.filter(s => s.kind === "document" || s.kind === "reference").slice(0, 60).map(({ kind, id }) => ({ kind, id }));
        if (proposed.stableKey === "v1:integration") proposed.links = sources.filter(s => s.kind === "debate").slice(0, 60).map(({ kind, id }) => ({ kind, id }));
        await tx.insert(tasks).values({ ...proposed, planId: plan.id }).onConflictDoNothing();
      }
      await audit(tx, plan.id, userId, "generate", { curriculum: curriculum.fingerprint,
        diagnostics: curriculum.diagnostics, template: "15 actuaciones / 16 apartados", year });
      const finalAccess = await requireWorkAccess(userId, moduleId);
      if (finalAccess.year !== year || !await workCanOrganize(finalAccess.user, moduleId))
        throw new WorkError(409, "El curso o tus capacidades cambiaron durante la generación.");
      return;
    }
    if (!plan) throw new WorkError(404, "Genera primero una propuesta de plan.");
    if (plan.revision !== input.revision) throw new WorkError(409, "Otra persona o un cambio de curso ha modificado el plan. Recarga antes de guardar.");
    const beforePlan: ModuleWorkPlan = plan;
    let detail: Record<string, unknown> = {};
    if (input.action === "edit_plan") {
      if (!organize) throw new WorkError(403, "No puedes organizar este plan.");
      if (input.title !== undefined && !input.title.trim()) throw new WorkError(400, "El título no puede estar vacío.");
      const patch = { title: input.title?.trim() ?? plan.title, objective: input.objective ?? plan.objective };
      await tx.update(plans).set(patch).where(eq(plans.id, plan.id));
      detail = { before: { title: plan.title, objective: plan.objective }, after: patch };
    } else if (input.action === "confirm" || input.action === "review_curriculum") {
      if (!confirm) throw new WorkError(403, "Solo el responsable del módulo puede confirmar y revisar el currículo del plan.");
      if (input.action === "confirm" && curriculum.fingerprint !== plan.fingerprint)
        throw new WorkError(409, "El currículo ha cambiado. Revísalo expresamente antes de confirmar; no se sobrescriben las tareas editadas.");
      const patch = input.action === "confirm"
        ? { phase: "confirmed", confirmedBy: userId, confirmedAt: new Date() }
        : { fingerprint: curriculum.fingerprint };
      await tx.update(plans).set(patch).where(eq(plans.id, plan.id));
      detail = { before: { phase: plan.phase, fingerprint: plan.fingerprint }, after: patch,
        diagnostics: curriculum.diagnostics };
    } else if (input.action === "create_task" || input.action === "edit_task") {
      const [existing] = input.taskId ? await tx.select().from(tasks)
        .where(and(eq(tasks.id, input.taskId), eq(tasks.planId, plan.id))) : [];
      if (!organize) {
        const [responsible] = existing ? await tx.select().from(participants).where(and(
          eq(participants.taskId, existing.id), eq(participants.userId, userId),
          eq(participants.role, "responsible"), isNull(participants.leftAt))) : [];
        if (!responsible || plan.phase !== "confirmed") throw new WorkError(403, "No puedes editar esta tarea.");
      }
      if (!input.task) throw new WorkError(400, "Faltan los campos de la tarea.");
      const value = validateTask(input.task, await workSources(user, moduleId), curriculum.sections.map(s => s.key));
      if (input.action === "edit_task") {
        if (!existing) throw new WorkError(404, "Tarea no encontrada en este plan.");
        // Finishing a task is not approval/publication of its linked documents.
        await tx.update(tasks).set(value).where(eq(tasks.id, existing.id));
        detail = { taskId: existing.id, before: existing, after: value };
      } else {
        if (!organize) throw new WorkError(403, "No puedes crear tareas en este plan.");
        const [created] = await tx.insert(tasks).values({ ...value, planId: plan.id }).returning();
        detail = { taskId: created.id, after: value };
      }
    } else if (["volunteer", "accept_responsibility", "leave_task"].includes(input.action)) {
      if (plan.phase !== "confirmed") throw new WorkError(409, "La participación se abre al confirmar el plan.");
      const [task] = input.taskId ? await tx.select().from(tasks).where(and(eq(tasks.id, input.taskId), eq(tasks.planId, plan.id))) : [];
      if (!task) throw new WorkError(404, "Tarea no encontrada en este plan.");
      if (input.action !== "leave_task" && ["finished", "archived"].includes(task.status))
        throw new WorkError(409, "Reabre la tarea antes de ofrecerte.");
      if (input.userId != null && input.userId !== userId) throw new WorkError(403, "Cada persona debe aceptar por sí misma; no se admiten asignaciones forzosas.");
      if (input.action === "leave_task") {
        await tx.update(participants).set({ leftAt: new Date() }).where(and(eq(participants.taskId, task.id), eq(participants.userId, userId)));
      } else {
        const role = input.action === "accept_responsibility" ? "responsible" : "volunteer";
        const active = await tx.select().from(participants).where(and(eq(participants.taskId, task.id), isNull(participants.leftAt)));
        for (const row of active) {
          const candidate = await currentWorkUser(row.userId);
          if (!candidate || !await workVisible(candidate, moduleId))
            await tx.update(participants).set({ leftAt: new Date() }).where(eq(participants.id, row.id));
          else if (role === "responsible" && row.role === role && row.userId !== userId)
            throw new WorkError(409, "La tarea ya tiene una persona responsable; debe renunciar antes del relevo voluntario.");
        }
        await tx.insert(participants).values({ taskId: task.id, userId, role }).onConflictDoUpdate({
          target: [participants.taskId, participants.userId], set: { role, leftAt: null, acceptedAt: new Date() },
        });
      }
      detail = { taskId: task.id, userId, voluntary: true };
    } else if (input.action === "delegate") {
      if (!confirm) throw new WorkError(403, "Solo la coordinación del módulo puede delegar la organización, no la validación ni publicación.");
      if (!input.userId || !input.reason?.trim() || !input.kind || !input.startsAt || !input.endsAt)
        throw new WorkError(400, "Indica persona, tipo, motivo y vigencia.");
      const startsAt = new Date(input.startsAt), endsAt = new Date(input.endsAt);
      if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt >= endsAt || endsAt <= new Date())
        throw new WorkError(400, "La vigencia debe ser válida y no haber finalizado.");
      const target = await currentWorkUser(input.userId);
      if (!target || !await workVisible(target, moduleId)) throw new WorkError(403, "La persona debe tener acceso actual al módulo.");
      const [created] = await tx.insert(delegations).values({
        planId: plan.id, userId: target.id, grantorId: userId, kind: input.kind,
        reason: input.reason.trim(), startsAt, endsAt,
      }).returning();
      detail = { delegationId: created.id, after: created };
    } else if (input.action === "accept_delegation" || input.action === "revoke_delegation") {
      const [entry] = input.delegationId ? await tx.select().from(delegations)
        .where(and(eq(delegations.id, input.delegationId), eq(delegations.planId, plan.id))) : [];
      if (!entry) throw new WorkError(404, "Delegación no encontrada en este plan.");
      if (input.action === "accept_delegation") {
        if (entry.userId !== userId || entry.revokedAt || entry.endsAt <= new Date())
          throw new WorkError(403, "No puedes aceptar esta delegación.");
        const grantor = await currentWorkUser(entry.grantorId);
        if (!grantor || !await workCanConfirm(grantor, moduleId)) throw new WorkError(403, "La designación de origen ya no está vigente.");
        await tx.update(delegations).set({ acceptedAt: new Date() }).where(eq(delegations.id, entry.id));
      } else {
        if (!confirm && entry.userId !== userId) throw new WorkError(403, "No puedes retirar esta delegación.");
        await tx.update(delegations).set({ revokedAt: new Date() }).where(eq(delegations.id, entry.id));
      }
      detail = { delegationId: entry.id, before: entry, reason: input.reason ?? null };
    } else throw new WorkError(400, "Operación desconocida.");
    // The current active course is rechecked before commit; a stale tab cannot write another year's plan.
    const finalAccess = await requireWorkAccess(userId, moduleId);
    if (finalAccess.year !== year) throw new WorkError(409, "El curso activo cambió durante la operación.");
    if (["confirm", "review_curriculum", "delegate"].includes(input.action)
      && !await workCanConfirm(finalAccess.user, moduleId)) throw new WorkError(403, "La responsabilidad del módulo ya no está vigente.");
    if (["edit_plan", "create_task"].includes(input.action)
      && !await workCanOrganize(finalAccess.user, moduleId)) throw new WorkError(403, "La capacidad de organización ya no está vigente.");
    await tx.update(plans).set({ revision: beforePlan.revision + 1, updatedAt: new Date() }).where(eq(plans.id, plan.id));
    await audit(tx, plan.id, userId, input.action, { ...detail, revision: beforePlan.revision + 1 });
  }));
  return workPlanWorkspace(userId, moduleId);
}
