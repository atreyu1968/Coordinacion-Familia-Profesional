import { Router, type IRouter } from "express";
import { eq, and, isNull, desc, or, lt, gt, lte, sql } from "drizzle-orm";
import {
  db,
  invitationsTable,
  centersTable,
} from "@workspace/db";
import {
  ListInvitationsQueryParams,
  ListInvitationsResponse,
  CreateInvitationBody,
  RevokeInvitationParams,
  ResendInvitationParams,
  ResendInvitationResponse,
} from "@workspace/api-zod";
import { requireAuth, requireRole, canInvite, hasScopeOver } from "../middlewares/auth";
import { generateInvitationCode, getAppBaseUrl } from "../lib/auth";
import { toInvitation } from "../lib/mappers";
import { getActiveFamily, getActiveAcademicYear } from "../lib/settings";

const router: IRouter = Router();

router.get("/invitations", requireAuth, requireRole("superadmin", "coordinator", "department_head"), async (req, res): Promise<void> => {
  const query = ListInvitationsQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ message: query.error.message });
    return;
  }

  const filters = [or(isNull(invitationsTable.deletedAt), eq(invitationsTable.status, "revoked"))!];
  if (req.user!.role !== "superadmin") {
    filters.push(eq(invitationsTable.invitedBy, req.user!.id));
  }
  if (query.data.status === "expired") {
    filters.push(eq(invitationsTable.status, "pending"), lte(invitationsTable.expiresAt, new Date()));
  } else if (query.data.status === "pending") {
    filters.push(eq(invitationsTable.status, "pending"), gt(invitationsTable.expiresAt, new Date()));
  } else if (query.data.status) {
    filters.push(eq(invitationsTable.status, query.data.status));
  }

  const rows = await db
    .select()
    .from(invitationsTable)
    .where(and(...filters))
    .orderBy(desc(invitationsTable.createdAt));

  res.json(ListInvitationsResponse.parse(rows.map((row) => ({
    ...toInvitation(row),
    status: row.status === "pending" && row.expiresAt <= new Date() ? "expired" : row.status,
  }))));
});

router.post("/invitations", requireAuth, async (req, res): Promise<void> => {
  const parsed = CreateInvitationBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ message: parsed.error.message });
    return;
  }

  const inviter = req.user!;
  if (!canInvite(inviter.role, parsed.data.role)) {
    res.status(403).json({
      message: "No tienes permiso para invitar a este rol",
    });
    return;
  }

  const isSuper = inviter.role === "superadmin";
  let provinceId: number | null;
  let centerId: number | null;

  if (isSuper) {
    provinceId = parsed.data.provinceId ?? null;
    centerId = parsed.data.centerId ?? null;
    if (centerId != null) {
      const family = await getActiveFamily();
      const [center] = await db.select().from(centersTable).where(and(
        eq(centersTable.id, centerId), isNull(centersTable.deletedAt),
        sql`${centersTable.families} @> ${JSON.stringify([family])}::jsonb`,
      ));
      if (!center) {
        res.status(400).json({ message: "Centro no disponible" });
        return;
      }
      provinceId = center.provinceId;
    }
  } else if (inviter.role === "coordinator") {
    // Tenant boundary: province is forced to the coordinator's own province.
    provinceId = inviter.provinceId ?? null;
    if (provinceId == null) {
      res.status(403).json({ message: "Tu cuenta necesita una provincia asignada para crear invitaciones" });
      return;
    }
    // A center may be targeted but must belong to the coordinator's province.
    if (parsed.data.centerId != null) {
      const family = await getActiveFamily();
      const [center] = await db
        .select()
        .from(centersTable)
        .where(
          and(
            eq(centersTable.id, parsed.data.centerId),
            isNull(centersTable.deletedAt),
            sql`${centersTable.families} @> ${JSON.stringify([family])}::jsonb`,
          ),
        );
      if (!center || center.provinceId !== provinceId) {
        res.status(403).json({ message: "Centro fuera de tu ámbito" });
        return;
      }
      centerId = center.id;
    } else {
      centerId = null;
    }
  } else {
    // department_head: scope is fully forced to the inviter's own center.
    provinceId = inviter.provinceId ?? null;
    centerId = inviter.centerId ?? null;
    if (centerId == null) {
      res.status(403).json({ message: "Tu cuenta necesita un centro asignado para crear invitaciones" });
      return;
    }
    const family = await getActiveFamily();
    const [center] = await db.select().from(centersTable).where(and(
      eq(centersTable.id, centerId), isNull(centersTable.deletedAt),
      sql`${centersTable.families} @> ${JSON.stringify([family])}::jsonb`,
    ));
    if (!center) {
      res.status(403).json({ message: "Tu centro ya no está disponible para crear invitaciones" });
      return;
    }
    provinceId = center.provinceId;
  }

  const code = generateInvitationCode();
  const hours = parsed.data.expiresInHours ?? 72;
  const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

  const [invitation] = await db
    .insert(invitationsTable)
    .values({
      code,
      email: null,
      name: null,
      role: parsed.data.role,
      provinceId,
      centerId,
      status: "pending",
      maxUses: parsed.data.maxUses === undefined ? 1 : parsed.data.maxUses,
      invitedBy: inviter.id,
      schoolYear: await getActiveAcademicYear(),
      expiresAt,
    })
    .returning();

  const inviteUrl = `${getAppBaseUrl()}/register?token=${code}`;

  res.status(201).json({
    invitation: toInvitation(invitation),
    inviteUrl,
  });
});

