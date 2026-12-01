import { beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { and, eq, sql } from "drizzle-orm";
import {
  db, pool, moduleMembershipsTable, teachingAssignmentsTable, moduleLearningOutcomesTable,
  resourcesTable, forumThreadsTable, usersTable, integrationSettingsTable, trainingOfferTable,
  moduleWorkPlansTable, moduleWorkTasksTable, moduleWorkHistoryTable, academicYearsTable, moduleWorkDelegationsTable,
} from "@workspace/db";
vi.mock("../src/lib/notify", () => ({ notifyUsers: vi.fn().mockResolvedValue(undefined) }));
import app from "../src/app";
import { createUser, createProvince, createCenter, createModule, authHeader } from "./helpers";
type Actor = Awaited<ReturnType<typeof createUser>>;
let leader: Actor, teacher: Actor, colleague: Actor, outsider: Actor, admin: Actor, moderator: Actor;
let moduleId: number, otherModule: number, adaptedModule: number, center: number, otherCenter: number;
let taskId: number, resourceId: number, privateResource: number, threadId: number;
const url = (id = moduleId) => `/api/modules/${id}/work-plan`;
const get = (user: Actor, id = moduleId) => request(app).get(url(id)).set(authHeader(user.token));
const post = (user: Actor, input: object, id = moduleId) => request(app).post(url(id)).set(authHeader(user.token))
  .send({ academicYear: "2026/2027", ...input });
async function op(user: Actor, input: object, id = moduleId) {
  const state = await get(user, id);
  expect(state.status, JSON.stringify(state.body)).toBe(200);
  return post(user, { revision: state.body.revision, academicYear: state.body.academicYear, ...input }, id);
}
const taskFields = (title = "Tarea ficticia") => ({
  title, description: "Descripción ficticia", objective: "Objetivo ficticio", priority: "high",
  status: "pending", startDate: "2027-01-01", dueDate: "2027-02-01", deliverable: "",
  sectionKeys: ["PD-01"], links: [],
});

beforeAll(async () => {
  if (!process.env.COORDINA_AUDIT_ROOT || new URL(process.env.DATABASE_URL ?? "").pathname !== "/coordina_collaborative_work")
    throw new Error("Run only through bash deploy/test-db.sh --module-work-plans-only");
  const identity = await db.execute(sql`select current_database() name, current_setting('data_directory') directory,
    current_setting('listen_addresses') listeners`);
  expect(identity.rows[0]).toMatchObject({ name: "coordina_collaborative_work",
    directory: `${process.env.COORDINA_AUDIT_ROOT}/data`, listeners: "" });
  const p1 = await createProvince("Ficticia uno"), p2 = await createProvince("Ficticia dos");
  center = await createCenter(p1); otherCenter = await createCenter(p2);
  leader = await createUser({ role: "teacher", centerId: center, provinceId: p1 });
  moderator = await createUser({ role: "teacher", centerId: center, provinceId: p1 });
  teacher = await createUser({ role: "teacher", centerId: center, provinceId: p1 });
  colleague = await createUser({ role: "teacher", centerId: otherCenter, provinceId: p2 });
  outsider = await createUser({ role: "teacher", centerId: otherCenter, provinceId: p2 });
  admin = await createUser({ role: "superadmin" });
  moduleId = await createModule({ name: "ENSAYO plan", code: "PLAN-01", cycleName: "ENSAYO" });
  otherModule = await createModule({ name: "ENSAYO ajeno", code: "PLAN-02", cycleName: "ENSAYO" });
  adaptedModule = await createModule({ name: "ENSAYO FP Adaptada", code: "FPA-01", cycleName: "FP Adaptada" });
  await db.insert(trainingOfferTable).values([
    { centerId: center, cycleName: "ENSAYO" }, { centerId: otherCenter, cycleName: "ENSAYO" },
    { centerId: center, cycleName: "FP Adaptada" },
  ]);
  await db.insert(moduleMembershipsTable).values([
    { moduleId, userId: leader.user.id, role: "coordinator" },
    { moduleId, userId: moderator.user.id, forumModerator: true },
    { moduleId: adaptedModule, userId: leader.user.id, role: "coordinator" },
  ]);
  await db.insert(teachingAssignmentsTable).values([
    { moduleId, teacherId: teacher.user.id, centerId: center, schoolYear: "2026/2027" },
    { moduleId, teacherId: colleague.user.id, centerId: otherCenter, schoolYear: "2026/2027" },
    { moduleId: otherModule, teacherId: outsider.user.id, centerId: otherCenter, schoolYear: "2026/2027" },
  ]);
  await db.insert(moduleLearningOutcomesTable).values({ moduleId, code: "RA-ENSAYO", description: "Currículo ficticio para comprobar procedencia" });
  const [r] = await db.insert(resourcesTable).values({ moduleId, title: "Recurso ficticio público", type: "Enlace" }).returning();
  resourceId = r.id;
  const [privateRow] = await db.insert(resourcesTable).values({ moduleId, centerId: center,
    title: "No revelar a otra provincia", type: "Enlace" }).returning();
  privateResource = privateRow.id;
  const [thread] = await db.insert(forumThreadsTable).values({ moduleId, authorId: leader.user.id,
    title: "Hilo existente que conservar" }).returning();
  threadId = thread.id;
});

describe("shared module work plans, isolated database", () => {
  it("requires authentication and current module scope", async () => {
    expect((await request(app).get(url())).status).toBe(401);
    expect((await get(outsider)).status).toBe(403);
    expect((await get(teacher)).body.phase).toBe("absent");
    expect((await post(teacher, { action: "generate", revision: 0 })).status).toBe(403);
  });
  it("serializes repeated/concurrent generation with exactly fifteen stable tasks", async () => {
    // More concurrent mutations than pool connections, across two modules.
    // Bound blocked SQL so a regression fails instead of hanging the runner.
    const size = pool.options.max ?? 10;
    const setTimeouts = async (timeout: "8s" | "0") => {
      const clients = await Promise.all(Array.from({ length: size }, () => pool.connect()));
      try { await Promise.all(clients.map(c => c.query(`SET statement_timeout = '${timeout}'`))); }
      finally { clients.forEach(c => c.release()); }
    };
    await setTimeouts("8s");
    const rows = await (async () => {
      try { return await Promise.all(Array.from({ length: size + 2 }, (_, i) =>
        post(leader, { action: "generate", revision: 0 }, i % 2 ? moduleId : adaptedModule))); }
      finally { await setTimeouts("0"); }
    })();
    expect(rows.map(r => r.status)).toEqual(Array(size + 2).fill(200));
    const state = (await get(leader)).body;
    expect(state.phase).toBe("proposal");
    expect(state.tasks).toHaveLength(15);
    expect(new Set(state.tasks.map((t: any) => t.stableKey)).size).toBe(15);
    expect(new Set(state.tasks.flatMap((t: any) => t.sectionKeys)).size).toBe(16);
    expect(state.tasks.find((t: any) => t.stableKey === "v1:curriculum").description).toContain("RA-ENSAYO");
    expect(state.tasks.find((t: any) => t.stableKey === "v1:materials").links).toContainEqual({ kind: "resource", id: resourceId });
    expect(state.history).toHaveLength(1);
    taskId = state.tasks[0].id;
  }, 30000);
  it("preserves existing forum threads, private tasks and session identity", async () => {
    expect((await db.select().from(forumThreadsTable).where(eq(forumThreadsTable.id, threadId)))[0].title)
      .toBe("Hilo existente que conservar");
    expect((await db.select().from(usersTable).where(eq(usersTable.id, leader.user.id)))[0].sessionNonce).toBe(leader.user.sessionNonce);
    expect((await db.execute(sql`select count(*)::int n from coordinator_tasks`)).rows[0].n).toBe(0);
  });
  it("preserves human edits on regeneration and rejects stale updates", async () => {
    const state = (await get(leader)).body;
    const edited = await op(leader, { action: "edit_task", taskId, task: taskFields("Edición humana") });
    expect(edited.status).toBe(200);
    expect((await post(leader, { action: "edit_task", taskId, revision: state.revision, task: taskFields() })).status).toBe(409);
    const generated = await post(leader, { action: "generate", revision: 0 });
    expect(generated.body.tasks.find((t: any) => t.id === taskId).title).toBe("Edición humana");
    expect(generated.body.history.some((h: any) => h.detail.includes("Edición humana"))).toBe(true);
  });
  it("requires responsible confirmation before volunteering", async () => {
    expect((await op(teacher, { action: "volunteer", taskId })).status).toBe(409);
    expect((await op(moderator, { action: "confirm" })).status).toBe(403);
    expect((await op(leader, { action: "confirm" })).status).toBe(200);
    const offer = await op(teacher, { action: "volunteer", taskId });
    expect(offer.status).toBe(200);
    expect(offer.body.tasks.find((t: any) => t.id === taskId).participants).toContainEqual({
      userId: teacher.user.id, name: teacher.user.name, role: "volunteer",
    });
    expect((await op(leader, { action: "accept_responsibility", taskId, userId: colleague.user.id })).status).toBe(403);
  });
  it("allows cross-province volunteers, atomic responsibility acceptance and own edits", async () => {
    const state = (await get(teacher)).body;
    const accepts = await Promise.all([teacher, colleague].map(u => post(u, {
      action: "accept_responsibility", taskId, revision: state.revision,
    })));
    expect(accepts.map(r => r.status).sort()).toEqual([200, 409]);
    const responsible = (await get(leader)).body.tasks.find((t: any) => t.id === taskId)
      .participants.find((p: any) => p.role === "responsible");
    const actor = responsible.userId === teacher.user.id ? teacher : colleague;
    expect((await op(actor, { action: "edit_task", taskId, task: taskFields("Entregable voluntario") })).status).toBe(200);
    expect((await op(actor, { action: "leave_task", taskId })).status).toBe(200);
    expect((await op(colleague, { action: "accept_responsibility", taskId })).status).toBe(200);
  });
  it("validates all eight states, dates, source permissions and task module identity", async () => {
    for (const status of ["pending", "preparation", "development", "review", "consultation", "finished", "postponed", "archived"]) {
      expect((await op(leader, { action: "edit_task", taskId, task: { ...taskFields(), status } })).status).toBe(200);
    }
    expect((await op(leader, { action: "edit_task", taskId, task: { ...taskFields(), startDate: "2027-02-30" } })).status).toBe(400);
    expect((await op(leader, { action: "edit_task", taskId, task: { ...taskFields(), dueDate: "2026-01-01" } })).status).toBe(400);
    expect((await op(outsider, { action: "edit_task", taskId, task: taskFields() }, otherModule)).status).toBe(404);
    const otherState = (await get(colleague)).body;
    expect(otherState.sources.some((s: any) => s.id === privateResource && s.kind === "resource")).toBe(false);
    expect((await op(colleague, { action: "edit_task", taskId, task: { ...taskFields(),
      links: [{ kind: "resource", id: privateResource }] } })).status).toBe(403);
    expect((await op(leader, { action: "edit_task", taskId, task: taskFields() })).status).toBe(200);
  });
  it("tracks delegation, self acceptance, substitution and revocation without validation rights", async () => {
    const grant = await op(leader, { action: "delegate", userId: colleague.user.id, kind: "substitution",
      reason: "Ausencia ficticia", startsAt: "2026-01-01T00:00:00Z", endsAt: "2030-01-01T00:00:00Z" });
    expect(grant.status).toBe(200);
    const delegationId = grant.body.delegations[0].id;
    expect((await get(colleague)).body.canOrganize).toBe(false);
    expect((await op(teacher, { action: "accept_delegation", delegationId })).status).toBe(403);
    expect((await op(colleague, { action: "accept_delegation", delegationId })).body.canOrganize).toBe(true);
    expect((await op(colleague, { action: "confirm" })).status).toBe(403);
    expect((await op(colleague, { action: "create_task", task: taskFields("Delegada") })).status).toBe(200);
    const meeting = await request(app).post("/api/meetings").set(authHeader(colleague.token)).send({
      title: "Reunión ficticia delegada", audienceType: "module", audienceIds: [moduleId],
    });
    expect(meeting.status).toBe(201);
    expect((await request(app).post("/api/meetings").set(authHeader(colleague.token)).send({
      title: "No ampliar audiencia", audienceType: "all", audienceIds: [],
    })).status).toBe(403);
    expect((await op(leader, { action: "revoke_delegation", delegationId })).status).toBe(200);
    expect((await get(colleague)).body.canOrganize).toBe(false);
    expect((await request(app).post("/api/meetings").set(authHeader(colleague.token)).send({
      title: "Reunión tras revocación", audienceType: "module", audienceIds: [moduleId],
    })).status).toBe(403);
    expect((await op(colleague, { action: "create_task", task: taskFields() })).status).toBe(403);
  });
  it("expires delegation and denies inactive recipients without changing module roles", async () => {
    const grant = await op(leader, { action: "delegate", userId: colleague.user.id, kind: "delegation",
      reason: "Delegación ficticia temporal", startsAt: "2026-01-01T00:00:00Z", endsAt: "2030-01-01T00:00:00Z" });
    const id = grant.body.delegations.at(-1).id;
    expect((await op(colleague, { action: "accept_delegation", delegationId: id })).body.canOrganize).toBe(true);
    await db.update(moduleWorkDelegationsTable).set({
      startsAt: new Date("2020-01-01"), endsAt: new Date("2020-02-01"),
    }).where(eq(moduleWorkDelegationsTable.id, id));
    expect((await get(colleague)).body.canOrganize).toBe(false);
    expect((await op(colleague, { action: "accept_delegation", delegationId: id })).status).toBe(403);
    await db.update(usersTable).set({ status: "inactive" }).where(eq(usersTable.id, colleague.user.id));
    expect([401, 403]).toContain((await get(colleague)).status);
    await db.update(usersTable).set({ status: "active" }).where(eq(usersTable.id, colleague.user.id));
    const members = await db.select().from(moduleMembershipsTable).where(and(
      eq(moduleMembershipsTable.userId, colleague.user.id), eq(moduleMembershipsTable.moduleId, moduleId)));
    expect(members).toHaveLength(0);
  });
  it("reuses moderator organization without giving curriculum review or confirmation", async () => {
    expect((await get(moderator)).body.canOrganize).toBe(true);
    expect((await get(moderator)).body.canConfirm).toBe(false);
    expect((await op(moderator, { action: "edit_plan", objective: "Organización modular ficticia" })).status).toBe(200);
    expect((await op(moderator, { action: "review_curriculum" })).status).toBe(403);
  });
  it("marks curriculum changes, requires explicit review and never overwrites edits", async () => {
    await db.update(moduleLearningOutcomesTable).set({ description: "Cambio curricular ficticio" })
      .where(eq(moduleLearningOutcomesTable.moduleId, moduleId));
    expect((await get(leader)).body.curriculumChanged).toBe(true);
    expect((await op(leader, { action: "confirm" })).status).toBe(409);
    const reviewed = await op(leader, { action: "review_curriculum" });
    expect(reviewed.status).toBe(200);
    expect(reviewed.body.curriculumChanged).toBe(false);
    expect(reviewed.body.tasks.find((t: any) => t.id === taskId).title).toBe("Tarea ficticia");
  });
  it("shows real plan/task status and due dates on the personal panel", async () => {
    const response = await request(app).get("/api/my-collaborative-work").set(authHeader(colleague.token));
    expect(response.status).toBe(200);
    const plans = response.body.sources.find((s: any) => s.key === "work-plans");
    expect(plans.status).toBe("ok"); expect(plans.items).toHaveLength(1);
    const tasks = response.body.sources.find((s: any) => s.key === "work-tasks");
    expect(tasks.status).toBe("ok");
    expect(tasks.items[0]).toMatchObject({ dueDate: "2027-02-01", workStatus: "Pendiente", planPhase: "Confirmado" });
  });
  it("does not impose ordinary outcomes on adapted FP or fabricate curriculum", async () => {
    const state = await post(leader, { action: "generate", revision: 0 }, adaptedModule);
    expect(state.status).toBe(200); expect(state.body.tasks).toHaveLength(15);
    expect(state.body.diagnostics.join(" ")).toContain("capacidades");
    expect(state.body.tasks[2].description).toContain("no adoptar automáticamente");
    expect(state.body.tasks.every((t: any) => t.sectionKeys.length === 0)).toBe(true);
    expect((await db.select().from(moduleLearningOutcomesTable).where(eq(moduleLearningOutcomesTable.moduleId, adaptedModule)))).toHaveLength(0);
  });
  it("revalidates inactive users and center transfers even with stale assignments", async () => {
    await db.update(usersTable).set({ status: "inactive" }).where(eq(usersTable.id, teacher.user.id));
    expect([401, 403]).toContain((await get(teacher)).status);
    await db.update(usersTable).set({ centerId: otherCenter, teachingCenterId: otherCenter }).where(eq(usersTable.id, teacher.user.id));
    await db.update(usersTable).set({ status: "active" }).where(eq(usersTable.id, teacher.user.id));
    expect((await get(teacher)).status).toBe(403);
  });
  it("isolates active years and invalidates delegations when the grantor loses designation", async () => {
    const granted = await op(leader, { action: "delegate", userId: colleague.user.id, kind: "delegation",
      reason: "Prueba de revocación", startsAt: "2026-01-01T00:00:00Z", endsAt: "2030-01-01T00:00:00Z" });
    const delegationId = granted.body.delegations.at(-1).id;
    expect((await op(colleague, { action: "accept_delegation", delegationId })).body.canOrganize).toBe(true);
    await db.update(moduleMembershipsTable).set({ role: "member" }).where(and(
      eq(moduleMembershipsTable.userId, leader.user.id), eq(moduleMembershipsTable.moduleId, moduleId)));
    expect((await get(colleague)).body.canOrganize).toBe(false);
    const oldState = await get(admin);
    expect(oldState.status, JSON.stringify(oldState.body)).toBe(200);
    const oldRevision = oldState.body.revision;
    await db.insert(academicYearsTable).values({ name: "2027/2028" });
    // Profile completeness applies to management roles too. Give the fictional
    // admin a current declaration rather than bypassing that existing guard.
    await db.insert(teachingAssignmentsTable).values({
      teacherId: admin.user.id, centerId: admin.user.centerId!, moduleId, schoolYear: "2027/2028",
    });
    await db.update(integrationSettingsTable).set({ activeAcademicYear: "2027/2028" });
    const newState = await get(admin);
    expect(newState.status, JSON.stringify(newState.body)).toBe(200);
    expect(newState.body.phase).toBe("absent");
    expect((await post(admin, { action: "edit_task", revision: oldRevision, taskId, task: taskFields() })).status).toBe(409);
    const nextYear = await post(admin, { action: "generate", revision: 0, academicYear: "2027/2028" });
    expect(nextYear.status).toBe(200);
    expect(nextYear.body.tasks).toHaveLength(15);
    expect((await db.select().from(moduleWorkPlansTable).where(eq(moduleWorkPlansTable.moduleId, moduleId)))).toHaveLength(2);
    expect((await db.select().from(moduleWorkTasksTable))).toHaveLength(46);
    expect((await db.select().from(moduleWorkHistoryTable))).not.toHaveLength(0);
    await db.update(integrationSettingsTable).set({ activeAcademicYear: "2026/2027" });
  });
  it("rejects unrelated families and a missing active year rather than inventing a plan", async () => {
    await db.update(integrationSettingsTable).set({ activeAcademicYear: null });
    expect((await get(admin)).status).toBe(409);
    await db.update(integrationSettingsTable).set({ activeAcademicYear: "2026/2027", professionalFamily: "Informática y Comunicaciones" });
    expect((await get(admin)).status).toBe(403);
    await db.update(integrationSettingsTable).set({ professionalFamily: "Administración y Gestión" });
  });
});
