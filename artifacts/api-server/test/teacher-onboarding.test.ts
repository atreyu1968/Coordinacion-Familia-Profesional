import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";
import { eq, sql } from "drizzle-orm";
import {
  db, usersTable, centersTable, modulesTable, teachingAssignmentsTable,
  teacherYearConfirmationsTable, onboardingYearsTable,
  invitationsTable, cyclesTable, trainingOfferTable,
} from "@workspace/db";
import app from "../src/app";
import { sendEmail } from "../src/lib/email";
import { generateInvitationCode } from "../src/lib/auth";
import { authHeader, cleanup, createCenter, createProvince, createIsland, createUser, DEFAULT_PASSWORD } from "./helpers";

vi.mock("../src/lib/email", async (original) => ({
  ...await original<typeof import("../src/lib/email")>(), sendEmail: vi.fn(),
}));
beforeEach(() => vi.mocked(sendEmail).mockReset().mockResolvedValue({ sent: true, pending: false }));
beforeAll(async () => {
  const result = await db.execute(sql`SELECT
    current_database() = 'coordina_collaborative_work'
    AND current_setting('data_directory') ~ '^/tmp/coordina-db-test\\.[A-Za-z0-9]+/data$'
    AND current_setting('unix_socket_directories') = replace(current_setting('data_directory'), '/data', '/socket')
    AND current_setting('listen_addresses') = '' AND inet_server_addr() IS NULL AS isolated`);
  expect(result.rows[0]?.isolated, "Run only through deploy/test-db.sh --teacher-onboarding-only").toBe(true);
});
afterAll(cleanup);
const year = "2026/2027";
const metric = (body: { metrics: { key: string; value: number }[] }, key: string) =>
  body.metrics.find((m) => m.key === key)?.value;

async function fixture() {
  const province = await createProvince("Territorio uno");
  const otherProvince = await createProvince("Territorio dos");
  const center = await createCenter(province);
  const empty = await createCenter(province);
  const otherCenter = await createCenter(otherProvince);
  const coordinator = await createUser({ role: "coordinator", provinceId: province, centerId: await createCenter(province) });
  const otherCoordinator = await createUser({ role: "coordinator", provinceId: otherProvince, centerId: await createCenter(otherProvince) });
  const teacher = await createUser({ role: "teacher", centerId: center, provinceId: province, incompleteProfile: true });
  const otherTeacher = await createUser({ role: "teacher", centerId: otherCenter, provinceId: otherProvince, incompleteProfile: true });
  return { province, otherProvince, center, empty, otherCenter, coordinator, otherCoordinator, teacher, otherTeacher };
}
async function report(token: string, extra = "") {
  return request(app).get(`/api/onboarding?schoolYear=${year}${extra}`).set(authHeader(token));
}
async function preview(token: string, centers: number[]) {
  return request(app).post("/api/onboarding/reminders").set(authHeader(token))
    .send({ schoolYear: year, centerIds: centers, subject: "Prueba <segura>", message: "Completa tu perfil.\n<script>no</script>" });
}
async function confirm(token: string, id: string) {
  return request(app).post(`/api/onboarding/reminders/${id}`).set(authHeader(token)).send({ confirmed: true });
}