router.delete("/invitations/:id", requireAuth, async (req, res): Promise<void> => {
  const params = RevokeInvitationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ message: params.error.message });
    return;
  }

  const [invitation] = await db
    .select()
    .from(invitationsTable)
    .where(
      and(
        eq(invitationsTable.id, params.data.id),
        isNull(invitationsTable.deletedAt),
      ),
    );

  if (!invitation) {
    res.status(404).json({ message: "Invitación no encontrada" });
    return;
  }

  const caller = req.user!;
  if (!canInvite(caller.role, invitation.role)) {
    res.status(403).json({ message: "No tienes permiso para gestionar este rol" });
    return;
  }
  const canManage =
    caller.role === "superadmin" ||
    invitation.invitedBy === caller.id ||
    hasScopeOver(caller, invitation);
  if (!canManage) {
    res.status(403).json({ message: "Permiso denegado" });
    return;
  }

  await db
    .update(invitationsTable)
    .set({ status: "revoked", deletedAt: new Date() })
    .where(eq(invitationsTable.id, params.data.id));

  res.sendStatus(204);
});

router.post("/invitations/:id/resend", requireAuth, async (req, res): Promise<void> => {
  const params = ResendInvitationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ message: params.error.message });
    return;
  }

  const [invitation] = await db
    .select()
    .from(invitationsTable)
    .where(
      and(
        eq(invitationsTable.id, params.data.id),
        isNull(invitationsTable.deletedAt),
      ),
    );

  if (!invitation) {
    res.status(404).json({ message: "Invitación no encontrada" });
    return;
  }

  const caller = req.user!;
  if (!canInvite(caller.role, invitation.role)) {
    res.status(403).json({ message: "No tienes permiso para gestionar este rol" });
    return;
  }
  const canManage =
    caller.role === "superadmin" ||
    invitation.invitedBy === caller.id ||
    hasScopeOver(caller, invitation);
  if (!canManage) {
    res.status(403).json({ message: "Permiso denegado" });
    return;
  }

  if (invitation.status === "used" || (invitation.maxUses !== null && invitation.usedCount >= invitation.maxUses)) {
    res.status(409).json({ message: "La invitación ya ha sido utilizada" });
    return;
  }
  if (invitation.status === "revoked") {
    res.status(409).json({ message: "La invitación ha sido revocada" });
    return;
  }

  // Renew: extend the expiry by 72h and keep it pending so the code stays shareable.
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);
  const [renewed] = await db
    .update(invitationsTable)
    .set({ expiresAt })
    .where(and(
      eq(invitationsTable.id, invitation.id),
      eq(invitationsTable.status, "pending"),
      isNull(invitationsTable.deletedAt),
      or(isNull(invitationsTable.maxUses), lt(invitationsTable.usedCount, invitationsTable.maxUses)),
    ))
    .returning();
  if (!renewed) {
    res.status(409).json({ message: "La invitación ya no está disponible" });
    return;
  }

  const inviteUrl = `${getAppBaseUrl()}/register?token=${renewed.code}`;

  res.json(
    ResendInvitationResponse.parse({
      invitation: toInvitation(renewed),
      inviteUrl,
    }),
  );
});

export default router;
