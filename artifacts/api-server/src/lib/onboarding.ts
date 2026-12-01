import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import {
  db, academicYearsTable, centersTable, usersTable, modulesTable, cyclesTable,
  teachingAssignmentsTable, teacherYearConfirmationsTable, trainingOfferTable,
  invitationsTable, onboardingYearsTable, onboardingContactsTable, type User,
} from "@workspace/db";
import type { GetOnboardingParams, OnboardingReport, OnboardingDelivery } from "@workspace/api-zod";
import { hasScopeOver } from "../middlewares/auth";
import { teachingProfilePredicates, TEACHING_PROFILE_ROLES } from "./teachingProfileAccess";
import { moduleFamilyFilter, cycleFamilyFilter } from "./familyCatalog";
import { getActiveFamily } from "./settings";

export const ONBOARDING_FAMILY = "Administración y Gestión";
export class OnboardingError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export async function assertOnboardingYear(schoolYear: string) {
  if (await getActiveFamily() !== ONBOARDING_FAMILY) {
    throw new OnboardingError(403, "Seguimiento limitado a Administración y Gestión");
  }
  const [year] = await db.select({ id: academicYearsTable.id }).from(academicYearsTable)
    .where(and(eq(academicYearsTable.name, schoolYear), isNull(academicYearsTable.deletedAt)));
  if (!year) throw new OnboardingError(400, "Selecciona un curso académico disponible");
}

