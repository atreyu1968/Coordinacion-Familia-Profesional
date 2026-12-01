import React, { useCallback, useMemo, useState } from "react";
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetModuleWorkPlanQueryKey,
  useGetModuleWorkPlan,
  useOperateModuleWorkPlan,
  type ModuleWorkOperation,
  type ModuleWorkTask,
  type ModuleWorkTaskFields,
  type ModuleWorkTaskFieldsStatus,
  type ModuleWorkWorkspace,
} from "@workspace/api-client-react";

import { AppHeader } from "../components/AppHeader";
import { WorkChip as Chip, WorkInput as Input } from "../components/ModuleWorkControls";
import { ModuleWorkMeeting } from "../components/ModuleWorkMeeting";
import { Button, Card, ErrorState, Loading } from "../components/ui";
import { useAuth } from "../contexts/AuthContext";
import { useColors } from "../hooks/useColors";
import { openBrowserLink } from "../lib/browser-link";
import { webAppUrl } from "../lib/web-links";

const STATUS: ModuleWorkTaskFieldsStatus[] = ["pending", "preparation", "development", "review", "consultation", "finished", "postponed", "archived"];
const STATUS_LABEL: Record<ModuleWorkTaskFieldsStatus, string> = {
  pending: "Pendiente", preparation: "En preparación", development: "En desarrollo", review: "Pendiente de revisión",
  consultation: "En consulta", finished: "Finalizada", postponed: "Aplazada", archived: "Archivada",
};
const PRIORITY_LABEL = { low: "Baja", normal: "Normal", high: "Alta" } as const;
const PHASE_LABEL = { absent: "Sin plan", proposal: "Propuesta", confirmed: "Confirmado" } as const;
const KIND_LABEL = { resource: "Recurso", debate: "Debate", document: "Documento", reference: "Referencia" } as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
type View3 = "list" | "calendar" | "kanban";
type Base = { revision: number; academicYear: string };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const empty = (): ModuleWorkTaskFields => ({ title: "", description: "", objective: "", priority: "normal", status: "pending", startDate: null, dueDate: null, deliverable: "", sectionKeys: [], links: [] });
const fieldsOf = (t: ModuleWorkTask): ModuleWorkTaskFields => ({ title: t.title, description: t.description, objective: t.objective, priority: t.priority, status: t.status, startDate: t.startDate ?? null, dueDate: t.dueDate ?? null, deliverable: t.deliverable, sectionKeys: [...t.sectionKeys], links: t.links.map((l) => ({ ...l })) });
const fmt = (d?: string | null) => { if (!d) return "Sin fecha"; const x = new Date(d.length === 10 ? `${d}T12:00:00` : d); return Number.isNaN(x.getTime()) ? d : x.toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" }); };
const fmtDT = (d: string) => { const x = new Date(d); return Number.isNaN(x.getTime()) ? d : x.toLocaleString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); };
function errMsg(e: unknown) {
  const o = e as { data?: { error?: unknown; message?: unknown }; status?: number; message?: string } | null;
  const m = o?.data?.error ?? o?.data?.message;
  if (typeof m === "string" && m) return m;
  if (o?.status === 409) return "El plan ha cambiado. Se han cargado los datos actuales; revisa y vuelve a intentarlo.";
  if (o?.status === 403) return "No tienes permiso para esta acción.";
  return o?.message || "No se pudo completar la operación.";
}
const pretty = (s: string) => { try { return JSON.stringify(JSON.parse(s), null, 2); } catch { return s; } };

