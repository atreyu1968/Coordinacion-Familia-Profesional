import { pgTable, serial, text, integer, timestamp, date, unique } from "drizzle-orm/pg-core";

// Advisory only: deliberately unrelated to annual-confirmation enforcement.
export const onboardingYearsTable = pgTable("onboarding_years", {
  schoolYear: text("school_year").primaryKey(),
  referenceDate: date("reference_date", { mode: "string" }),
});
export const onboardingContactsTable = pgTable("onboarding_contacts", {
  id: serial("id").primaryKey(),
  schoolYear: text("school_year").notNull(),
  centerId: integer("center_id").notNull(),
  userId: integer("user_id").notNull(),
  capacity: text("capacity").notNull(),
  authorization: text("authorization").notNull(),
  authorizedBy: integer("authorized_by").notNull(),
  authorizedAt: timestamp("authorized_at", { withTimezone: true }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, (t) => [unique("onboarding_contact_year_user_center").on(t.schoolYear, t.userId, t.centerId)]);
export const onboardingOperationsTable = pgTable("onboarding_operations", {
  id: text("id").primaryKey(),
  actorId: integer("actor_id").notNull(),
  schoolYear: text("school_year").notNull(),
  subject: text("subject").notNull(),
  message: text("message").notNull(),
  status: text("status").notNull().default("draft"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
});
export const onboardingRecipientsTable = pgTable("onboarding_recipients", {
  id: serial("id").primaryKey(),
  operationId: text("operation_id").notNull().references(() => onboardingOperationsTable.id),
  userId: integer("user_id").notNull(),
  centerId: integer("center_id").notNull(),
  email: text("email").notNull(),
  name: text("name").notNull(),
  reason: text("reason").notNull(),
  status: text("status").notNull().default("preview"),
}, (t) => [unique("onboarding_recipient_operation_email").on(t.operationId, t.email)]);
