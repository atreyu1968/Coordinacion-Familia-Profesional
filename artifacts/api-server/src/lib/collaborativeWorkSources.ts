import { and, desc, eq, inArray, isNull, ne, or, sql, type SQL } from "drizzle-orm";
import {
  db, forumThreadsTable, forumPostsTable, forumThreadReadsTable,
  forumAgreementsTable, forumAgreementPositionsTable, forumAgreementRevisionsTable,
  resourcesTable, resourceCurriculumTable, wikiPagesTable,
  meetingsTable, announcementsTable, chatGroupsTable, chatGroupMembersTable, type User,
  moduleWorkPlansTable, moduleWorkTasksTable, moduleWorkParticipantsTable,
} from "@workspace/db";
import type { CollaborativeWorkItem } from "@workspace/api-zod";
import { callerCanSeeMeeting } from "../routes/meetings";
import { workspace } from "../routes/forumAgreements";
import { loadPage } from "../routes/nativeWiki";
import { canReadResourceCenter, authorizedCurriculumResources } from "./resourceCurriculumAccess";
import { getViewerContext, isInAudience, canManageAudience } from "./audience";
import { workVisible, workCanOrganize } from "./moduleWorkAccess";

type Item = CollaborativeWorkItem;
type Reader = (user: User, moduleIds: number[], year: string | null) => Promise<Item[]>;
// Bound work independently of response pagination. Fail explicitly, never
// describe a truncated scan as zero activity or leak a pre-ACL total.
const SCAN_LIMIT = 5000;
function checked<T>(rows: T[]): T[] {
  if (rows.length > SCAN_LIMIT) throw new Error("Activity scan limit exceeded; open the source section");
  return rows;
}
function duringYear(column: unknown, year: string | null): SQL {
  const match = /^(\d{4})[/-](\d{4})$/.exec(year ?? "");
  if (year == null) return sql`false`;
  if (!match || Number(match[2]) !== Number(match[1]) + 1)
    throw new Error("El curso activo no define un intervalo anual reconocible; no se puede filtrar este origen por fecha");
  return sql`${column} >= ${`${match[1]}-09-01T00:00:00Z`}::timestamptz
    and ${column} < ${`${match[2]}-09-01T00:00:00Z`}::timestamptz`;
}
const idsOrNone = (ids: number[]) => ids.length ? ids : [-1];
const threadHref = (moduleId: number, id: number) => `/foros?module=${moduleId}&thread=${id}`;
const threadMobile = (id: number) => `/foros/tema/${id}`;

const forums: Reader = async (user, ids, year) => {
  if (!ids.length) return [];
  const rows = checked(await db.select({
    id: forumThreadsTable.id, title: forumThreadsTable.title,
    moduleId: forumThreadsTable.moduleId, date: forumThreadsTable.lastPostAt,
    unread: sql<boolean>`exists (select 1 from ${forumPostsTable} p
      where p.thread_id = ${sql.raw('"forum_threads"."id"')} and p.deleted_at is null
      and p.author_id is distinct from ${user.id}
      and p.created_at > coalesce((select r.last_read_at from ${forumThreadReadsTable} r
        where r.user_id = ${user.id} and r.thread_id = ${sql.raw('"forum_threads"."id"')}), '1970-01-01'::timestamptz))`,
  }).from(forumThreadsTable).where(and(inArray(forumThreadsTable.moduleId, ids),
    isNull(forumThreadsTable.deletedAt), duringYear(forumThreadsTable.lastPostAt, year)))
    .orderBy(desc(forumThreadsTable.lastPostAt), desc(forumThreadsTable.id)).limit(SCAN_LIMIT + 1));
  return rows.map(r => ({ id: `thread:${r.id}`, title: r.title, moduleId: r.moduleId,
    occurredAt: r.date, state: r.unread ? "new" : "read",
    href: threadHref(r.moduleId, r.id), mobileHref: threadMobile(r.id) }));
};

