import { sql } from "drizzle-orm";
import { pgTable, serial, integer, text, timestamp, date, jsonb, uniqueIndex, check } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { modulesTable } from "./modules";
import { usersTable } from "./users";

export type WorkLink = { kind: "resource" | "debate" | "document" | "reference"; id: number };
export const moduleWorkPlansTable = pgTable("module_work_plans", {
  id: serial("id").primaryKey(),
  moduleId: integer("module_id").notNull().references(() => modulesTable.id),
  schoolYear: text("school_year").notNull(),
  phase: text("phase").notNull().default("proposal"),
  title: text("title").notNull(),
  objective: text("objective").notNull().default(""),
  fingerprint: text("fingerprint").notNull(),
  revision: integer("revision").notNull().default(1),
  confirmedBy: integer("confirmed_by").references(() => usersTable.id),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, t => [
  uniqueIndex("module_work_plan_identity_uq").on(t.moduleId, t.schoolYear),
  check("module_work_plan_phase_ck", sql`${t.phase} in ('proposal','confirmed')`),
]);
export const moduleWorkTasksTable = pgTable("module_work_tasks", {
  id: serial("id").primaryKey(),
  planId: integer("plan_id").notNull().references(() => moduleWorkPlansTable.id),
  stableKey: text("stable_key"),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  objective: text("objective").notNull().default(""),
  priority: text("priority").notNull().default("normal"),
  status: text("status").notNull().default("pending"),
  startDate: date("start_date", { mode: "string" }),
  dueDate: date("due_date", { mode: "string" }),
  deliverable: text("deliverable").notNull().default(""),
  sectionKeys: jsonb("section_keys").$type<string[]>().notNull().default([]),
  links: jsonb("links").$type<WorkLink[]>().notNull().default([]),
}, t => [
  uniqueIndex("module_work_task_stable_uq").on(t.planId, t.stableKey),
  check("module_work_task_status_ck", sql`${t.status} in ('pending','preparation','development','review','consultation','finished','postponed','archived')`),
  check("module_work_task_priority_ck", sql`${t.priority} in ('low','normal','high')`),
  check("module_work_task_dates_ck", sql`${t.startDate} is null or ${t.dueDate} is null or ${t.startDate} <= ${t.dueDate}`),
]);
export const moduleWorkParticipantsTable = pgTable("module_work_participants", {
  id: serial("id").primaryKey(),
  taskId: integer("task_id").notNull().references(() => moduleWorkTasksTable.id),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  role: text("role").notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }).notNull().defaultNow(),
  leftAt: timestamp("left_at", { withTimezone: true }),
}, t => [
  uniqueIndex("module_work_participant_uq").on(t.taskId, t.userId),
  uniqueIndex("module_work_responsible_uq").on(t.taskId).where(sql`${t.role}='responsible' and ${t.leftAt} is null`),
  check("module_work_participant_role_ck", sql`${t.role} in ('volunteer','responsible')`),
]);
export const moduleWorkDelegationsTable = pgTable("module_work_delegations", {
  id: serial("id").primaryKey(),
  planId: integer("plan_id").notNull().references(() => moduleWorkPlansTable.id),
  userId: integer("user_id").notNull().references(() => usersTable.id),
  grantorId: integer("grantor_id").notNull().references(() => usersTable.id),
  kind: text("kind").notNull(),
  reason: text("reason").notNull(),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
}, t => [
  check("module_work_delegation_kind_ck", sql`${t.kind} in ('delegation','substitution')`),
  check("module_work_delegation_dates_ck", sql`${t.startsAt} < ${t.endsAt}`),
]);
export const moduleWorkHistoryTable = pgTable("module_work_history", {
  id: serial("id").primaryKey(),
  planId: integer("plan_id").notNull().references(() => moduleWorkPlansTable.id),
  actorId: integer("actor_id").notNull().references(() => usersTable.id),
  action: text("action").notNull(),
  detail: jsonb("detail").$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const insertModuleWorkPlanSchema = createInsertSchema(moduleWorkPlansTable).omit({ id: true });
export type ModuleWorkPlan = typeof moduleWorkPlansTable.$inferSelect;
export type ModuleWorkTask = typeof moduleWorkTasksTable.$inferSelect;
