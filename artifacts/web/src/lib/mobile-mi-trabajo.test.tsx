import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Render doubles only: server authorization is not simulated or asserted here.
type P = Record<string, unknown> & { children?: React.ReactNode };
const strip = ({ style: _s, testID, accessibilityRole, accessibilityLabel, accessibilityState: _a, onPress, disabled, children, ...rest }: P) => ({
  "data-testid": testID, role: accessibilityRole === "link" ? "link" : accessibilityRole, "aria-label": accessibilityLabel,
  onClick: disabled ? undefined : onPress, "aria-disabled": disabled || undefined, children, ...rest,
});
vi.mock("react-native", () => ({
  View: (p: P) => <div {...(strip(p) as object)} />,
  Text: (p: P) => <span {...(strip(p) as object)} />,
  Pressable: (p: P) => <button type="button" {...(strip(p) as object)} />,
  ScrollView: (p: P) => <div {...(strip(p) as object)} />,
  TextInput: ({ value, onChangeText, onSubmitEditing, accessibilityLabel, testID }: P) => (
    <input data-testid={testID as string} aria-label={accessibilityLabel as string} value={value as string}
      onChange={(e) => (onChangeText as (v: string) => void)(e.target.value)}
      onKeyDown={(e) => { if (e.key === "Enter") (onSubmitEditing as () => void)(); }} />
  ),
  ActivityIndicator: () => <div role="progressbar" />,
  AppState: { addEventListener: vi.fn(() => ({ remove: vi.fn() })) },
  StyleSheet: { create: (s: unknown) => s, hairlineWidth: 1 },
}));
vi.mock("@expo/vector-icons", () => ({ Feather: () => null }));

const nav = vi.hoisted(() => ({
  params: {} as Record<string, string>,
  push: vi.fn(), setParams: vi.fn(),
  cleanup: null as null | (() => void),
}));
vi.mock("expo-router", async () => {
  const R = await vi.importActual<typeof import("react")>("react");
  return {
    router: { push: nav.push, setParams: nav.setParams },
    useLocalSearchParams: () => nav.params,
    useFocusEffect: (cb: () => (() => void) | void) => {
      R.useEffect(() => { const c = cb(); nav.cleanup = c ?? null; return c ?? undefined; }, [cb]);
    },
  };
});
const qc = vi.hoisted(() => ({ cancelQueries: vi.fn(), removeQueries: vi.fn(), refetchQueries: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => qc }));

const q = vi.hoisted(() => ({ result: {} as Record<string, unknown>, calls: [] as Array<{ params: unknown; opts: { query: Record<string, unknown> } }> }));
vi.mock("@workspace/api-client-react", () => ({
  getGetMyCollaborativeWorkQueryKey: (p: unknown) => ["/api/my-collaborative-work", p],
  useGetMyCollaborativeWork: (params: unknown, opts: { query: Record<string, unknown> }) => {
    q.calls.push({ params, opts });
    return { refetch: vi.fn(), isFetching: false, isError: false, error: null, ...q.result };
  },
}));