const consultations: Reader = async (user, ids) => {
  if (!ids.length) return [];
  const rows = checked(await db.select({ agreement: forumAgreementsTable, title: forumThreadsTable.title })
    .from(forumAgreementsTable).innerJoin(forumThreadsTable, eq(forumThreadsTable.id, forumAgreementsTable.threadId))
    .where(and(inArray(forumAgreementsTable.moduleId, ids), isNull(forumThreadsTable.deletedAt),
      eq(forumAgreementsTable.status, "consulta"),
      sql`${forumAgreementsTable.electorateIds} @> ${JSON.stringify([user.id])}::jsonb`,
      sql`not exists (select 1 from ${forumAgreementPositionsTable} p
        where p.agreement_id = ${forumAgreementsTable.id} and p.version = ${forumAgreementsTable.version}
        and p.user_id = ${user.id})`)).limit(SCAN_LIMIT + 1));
  const result: Item[] = [];
  for (const { agreement: a, title } of rows) {
    // Exactly the live eligibility of the destination, including reviewed
    // curriculum, current census, center and revocations.
    if (!(await workspace(a.threadId, a.moduleId, user)).canPosition) continue;
    result.push({ id: `consultation:${a.id}`, title: `Responder consulta: ${title}`,
      moduleId: a.moduleId, occurredAt: a.updatedAt, state: "pending",
      href: threadHref(a.moduleId, a.threadId), mobileHref: threadMobile(a.threadId) });
  }
  return result;
};

const groups: Reader = async (user, ids) => {
  const rows = checked(await db.select({ group: chatGroupsTable }).from(chatGroupsTable)
    .innerJoin(chatGroupMembersTable, eq(chatGroupMembersTable.groupId, chatGroupsTable.id))
    .where(and(eq(chatGroupMembersTable.userId, user.id), isNull(chatGroupMembersTable.hiddenAt),
      ne(chatGroupsTable.type, "direct"),
      or(isNull(chatGroupsTable.moduleId), inArray(chatGroupsTable.moduleId, idsOrNone(ids)))))
    .orderBy(desc(chatGroupsTable.lastMessageAt), desc(chatGroupsTable.id)).limit(SCAN_LIMIT + 1));
  return rows.map(({ group: g }) => ({ id: `group:${g.id}`, title: g.name, state: "recent",
    occurredAt: g.lastMessageAt ?? g.createdAt, moduleId: g.moduleId,
    href: `/chat?grupo=${g.id}`, mobileHref: `/chat/${g.id}` }));
};

function moduleAudienceVisible(row: { moduleId: number | null; audienceType: string; audienceIds: number[] }, ids: number[]) {
  if (row.moduleId != null) return ids.includes(row.moduleId);
  return row.audienceType !== "module" || row.audienceIds.some(id => ids.includes(id));
}

const meetings: Reader = async (user, ids, year) => {
  const ctx = await getViewerContext(user);
  const rows = checked(await db.select().from(meetingsTable).where(and(isNull(meetingsTable.deletedAt),
    duringYear(sql`coalesce(${meetingsTable.scheduledAt}, ${meetingsTable.createdAt})`, year)))
    .orderBy(desc(meetingsTable.createdAt), desc(meetingsTable.id)).limit(SCAN_LIMIT + 1));
  const result: Item[] = [];
  for (const r of rows) if (moduleAudienceVisible(r, ids) && await callerCanSeeMeeting(user, ctx, r)) result.push({
    id: `meeting:${r.id}`, title: r.title, state: "recent", moduleId: r.moduleId,
    occurredAt: r.scheduledAt ?? r.createdAt, href: `/videoconferencias?aviso=${r.id}`,
  });
  return result;
};

