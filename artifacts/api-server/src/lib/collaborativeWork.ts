import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  db, modulesTable, centersTable, teachingAssignmentsTable, moduleMembershipsTable,
  usersTable, type User,
} from "@workspace/db";
import type { CollaborativeWorkModule } from "@workspace/api-zod";
import { resolveReadScope } from "../middlewares/auth";
import { moduleVisibleById } from "../routes/forums";
import { assignedTeachingModuleIds } from "./teachingModuleAccess";
import { moduleFamilyFilter } from "./familyCatalog";

export const WORK_FAMILY = "Administración y Gestión";
export const WORK_PAGE_SIZE = 12;

/** Current assignments, not enrollment rows, define people and unique centers.
 * Management context does not grant access to the underlying conversations. */
export async function workModules(user: User, year: string | null) {
  const scope = resolveReadScope(user);
  const assignmentRows = year ? await db.select({
    moduleId: teachingAssignmentsTable.moduleId, teacherId: teachingAssignmentsTable.teacherId,
    centerId: centersTable.id, provinceId: centersTable.provinceId,
  }).from(teachingAssignmentsTable)
    .innerJoin(centersTable, eq(centersTable.id, teachingAssignmentsTable.centerId))
    .innerJoin(usersTable, eq(usersTable.id, teachingAssignmentsTable.teacherId))
    .where(and(
      eq(teachingAssignmentsTable.schoolYear, year), isNull(teachingAssignmentsTable.deletedAt),
      isNull(centersTable.deletedAt), isNull(usersTable.deletedAt), eq(usersTable.status, "active"),
      sql`${centersTable.families} @> ${JSON.stringify([WORK_FAMILY])}::jsonb`,
      // Stale assignments in a previous profile center must not count.
      sql`${teachingAssignmentsTable.centerId} = case when ${usersTable.role} = 'teacher'
        then ${usersTable.centerId} else coalesce(${usersTable.teachingCenterId}, ${usersTable.centerId}) end`,
    )) : [];
  const memberships = await db.select({
    moduleId: moduleMembershipsTable.moduleId, userId: moduleMembershipsTable.userId,
    role: moduleMembershipsTable.role, moderator: moduleMembershipsTable.forumModerator,
    name: usersTable.name,
  }).from(moduleMembershipsTable).innerJoin(usersTable, eq(usersTable.id, moduleMembershipsTable.userId))
    .where(and(isNull(moduleMembershipsTable.deletedAt), isNull(usersTable.deletedAt), eq(usersTable.status, "active")));
  const ownAssigned = year ? await assignedTeachingModuleIds(user, WORK_FAMILY, year) : [];
  const ownIds = new Set(ownAssigned.map(r => r.moduleId));
  const contextRows = assignmentRows.filter(r =>
    user.role === "superadmin" ||
    user.role === "coordinator" && scope.kind === "province" && r.provinceId === scope.provinceId ||
    user.role === "department_head" && scope.kind === "center" && r.centerId === scope.centerId ||
    ownIds.has(r.moduleId));
  const moduleIds = new Set(contextRows.map(r => r.moduleId));
  for (const m of memberships) if (m.userId === user.id && (m.role === "coordinator" || m.moderator)) moduleIds.add(m.moduleId);
  const rows = moduleIds.size ? await db.select().from(modulesTable)
    .where(and(inArray(modulesTable.id, [...moduleIds]), isNull(modulesTable.deletedAt), moduleFamilyFilter(WORK_FAMILY)))
    .orderBy(asc(modulesTable.name), asc(modulesTable.id)) : [];
  const forumIds: number[] = [];
  const cards: CollaborativeWorkModule[] = [];
  for (const m of rows) {
    const canRead = await moduleVisibleById(user, m.id);
    const academicAccess = ownIds.has(m.id) || user.role === "superadmin" ||
      user.role === "coordinator" && (m.centerId == null ||
        scope.kind === "province" && assignmentRows.some(r => r.moduleId === m.id && r.centerId === m.centerId && r.provinceId === scope.provinceId));
    // Center/province context may include a module not personally assigned to a
    // head. In that case show only scoped assignment counts, never forum text.
    if (canRead) forumIds.push(m.id);
    const people = assignmentRows.filter(r => r.moduleId === m.id && (
      user.role === "department_head" ? scope.kind === "center" && r.centerId === scope.centerId :
      user.role === "coordinator" ? scope.kind === "province" && r.provinceId === scope.provinceId : true
    ));
    cards.push({
      id: m.id, code: m.code, name: m.name, cycleName: m.cycleName,
      coordinators: canRead ? [...new Set(memberships.filter(r => r.moduleId === m.id && r.role === "coordinator").map(r => r.name))] : [],
      people: new Set(people.map(r => r.teacherId)).size, centers: new Set(people.map(r => r.centerId)).size,
      links: canRead ? [
        ...(academicAccess ? [{ label: "Módulo y RA/CE", href: `/academica/modulo/${m.id}` }] : []),
        { label: "Foro y acuerdos", href: `/foros?module=${m.id}`, mobileHref: `/foros/modulo/${m.id}` },
        ...(academicAccess ? [{ label: "Espacio", href: `/espacio?module=${m.id}` }] : []),
        { label: "Recursos", href: `/recursos?module=${m.id}` },
        { label: "Documentación", href: `/documentacion?module=${m.id}` },
      ] : [],
    });
  }
  return { cards, forumIds };
}

export function workScopeLabel(user: User) {
  return user.role === "superadmin" ? "Coordinación autonómica" :
    user.role === "coordinator" ? "Tu ámbito territorial" :
    user.role === "department_head" ? "Tu centro · conversaciones según tus permisos" :
    "Tus módulos y grupos";
}
