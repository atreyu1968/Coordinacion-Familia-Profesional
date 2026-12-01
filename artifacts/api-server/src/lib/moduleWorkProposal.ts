import { createHash } from "node:crypto";
import { cyclesTable, defaultProgrammingSections } from "@workspace/db";
import { and, eq, isNull } from "drizzle-orm";
import type { ModuleWorkTaskFields } from "@workspace/api-zod";
import { loadCurriculumSnapshot } from "./forumCurriculumReview";
import { db } from "@workspace/db";

// Stable pedagogical actions, not a new set of curriculum sections.
const actions = [
  ["collect", "Recopilación de programaciones existentes", [1]],
  ["sources", "Revisión de fuentes normativas", [2]],
  ["curriculum", "Revisión del currículo registrado", [3, 4]],
  ["sequence", "Secuenciación de contenidos", [5, 6]],
  ["timing", "Temporalización", [7]],
  ["method", "Metodología didáctica", [8]],
  ["activities", "Actividades de aprendizaje", [9, 14]],
  ["assessment", "Instrumentos de evaluación", [10]],
  ["grading", "Criterios de calificación como propuestas de referencia", [11]],
  ["diversity", "Atención a la diversidad", [13]],
  ["recovery", "Actividades de recuperación", [12]],
  ["materials", "Materiales y recursos", [15]],
  ["references", "Elaboración de referencias intercentros", [1, 2, 16]],
  ["integration", "Integración de la programación", [1, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]],
  ["review", "Revisión final", [16]],
] as const;
export type WorkStore = Pick<typeof db, "select" | "insert" | "update" | "execute">;
export async function workCurriculum(store: WorkStore, moduleId: number) {
  const snapshot = await loadCurriculumSnapshot(store, moduleId);
  const activeOutcomes = snapshot.outcomes.filter(o => !o.deletedAt);
  const activeCriteria = snapshot.criteria.filter(c => !c.deletedAt && activeOutcomes.some(o => o.id === c.outcomeId));
  const cycles = await store.select().from(cyclesTable).where(and(isNull(cyclesTable.deletedAt),
    snapshot.module.cycleId != null ? eq(cyclesTable.id, snapshot.module.cycleId)
      : eq(cyclesTable.name, snapshot.module.cycleName ?? "")));
  const adapted = /adaptad|fpa\b/i.test([
    snapshot.module.cycleName, snapshot.module.name, snapshot.module.code,
    ...cycles.map(c => `${c.level ?? ""} ${c.name}`),
  ].join(" "));
  // Without an explicitly reviewed structure, an adapted itinerary must not
  // inherit the sixteen ordinary RA/CE section prompts.
  const sections = snapshot.configuration?.sections ?? (adapted ? [] : defaultProgrammingSections);
  const diagnostics: string[] = [];
  if (!snapshot.configuration) diagnostics.push("Falta una fuente curricular revisada; no se inventan referencias ni currículo.");
  if (!activeOutcomes.length) diagnostics.push(adapted
    ? "FP Adaptada: comprueba las capacidades, competencias y criterios propios del itinerario; no se presuponen RA/CE ordinarios."
    : "No consta currículo registrado. La propuesta señala esta ausencia y requiere revisión humana.");
  if (snapshot.configuration?.fingerprint.startsWith("pending:")) diagnostics.push("Hay cambios curriculares pendientes de revisión.");
  const fingerprint = createHash("sha256").update(JSON.stringify({ snapshot, sections })).digest("hex");
  const curriculumText = activeOutcomes.map(o => [
    `${o.code}: ${o.description}`,
    ...activeCriteria.filter(c => c.outcomeId === o.id).map(c => `  ${c.code}: ${c.description}`),
  ].join("\n")).join("\n");
  return { fingerprint, diagnostics, sections, snapshot, adapted, curriculumText };
}
export function proposeWorkTasks(curriculum: Awaited<ReturnType<typeof workCurriculum>>) {
  const { sections, snapshot, adapted, curriculumText } = curriculum;
  return actions.map(([key, title, numbers]) => {
    const matched = sections.filter(s => numbers.some(n => s.key === `PD-${String(n).padStart(2, "0")}`) && s.enabled);
    const task: ModuleWorkTaskFields & { stableKey: string } = {
      stableKey: `v1:${key}`, title,
      description: [
        ...matched.map(s => `${s.key} · ${s.title}\n${s.prompt}`),
        ...(key === "curriculum" ? [curriculumText || "Falta currículo registrado: revisar la fuente antes de formular contenidos."] : []),
        ...(key === "sources" ? [snapshot.configuration
          ? `${snapshot.configuration.sourceTitle}\n${snapshot.configuration.sourceUrl}`
          : "No consta fuente revisada."] : []),
        ...(adapted ? ["FP Adaptada: utilizar exclusivamente las capacidades, competencias y criterios registrados para este itinerario; no adoptar automáticamente una estructura ordinaria."] : []),
      ].join("\n\n"),
      objective: `Preparar una propuesta intercentros de referencia para ${snapshot.module.name}; requiere revisión, no aprobación institucional automática.`,
      priority: "normal", status: "pending", startDate: null, dueDate: null,
      deliverable: "", sectionKeys: matched.map(s => s.key), links: [],
    };
    if (task.description.length > 12000) {
      task.description = `${task.description.slice(0, 11800)}\n\nExtracto abreviado. Consulta el currículo y los apartados íntegros en la ficha del módulo antes de confirmar.`;
    }
    return task;
  });
}
