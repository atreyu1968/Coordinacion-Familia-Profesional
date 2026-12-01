import { and, eq, isNull, sql } from "drizzle-orm";
import { db, usersTable, modulesTable, moduleWorkPlansTable, moduleWorkDelegationsTable, type User } from "@workspace/db";
import { isModuleCoordinator, isModuleForumModerator } from "../middlewares/auth";
import { moduleVisibleById } from "../routes/forums";
import { getActiveAcademicYear, getActiveFamily } from "./settings";
import { moduleFamilyFilter } from "./familyCatalog";
import { hasTeachingModuleAccess } from "./teachingModuleAccess";

export class WorkError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function currentWorkUser(id: number) {
  const [user] = await db.select().from(usersTable).where(and(
    eq(usersTable.id, id), eq(usersTable.status, "active"), isNull(usersTable.deletedAt)));
  return user;
}
export async function workVisible(user: User, moduleId: number) {
  if (await getActiveFamily() !== "Administración y Gestión") return false;
  const [module] = await db.select().from(modulesTable).where(and(
    eq(modulesTable.id, moduleId), isNull(modulesTable.deletedAt), moduleFamilyFilter("Administración y Gestión")));
  if (!module || !await moduleVisibleById(user, moduleId)) return false;
  // Ordinary stale memberships/assignments from a former center never confer access.
  if (user.role === "teacher" && !await isModuleCoordinator(user.id, moduleId)
    && !await isModuleForumModerator(user.id, moduleId)) return hasTeachingModuleAccess(user, moduleId);
  return true;
}
export async function workCanConfirm(user: User, moduleId: number) {
  return await workVisible(user, moduleId)
    && (user.role === "superadmin" || await isModuleCoordinator(user.id, moduleId));
}
export async function workCanOrganize(user: User, moduleId: number) {
  if (!await workVisible(user, moduleId)) return false;
  if (await workCanConfirm(user, moduleId) || await isModuleForumModerator(user.id, moduleId)) return true;
  return workHasDelegatedOrganization(user, moduleId);
}
// Accepted, time-bounded plan delegation only. A forum moderator's ordinary
// designation must not implicitly replace the existing synthesis editor list.
export async function workHasDelegatedOrganization(user: User, moduleId: number) {
  if (!await workVisible(user, moduleId)) return false;
  const year = await getActiveAcademicYear();
  const delegations = await db.select({ delegation: moduleWorkDelegationsTable })
    .from(moduleWorkDelegationsTable)
    .innerJoin(moduleWorkPlansTable, eq(moduleWorkPlansTable.id, moduleWorkDelegationsTable.planId))
    .where(and(eq(moduleWorkPlansTable.moduleId, moduleId),
      eq(moduleWorkPlansTable.schoolYear, year ?? ""), eq(moduleWorkDelegationsTable.userId, user.id),
      isNull(moduleWorkDelegationsTable.revokedAt),
      sql`${moduleWorkDelegationsTable.acceptedAt} is not null`,
      sql`${moduleWorkDelegationsTable.startsAt} <= now()`, sql`${moduleWorkDelegationsTable.endsAt} > now()`));
  for (const { delegation } of delegations) {
    const grantor = await currentWorkUser(delegation.grantorId);
    if (grantor && await workCanConfirm(grantor, moduleId)) return true;
  }
  return false;
}
export async function requireWorkAccess(userId: number, moduleId: number) {
  const user = await currentWorkUser(userId);
  if (!user || !await workVisible(user, moduleId)) throw new WorkError(403, "Ya no tienes acceso a este módulo.");
  const year = await getActiveAcademicYear();
  if (!year) throw new WorkError(409, "Selecciona un curso académico activo antes de organizar el plan.");
  return { user, year };
}