const notices: Reader = async (user, ids, year) => {
  const ctx = await getViewerContext(user);
  const rows = checked(await db.select({
    id: announcementsTable.id, title: announcementsTable.title, authorId: announcementsTable.authorId,
    audienceType: announcementsTable.audienceType, audienceIds: announcementsTable.audienceIds,
    moduleId: announcementsTable.moduleId, createdAt: announcementsTable.createdAt,
  }).from(announcementsTable).where(and(isNull(announcementsTable.deletedAt), duringYear(announcementsTable.createdAt, year)))
    .orderBy(desc(announcementsTable.createdAt), desc(announcementsTable.id)).limit(SCAN_LIMIT + 1));
  const result: Item[] = [];
  for (const r of rows) if (moduleAudienceVisible(r, ids) && (r.authorId === user.id || isInAudience(r.audienceType, r.audienceIds, ctx) ||
    await canManageAudience(user, r.audienceType, r.audienceIds))) result.push({
    id: `notice:${r.id}`, title: r.title, state: "recent", occurredAt: r.createdAt, moduleId: r.moduleId,
    href: `/anuncios?aviso=${r.id}`,
  });
  return result;
};

const resources: Reader = async (user, ids, year) => {
  if (!ids.length) return [];
  const rows = checked(await db.select({ resource: resourcesTable }).from(resourcesTable)
    .leftJoin(resourceCurriculumTable, eq(resourceCurriculumTable.resourceId, resourcesTable.id))
    .where(and(isNull(resourcesTable.deletedAt), duringYear(resourcesTable.createdAt, year),
      or(inArray(resourcesTable.moduleId, ids), inArray(resourceCurriculumTable.moduleId, ids))))
    .orderBy(desc(resourcesTable.createdAt), desc(resourcesTable.id)).limit(SCAN_LIMIT + 1));
  const scoped = [];
  for (const { resource } of rows) if (await canReadResourceCenter(resource, user)) scoped.push(resource);
  const visible = await authorizedCurriculumResources(scoped, user);
  return visible.map(r => ({ id: `resource:${r.id}`, title: r.title, state: "recent",
    moduleId: r.curriculum?.moduleId ?? r.moduleId, occurredAt: r.createdAt,
    href: `/recursos?aviso=${r.id}` }));
};

const references: Reader = async (user, ids, year) => {
  if (!ids.length) return [];
  const rows = checked(await db.select({
    id: wikiPagesTable.id, title: wikiPagesTable.title, moduleId: forumAgreementsTable.moduleId,
    date: forumAgreementRevisionsTable.createdAt,
  }).from(forumAgreementRevisionsTable)
    .innerJoin(forumAgreementsTable, eq(forumAgreementsTable.id, forumAgreementRevisionsTable.agreementId))
    .innerJoin(wikiPagesTable, eq(wikiPagesTable.id, forumAgreementRevisionsTable.publishedPageId))
    .innerJoin(forumThreadsTable, eq(forumThreadsTable.id, forumAgreementsTable.threadId))
    .where(and(inArray(forumAgreementsTable.moduleId, ids), isNull(wikiPagesTable.deletedAt),
      isNull(forumThreadsTable.deletedAt), duringYear(forumAgreementRevisionsTable.createdAt, year)))
    .orderBy(desc(forumAgreementRevisionsTable.createdAt)).limit(SCAN_LIMIT + 1));
  const seen = new Set<number>(), result: Item[] = [];
  for (const r of rows) {
    if (seen.has(r.id) || !await loadPage(r.id, user)) continue;
    seen.add(r.id);
    result.push({ id: `reference:${r.id}`, title: r.title, state: "recent", moduleId: r.moduleId,
      occurredAt: r.date, href: `/documentacion?module=${r.moduleId}&page=${r.id}`, mobileHref: `/wiki/${r.id}` });
  }
  return result;
};