export async function onboardingReport(caller: User, query: GetOnboardingParams): Promise<OnboardingReport> {
  await assertOnboardingYear(query.schoolYear);
  const year = query.schoolYear;
  // All related reads share one snapshot. Accounts and assignments are never changed.
  return db.transaction(async (tx) => {
    const allCenters = (await tx.select().from(centersTable).where(and(
      isNull(centersTable.deletedAt),
      sql`${centersTable.families} @> ${JSON.stringify([ONBOARDING_FAMILY])}::jsonb`,
    ))).filter((c) => hasScopeOver(caller, { centerId: c.id, provinceId: c.provinceId }));
    const centerIds = allCenters.map((c) => c.id);
    const scopedIds = centerIds.length ? centerIds : [-1];
    const profile = teachingProfilePredicates(ONBOARDING_FAMILY, year);
    const [people, assignments, confirmations, contacts, offers, modules, cycles, invitations, reference] = await Promise.all([
      tx.select({
        id: usersTable.id, name: usersTable.name, email: usersTable.email, role: usersTable.role,
        centerId: usersTable.centerId, teachingCenterId: usersTable.teachingCenterId,
        complete: profile.complete,
      }).from(usersTable).where(and(
        isNull(usersTable.deletedAt), eq(usersTable.status, "active"),
        inArray(usersTable.role, [...TEACHING_PROFILE_ROLES]),
        // Historical center relationships below are also checked before exposure.
        or(inArray(usersTable.centerId, scopedIds), inArray(usersTable.teachingCenterId, scopedIds),
          inArray(usersTable.id, tx.select({ id: teachingAssignmentsTable.teacherId })
            .from(teachingAssignmentsTable).where(and(eq(teachingAssignmentsTable.schoolYear, year),
              isNull(teachingAssignmentsTable.deletedAt), inArray(teachingAssignmentsTable.centerId, scopedIds)))),
      ))),
      tx.select().from(teachingAssignmentsTable).where(and(
        eq(teachingAssignmentsTable.schoolYear, year), isNull(teachingAssignmentsTable.deletedAt),
        inArray(teachingAssignmentsTable.centerId, scopedIds))),
      tx.select().from(teacherYearConfirmationsTable).where(and(
        eq(teacherYearConfirmationsTable.schoolYear, year), inArray(teacherYearConfirmationsTable.centerId, scopedIds))),
      tx.select().from(onboardingContactsTable).where(and(
        eq(onboardingContactsTable.schoolYear, year), isNull(onboardingContactsTable.revokedAt),
        inArray(onboardingContactsTable.centerId, scopedIds))),
      tx.select().from(trainingOfferTable).where(and(
        isNull(trainingOfferTable.deletedAt), eq(trainingOfferTable.schoolYear, year),
        inArray(trainingOfferTable.centerId, scopedIds))),
      tx.select().from(modulesTable).where(and(
        isNull(modulesTable.deletedAt), moduleFamilyFilter(ONBOARDING_FAMILY))),
      tx.select({ id: cyclesTable.id, name: cyclesTable.name }).from(cyclesTable)
        .where(and(isNull(cyclesTable.deletedAt), cycleFamilyFilter(ONBOARDING_FAMILY))),
      tx.select().from(invitationsTable).where(and(
        isNull(invitationsTable.deletedAt), eq(invitationsTable.schoolYear, year))),
      tx.select().from(onboardingYearsTable).where(eq(onboardingYearsTable.schoolYear, year)),
    ]);
    const cycleIds = new Set(cycles.map((c) => c.id));
    const availableModules = modules.filter((m) => m.centerId == null || centerIds.includes(m.centerId));
    const moduleIds = new Set(availableModules.map((m) => m.id));
    const validAssignments = assignments.filter((a) => {
      const m = availableModules.find((m) => m.id === a.moduleId);
      return m && (m.centerId == null || m.centerId === a.centerId);
    });
    const matchesModule = (id: number) => {
      const m = availableModules.find((m) => m.id === id);
      return Boolean(m && (!query.moduleId || m.id === query.moduleId) &&
        (!query.cycleId || m.cycleId === query.cycleId));
    };
    const matchesOffer = (centerId: number) => {
      if (!query.cycleId && !query.moduleId) return true;
      // Catalog/offer membership, not existing participation: retain zero-teacher centers.
      return offers.some((offer) => offer.centerId === centerId && availableModules.some((m) =>
        matchesModule(m.id) && (m.centerId == null || m.centerId === centerId) &&
        (offer.cycleId != null && m.cycleId != null
          ? offer.cycleId === m.cycleId : offer.cycleName === m.cycleName))) ||
        validAssignments.some((a) => a.centerId === centerId && matchesModule(a.moduleId));
    };
    const rows = allCenters.filter((c) =>
      (!query.provinceId || c.provinceId === query.provinceId) &&
      (!query.islandId || c.islandId === query.islandId) &&
      (!query.municipalityId || c.municipalityId === query.municipalityId) &&
      (!query.centerId || c.id === query.centerId) && matchesOffer(c.id),
    ).map((center) => {
      const centerPeople = people.filter((p) => {
        const personalCenter = p.role === "teacher" ? p.centerId : p.teachingCenterId ?? p.centerId;
        return personalCenter === center.id || (p.role === "department_head" && p.centerId === center.id) ||
          validAssignments.some((a) => a.centerId === center.id && a.teacherId === p.id);
      }).map((p) => {
        const contact = contacts.find((c) => c.centerId === center.id && c.userId === p.id);
        const assigned = validAssignments.some((a) => a.centerId === center.id &&
          a.teacherId === p.id && matchesModule(a.moduleId));
        return {
          id: p.id, name: p.name, email: p.email, role: p.role,
          registeredHead: p.role === "department_head" && p.centerId === center.id,
          complete: Boolean(p.complete),
          confirmed: confirmations.some((c) => c.teacherId === p.id && c.centerId === center.id && c.status === "confirmed"),
          participating: assigned,
          contactCapacity: contact?.capacity ?? null, authorization: contact?.authorization ?? null,
        };
      });
      const participants = centerPeople.filter((p) => p.participating).length;
      const complete = centerPeople.some((p) => p.participating && p.complete && p.confirmed);
      const state = complete ? "incorporated" as const : participants ? "incomplete" as const : "none" as const;
      return {
        id: center.id, name: center.name, provinceId: center.provinceId, islandId: center.islandId,
        municipalityId: center.municipalityId, state, participants,
        heads: centerPeople.filter((p) => p.registeredHead).length,
        contacts: centerPeople.filter((p) => p.contactCapacity != null).length,
        people: centerPeople,
      };
    }).filter((c) => !query.state || query.state === "all" || c.state === query.state);
    const visibleCenterIds = new Set(rows.map((c) => c.id));
    const uniquePeople = new Map(rows.flatMap((c) => c.people).map((p) => [p.id, p]));
    const visibleAssignments = validAssignments.filter((a) => visibleCenterIds.has(a.centerId) &&
      uniquePeople.has(a.teacherId) && matchesModule(a.moduleId));
    const participatingModules = new Set(visibleAssignments.map((a) => a.moduleId));
    // Modules applicable through selected centers' recorded annual offer, or assignment.
    const relevantModules = availableModules.filter((m) => matchesModule(m.id) && (
      visibleAssignments.some((a) => a.moduleId === m.id) ||
      offers.some((o) => visibleCenterIds.has(o.centerId) &&
        (m.centerId == null || m.centerId === o.centerId) &&
        (o.cycleId != null && m.cycleId != null ? o.cycleId === m.cycleId : o.cycleName === m.cycleName))
    ));
    const visibleInvitations = invitations.filter((i) => i.centerId != null
      ? visibleCenterIds.has(i.centerId)
      : !query.islandId && !query.municipalityId && !query.centerId && !query.cycleId && !query.moduleId &&
        (!query.state || query.state === "all") &&
        (caller.role === "superadmin" ? !query.provinceId || i.provinceId === query.provinceId
          : caller.role === "coordinator" && i.provinceId === caller.provinceId &&
            (!query.provinceId || i.provinceId === query.provinceId)));
    const now = new Date();
    const metrics: OnboardingReport["metrics"] = [];
    const add = (key: string, label: string, definition: string, value: number) =>
      metrics.push({ key, label, definition, value });
    add("centers", "Centros en directorio", "Centros vivos de Administración y Gestión del ámbito y filtros seleccionados.", rows.length);
    add("heads", "Con jefatura registrada", "Centro con cuenta activa de jefatura adscrita administrativamente; no presupone jefatura propia.", rows.filter((c) => c.heads > 0).length);
    add("contacts", "Con interlocución autorizada", "Centro con persona relacionada y autorización explícita vigente para el curso; no concede un rol.", rows.filter((c) => c.contacts > 0).length);
    add("registeredCenters", "Con profesorado registrado", "Centro con al menos una cuenta docente activa relacionada; registro no implica participación.", rows.filter((c) => c.people.length > 0).length);
    add("none", "Sin participación", "Centro sin asignaciones docentes válidas a módulos del curso y filtro; puede tener jefatura o interlocución.", rows.filter((c) => c.participants === 0).length);
    add("teachers", "Docentes registrados", "Personas activas únicas relacionadas con centros seleccionados; incluye perfiles de gestión con docencia.", uniquePeople.size);
    add("complete", "Perfil completo", "Personas únicas con centro y provincia válidos, y módulos válidos o declaración confirmada de no docencia en el curso; independiente de confirmación anual.", [...uniquePeople.values()].filter((p) => p.complete).length);
    add("incomplete", "Perfil incompleto", "Docentes registrados que no cumplen la definición de perfil completo.", [...uniquePeople.values()].filter((p) => !p.complete).length);
    add("invitationsPending", "Invitaciones pendientes", "Códigos vinculados explícitamente al curso, vigentes y con plazas disponibles; no personas. Los históricos sin curso no se atribuyen.", visibleInvitations.filter((i) => i.status === "pending" && i.expiresAt > now && (i.maxUses == null || i.usedCount < i.maxUses)).length);
    add("invitationsUsed", "Invitaciones utilizadas", "Códigos del curso con al menos un uso, incluidos multiuso todavía abiertos; puede solaparse con pendientes o caducados.", visibleInvitations.filter((i) => i.usedCount > 0).length);
    add("invitationsExpired", "Invitaciones caducadas", "Códigos pendientes del curso cuya fecha de validez ha pasado; no cuentas caducadas.", visibleInvitations.filter((i) => i.status === "pending" && i.expiresAt <= now).length);
    add("modulesWith", "Módulos con participantes", "Módulos únicos aplicables con asignación válida de persona activa en centros y curso seleccionados.", participatingModules.size);
    add("modulesWithout", "Módulos sin participantes", "Módulos aplicables según oferta registrada para este curso, sin asignaciones válidas; ausencia de oferta no demuestra ausencia de módulos.", relevantModules.filter((m) => !participatingModules.has(m.id)).length);
    return { schoolYear: year, referenceDate: reference[0]?.referenceDate ?? null, metrics,
      centers: rows.sort((a,b) => a.name.localeCompare(b.name)),
      cycles: cycles.filter((c) => cycleIds.has(c.id)),
      modules: availableModules.filter((m) => moduleIds.has(m.id)).map((m) => ({ id: m.id, name: `${m.code ?? ""} ${m.name}`.trim() })) };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export function eligibleOnboardingRecipients(report: OnboardingReport, centerIds: number[], callerId: number) {
  const recipients = new Map<string, OnboardingDelivery>();
  for (const c of report.centers) {
    if (!centerIds.includes(c.id) || c.state === "incorporated") continue;
    for (const p of c.people) {
      const reason = p.contactCapacity ? "Interlocución expresamente autorizada" :
        p.registeredHead ? "Jefatura registrada del centro" :
          (!p.complete || !p.confirmed) ? "Cuenta docente relacionada con incorporación pendiente" : null;
      const email = p.email.trim().toLowerCase();
      if (!reason || p.id === callerId || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) continue;
      if (!recipients.has(email)) recipients.set(email, {
        userId: p.id, centerId: c.id, name: p.name, email, reason, status: "preview",
      });
    }
  }
  return [...recipients.values()];
}
