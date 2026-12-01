import { beforeAll, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { and, eq, inArray, sql } from "drizzle-orm";
import {
  db, centersTable, teachingAssignmentsTable, moduleMembershipsTable,
  forumThreadsTable, forumPostsTable, forumThreadReadsTable, forumAgreementsTable,
  forumAgreementPositionsTable, forumAgreementRevisionsTable, wikiPagesTable,
  resourcesTable, resourceCurriculumTable, chatGroupsTable, chatGroupMembersTable,
  meetingsTable, announcementsTable, moduleLearningOutcomesTable, moduleEvaluationCriteriaTable,
  trainingOfferTable,
} from "@workspace/db";
vi.mock("../src/lib/notify", () => ({ notifyUsers: vi.fn().mockResolvedValue(undefined) }));
import app from "../src/app";
import { workSourceReaders } from "../src/lib/collaborativeWorkSources";
import { createUser, createProvince, createIsland, createCenter, createModule, authHeader } from "./helpers";

type Actor = Awaited<ReturnType<typeof createUser>>;
let teacher: Actor, other: Actor, head: Actor, coordinator: Actor, moderator: Actor, admin: Actor;
let m1: number, m2: number, foreign: number, center: number, center2: number, center3: number;
let thread: number, resource: number, agreement: number, reference: number, group: number;
const stamp = `ENSAYO-trabajo-${Date.now()}`;
const date = new Date("2027-08-30T10:00:00Z");
const source = (body: any, key: string) => body.sources.find((s: any) => s.key === key);
const get = (actor: Actor, query: Record<string, unknown> = {}) => request(app)
  .get("/api/my-collaborative-work").set(authHeader(actor.token)).query(query);

beforeAll(async () => {
  if (!process.env.COORDINA_AUDIT_ROOT || new URL(process.env.DATABASE_URL ?? "").pathname !== "/coordina_collaborative_work")
    throw new Error("Run only through bash deploy/test-db.sh --collaborative-work-only");
  const identity = await db.execute(sql`select current_database() name, current_setting('data_directory') directory,
    current_setting('listen_addresses') listeners`);
  expect(identity.rows[0]).toMatchObject({ name: "coordina_collaborative_work",
    directory: `${process.env.COORDINA_AUDIT_ROOT}/data`, listeners: "" });
  const p1 = await createProvince("ENSAYO provincia 1"), p2 = await createProvince("ENSAYO provincia 2");
  const island1 = await createIsland(p1, "ENSAYO isla 1"), island2 = await createIsland(p1, "ENSAYO isla 2");
  const island3 = await createIsland(p2, "ENSAYO isla 3");
  center = await createCenter(p1); center2 = await createCenter(p1); center3 = await createCenter(p2);
  for (const [id, islandId] of [[center, island1], [center2, island2], [center3, island3]]) {
    await db.update(centersTable).set({ islandId }).where(eq(centersTable.id, id));
  }
  teacher = await createUser({ role: "teacher", centerId: center, provinceId: p1 });
  other = await createUser({ role: "teacher", centerId: center3, provinceId: p2 });
  head = await createUser({ role: "department_head", centerId: center, provinceId: p1 });
  coordinator = await createUser({ role: "coordinator", centerId: center2, provinceId: p1 });
  moderator = await createUser({ role: "teacher", centerId: center2, provinceId: p1 });
  admin = await createUser({ role: "superadmin", centerId: center2, provinceId: p1 });
  m1 = await createModule({ name: `${stamp} común`, code: "ENSAYO1", cycleName: stamp });
  m2 = await createModule({ name: `${stamp} segundo`, code: "ENSAYO2", cycleName: stamp });
  foreign = await createModule({ name: `${stamp} ajeno`, code: "ENSAYO3", cycleName: stamp });
  const colleague = await createUser({ role: "teacher", centerId: center2, provinceId: p1 });
  await db.insert(teachingAssignmentsTable).values([
    { teacherId: teacher.user.id, centerId: center, moduleId: m1, schoolYear: "2026/2027" },
    { teacherId: teacher.user.id, centerId: center, moduleId: m1, schoolYear: "2026/2027" },
    { teacherId: teacher.user.id, centerId: center, moduleId: m2, schoolYear: "2026/2027" },
    { teacherId: colleague.user.id, centerId: center2, moduleId: m1, schoolYear: "2026/2027" },
    { teacherId: other.user.id, centerId: center3, moduleId: m1, schoolYear: "2026/2027" },
    { teacherId: other.user.id, centerId: center3, moduleId: foreign, schoolYear: "2026/2027" },
  ]);
  await db.insert(moduleMembershipsTable).values([
    { userId: teacher.user.id, moduleId: m1 },
    { userId: moderator.user.id, moduleId: m1, role: "coordinator" },
  ]);
  const [t] = await db.insert(forumThreadsTable).values({
    moduleId: m1, title: `${stamp} debate privado`, authorId: other.user.id, createdAt: date, lastPostAt: date,
  }).returning();
  thread = t.id;
  await db.insert(forumPostsTable).values({ threadId: thread, authorId: other.user.id, content: "ENSAYO mensaje", createdAt: date });
  await db.insert(forumThreadsTable).values({ moduleId: foreign, title: `${stamp} NO FILTRAR`, createdAt: date, lastPostAt: date });
  const [r] = await db.insert(resourcesTable).values({
    moduleId: m1, title: `${stamp} recurso local`, centerId: center, type: "Enlace", createdAt: date,
  }).returning(); resource = r.id;
  await db.insert(resourceCurriculumTable).values({
    resourceId: resource, moduleId: m1, canonicalKey: stamp, license: "ENSAYO", version: "1",
    audience: "teachers", curriculumVersion: stamp, fingerprint: "ENSAYO",
  });
  const [g] = await db.insert(chatGroupsTable).values({ name: `${stamp} grupo`, moduleId: m1 }).returning(); group = g.id;
  await db.insert(chatGroupMembersTable).values({ groupId: group, userId: teacher.user.id });
  await db.insert(meetingsTable).values([
    { title: `${stamp} reunión módulo`, roomName: `${stamp}-room`, hostId: admin.user.id, moduleId: m1,
      audienceType: "module", audienceIds: [m1], createdAt: date },
    { title: `${stamp} reunión secreta`, roomName: `${stamp}-private`, hostId: other.user.id,
      audienceType: "users", audienceIds: [other.user.id], createdAt: date },
  ]);
  await db.insert(announcementsTable).values([
    { title: `${stamp} aviso módulo`, body: "ENSAYO", audienceType: "module", audienceIds: [m1], moduleId: m1, createdAt: date },
    { title: `${stamp} aviso secreto`, body: "ENSAYO", audienceType: "users", audienceIds: [other.user.id], createdAt: date },
  ]);
  // Real verified fixture curriculum, explicitly marked as an unofficial test.
  await db.insert(trainingOfferTable).values({ centerId: center, cycleName: stamp });
  const [outcome] = await db.insert(moduleLearningOutcomesTable).values({
    moduleId: m1, code: "RA1", description: "ENSAYO resultado no oficial",
  }).returning();
  await db.insert(moduleEvaluationCriteriaTable).values({ outcomeId: outcome.id, code: "a", description: "ENSAYO criterio no oficial" });
  const cfgPath = `/api/forum/modules/${m1}/collaboration`;
  const initial = (await request(app).get(cfgPath).set(authHeader(admin.token))).body;
  const config = await request(app).put(cfgPath).set(authHeader(admin.token)).send({
    revision: 0, fingerprint: initial.fingerprint, enabled: true, officialCode: initial.moduleCode,
    sourceTitle: "ENSAYO no oficial", sourceUrl: "https://www.boe.es/buscar/act.php?id=TEST-NO-OFICIAL",
    curriculumVersion: stamp, territory: "Canarias (ensayo)", confirmReviewed: true, sections: initial.sections,
  });
  expect(config.status, JSON.stringify(config.body)).toBe(200);
  const initialized = await request(app).post(`${cfgPath}/initialize`).set(authHeader(admin.token))
    .send({ revision: config.body.configuration.revision, fingerprint: config.body.fingerprint });
  expect(initialized.status, JSON.stringify(initialized.body)).toBe(200);
  const structuredThread = initialized.body.threads.find((t: any) => t.threadId != null)?.threadId;
  expect(structuredThread).toBeTruthy();
  const [a] = await db.insert(forumAgreementsTable).values({
    threadId: structuredThread, moduleId: m1, status: "consulta", fingerprint: config.body.fingerprint,
    curriculumVersion: stamp, electorateIds: [teacher.user.id], updatedAt: date,
  }).returning(); agreement = a.id;
  const [page] = await db.insert(wikiPagesTable).values({
    moduleId: m1, title: `${stamp} referencia`, content: "ENSAYO no oficial",
    createdBy: admin.user.id, updatedBy: admin.user.id,
  }).returning(); reference = page.id;
  await db.insert(forumAgreementRevisionsTable).values({
    agreementId: agreement, revision: 1, version: 1, snapshot: {}, publishedPageId: reference, createdAt: date,
  });
});

describe("Mi trabajo colaborativo — permisos y actividad real", () => {
  it("requires authentication and validates filters", async () => {
    expect((await request(app).get("/api/my-collaborative-work")).status).toBe(401);
    for (const query of [{ offset: -1 }, { activityOffset: 10001 }, { state: "inventado" }, { q: "a".repeat(101) }])
      expect((await get(teacher, query)).status).toBe(400);
  });
  it("deduplicates assignments across modules, islands and centers without exposing foreign modules", async () => {
    const r = await get(teacher, { q: stamp });
    expect(r.status).toBe(200); expect(r.headers["cache-control"]).toBe("no-store");
    expect(r.body.academicYear).toBe("2026/2027");
    expect(r.body.modules.map((m: any) => m.id).sort()).toEqual([m1, m2].sort());
    expect(r.body.modules.find((m: any) => m.id === m1)).toMatchObject({ people: 3, centers: 3, coordinators: [moderator.user.name] });
    expect(JSON.stringify(r.body)).not.toContain("NO FILTRAR");
    expect(JSON.stringify(r.body)).not.toContain("secreto");
  });
  it("shows center context to heads without granting access to their teachers' private activity", async () => {
    const r = await get(head, { q: stamp });
    expect(r.body.modules.find((m: any) => m.id === m1)).toMatchObject({ people: 1, centers: 1, links: [] });
    expect(source(r.body, "forums").items).toEqual([]);
    expect(source(r.body, "consultations").items).toEqual([]);
    expect(source(r.body, "groups").items).toEqual([]);
    expect(source(r.body, "references").items).toEqual([]);
    expect(r.body.modules.some((m: any) => m.id === foreign)).toBe(false);
  });
  it("limits coordination counts to its territory and gives a designated facilitator their own group", async () => {
    const r = await get(coordinator, { q: stamp });
    expect(r.body.modules.find((m: any) => m.id === m1)).toMatchObject({ people: 2, centers: 2 });
    expect(r.body.modules.some((m: any) => m.id === foreign)).toBe(false);
    const mod = await get(moderator, { q: stamp });
    expect(mod.body.modules.some((m: any) => m.id === m1)).toBe(true);
    expect(mod.body.modules.find((m: any) => m.id === m1).links.some((l: any) => l.href.startsWith("/academica/"))).toBe(false);
  });
  it("returns real actionable consultations and exact authorized deep links without marking items read", async () => {
    const r = await get(teacher);
    expect(source(r.body, "consultations").items).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: `consultation:${agreement}`, state: "pending", href: expect.stringContaining("&thread=") }),
    ]));
    expect(source(r.body, "forums").items.find((i: any) => i.id === `thread:${thread}`))
      .toMatchObject({ state: "new", href: `/foros?module=${m1}&thread=${thread}`, mobileHref: `/foros/tema/${thread}` });
    expect(source(r.body, "resources").items).toContainEqual(expect.objectContaining({ id: `resource:${resource}`, href: `/recursos?aviso=${resource}` }));
    expect(source(r.body, "references").items).toContainEqual(expect.objectContaining({ id: `reference:${reference}`, href: `/documentacion?module=${m1}&page=${reference}` }));
    expect(source(r.body, "groups").items).toContainEqual(expect.objectContaining({ href: `/chat?grupo=${group}`, mobileHref: `/chat/${group}` }));
    const readRows = await db.select().from(forumThreadReadsTable).where(and(
      eq(forumThreadReadsTable.threadId, thread), eq(forumThreadReadsTable.userId, teacher.user.id)));
    expect(readRows).toHaveLength(0);
    await db.insert(forumThreadReadsTable).values({ threadId: thread, userId: teacher.user.id, lastReadAt: new Date("2027-08-31") });
    const read = await get(teacher, { state: "read" });
    expect(source(read.body, "forums").items.find((i: any) => i.id === `thread:${thread}`)?.state).toBe("read");
    await db.insert(forumAgreementPositionsTable).values({
      agreementId: agreement, version: 1, userId: teacher.user.id, centerId: center, centerName: "ENSAYO", position: "a_favor",
    });
    expect(source((await get(teacher)).body, "consultations").items).toEqual([]);
  });
  it("keeps provider failure distinct from empty data and does not cache a previous response", async () => {
    const reader = workSourceReaders.find(s => s.key === "resources")!;
    const spy = vi.spyOn(reader, "read").mockRejectedValueOnce(new Error("ENSAYO caída parcial"));
    const r = await get(teacher);
    expect(r.status).toBe(200);
    expect(source(r.body, "resources")).toMatchObject({ status: "error", items: [], hasMore: false });
    expect(source(r.body, "forums").status).toBe("ok");
    spy.mockRestore();
    const empty = await get(teacher, { q: "sin-coincidencia-ficticia" });
    expect(empty.body.moduleTotal).toBe(0);
    expect(empty.body.sources.every((s: any) => s.status === "ok" && s.items.length === 0)).toBe(true);
  });
  it("paginates modules and activity with no repeated rows or fictitious future metrics", async () => {
    for (let i = 0; i < 14; i++) {
      const id = await createModule({ name: `${stamp} paginado ${i.toString().padStart(2, "0")}`, cycleName: stamp });
      await db.insert(teachingAssignmentsTable).values({ teacherId: teacher.user.id, centerId: center, moduleId: id, schoolYear: "2026/2027" });
      await db.insert(forumThreadsTable).values({ moduleId: m1, title: `${stamp} paginado ${i}`, createdAt: date, lastPostAt: date });
    }
    const first = (await get(teacher, { q: "paginado" })).body;
    const next = (await get(teacher, { q: "paginado", offset: 12, activityOffset: 12 })).body;
    expect(first.modules).toHaveLength(12); expect(first.hasMoreModules).toBe(true);
    expect(next.modules).toHaveLength(2); expect(next.hasMoreModules).toBe(false);
    expect(source(first, "forums").hasMore).toBe(true);
    expect(source(next, "forums").items).toHaveLength(2);
    expect(new Set([...source(first, "forums").items, ...source(next, "forums").items].map(i => i.id)).size).toBe(14);
    expect(first.unavailableCapabilities).toHaveLength(1);
  });
  it("rechecks revocation across forum, groups, resources, meetings, notices and published references", async () => {
    await db.update(teachingAssignmentsTable).set({ deletedAt: new Date() }).where(and(
      eq(teachingAssignmentsTable.teacherId, teacher.user.id), inArray(teachingAssignmentsTable.moduleId, [m1, m2])));
    // Deliberately leave stale ordinary membership and chat rows behind.
    const r = await get(teacher, { q: stamp });
    expect(r.body.modules.some((m: any) => [m1, m2].includes(m.id))).toBe(false);
    for (const s of r.body.sources) expect(s.items.some((i: any) => i.moduleId === m1)).toBe(false);
    const direct = await request(app).get(`/api/forum/threads/${thread}`).set(authHeader(teacher.token));
    expect([403, 404]).toContain(direct.status);
    const published = await request(app).get(`/api/wiki/pages/${reference}`).set(authHeader(teacher.token));
    expect([403, 404]).toContain(published.status);
  });
  it("does not misrepresent an unrecognizable academic-year interval as zero activity", async () => {
    for (const key of ["forums", "meetings", "notices", "resources", "references"]) {
      await expect(workSourceReaders.find(s => s.key === key)!.read(teacher, [m1], "Curso especial"))
        .rejects.toThrow("intervalo anual");
    }
  });
});