const workLabels: Record<string, string> = {
  pending: "Pendiente", preparation: "En preparación", development: "En desarrollo",
  review: "Pendiente de revisión", consultation: "En consulta", finished: "Finalizada",
  postponed: "Aplazada", archived: "Archivada",
};
const workPlans: Reader = async (user, ids, year) => {
  const rows = checked(await db.select().from(moduleWorkPlansTable).where(and(
    inArray(moduleWorkPlansTable.moduleId, idsOrNone(ids)), eq(moduleWorkPlansTable.schoolYear, year ?? ""))).limit(SCAN_LIMIT + 1));
  const result: Item[] = [];
  for (const p of rows) {
    if (!await workVisible(user, p.moduleId)) continue;
    const taskRows = await db.select({ status: moduleWorkTasksTable.status }).from(moduleWorkTasksTable)
      .where(eq(moduleWorkTasksTable.planId, p.id));
    result.push({ id: `plan:${p.id}`, title: `${p.title} · ${p.phase === "confirmed" ? "Confirmado" : "Propuesta"} · ${taskRows.filter(t => t.status === "finished").length}/${taskRows.length} finalizadas`,
      moduleId: p.moduleId, state: p.phase === "proposal" && await workCanOrganize(user, p.moduleId) ? "pending" : "recent",
      occurredAt: p.updatedAt, planPhase: p.phase === "confirmed" ? "Confirmado" : "Propuesta",
      href: `/academica/modulo/${p.moduleId}#plan-trabajo`, mobileHref: `/plan-modulo?moduleId=${p.moduleId}` });
  }
  return result;
};
const workTasks: Reader = async (user, ids, year) => {
  const rows = checked(await db.select({ task: moduleWorkTasksTable, plan: moduleWorkPlansTable })
    .from(moduleWorkTasksTable).innerJoin(moduleWorkPlansTable, eq(moduleWorkPlansTable.id, moduleWorkTasksTable.planId))
    .where(and(inArray(moduleWorkPlansTable.moduleId, idsOrNone(ids)), eq(moduleWorkPlansTable.schoolYear, year ?? "")))
    .limit(SCAN_LIMIT + 1));
  const result: Item[] = [];
  const rights = new Map<number, { visible: boolean; organize: boolean }>();
  for (const { task: t, plan: p } of rows) {
    if (!rights.has(p.moduleId)) rights.set(p.moduleId, {
      visible: await workVisible(user, p.moduleId), organize: await workCanOrganize(user, p.moduleId),
    });
    const right = rights.get(p.moduleId)!;
    if (!right.visible) continue;
    const [own] = await db.select().from(moduleWorkParticipantsTable).where(and(
      eq(moduleWorkParticipantsTable.taskId, t.id), eq(moduleWorkParticipantsTable.userId, user.id),
      isNull(moduleWorkParticipantsTable.leftAt)));
    if (!own && !right.organize) continue;
    const pending = !["finished", "archived"].includes(t.status);
    result.push({ id: `task:${t.id}`, title: t.title, state: pending ? "pending" : "recent",
      moduleId: p.moduleId, occurredAt: p.updatedAt, dueDate: t.dueDate,
      workStatus: workLabels[t.status], planPhase: p.phase === "confirmed" ? "Confirmado" : "Propuesta",
      href: `/academica/modulo/${p.moduleId}#plan-trabajo`, mobileHref: `/plan-modulo?moduleId=${p.moduleId}` });
  }
  return result;
};
export const workSourceReaders: { key: string; label: string; href: string; read: Reader }[] = [
  { key: "work-plans", label: "Planes de tus módulos", href: "/academica", read: workPlans },
  { key: "work-tasks", label: "Tareas asumidas y seguimiento modular", href: "/academica", read: workTasks },
  { key: "consultations", label: "Consultas pendientes de tu respuesta", href: "/foros", read: consultations },
  { key: "forums", label: "Debates del curso", href: "/foros", read: forums },
  { key: "groups", label: "Tus grupos", href: "/chat", read: groups },
  { key: "meetings", label: "Reuniones del curso", href: "/videoconferencias", read: meetings },
  { key: "resources", label: "Recursos del curso", href: "/recursos", read: resources },
  { key: "references", label: "Referencias publicadas del curso", href: "/documentacion", read: references },
  { key: "notices", label: "Avisos del curso", href: "/anuncios", read: notices },
];
