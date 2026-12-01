import { randomUUID } from "node:crypto";
import { Router, type IRouter } from "express";
import { and, eq } from "drizzle-orm";
import {
  db, onboardingYearsTable, onboardingContactsTable, onboardingOperationsTable,
  onboardingRecipientsTable, usersTable,
} from "@workspace/db";
import {
  GetOnboardingQueryParams, GetOnboardingResponse, SetOnboardingReferenceBody,
  SetOnboardingContactBody, PreviewOnboardingReminderBody, PreviewOnboardingReminderResponse,
  GetOnboardingReminderParams, GetOnboardingReminderResponse,
  ConfirmOnboardingReminderParams, ConfirmOnboardingReminderBody, ConfirmOnboardingReminderResponse,
} from "@workspace/api-zod";
import { requireAuth, requireRole } from "../middlewares/auth";
import { assertOnboardingYear, onboardingReport, eligibleOnboardingRecipients, OnboardingError } from "../lib/onboarding";
import { sendEmail } from "../lib/email";
import { escapeEmailHtml } from "../lib/email-layout";

const router: IRouter = Router();
const managers = requireRole("superadmin", "coordinator", "department_head");
// Per-route guards: never attach middleware to unrelated sibling routers.
router.get("/onboarding", requireAuth, managers, async (req, res): Promise<void> => {
  const parsed = GetOnboardingQueryParams.safeParse(req.query);
  if (!parsed.success) { res.status(400).json({ message: "Filtros no válidos" }); return; }
  res.json(GetOnboardingResponse.parse(await onboardingReport(req.user!, parsed.data)));
});
router.put("/onboarding/reference", requireAuth, requireRole("superadmin"), async (req, res): Promise<void> => {
  const parsed = SetOnboardingReferenceBody.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ message: "Fecha o curso no válido" }); return; }
  const { schoolYear, referenceDate } = parsed.data;
  await assertOnboardingYear(schoolYear);
  // Also validate real calendar dates, not just YYYY-MM-DD formatting.
  if (referenceDate && (!/^\d{4}-\d{2}-\d{2}$/.test(referenceDate) ||
    !Number.isFinite(Date.parse(`${referenceDate}T00:00:00Z`)) ||
    new Date(`${referenceDate}T00:00:00Z`).toISOString().slice(0,10) !== referenceDate)) {
    res.status(400).json({ message: "Fecha no válida" }); return;
  }
  await db.insert(onboardingYearsTable).values({ schoolYear, referenceDate })
    .onConflictDoUpdate({ target: onboardingYearsTable.schoolYear, set: { referenceDate } });
  res.sendStatus(204);
});
router.put("/onboarding/contact", requireAuth, managers, async (req, res): Promise<void> => {
  const parsed = SetOnboardingContactBody.safeParse(req.body);
  if (!parsed.success || parsed.data.authorization.trim().length < 5) {
    res.status(400).json({ message: "Indica la autorización y el vínculo con el centro" }); return;
  }
  const input = parsed.data;
  const report = await onboardingReport(req.user!, { schoolYear: input.schoolYear });
  const center = report.centers.find((c) => c.id === input.centerId);
  if (!center?.people.some((p) => p.id === input.userId)) {
    res.status(404).json({ message: "Persona o centro fuera de tu ámbito o sin relación registrada" }); return;
  }
  await db.insert(onboardingContactsTable).values({
    schoolYear: input.schoolYear, centerId: input.centerId, userId: input.userId,
    capacity: input.capacity, authorization: input.authorization.trim(), authorizedBy: req.user!.id,
    revokedAt: input.authorized ? null : new Date(),
  }).onConflictDoUpdate({
    target: [onboardingContactsTable.schoolYear, onboardingContactsTable.userId, onboardingContactsTable.centerId],
    set: { capacity: input.capacity, authorization: input.authorization.trim(), authorizedBy: req.user!.id,
      authorizedAt: new Date(), revokedAt: input.authorized ? null : new Date() },
  });
  res.sendStatus(204);
});

async function operationFor(id: string, actorId: number) {
  const [op] = await db.select().from(onboardingOperationsTable).where(and(
    eq(onboardingOperationsTable.id, id), eq(onboardingOperationsTable.actorId, actorId)));
  if (!op) throw new OnboardingError(404, "Operación no disponible");
  return op;
}
async function operationResult(id: string, caller: NonNullable<Express.Request["user"]>) {
  const op = await operationFor(id, caller.id);
  const report = await onboardingReport(caller, { schoolYear: op.schoolYear });
  const centers = new Set(report.centers.map((c) => c.id));
  const deliveries = await db.select().from(onboardingRecipientsTable)
    .where(eq(onboardingRecipientsTable.operationId, id));
  // A former authorization never grants permanent access to recipient identities.
  if (deliveries.some((d) => !centers.has(d.centerId))) throw new OnboardingError(403, "El ámbito de la operación ha cambiado");
  return { ...op, deliveries };
}

