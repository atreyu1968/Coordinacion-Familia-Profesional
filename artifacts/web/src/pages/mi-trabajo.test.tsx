import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { CollaborativeWork } from "@workspace/api-client-react";

// Route + query are test doubles for rendering only; they are not evidence of
// server authorization, which is enforced and tested in the API server.
const route = vi.hoisted(() => ({ search: new URLSearchParams(), set: vi.fn() }));
vi.mock("wouter", () => ({
  useSearchParams: () => [route.search, (fn: (p: URLSearchParams) => URLSearchParams) => {
    route.search = fn(route.search);
    route.set(route.search.toString());
  }],
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a>,
}));
vi.mock("@/lib/auth", () => ({ useAuth: () => ({ user: { id: 7, role: "teacher" } }) }));
const hook = vi.hoisted(() => ({ result: {} as Record<string, unknown>, calls: [] as unknown[] }));
vi.mock("@workspace/api-client-react", () => ({
  getGetMyCollaborativeWorkQueryKey: (p: unknown) => ["/api/my-collaborative-work", p],
  useGetMyCollaborativeWork: (params: unknown, opts: unknown) => {
    hook.calls.push({ params, opts });
    return { refetch: vi.fn(), isFetching: false, isError: false, error: null, ...hook.result };
  },
}));

import MiTrabajoPage from "./mi-trabajo";

const base: CollaborativeWork = {
  generatedAt: "2025-03-01T10:00:00Z",
  academicYear: "2024-2025",
  scopeLabel: "Docente",
  moduleTotal: 2,
  hasMoreModules: true,
  modules: [
    { id: 1, code: "3001", name: "Comunicación empresarial", cycleName: "Gestión Administrativa", coordinators: ["Marta Rivero"], people: 14, centers: 6, links: [{ label: "Foro", href: "/foros?module=1" }] },
    { id: 2, code: null, name: "Tratamiento informático", cycleName: null, coordinators: [], people: 3, centers: 1, links: [] },
  ],
  sources: [
    { key: "announcements", label: "Anuncios", status: "ok", hasMore: false, href: "/anuncios", items: [
      { id: "a1", title: "Reunión de seguimiento", state: "new", href: "/anuncios?aviso=4", occurredAt: "2025-02-28T09:00:00Z", moduleId: 1 },
      { id: "a2", title: "Calendario FCT", state: "read", href: "/anuncios?aviso=5", occurredAt: "2025-02-20T09:00:00Z", moduleId: null },
    ] },
    { key: "resources", label: "Recursos", status: "ok", hasMore: false, href: "/recursos", items: [
      { id: "r1", title: "Rúbrica RA2", state: "pending", href: "/recursos?aviso=9", occurredAt: "2025-02-27T09:00:00Z", moduleId: 1 },
      { id: "r2", title: "Plantilla de acta", state: "recent", href: "/recursos?aviso=10", occurredAt: "2025-02-26T09:00:00Z", moduleId: 2 },
    ] },
    { key: "forums", label: "Foros", status: "error", hasMore: false, href: "/foros", items: [] },
  ],
  unavailableCapabilities: ["Tareas asignadas"],
};

afterEach(() => { cleanup(); route.search = new URLSearchParams(); hook.result = {}; hook.calls = []; });

describe("Mi trabajo colaborativo", () => {
  it("shows a skeleton while loading", () => {
    hook.result = { data: undefined, isFetching: true };
    render(<MiTrabajoPage />);
    expect(screen.getByTestId("status-loading").textContent).toContain("Cargando");
  });

  it("hides previous data during refetch and on error", () => {
    hook.result = { data: base, isFetching: true };
    const v = render(<MiTrabajoPage />);
    expect(screen.queryByText("Comunicación empresarial")).toBeNull();
    hook.result = { data: base, isError: true, error: { message: "Fallo" } };
    v.rerender(<MiTrabajoPage />);
    expect(screen.queryByText("Comunicación empresarial")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("No se pudo cargar");
    expect(screen.getByTestId("button-retry")).toBeTruthy();
  });

  it("renders modules, the four activity states, links, failed sources and unavailable capabilities", () => {
    hook.result = { data: base };
    render(<MiTrabajoPage />);
    expect(screen.getByText("14 personas")).toBeTruthy();
    expect(screen.getByText("6 centros")).toBeTruthy();
    expect(screen.getByText("Marta Rivero")).toBeTruthy();
    for (const label of ["Nuevo", "Leído", "Pendiente", "Actividad reciente"]) {
      expect(screen.getAllByText(label).some((el) => el.tagName === "SPAN")).toBe(true);
    }
    expect(screen.getByTestId("link-item-r1").getAttribute("href")).toBe("/recursos?aviso=9");
    expect(screen.getByTestId("link-item-a1").getAttribute("href")).toBe("/anuncios?aviso=4");
    expect(screen.getByRole("link", { name: "Foro" }).getAttribute("href")).toBe("/foros?module=1");
    expect(screen.getByTestId("link-source-forums").getAttribute("href")).toBe("/foros");
    const failed = screen.getByTestId("card-source-forums");
    expect(within(failed).getByRole("alert").textContent).toContain("No se pudo consultar");
    expect(within(failed).queryByText(/0/)).toBeNull();
    expect(screen.getByTestId("text-module-scope-2").textContent).toContain("acceso personal");
    expect(screen.getByText("Tareas asignadas")).toBeTruthy();
  });

  it("distinguishes empty from no results", () => {
    const empty = { ...base, modules: [], moduleTotal: 0, hasMoreModules: false, sources: base.sources.map((s) => ({ ...s, status: "ok" as const, items: [] })), unavailableCapabilities: [] };
    hook.result = { data: empty };
    const v = render(<MiTrabajoPage />);
    expect(screen.getByText("Sin módulos asignados")).toBeTruthy();
    route.search = new URLSearchParams("q=zzz");
    v.rerender(<MiTrabajoPage />);
    expect(screen.getByText("Sin resultados")).toBeTruthy();
  });

  it("writes filters and pagination to the URL and scopes the query key by user", () => {
    hook.result = { data: base };
    const v = render(<MiTrabajoPage />);
    fireEvent.change(screen.getByLabelText("Buscar en módulos y actividad"), { target: { value: "rúbrica" } });
    fireEvent.click(screen.getByTestId("button-search"));
    expect(route.search.get("q")).toBe("rúbrica");
    const group = screen.getByRole("radiogroup", { name: "Filtrar por estado" });
    fireEvent.click(within(group).getByRole("radio", { name: "Pendiente" }));
    expect(route.search.get("state")).toBe("pending");
    fireEvent.click(screen.getByRole("button", { name: "Página siguiente de módulos" }));
    expect(route.search.get("offset")).toBe("12");
    v.rerender(<MiTrabajoPage />);
    const last = hook.calls.at(-1) as { params: Record<string, unknown>; opts: { query: { queryKey: unknown[]; refetchInterval: number } } };
    expect(last.params).toMatchObject({ q: "rúbrica", state: "pending", offset: 12, activityOffset: 0 });
    expect(last.opts.query.queryKey).toContainEqual({ userId: 7 });
    expect(last.opts.query.refetchInterval).toBe(30000);
  });
});