describe("teacher incorporation, isolated accounts and simulated mail", () => {
  it("keeps both territorial coordinations separate, includes empty centers and shows 13 defined indicators", async () => {
    const f = await fixture();
    const first = await report(f.coordinator.token);
    expect(first.status).toBe(200);
    expect(first.body.metrics).toHaveLength(13);
    expect(first.body.metrics.every((m: { definition: string }) => m.definition.length > 15)).toBe(true);
    expect(first.body.centers.map((c: { id: number }) => c.id)).toEqual(expect.arrayContaining([f.center, f.empty]));
    expect(first.body.centers.some((c: { id: number }) => c.id === f.otherCenter)).toBe(false);
    expect(first.body.centers.find((c: { id: number }) => c.id === f.empty)).toMatchObject({ heads: 0, contacts: 0, participants: 0, state: "none" });
    const second = await report(f.otherCoordinator.token);
    expect(second.body.centers.map((c: { id: number }) => c.id)).toContain(f.otherCenter);
    expect(second.body.centers.map((c: { id: number }) => c.id)).not.toContain(f.center);
    expect((await report(f.coordinator.token, `&provinceId=${f.otherProvince}`)).body.centers).toEqual([]);
    expect((await report(f.teacher.token)).status).toBe(403);
  });

  it("combines location, cycle, module and state without hiding offered modules at an empty center", async () => {
    const f = await fixture();
    const island = await createIsland(f.province);
    await db.update(centersTable).set({ islandId: island }).where(eq(centersTable.id, f.empty));
    const [cycle] = await db.insert(cyclesTable).values({ name: `Ciclo ficticio ${f.empty}` }).returning();
    const [module] = await db.insert(modulesTable).values({ name: "Módulo ficticio FP Adaptada", cycleId: cycle.id, cycleName: cycle.name }).returning();
    await db.insert(trainingOfferTable).values({ centerId: f.empty, cycleId: cycle.id, cycleName: cycle.name, schoolYear: year });
    const result = await report(f.coordinator.token,
      `&provinceId=${f.province}&islandId=${island}&centerId=${f.empty}&cycleId=${cycle.id}&moduleId=${module.id}&state=none`);
    expect(result.status).toBe(200);
    expect(result.body.centers.map((c: { id: number }) => c.id)).toEqual([f.empty]);
    expect(metric(result.body, "modulesWith")).toBe(0);
    expect(metric(result.body, "modulesWithout")).toBe(1);
    expect((await report(f.coordinator.token, `&municipalityId=2147483647&centerId=${f.empty}`)).body.centers).toEqual([]);
  });

  it("distinguishes a sole teacher, explicit family liaison and head without granting a role", async () => {
    const f = await fixture();
    const grant = { schoolYear: year, centerId: f.center, userId: f.teacher.user.id,
      capacity: "sole_teacher", authorization: "Autorización ficticia del centro", authorized: true };
    const before = f.teacher.user;
    expect((await request(app).put("/api/onboarding/contact").set(authHeader(f.coordinator.token)).send(grant)).status).toBe(204);
    const result = await report(f.coordinator.token, `&centerId=${f.center}`);
    expect(result.body.centers[0]).toMatchObject({ heads: 0, contacts: 1, state: "none" });
    expect(result.body.centers[0].people[0]).toMatchObject({ complete: false, contactCapacity: "sole_teacher" });
    const [after] = await db.select().from(usersTable).where(eq(usersTable.id, before.id));
    expect(after).toMatchObject({ role: before.role, tokenVersion: before.tokenVersion, sessionNonce: before.sessionNonce });
    expect((await request(app).put("/api/onboarding/contact").set(authHeader(f.otherCoordinator.token)).send(grant)).status).toBe(404);
    expect((await request(app).put("/api/onboarding/contact").set(authHeader(f.coordinator.token))
      .send({ ...grant, userId: f.otherTeacher.user.id })).status).toBe(404);
    expect((await request(app).put("/api/onboarding/contact").set(authHeader(f.coordinator.token))
      .send({ ...grant, capacity: "adapted_fp" })).status).toBe(204);
    expect((await report(f.coordinator.token, `&centerId=${f.center}`)).body.centers[0].people[0])
      .toMatchObject({ role: "teacher", contactCapacity: "adapted_fp" });
    expect((await request(app).put("/api/onboarding/contact").set(authHeader(f.coordinator.token))
      .send({ ...grant, authorized: false })).status).toBe(204);
    expect((await report(f.coordinator.token, `&centerId=${f.center}`)).body.centers[0].contacts).toBe(0);
  });

  it("counts participants and profiles uniquely with duplicate assignments and no teaching declarations", async () => {
    const f = await fixture();
    const [m] = await db.insert(modulesTable).values({ centerId: f.center, name: "Módulo ensayo único" }).returning();
    await db.insert(teachingAssignmentsTable).values([
      { teacherId: f.teacher.user.id, moduleId: m.id, centerId: f.center, schoolYear: year },
      { teacherId: f.teacher.user.id, moduleId: m.id, centerId: f.center, schoolYear: year },
    ]);
    let r = await report(f.coordinator.token, `&centerId=${f.center}`);
    expect(r.status).toBe(200);
    expect(metric(r.body, "teachers")).toBe(1);
    expect(metric(r.body, "modulesWith")).toBe(1);
    expect(r.body.centers[0]).toMatchObject({ participants: 1, state: "incomplete" });
    await db.insert(teacherYearConfirmationsTable).values({
      teacherId: f.teacher.user.id, schoolYear: year, centerId: f.center,
      status: "confirmed", deadline: new Date(), confirmedAt: new Date(),
    });
    r = await report(f.coordinator.token, `&centerId=${f.center}`);
    expect(r.body.centers[0].state).toBe("incorporated");
    expect(metric(r.body, "complete")).toBe(1);
  });

  it("counts multiuse invitation codes with overlap, excludes legacy year-unknown codes", async () => {
    const f = await fixture();
    const base = { role: "teacher" as const, centerId: f.center, provinceId: f.province, schoolYear: year };
    await db.insert(invitationsTable).values([
      { ...base, code: generateInvitationCode(), maxUses: null, usedCount: 3, expiresAt: new Date(Date.now()+86400000) },
      { ...base, code: generateInvitationCode(), maxUses: 2, usedCount: 1, expiresAt: new Date(Date.now()-86400000) },
      { ...base, code: generateInvitationCode(), maxUses: 1, usedCount: 1, status: "used", expiresAt: new Date(Date.now()+86400000) },
      { ...base, schoolYear: null, code: generateInvitationCode(), expiresAt: new Date(Date.now()+86400000) },
    ]);
    const r = await report(f.coordinator.token, `&centerId=${f.center}`);
    expect(metric(r.body, "invitationsPending")).toBe(1);
    expect(metric(r.body, "invitationsUsed")).toBe(3);
    expect(metric(r.body, "invitationsExpired")).toBe(1);
  });

  it("previews without sending, deduplicates, requires confirmation and atomically prevents simultaneous sends", async () => {
    const f = await fixture();
    const draft = await preview(f.coordinator.token, [f.center, f.center, f.empty]);
    expect(draft.status).toBe(201);
    expect(draft.body).toMatchObject({ status: "draft", deliveries: [{ userId: f.teacher.user.id, status: "preview" }] });
    expect(sendEmail).not.toHaveBeenCalled();
    expect((await request(app).post(`/api/onboarding/reminders/${draft.body.id}`).set(authHeader(f.coordinator.token)).send({})).status).toBe(400);
    const responses = await Promise.all([confirm(f.coordinator.token, draft.body.id), confirm(f.coordinator.token, draft.body.id)]);
    expect(responses.map((r) => r.status).sort()).toEqual([200,409]);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(vi.mocked(sendEmail).mock.calls[0][0].html).toContain("&lt;script&gt;");
    const result = await request(app).get(`/api/onboarding/reminders/${draft.body.id}`).set(authHeader(f.coordinator.token));
    expect(result.body.deliveries[0].status).toBe("accepted");
    expect((await request(app).get(`/api/onboarding/reminders/${draft.body.id}`).set(authHeader(f.otherCoordinator.token))).status).toBe(404);
  });

  it("never uses directory email, rejects out-of-scope centers and records transport failure truthfully", async () => {
    const f = await fixture();
    await db.update(centersTable).set({ email: "no-autorizado@example.test" }).where(eq(centersTable.id, f.empty));
    expect((await preview(f.coordinator.token, [f.empty])).body.deliveries).toEqual([]);
    expect((await preview(f.coordinator.token, [f.otherCenter])).status).toBe(403);
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error("simulated transport failure"));
    const draft = await preview(f.coordinator.token, [f.center]);
    const sent = await confirm(f.coordinator.token, draft.body.id);
    expect(sent.status).toBe(200);
    expect(sent.body.deliveries[0].status).toBe("failed");
    expect((await confirm(f.coordinator.token, draft.body.id)).status).toBe(409);
  });

  it("revalidates recipient status and email after preview, and hides operations after scope transfer", async () => {
    const f = await fixture();
    const draft = await preview(f.coordinator.token, [f.center]);
    await db.update(usersTable).set({ status: "inactive" }).where(eq(usersTable.id, f.teacher.user.id));
    const sent = await confirm(f.coordinator.token, draft.body.id);
    expect(sent.body.deliveries[0].status).toBe("skipped");
    expect(sendEmail).not.toHaveBeenCalled();
    await db.update(centersTable).set({ provinceId: f.otherProvince }).where(eq(centersTable.id, f.center));
    expect((await request(app).get(`/api/onboarding/reminders/${draft.body.id}`).set(authHeader(f.coordinator.token))).status).toBe(403);
  });

  it("revalidates revoked liaison authorization for a family lead who declares no teaching", async () => {
    const f = await fixture();
    await db.insert(teacherYearConfirmationsTable).values({
      teacherId: f.teacher.user.id, schoolYear: year, centerId: f.center,
      status: "confirmed", doesNotTeach: true, deadline: new Date(), confirmedAt: new Date(),
    });
    const contact = { schoolYear: year, centerId: f.center, userId: f.teacher.user.id,
      capacity: "family_lead", authorization: "Acuerdo ficticio de interlocución", authorized: true };
    expect((await request(app).put("/api/onboarding/contact").set(authHeader(f.coordinator.token)).send(contact)).status).toBe(204);
    const r = await report(f.coordinator.token, `&centerId=${f.center}`);
    expect(r.body.centers[0]).toMatchObject({ participants: 0, contacts: 1, state: "none" });
    expect(r.body.centers[0].people[0]).toMatchObject({ complete: true, confirmed: true });
    const draft = await preview(f.coordinator.token, [f.center]);
    expect(draft.body.deliveries).toHaveLength(1);
    await request(app).put("/api/onboarding/contact").set(authHeader(f.coordinator.token)).send({ ...contact, authorized: false });
    const sent = await confirm(f.coordinator.token, draft.body.id);
    expect(sent.body.deliveries[0].status).toBe("skipped");
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it("restricts a head to their own center and reports unconfigured transport as pending", async () => {
    const f = await fixture();
    const head = await createUser({ role: "department_head", provinceId: f.province, centerId: f.center });
    const r = await report(head.token);
    expect(r.status).toBe(200);
    expect(r.body.centers.map((c: { id: number }) => c.id)).toEqual([f.center]);
    expect(r.body.centers[0].heads).toBe(1);
    expect((await preview(head.token, [f.empty])).status).toBe(403);
    vi.mocked(sendEmail).mockResolvedValueOnce({ sent: false, pending: true });
    const draft = await preview(head.token, [f.center]);
    const sent = await confirm(head.token, draft.body.id);
    expect(sent.body.deliveries[0].status).toBe("pending");
  });

  it("keeps advisory dates configurable without blocking late registration or changing sessions", async () => {
    const admin = await createUser({ role: "superadmin" });
    const f = await fixture();
    const before = await db.select().from(usersTable).where(eq(usersTable.id, f.teacher.user.id));
    expect((await request(app).put("/api/onboarding/reference").set(authHeader(admin.token))
      .send({ schoolYear: year, referenceDate: "2000-01-01" })).status).toBe(204);
    expect((await request(app).put("/api/onboarding/reference").set(authHeader(admin.token))
      .send({ schoolYear: year, referenceDate: "2027-02-30" })).status).toBe(400);
    expect((await request(app).put("/api/onboarding/reference").set(authHeader(f.coordinator.token))
      .send({ schoolYear: year, referenceDate: null })).status).toBe(403);
    const [invite] = await db.insert(invitationsTable).values({
      role: "teacher", schoolYear: year, code: generateInvitationCode(), centerId: f.center,
      provinceId: f.province, expiresAt: new Date(Date.now()+86400000),
    }).returning();
    const registered = await request(app).post("/api/auth/register").send({
      token: invite.code, name: "Alta tardía ficticia", email: `late-${f.center}@example.test`,
      password: DEFAULT_PASSWORD, termsAccepted: true, privacyAcknowledged: true, legalVersion: "2026-10-21",
    });
    expect(registered.status).toBe(200);
    expect(registered.body.user.status).toBe("active");
    expect(await db.select().from(usersTable).where(eq(usersTable.id, f.teacher.user.id))).toEqual(before);
    await db.update(onboardingYearsTable).set({ referenceDate: "2027-01-31" }).where(eq(onboardingYearsTable.schoolYear, year));
  });
});