router.post("/onboarding/reminders", requireAuth, managers, async (req, res): Promise<void> => {
  const parsed = PreviewOnboardingReminderBody.safeParse(req.body);
  if (!parsed.success || !parsed.data.subject.trim() || !parsed.data.message.trim()) {
    res.status(400).json({ message: "Selecciona centros e indica asunto y mensaje" }); return;
  }
  const input = parsed.data;
  const report = await onboardingReport(req.user!, { schoolYear: input.schoolYear });
  if (input.centerIds.some((id) => !report.centers.some((c) => c.id === id && c.state !== "incorporated"))) {
    res.status(403).json({ message: "Algún centro no está pendiente en tu ámbito" }); return;
  }
  const recipients = eligibleOnboardingRecipients(report, input.centerIds, req.user!.id);
  if (recipients.length > 100) { res.status(400).json({ message: "Reduce la selección a un máximo de 100 destinatarios" }); return; }
  const id = randomUUID();
  await db.transaction(async (tx) => {
    await tx.insert(onboardingOperationsTable).values({
      id, actorId: req.user!.id, schoolYear: input.schoolYear,
      subject: input.subject.trim(), message: input.message.trim(),
    });
    if (recipients.length) await tx.insert(onboardingRecipientsTable).values(recipients.map((r) => ({
      operationId: id, userId: r.userId, centerId: r.centerId, email: r.email,
      name: r.name, reason: r.reason,
    })));
  });
  res.status(201).json(PreviewOnboardingReminderResponse.parse(await operationResult(id, req.user!)));
});
router.get("/onboarding/reminders/:id", requireAuth, managers, async (req, res): Promise<void> => {
  const parsed = GetOnboardingReminderParams.safeParse(req.params);
  if (!parsed.success) { res.status(400).json({ message: "Operación no válida" }); return; }
  res.json(GetOnboardingReminderResponse.parse(await operationResult(parsed.data.id, req.user!)));
});
router.post("/onboarding/reminders/:id", requireAuth, managers, async (req, res): Promise<void> => {
  const parsed = ConfirmOnboardingReminderParams.safeParse(req.params);
  if (!parsed.success || !ConfirmOnboardingReminderBody.safeParse(req.body).success) {
    res.status(400).json({ message: "Confirma expresamente la previsualización" }); return;
  }
  const op = await operationFor(parsed.data.id, req.user!.id);
  // Claim once, atomically, before contacting any transport. Never resume sending
  // after a crash: an uncertain result must not cause a second delivery.
  const [claimed] = await db.update(onboardingOperationsTable).set({
    status: "sending", confirmedAt: new Date(),
  }).where(and(eq(onboardingOperationsTable.id, op.id),
    eq(onboardingOperationsTable.actorId, req.user!.id), eq(onboardingOperationsTable.status, "draft"))).returning();
  if (!claimed) { res.status(409).json({ message: "Operación ya confirmada; consulta sus resultados sin reenviar" }); return; }
  const recipients = await db.select().from(onboardingRecipientsTable)
    .where(eq(onboardingRecipientsTable.operationId, op.id));
  try {
    for (const recipient of recipients) {
      // Reload actor, scope, account, contact authorization and year eligibility
      // immediately before each transport call, not just on preview.
      const [actor] = await db.select().from(usersTable).where(eq(usersTable.id, req.user!.id));
      let eligible = false;
      if (actor && actor.status === "active" && !actor.deletedAt &&
        ["superadmin", "coordinator", "department_head"].includes(actor.role)) {
        const report = await onboardingReport(actor, { schoolYear: op.schoolYear });
        eligible = eligibleOnboardingRecipients(report, [recipient.centerId], actor.id)
          .some((r) => r.userId === recipient.userId && r.email === recipient.email && r.reason === recipient.reason);
      }
      if (!eligible) {
        await db.update(onboardingRecipientsTable).set({ status: "skipped" }).where(eq(onboardingRecipientsTable.id, recipient.id));
        continue;
      }
      await db.update(onboardingRecipientsTable).set({ status: "sending" }).where(eq(onboardingRecipientsTable.id, recipient.id));
      let status = "failed";
      try {
        const result = await sendEmail({
          to: recipient.email, subject: op.subject,
          html: op.message.split(/\r?\n/).map((line) => `<p>${escapeEmailHtml(line) || "&nbsp;"}</p>`).join(""),
        });
        status = result.sent ? "accepted" : result.pending ? "pending" : "failed";
      } catch (err) { req.log?.warn({ err, operationId: op.id }, "Onboarding reminder transport failed"); }
      await db.update(onboardingRecipientsTable).set({ status }).where(eq(onboardingRecipientsTable.id, recipient.id));
    }
    await db.update(onboardingOperationsTable).set({ status: "finished" }).where(eq(onboardingOperationsTable.id, op.id));
  } catch (err) {
    // Keep uncertain 'sending' recipients untouched. Unattempted ones were not sent.
    await db.update(onboardingRecipientsTable).set({ status: "skipped" }).where(and(
      eq(onboardingRecipientsTable.operationId, op.id), eq(onboardingRecipientsTable.status, "preview")));
    await db.update(onboardingOperationsTable).set({ status: "interrupted" }).where(eq(onboardingOperationsTable.id, op.id));
    req.log?.warn({ err, operationId: op.id }, "Onboarding reminder interrupted without retry");
  }
  res.json(ConfirmOnboardingReminderResponse.parse(await operationResult(op.id, req.user!)));
});
router.use((err: unknown, _req: Express.Request, res: import("express").Response, next: import("express").NextFunction) => {
  if (err instanceof OnboardingError) { res.status(err.status).json({ message: err.message }); return; }
  next(err);
});
export default router;