export default function PlanModuloScreen() {
  const colors = useColors();
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const qc = useQueryClient();
  const moduleId = Number(one(useLocalSearchParams<{ moduleId?: string }>().moduleId)) || 0;
  const [focused, setFocused] = useState(true);
  const [meetingOpen, setMeetingOpen] = useState(false);
  const queryKey = [...getGetModuleWorkPlanQueryKey(moduleId), { userId }];
  const query = useGetModuleWorkPlan(moduleId, { query: { queryKey, enabled: !!userId && moduleId > 0 && focused, refetchInterval: focused ? 30_000 : false, refetchOnMount: "always", refetchOnReconnect: "always" } });
  const mut = useOperateModuleWorkPlan();
  const ws = query.isError ? undefined : query.data; // no stale data after read error

  useFocusEffect(useCallback(() => {
    setFocused(true);
    const sub = AppState.addEventListener("change", (s) => { if (s === "active") void qc.refetchQueries({ queryKey: getGetModuleWorkPlanQueryKey(moduleId) }); });
    return () => { setFocused(false); sub.remove(); };
  }, [qc, moduleId]));

  const [view, setView] = useState<View3>("list");
  const [openId, setOpenId] = useState<number | null>(null);
  const [editing, setEditing] = useState<"new" | number | null>(null);
  const [form, setForm] = useState<ModuleWorkTaskFields>(empty());
  const [sections, setSections] = useState("");
  const [planForm, setPlanForm] = useState<{ title: string; objective: string } | null>(null);
  const [deleg, setDeleg] = useState<{ userId: string; kind: "delegation" | "substitution"; reason: string; startsAt: string; endsAt: string } | null>(null);
  const [err, setErr] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  // Revisions captured when each editor opened; saves send these, never the latest polled one.
  const [editBase, setEditBase] = useState<Base>({ revision: 0, academicYear: "" });
  const [planBase, setPlanBase] = useState<Base>({ revision: 0, academicYear: "" });
  const [delegBase, setDelegBase] = useState<Base>({ revision: 0, academicYear: "" });

  const run = async (op: Omit<ModuleWorkOperation, "revision" | "academicYear">, base?: Base | { revision: number }) => {
    setErr("");
    if (!ws) { setErr("El plan no está cargado. Recarga e inténtalo de nuevo."); return false; }
    const academicYear = base && "academicYear" in base ? base.academicYear : ws.academicYear;
    if (academicYear !== ws.academicYear) { setErr(`El curso activo ha cambiado (${academicYear} a ${ws.academicYear}) mientras editabas. Tu borrador se conserva, pero no puede guardarse en el curso nuevo.`); return false; }
    try {
      const res = await mut.mutateAsync({ moduleId, data: { ...op, revision: base?.revision ?? ws.revision, academicYear } as ModuleWorkOperation });
      qc.setQueryData<ModuleWorkWorkspace>(queryKey, res);
      return true;
    } catch (e) { setErr(errMsg(e)); return false; }
    finally {
      void qc.invalidateQueries({ queryKey: getGetModuleWorkPlanQueryKey(moduleId) });
      void qc.invalidateQueries({ queryKey: ["/api/my-collaborative-work"] });
    }
  };
  const [confirmation, setConfirmation] = useState<{ title: string; msg: string; fn: () => void } | null>(null);
  // React Native's Alert has no browser implementation. A real modal keeps
  // confirmation, revocation and curriculum review functional in the PWA too.
  const ask = (title: string, msg: string, fn: () => void) => setConfirmation({ title, msg, fn });

  const people = useMemo(() => {
    const m = new Map<number, { userId: number; name: string; n: number; r: number }>();
    for (const t of ws?.tasks ?? []) for (const p of t.participants) { const e = m.get(p.userId) ?? { userId: p.userId, name: p.name, n: 0, r: 0 }; e.n++; if (p.role === "responsible") e.r++; m.set(p.userId, e); }
    return [...m.values()];
  }, [ws]);

  if (!moduleId) return <View style={[s.c, { backgroundColor: colors.background }]}><AppHeader title="Plan de trabajo" showBack /><ErrorState /></View>;

  const txt = { color: colors.foreground };
  const mutedT = { color: colors.mutedForeground };
  const isResp = (t: ModuleWorkTask | null | undefined) => !!t && t.participants.some((p) => p.userId === userId && p.role === "responsible");
  const canEdit = (t: ModuleWorkTask | null | undefined) => !!ws && (ws.canOrganize || isResp(t));
  const openTask = ws?.tasks.find((t) => t.id === openId) ?? null;

  const startEdit = (t: ModuleWorkTask | null) => {
    // Only (re)initialise when opening; background refetches never overwrite the draft.
    const f = t ? fieldsOf(t) : empty();
    if (editing !== (t ? t.id : "new")) { setForm(f); setSections(f.sectionKeys.join(", ")); setEditBase({ revision: ws?.revision ?? 0, academicYear: ws?.academicYear ?? "" }); }
    setEditing(t ? t.id : "new"); setOpenId(null); setErr("");
  };
  const saveTask = async () => {
    const task = { ...form, title: form.title.trim(), startDate: form.startDate || null, dueDate: form.dueDate || null, sectionKeys: Array.from(new Set(sections.split(",").map((x) => x.trim()).filter(Boolean))) };
    if (!task.title) return setErr("El título es obligatorio.");
    if ((task.startDate && !DATE_RE.test(task.startDate)) || (task.dueDate && !DATE_RE.test(task.dueDate))) return setErr("Usa fechas con formato AAAA-MM-DD.");
    const ok = editing === "new" ? await run({ action: "create_task", task }, editBase) : await run({ action: "edit_task", taskId: editing as number, task }, editBase);
    if (ok) { setEditing(null); setForm(empty()); setSections(""); }
  };

  const TaskRow = ({ t }: { t: ModuleWorkTask }) => (
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir tarea ${t.title}`} onPress={() => setOpenId(t.id)} style={[s.row, { borderColor: colors.border, backgroundColor: colors.card }]}>
      <Text style={[s.rowT, txt]} numberOfLines={2}>{t.title}</Text>
      <Text style={[s.small, mutedT]}>{STATUS_LABEL[t.status]} · {PRIORITY_LABEL[t.priority]} · Entrega {fmt(t.dueDate)} · {t.participants.length} participantes</Text>
    </Pressable>
  );

  const byMonth = () => {
    const g = new Map<string, ModuleWorkTask[]>();
    for (const t of [...(ws?.tasks ?? [])].sort((a, b) => (a.dueDate ?? a.startDate ?? "9").localeCompare(b.dueDate ?? b.startDate ?? "9"))) {
      const d = t.dueDate ?? t.startDate; const k = d ? new Date(`${d.slice(0, 7)}-01T12:00:00`).toLocaleDateString("es-ES", { month: "long", year: "numeric" }) : "Sin fecha";
      g.set(k, [...(g.get(k) ?? []), t]);
    }
    return [...g.entries()];
  };

  return (
    <View style={[s.c, { backgroundColor: colors.background }]}>
      <AppHeader title="Plan de trabajo" subtitle={ws?.moduleName} showBack />
      {query.isLoading || (!ws && query.isFetching && !query.isError) ? <Loading /> : query.isError || !ws ? <ErrorState onRetry={() => void query.refetch()} /> : (
        <ScrollView contentContainerStyle={s.list}>
          <Card style={{ gap: 8 }}>
            <Text style={[s.h, txt]}>{ws.title || "Sin título"}</Text>
            {ws.objective ? <Text style={[s.body, txt]}>{ws.objective}</Text> : null}
            <Text style={[s.small, mutedT]}>{PHASE_LABEL[ws.phase]} · Curso {ws.academicYear} · Revisión {ws.revision}</Text>
            <Text style={[s.small, mutedT]}>Nadie recibe tareas asignadas: cada docente se suma o asume la responsabilidad por sí mismo, y solo en planes confirmados.</Text>
            {ws.curriculumChanged ? (
              <View style={[s.warn, { borderColor: "#f59e0b" }]}>
                <Text style={[s.body, txt]}>El currículo ha cambiado desde que se generó el plan.</Text>
                {ws.canConfirm ? <Button variant="secondary" label="Marcar currículo revisado" disabled={mut.isPending} onPress={() => ask("Revisar currículo", "Se reconocerá el currículo actual sin modificar las tareas.", () => void run({ action: "review_curriculum" }))} /> : null}
              </View>
            ) : null}
            {ws.diagnostics.map((d, i) => <Text key={i} style={[s.small, mutedT]}>- {d}</Text>)}
            <View style={s.wrap}>
              {ws.canOrganize && ws.phase === "absent" ? <Button label="Generar propuesta inicial" icon="zap" disabled={mut.isPending} onPress={() => void run({ action: "generate" }, { revision: 0 })} /> : null}
              {ws.canOrganize && ws.phase !== "absent" ? <Button variant="ghost" icon="edit-2" label="Editar plan" onPress={() => { setPlanBase({ revision: ws.revision, academicYear: ws.academicYear }); setPlanForm({ title: ws.title, objective: ws.objective }); }} /> : null}
              {ws.canConfirm && ws.phase === "proposal" ? <Button label="Confirmar plan" icon="check" disabled={mut.isPending} onPress={() => ask("Confirmar plan", "El profesorado podrá sumarse voluntariamente a las tareas.", () => void run({ action: "confirm" }))} /> : null}
              {ws.canOrganize && ws.phase !== "absent" ? <Button variant="ghost" icon="plus" label="Nueva tarea" onPress={() => startEdit(null)} /> : null}
              {ws.canOrganize ? <Button variant="secondary" label="Convocar reunión" onPress={() => setMeetingOpen(true)} /> : null}
            </View>
            {err ? <Text accessibilityRole="alert" style={[s.small, { color: colors.destructive }]}>{err}</Text> : null}
          </Card>

          {ws.phase !== "absent" ? (
            <>
              <View style={s.wrap}>
                <Chip label="Lista" active={view === "list"} onPress={() => setView("list")} />
                <Chip label="Calendario" active={view === "calendar"} onPress={() => setView("calendar")} />
                <Chip label="Tablero" active={view === "kanban"} onPress={() => setView("kanban")} />
              </View>
              {ws.tasks.length === 0 ? <Text style={[s.body, mutedT]}>El plan todavía no tiene tareas.</Text>
                : view === "list" ? ws.tasks.map((t) => <TaskRow key={t.id} t={t} />)
                : view === "calendar" ? byMonth().map(([m, ts]) => (
                  <View key={m} style={{ gap: 6 }}><Text style={[s.label, mutedT, { textTransform: "capitalize" }]}>{m}</Text>{ts.map((t) => <TaskRow key={t.id} t={t} />)}</View>))
                : (
                  <ScrollView horizontal contentContainerStyle={{ gap: 10 }}>
                    {STATUS.map((st) => (
                      <View key={st} style={[s.col, { backgroundColor: colors.muted }]} accessibilityLabel={STATUS_LABEL[st]}>
                        <Text style={[s.label, txt]}>{STATUS_LABEL[st]} ({ws.tasks.filter((t) => t.status === st).length})</Text>
                        {ws.tasks.filter((t) => t.status === st).map((t) => (
                          <View key={t.id} style={{ gap: 4 }}>
                            <TaskRow t={t} />
                            {canEdit(t) ? (
                              <ScrollView horizontal contentContainerStyle={{ gap: 4 }}>
                                {STATUS.filter((x) => x !== st).map((x) => <Chip key={x} label={`Mover a ${STATUS_LABEL[x]}`} onPress={() => void run({ action: "edit_task", taskId: t.id, task: { ...fieldsOf(t), status: x } })} />)}
                              </ScrollView>
                            ) : null}
                          </View>
                        ))}
                      </View>
                    ))}
                  </ScrollView>
                )}
            </>
          ) : <Text style={[s.body, mutedT]}>Este módulo aún no tiene plan para el curso {ws.academicYear}. La propuesta inicial se genera una sola vez y nunca sobrescribe ediciones posteriores.</Text>}

          <Card style={{ gap: 6 }}>
            <Text style={[s.h, txt]}>Participantes</Text>
            {people.length === 0 ? <Text style={[s.small, mutedT]}>Nadie se ha sumado todavía.</Text> : people.map((p) => <Text key={p.userId} style={[s.body, txt]}>{p.name} · {p.n} tareas{p.r ? ` · responsable en ${p.r}` : ""}</Text>)}
          </Card>

          <Card style={{ gap: 8 }}>
            <Text style={[s.h, txt]}>Delegaciones y sustituciones</Text>
            {ws.delegations.length === 0 ? <Text style={[s.small, mutedT]}>No hay delegaciones.</Text> : ws.delegations.map((d) => (
              <View key={d.id} style={[s.row, { borderColor: colors.border }]}>
                <Text style={[s.rowT, txt]}>{d.name} · {d.kind === "delegation" ? "Delegación" : "Sustitución"} · {d.revoked ? "Revocada" : d.accepted ? "Aceptada" : "Pendiente de aceptar"}</Text>
                <Text style={[s.small, mutedT]}>{fmtDT(d.startsAt)} – {fmtDT(d.endsAt)}</Text>
                <Text style={[s.small, txt]}>{d.reason}</Text>
                <View style={s.wrap}>
                  {d.userId === userId && !d.accepted && !d.revoked ? <Button label="Aceptar" disabled={mut.isPending} onPress={() => void run({ action: "accept_delegation", delegationId: d.id })} /> : null}
                  {ws.canConfirm && !d.revoked ? <Button variant="ghost" label="Revocar" disabled={mut.isPending} onPress={() => ask("Revocar", "¿Revocar esta delegación?", () => void run({ action: "revoke_delegation", delegationId: d.id }))} /> : null}
                </View>
              </View>
            ))}
            {ws.canConfirm ? <Button variant="ghost" icon="plus" label="Nueva delegación" onPress={() => { if (!deleg) setDelegBase({ revision: ws.revision, academicYear: ws.academicYear }); setDeleg(deleg ?? { userId: "", kind: "delegation", reason: "", startsAt: "", endsAt: "" }); }} /> : null}
          </Card>

          <Card style={{ gap: 6 }}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showHistory }} onPress={() => setShowHistory((v) => !v)} style={s.wrap}>
              <Feather name={showHistory ? "chevron-down" : "chevron-right"} size={16} color={colors.foreground} />
              <Text style={[s.h, txt]}>Historial ({ws.history.length})</Text>
            </Pressable>
            {showHistory ? ws.history.map((h) => (
              <View key={h.id} style={{ gap: 2 }}>
                <Text style={[s.small, txt]}>{h.actorName} · {h.action} · {fmtDT(h.createdAt)}</Text>
                {h.detail ? <Text selectable style={[s.mono, { backgroundColor: colors.muted, color: colors.foreground }]}>{pretty(h.detail)}</Text> : null}
              </View>
            )) : null}
          </Card>
        </ScrollView>
      )}

      <Modal visible={!!openTask} animationType="slide" onRequestClose={() => setOpenId(null)}>
        {openTask && ws ? (() => {
          const mine = openTask.participants.find((p) => p.userId === userId);
          const confirmed = ws.phase === "confirmed";
          return (
            <View style={[s.c, { backgroundColor: colors.background }]}>
              <AppHeader title={openTask.title} subtitle={STATUS_LABEL[openTask.status]} right={<Pressable accessibilityLabel="Cerrar" onPress={() => setOpenId(null)}><Feather name="x" size={22} color="#fff" /></Pressable>} />
              <ScrollView contentContainerStyle={s.list}>
                <Text style={[s.small, mutedT]}>Prioridad {PRIORITY_LABEL[openTask.priority]} · Inicio {fmt(openTask.startDate)} · Entrega {fmt(openTask.dueDate)}</Text>
                {([["Objetivo", openTask.objective], ["Descripción", openTask.description], ["Entregable", openTask.deliverable]] as const).map(([l, v]) => (
                  <View key={l}><Text style={[s.label, mutedT]}>{l}</Text><Text style={[s.body, txt]}>{v || "Sin indicar"}</Text></View>
                ))}
                <View><Text style={[s.label, mutedT]}>Apartados</Text><Text style={[s.body, txt]}>{openTask.sectionKeys.join(", ") || "Sin apartados"}</Text></View>
                <View style={{ gap: 4 }}><Text style={[s.label, mutedT]}>Fuentes</Text>
                  {openTask.links.length === 0 ? <Text style={[s.body, mutedT]}>Sin fuentes vinculadas</Text> : null}
                  {openTask.links.map((l) => {
                    const src = ws.sources.find((x) => x.kind === l.kind && x.id === l.id);
                    return src ? (
                      <Pressable key={`${l.kind}${l.id}`} accessibilityRole="link" onPress={() => { const u = webAppUrl(src.href); if (u) void openBrowserLink(u); }}>
                        <Text style={[s.body, { color: colors.primary }]}>{KIND_LABEL[src.kind]}: {src.title}</Text>
                      </Pressable>
                    ) : <Text key={`${l.kind}${l.id}`} style={[s.body, { color: colors.destructive }]}>{KIND_LABEL[l.kind]} no disponible</Text>;
                  })}
                </View>
                <View style={{ gap: 2 }}><Text style={[s.label, mutedT]}>Participantes</Text>
                  {openTask.participants.length === 0 ? <Text style={[s.body, mutedT]}>Todavía nadie se ha sumado. Participar es voluntario.</Text> : null}
                  {openTask.participants.map((p) => <Text key={p.userId} style={[s.body, txt]}>{p.name}{p.userId === userId ? " (tú)" : ""} · {p.role === "responsible" ? "Responsable" : "Voluntario"}</Text>)}
                </View>
                {!confirmed ? <Text style={[s.small, mutedT]}>Podrás sumarte cuando el plan esté confirmado.</Text> : null}
                {err ? <Text accessibilityRole="alert" style={[s.small, { color: colors.destructive }]}>{err}</Text> : null}
                <View style={s.wrap}>
                  {confirmed && !mine ? <Button label="Me ofrezco" disabled={mut.isPending} onPress={() => void run({ action: "volunteer", taskId: openTask.id })} /> : null}
                  {confirmed && mine?.role !== "responsible" ? <Button variant="secondary" label="Asumo la responsabilidad" disabled={mut.isPending} onPress={() => void run({ action: "accept_responsibility", taskId: openTask.id })} /> : null}
                  {mine ? <Button variant="ghost" label="Dejar la tarea" disabled={mut.isPending} onPress={() => void run({ action: "leave_task", taskId: openTask.id })} /> : null}
                  {canEdit(openTask) ? <Button variant="ghost" icon="edit-2" label="Editar" onPress={() => startEdit(openTask)} /> : null}
                </View>
              </ScrollView>
            </View>
          );
        })() : null}
      </Modal>

      <Modal visible={editing !== null} animationType="slide" onRequestClose={() => setEditing(null)}>
        <View style={[s.c, { backgroundColor: colors.background }]}>
          <AppHeader title={editing === "new" ? "Nueva tarea" : "Editar tarea"} subtitle="El borrador se conserva hasta guardar" right={<Pressable accessibilityLabel="Cerrar sin descartar" onPress={() => setEditing(null)}><Feather name="x" size={22} color="#fff" /></Pressable>} />
          <ScrollView contentContainerStyle={s.list} keyboardShouldPersistTaps="handled">
            <Input label="Título" value={form.title} maxLength={240} onChangeText={(v) => setForm((f) => ({ ...f, title: v }))} />
            <Input label="Objetivo" multiline value={form.objective} maxLength={4000} onChangeText={(v) => setForm((f) => ({ ...f, objective: v }))} />
            <Input label="Descripción" multiline value={form.description} maxLength={12000} onChangeText={(v) => setForm((f) => ({ ...f, description: v }))} />
            <Text style={[s.label, mutedT]}>Estado</Text>
            <View style={s.wrap}>{STATUS.map((x) => <Chip key={x} label={STATUS_LABEL[x]} active={form.status === x} onPress={() => setForm((f) => ({ ...f, status: x }))} />)}</View>
            <Text style={[s.label, mutedT]}>Prioridad</Text>
            <View style={s.wrap}>{(["low", "normal", "high"] as const).map((x) => <Chip key={x} label={PRIORITY_LABEL[x]} active={form.priority === x} onPress={() => setForm((f) => ({ ...f, priority: x }))} />)}</View>
            <Input label="Fecha de inicio (AAAA-MM-DD)" value={form.startDate ?? ""} placeholder="2025-10-01" onChangeText={(v) => setForm((f) => ({ ...f, startDate: v || null }))} />
            <Input label="Fecha de entrega (AAAA-MM-DD)" value={form.dueDate ?? ""} placeholder="2025-11-15" onChangeText={(v) => setForm((f) => ({ ...f, dueDate: v || null }))} />
            <Input label="Entregable" multiline value={form.deliverable} maxLength={12000} onChangeText={(v) => setForm((f) => ({ ...f, deliverable: v }))} />
            <Input label="Apartados curriculares (separados por comas)" value={sections} onChangeText={setSections} />
            <Text style={[s.label, mutedT]}>Fuentes vinculadas</Text>
            {(ws?.sources ?? []).length === 0 ? <Text style={[s.small, mutedT]}>No hay fuentes autorizadas disponibles.</Text> : null}
            {(ws?.sources ?? []).map((src) => {
              const on = form.links.some((l) => l.kind === src.kind && l.id === src.id);
              return <Chip key={`${src.kind}${src.id}`} active={on} label={`${KIND_LABEL[src.kind]}: ${src.title}`}
                onPress={() => setForm((f) => ({ ...f, links: on ? f.links.filter((l) => !(l.kind === src.kind && l.id === src.id)) : [...f.links, { kind: src.kind, id: src.id }] }))} />;
            })}
            {form.links.filter((l) => !ws?.sources.some((x) => x.kind === l.kind && x.id === l.id)).map((l) => (
              <Chip key={`u${l.kind}${l.id}`} label={`${KIND_LABEL[l.kind]} #${l.id} no disponible · Quitar`} onPress={() => setForm((f) => ({ ...f, links: f.links.filter((x) => !(x.kind === l.kind && x.id === l.id)) }))} />
            ))}
            {ws && editBase.academicYear !== ws.academicYear ? <Text accessibilityRole="alert" style={[s.small, { color: colors.destructive }]}>Este borrador es del curso {editBase.academicYear} y el curso activo ahora es {ws.academicYear}. No puede guardarse en el curso nuevo; copia lo que necesites o cierra el formulario.</Text>
              : ws && editBase.revision !== ws.revision ? <Text style={[s.small, { color: colors.destructive }]}>El plan ha cambiado desde que empezaste a editar (rev. {editBase.revision} frente a {ws.revision}). Si hay conflicto, el servidor rechazará el cambio y conservarás tu borrador.</Text> : null}
            {err ? <Text accessibilityRole="alert" style={[s.small, { color: colors.destructive }]}>{err}</Text> : null}
            <Button label={mut.isPending ? "Guardando…" : "Guardar tarea"} disabled={mut.isPending} onPress={() => void saveTask()} />
          </ScrollView>
        </View>
      </Modal>

      <Modal visible={!!planForm} transparent animationType="fade" onRequestClose={() => setPlanForm(null)}>
        <View style={s.backdrop}><Card style={{ gap: 10 }}>
          <Text style={[s.h, txt]}>Editar plan</Text>
          <Input label="Título" value={planForm?.title ?? ""} maxLength={240} onChangeText={(v) => setPlanForm((p) => p && { ...p, title: v })} />
          <Input label="Objetivo" multiline value={planForm?.objective ?? ""} maxLength={4000} onChangeText={(v) => setPlanForm((p) => p && { ...p, objective: v })} />
          {err ? <Text style={[s.small, { color: colors.destructive }]}>{err}</Text> : null}
          <View style={s.wrap}>
            <Button variant="ghost" label="Cancelar" onPress={() => setPlanForm(null)} />
            <Button label="Guardar" disabled={mut.isPending || !planForm?.title.trim()} onPress={async () => { if (planForm && await run({ action: "edit_plan", title: planForm.title.trim(), objective: planForm.objective }, planBase)) setPlanForm(null); }} />
          </View>
        </Card></View>
      </Modal>

      <ModuleWorkMeeting open={meetingOpen} onClose={() => setMeetingOpen(false)} moduleId={moduleId}
        moduleName={ws?.moduleName ?? "Módulo"} academicYear={ws?.academicYear ?? ""} canOrganize={!!ws?.canOrganize} />
      <Modal visible={!!confirmation} transparent animationType="fade" onRequestClose={() => setConfirmation(null)}>
        <View style={s.backdrop}><Card style={{ gap: 12 }}>
          <Text style={[s.h, txt]}>{confirmation?.title}</Text>
          <Text style={[s.body, txt]}>{confirmation?.msg}</Text>
          <View style={s.wrap}>
            <Button variant="ghost" label="Cancelar" onPress={() => setConfirmation(null)} />
            <Button label="Continuar" disabled={mut.isPending || !ws} onPress={() => {
              const action = confirmation?.fn; setConfirmation(null); action?.();
            }} />
          </View>
        </Card></View>
      </Modal>
      <Modal visible={!!deleg} transparent animationType="fade" onRequestClose={() => setDeleg(null)}>
        <View style={s.backdrop}><ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}><Card style={{ gap: 10 }}>
          <Text style={[s.h, txt]}>Delegación o sustitución</Text>
          <Input label="ID de usuario" keyboardType="number-pad" value={deleg?.userId ?? ""} onChangeText={(v) => setDeleg((d) => d && { ...d, userId: v })} />
          {people.length ? <Text style={[s.small, mutedT]}>Participantes: {people.map((p) => `${p.name} (${p.userId})`).join(", ")}</Text> : null}
          <View style={s.wrap}>
            <Chip label="Delegación" active={deleg?.kind === "delegation"} onPress={() => setDeleg((d) => d && { ...d, kind: "delegation" })} />
            <Chip label="Sustitución" active={deleg?.kind === "substitution"} onPress={() => setDeleg((d) => d && { ...d, kind: "substitution" })} />
          </View>
          <Input label="Motivo" multiline maxLength={2000} value={deleg?.reason ?? ""} onChangeText={(v) => setDeleg((d) => d && { ...d, reason: v })} />
          <Input label="Desde (AAAA-MM-DD)" value={deleg?.startsAt ?? ""} onChangeText={(v) => setDeleg((d) => d && { ...d, startsAt: v })} />
          <Input label="Hasta (AAAA-MM-DD)" value={deleg?.endsAt ?? ""} onChangeText={(v) => setDeleg((d) => d && { ...d, endsAt: v })} />
          {err ? <Text style={[s.small, { color: colors.destructive }]}>{err}</Text> : null}
          <View style={s.wrap}>
            <Button variant="ghost" label="Cancelar" onPress={() => setDeleg(null)} />
            <Button label="Crear" disabled={mut.isPending} onPress={async () => {
              if (!deleg) return;
              const id = Number(deleg.userId);
              if (!Number.isInteger(id) || id < 1 || !deleg.reason.trim() || !DATE_RE.test(deleg.startsAt) || !DATE_RE.test(deleg.endsAt) || deleg.startsAt > deleg.endsAt) return setErr("Revisa persona, motivo y fechas (AAAA-MM-DD).");
              const ok = await run({ action: "delegate", userId: id, kind: deleg.kind, reason: deleg.reason.trim(), startsAt: new Date(`${deleg.startsAt}T00:00:00`).toISOString(), endsAt: new Date(`${deleg.endsAt}T23:59:59`).toISOString() }, delegBase);
              if (ok) setDeleg(null);
            }} />
          </View>
        </Card></ScrollView></View>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  c: { flex: 1 },
  list: { padding: 16, gap: 12 },
  h: { fontSize: 16, fontFamily: "Inter_600SemiBold" },
  body: { fontSize: 14, fontFamily: "Inter_400Regular" },
  small: { fontSize: 12, fontFamily: "Inter_400Regular" },
  label: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  mono: { fontSize: 11, fontFamily: "monospace", padding: 6, borderRadius: 6 },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" },
  row: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 10, padding: 12, gap: 4 },
  rowT: { fontSize: 14, fontFamily: "Inter_600SemiBold" },
  col: { width: 250, borderRadius: 10, padding: 8, gap: 8 },
  warn: { borderWidth: 1, borderRadius: 8, padding: 10, gap: 8 },
  backdrop: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", justifyContent: "center", padding: 20 },
});