const M = "../../../movil";
const browser = vi.hoisted(() => ({ open: vi.fn(), url: "https://coordina.test" as string | null }));
vi.mock("../../../movil/components/AppHeader", () => ({ AppHeader: ({ title }: { title: string }) => <header><h1>{title}</h1></header> }));
vi.mock("../../../movil/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: 42, role: "department_head" } }) }));
vi.mock("../../../movil/hooks/useColors", () => ({ useColors: () => new Proxy({}, { get: () => "#123" }) }));
vi.mock("../../../movil/lib/browser-link", () => ({ openBrowserLink: browser.open }));
vi.mock("../../../movil/lib/web-links", () => ({ webAppUrl: (h: string) => (browser.url ? `${browser.url}${h}` : null) }));

const data = {
  generatedAt: "2025-03-01T10:00:00Z", academicYear: "2024-2025", scopeLabel: "Jefatura de departamento",
  moduleTotal: 1, hasMoreModules: false,
  modules: [{ id: 3, code: "3002", name: "Recursos humanos", cycleName: null, coordinators: ["Luis Afonso"], people: 9, centers: 4, links: [] },
    { id: 4, code: null, name: "Ofimática", cycleName: null, coordinators: [], people: 2, centers: 1, links: [] }],
  sources: [
    { key: "events", label: "Reuniones", status: "ok", hasMore: false, href: "/eventos", items: [
      { id: "e1", title: "Reunión de módulo", state: "new", href: "/eventos?aviso=3", mobileHref: "/eventos?aviso=3", occurredAt: "2025-02-28T09:00:00Z", moduleId: 3 },
      { id: "r1", title: "Rúbrica final", state: "pending", href: "/recursos?aviso=8", occurredAt: "2025-02-27T09:00:00Z", moduleId: 3 },
    ] },
    { key: "forums", label: "Foros", status: "error", hasMore: false, href: "/foros", items: [] },
    { key: "resources", label: "Recursos", status: "ok", hasMore: false, href: "/recursos", items: [] },
  ],
  unavailableCapabilities: [],
};

async function renderScreen() {
  const { default: Screen } = await vi.importActual<{ default: React.ComponentType }>(`${M}/app/mi-trabajo.tsx`);
  return render(<Screen />);
}

beforeEach(() => { nav.params = {}; browser.url = "https://coordina.test"; browser.open.mockResolvedValue(undefined); });
afterEach(() => { cleanup(); vi.clearAllMocks(); q.result = {}; q.calls = []; });

describe("móvil: Mi trabajo colaborativo", () => {
  it("muestra carga y oculta datos previos durante la recarga y el error", async () => {
    q.result = { data, isFetching: true };
    const v = await renderScreen();
    expect(screen.getByLabelText("Cargando")).toBeTruthy();
    expect(screen.queryByText("Recursos humanos")).toBeNull();
    q.result = { data, isError: true, error: { message: "Sin conexión" } };
    const { default: Screen } = await vi.importActual<{ default: React.ComponentType }>(`${M}/app/mi-trabajo.tsx`);
    v.rerender(<Screen />);
    expect(screen.queryByText("Recursos humanos")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("No se pudo cargar");
  });

  it("muestra contexto del módulo, fuente fallida y fuente vacía sin ceros", async () => {
    q.result = { data };
    await renderScreen();
    expect(screen.getByText(/9 personas · 4 centros/)).toBeTruthy();
    expect(screen.getByText(/Luis Afonso/)).toBeTruthy();
    expect(screen.getAllByText(/requieren acceso personal/).length).toBe(2);
    expect(screen.getByText(/Coordinación: Acceso personal requerido/)).toBeTruthy();
    expect(screen.queryByText(/Sin asignar/)).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("No se pudo consultar esta fuente");
    expect(screen.getByText("Sin actividad en este curso.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Nuevo: Reunión de módulo" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Pendiente: Rúbrica final" })).toBeTruthy();
  });

  it("abre destino nativo con mobileHref y web en otro caso, mostrando errores", async () => {
    q.result = { data };
    await renderScreen();
    fireEvent.click(screen.getByRole("link", { name: "Nuevo: Reunión de módulo" }));
    expect(nav.push).toHaveBeenCalledWith("/eventos?aviso=3");
    expect(browser.open).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("link", { name: "Pendiente: Rúbrica final" }));
    expect(browser.open).toHaveBeenCalledWith("https://coordina.test/recursos?aviso=8");
    fireEvent.click(screen.getByRole("link", { name: "Ver todo en Foros (web)" }));
    expect(browser.open).toHaveBeenLastCalledWith("https://coordina.test/foros");
    browser.open.mockRejectedValueOnce(new Error("Navegador no disponible"));
    fireEvent.click(screen.getByRole("link", { name: "Ver todo en Recursos (web)" }));
    await waitFor(() => expect(screen.getByText("Navegador no disponible")).toBeTruthy());
    browser.url = null;
    fireEvent.click(screen.getByRole("link", { name: "Ver todo en Recursos (web)" }));
    expect(screen.getByText(/No se pudo construir el enlace web/)).toBeTruthy();
  });

  it("filtros accesibles con aria-checked y parámetros de ruta", async () => {
    nav.params = { state: "pending", q: "acta" };
    q.result = { data };
    await renderScreen();
    expect(screen.getByTestId("filter-state-pending").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByTestId("filter-state-all").getAttribute("aria-checked")).toBe("false");
    expect(q.calls.at(-1)?.params).toMatchObject({ state: "pending", q: "acta", offset: 0, activityOffset: 0 });
    expect(q.calls.at(-1)?.opts.query.queryKey).toContainEqual({ userId: 42 });
    fireEvent.click(screen.getByTestId("filter-state-new"));
    expect(nav.setParams).toHaveBeenLastCalledWith(expect.objectContaining({ state: "new", activityOffset: "0", q: "acta" }));
    fireEvent.change(screen.getByLabelText("Buscar en módulos y actividad"), { target: { value: "rúbrica" } });
    fireEvent.click(screen.getByRole("button", { name: "Buscar" }));
    expect(nav.setParams).toHaveBeenLastCalledWith(expect.objectContaining({ q: "rúbrica", offset: "0" }));
  });

  it("cancela y elimina la caché al salir de la pantalla", async () => {
    q.result = { data };
    await renderScreen();
    act(() => nav.cleanup?.());
    expect(qc.cancelQueries).toHaveBeenCalledWith({ queryKey: ["/api/my-collaborative-work"] });
    expect(qc.removeQueries).toHaveBeenCalledWith({ queryKey: ["/api/my-collaborative-work"] });
  });
});
