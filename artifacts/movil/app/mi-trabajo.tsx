import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import {
  getGetMyCollaborativeWorkQueryKey,
  useGetMyCollaborativeWork,
  type CollaborativeWorkItemState,
  type CollaborativeWorkModule,
  type CollaborativeWorkSource,
  type GetMyCollaborativeWorkParams,
} from "@workspace/api-client-react";

import { AppHeader } from "../components/AppHeader";
import { useAuth } from "../contexts/AuthContext";
import { useColors } from "../hooks/useColors";
import { openBrowserLink } from "../lib/browser-link";
import { webAppUrl } from "../lib/web-links";

const STATES = [
  { value: "all", label: "Todo" },
  { value: "new", label: "Nuevo" },
  { value: "pending", label: "Pendiente" },
  { value: "read", label: "Leído" },
  { value: "recent", label: "Actividad reciente" },
] as const;
type StateFilter = (typeof STATES)[number]["value"];
const STATE_LABEL: Record<CollaborativeWorkItemState, string> = { new: "Nuevo", pending: "Pendiente", read: "Leído", recent: "Actividad reciente" };
const PAGE = 12;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
const num = (v: string) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0; };
const fmt = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("es-ES", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); };

export default function MiTrabajoScreen() {
  const colors = useColors();
  const { user } = useAuth();
  const qc = useQueryClient();
  const raw = useLocalSearchParams<{ q?: string; state?: string; offset?: string; activityOffset?: string }>();
  const q = one(raw.q);
  const rs = one(raw.state);
  const state: StateFilter = STATES.some((s) => s.value === rs) ? (rs as StateFilter) : "all";
  const offset = num(one(raw.offset));
  const activityOffset = num(one(raw.activityOffset));
  const [draft, setDraft] = useState(q);
  const [linkError, setLinkError] = useState("");
  const [focused, setFocused] = useState(true);
  useEffect(() => setDraft(q), [q]);

  const params = { offset, activityOffset, state, ...(q ? { q } : {}) } as GetMyCollaborativeWorkParams;
  const queryKey = [...getGetMyCollaborativeWorkQueryKey(params), { userId: user?.id ?? null }];
  const query = useGetMyCollaborativeWork(params, {
    query: {
      queryKey,
      enabled: !!user && focused,
      refetchInterval: focused ? 30_000 : false,
      refetchOnMount: "always",
      refetchOnReconnect: "always",
      gcTime: 0,
    },
  });

  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      const sub = AppState.addEventListener("change", (s) => {
        if (s === "active") void qc.refetchQueries({ queryKey: ["/api/my-collaborative-work"] });
      });
      return () => {
        setFocused(false);
        sub.remove();
        void qc.cancelQueries({ queryKey: ["/api/my-collaborative-work"] });
        qc.removeQueries({ queryKey: ["/api/my-collaborative-work"] });
      };
    }, [qc]),
  );

  const update = (patch: Record<string, string | number>) => {
    const next: Record<string, string> = { q, state, offset: String(offset), activityOffset: String(activityOffset) };
    for (const [k, v] of Object.entries(patch)) next[k] = String(v);
    router.setParams(next);
  };

  const open = (href: string, mobileHref?: string) => {
    setLinkError("");
    if (mobileHref) { router.push(mobileHref as never); return; }
    const url = webAppUrl(href);
    if (!url) { setLinkError("No se pudo construir el enlace web. Ábrelo desde la versión web."); return; }
    void openBrowserLink(url).catch((e: unknown) => setLinkError(e instanceof Error ? e.message : "No se pudo abrir el enlace."));
  };

  const data = !query.isFetching && !query.isError ? query.data : undefined;
  const filtered = !!q || state !== "all";
  const c = colors;

  return (
    <View style={[styles.container, { backgroundColor: c.background }]}>
      <AppHeader title="Mi trabajo colaborativo" subtitle={data ? `${data.scopeLabel}${data.academicYear ? ` · ${data.academicYear}` : " · Sin curso activo"}` : "Curso activo"} showBack />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.searchRow}>
          <TextInput
            testID="input-search"
            accessibilityLabel="Buscar en módulos y actividad"
            value={draft}
            onChangeText={setDraft}
            onSubmitEditing={() => update({ q: draft.trim(), offset: 0, activityOffset: 0 })}
            returnKeyType="search"
            placeholder="Buscar módulo o actividad"
            placeholderTextColor={c.mutedForeground}
            style={[styles.input, { borderColor: c.border, color: c.foreground, backgroundColor: c.card }]}
          />
          <Pressable testID="button-search" accessibilityRole="button" accessibilityLabel="Buscar" onPress={() => update({ q: draft.trim(), offset: 0, activityOffset: 0 })} style={[styles.btn, { backgroundColor: c.primary }]}>
            <Feather name="search" size={18} color={c.primaryForeground} />
          </Pressable>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} accessibilityRole="radiogroup" accessibilityLabel="Filtrar por estado">
          {STATES.map((s) => {
            const on = s.value === state;
            return (
              <Pressable key={s.value} testID={`filter-state-${s.value}`} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} onPress={() => update({ state: s.value, activityOffset: 0 })} style={[styles.chip, { backgroundColor: on ? c.primary : c.muted }]}>
                <Text style={{ color: on ? c.primaryForeground : c.mutedForeground, fontSize: 12, fontFamily: "Inter_500Medium" }}>{s.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {linkError ? <Text accessibilityRole="alert" style={{ color: c.destructive }}>{linkError}</Text> : null}

        {query.isError ? (
          <View accessibilityRole="alert" style={[styles.box, { borderColor: c.destructive }]}>
            <Text style={[styles.h3, { color: c.destructive }]}>No se pudo cargar tu trabajo colaborativo</Text>
            <Text style={{ color: c.mutedForeground }}>{query.error?.message ?? "Inténtalo de nuevo."}</Text>
            <Pressable testID="button-retry" accessibilityRole="button" onPress={() => void query.refetch()} style={[styles.pill, { backgroundColor: c.primary }]}>
              <Text style={{ color: c.primaryForeground, fontFamily: "Inter_600SemiBold" }}>Reintentar</Text>
            </Pressable>
          </View>
        ) : !data ? (
          <View style={styles.center} accessibilityLabel="Cargando"><ActivityIndicator color={c.primary} /></View>
        ) : (
          <>
            <Text style={[styles.h2, { color: c.foreground }]}>Mis módulos ({data.moduleTotal})</Text>
            {data.modules.length === 0 ? (
              <Text style={{ color: c.mutedForeground }}>{filtered ? "Ningún módulo coincide con la búsqueda." : "No participas en módulos del curso activo."}</Text>
            ) : data.modules.map((m) => <ModuleCard key={m.id} m={m} open={open} />)}
            <Pager offset={offset} hasMore={data.hasMoreModules} onChange={(o) => update({ offset: o })} label="módulos" />

            <Text style={[styles.h2, { color: c.foreground }]}>Actividad</Text>
            {data.sources.map((s) => <SourceCard key={s.key} s={s} modules={data.modules} filtered={filtered} open={open} />)}
            <Pager offset={activityOffset} hasMore={data.sources.some((s) => s.hasMore)} onChange={(o) => update({ activityOffset: o })} label="actividad" />

            {data.unavailableCapabilities.length > 0 ? (
              <View style={[styles.box, { borderColor: c.border, borderStyle: "dashed" }]}>
                <Text style={[styles.h3, { color: c.mutedForeground }]}>Todavía no disponible</Text>
                {data.unavailableCapabilities.map((u) => <Text key={u} style={{ color: c.mutedForeground, fontSize: 13 }}>{u}</Text>)}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

type Open = (href: string, mobileHref?: string) => void;

function ModuleCard({ m, open }: { m: CollaborativeWorkModule; open: Open }) {
  const c = useColors();
  return (
    <View testID={`card-module-${m.id}`} style={[styles.box, { backgroundColor: c.card, borderColor: c.border }]}>
      {m.code ? <Text style={{ color: c.primary, fontSize: 12 }}>{m.code}</Text> : null}
      <Text style={[styles.h3, { color: c.foreground }]}>{m.name}</Text>
      {m.cycleName ? <Text style={{ color: c.mutedForeground, fontSize: 12 }}>{m.cycleName}</Text> : null}
      <Text style={{ color: c.mutedForeground, fontSize: 12 }}>
        {m.people} {m.people === 1 ? "persona" : "personas"} · {m.centers} {m.centers === 1 ? "centro" : "centros"}
      </Text>
      <Text style={{ color: c.mutedForeground, fontSize: 12 }}>Coordinación: {m.coordinators.length ? m.coordinators.join(", ") : m.links.length === 0 ? "Acceso personal requerido" : "Sin asignar"}</Text>
      {m.links.length === 0 ? (
        <Text style={{ color: c.mutedForeground, fontSize: 12, marginTop: 4 }}>Los recuentos reflejan las asignaciones de tu ámbito. Las conversaciones del módulo requieren acceso personal al módulo.</Text>
      ) : null}
      <View style={styles.links}>
        {m.links.map((l) => (
          <Pressable key={l.href + l.label} accessibilityRole="link" accessibilityLabel={`${l.label} de ${m.name}`} onPress={() => open(l.href, l.mobileHref)} style={[styles.linkBtn, { borderColor: c.border }]}>
            <Text style={{ color: c.primary, fontSize: 12, fontFamily: "Inter_500Medium" }}>{l.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function SourceCard({ s, modules, filtered, open }: { s: CollaborativeWorkSource; modules: CollaborativeWorkModule[]; filtered: boolean; open: Open }) {
  const c = useColors();
  return (
    <View testID={`card-source-${s.key}`} style={[styles.box, { backgroundColor: c.card, borderColor: c.border }]}>
      <View style={styles.rowBetween}>
        <Text style={[styles.h3, { color: c.foreground }]}>{s.label}</Text>
        <Pressable accessibilityRole="link" accessibilityLabel={`Ver todo en ${s.label} (web)`} onPress={() => open(s.href)}>
          <Text style={{ color: c.primary, fontSize: 12 }}>Ver todo</Text>
        </Pressable>
      </View>
      {s.status === "error" ? (
        <Text accessibilityRole="alert" style={{ color: c.destructive, fontSize: 13 }}>No se pudo consultar esta fuente. Su actividad no aparece aquí.</Text>
      ) : s.items.length === 0 ? (
        <Text style={{ color: c.mutedForeground, fontSize: 13 }}>{filtered ? "Sin resultados con estos filtros." : "Sin actividad en este curso."}</Text>
      ) : s.items.map((it) => {
        const mod = it.moduleId == null ? null : modules.find((m) => m.id === it.moduleId)?.name;
        const strong = it.state === "new" || it.state === "pending";
        return (
          <Pressable key={it.id} accessibilityRole="link" accessibilityLabel={`${STATE_LABEL[it.state]}: ${it.title}`} onPress={() => open(it.href, it.mobileHref)} style={[styles.item, { borderTopColor: c.border }]}>
            <View style={[styles.badge, { backgroundColor: strong ? c.primary : c.muted }]}>
              <Text style={{ color: strong ? c.primaryForeground : c.mutedForeground, fontSize: 10, fontFamily: "Inter_600SemiBold" }}>{STATE_LABEL[it.state]}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text numberOfLines={2} style={{ color: c.foreground, fontSize: 14, fontFamily: it.state === "read" ? "Inter_400Regular" : "Inter_600SemiBold" }}>{it.title}</Text>
              <Text style={{ color: c.mutedForeground, fontSize: 12 }}>{fmt(it.occurredAt)}{mod ? ` · ${mod}` : ""}</Text>
              {(it.workStatus || it.planPhase || it.dueDate) && <Text style={{ color: c.mutedForeground, fontSize: 12 }}>
                {[it.workStatus, it.planPhase, it.dueDate ? `Vence: ${it.dueDate}` : null].filter(Boolean).join(" · ")}
              </Text>}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function Pager({ offset, hasMore, onChange, label }: { offset: number; hasMore: boolean; onChange: (o: number) => void; label: string }) {
  const c = useColors();
  if (offset === 0 && !hasMore) return null;
  return (
    <View style={styles.pager}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Página anterior de ${label}`} disabled={offset === 0} onPress={() => onChange(Math.max(0, offset - PAGE))} style={{ opacity: offset === 0 ? 0.4 : 1 }}>
        <Feather name="chevron-left" size={22} color={c.primary} />
      </Pressable>
      <Text style={{ color: c.mutedForeground, fontSize: 12 }}>Página {Math.floor(offset / PAGE) + 1}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`Página siguiente de ${label}`} disabled={!hasMore} onPress={() => onChange(offset + PAGE)} style={{ opacity: hasMore ? 1 : 0.4 }}>
        <Feather name="chevron-right" size={22} color={c.primary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { padding: 16, gap: 12, paddingBottom: 60 },
  searchRow: { flexDirection: "row", gap: 8 },
  input: { flex: 1, borderWidth: 1, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 10, fontFamily: "Inter_400Regular" },
  btn: { width: 44, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  chips: { gap: 6 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999 },
  center: { padding: 40, alignItems: "center" },
  box: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 4 },
  h2: { fontSize: 17, fontFamily: "Inter_700Bold", marginTop: 6 },
  h3: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  pill: { alignSelf: "flex-start", paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8, marginTop: 6 },
  links: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  linkBtn: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  rowBetween: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 4 },
  item: { flexDirection: "row", gap: 10, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, alignItems: "flex-start" },
  badge: { borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, marginTop: 2 },
  pager: { flexDirection: "row", justifyContent: "flex-end", alignItems: "center", gap: 12 },
});
