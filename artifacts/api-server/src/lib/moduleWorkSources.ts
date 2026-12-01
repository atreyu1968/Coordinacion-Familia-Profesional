import { and, eq, isNull, desc } from "drizzle-orm";
import { db, resourcesTable, forumThreadsTable, wikiPagesTable, forumAgreementRevisionsTable, type User } from "@workspace/db";
import type { ModuleWorkSource } from "@workspace/api-zod";
import { authorizedCurriculumResources, canReadResourceCenter } from "./resourceCurriculumAccess";
import { loadPage } from "../routes/nativeWiki";
import { WorkError } from "./moduleWorkAccess";

// Store identities only: never copy provider URLs, private text or attachment tokens.
export async function workSources(user: User, moduleId: number): Promise<ModuleWorkSource[]> {
  const result: ModuleWorkSource[] = [];
  const resourceRows = await db.select().from(resourcesTable)
    .where(and(eq(resourcesTable.moduleId, moduleId), isNull(resourcesTable.deletedAt)))
    .orderBy(desc(resourcesTable.id)).limit(501);
  const threads = await db.select().from(forumThreadsTable)
    .where(and(eq(forumThreadsTable.moduleId, moduleId), isNull(forumThreadsTable.deletedAt)))
    .orderBy(desc(forumThreadsTable.id)).limit(501);
  const pages = await db.select().from(wikiPagesTable)
    .where(and(eq(wikiPagesTable.moduleId, moduleId), isNull(wikiPagesTable.deletedAt)))
    .orderBy(desc(wikiPagesTable.id)).limit(501);
  if ([resourceRows, threads, pages].some(rows => rows.length > 500))
    throw new WorkError(409, "Este módulo supera el límite de 500 referencias por origen; reduce el catálogo antes de enlazar el plan.");
  for (const row of await authorizedCurriculumResources(resourceRows, user)) {
    if (await canReadResourceCenter(row, user)) result.push({
      kind: "resource", id: row.id, title: row.title, href: `/recursos?module=${moduleId}&resource=${row.id}`,
    });
  }
  for (const row of threads) result.push({ kind: "debate", id: row.id, title: row.title,
    href: `/foros?module=${moduleId}&thread=${row.id}` });
  for (const row of pages) {
    const [published] = await db.select({ id: forumAgreementRevisionsTable.id }).from(forumAgreementRevisionsTable)
      .where(eq(forumAgreementRevisionsTable.publishedPageId, row.id)).limit(1);
    if (await loadPage(row.id, user)) result.push({ kind: published ? "reference" : "document", id: row.id, title: row.title,
      href: `/documentacion?module=${moduleId}&page=${row.id}` });
  }
  return result;
}
