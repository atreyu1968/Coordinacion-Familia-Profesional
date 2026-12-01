import React from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
type P = Record<string, any> & { children?: React.ReactNode };
const hook = vi.hoisted(() => ({ data: {} as any, error: false, mutate: vi.fn(), invalidate: vi.fn(), refetch: vi.fn(), meeting: vi.fn() }));
vi.mock("react-native", () => ({
  View: ({ children }: P) => <div>{children}</div>,
  Text: ({ children }: P) => <span>{children}</span>,
  ScrollView: ({ children }: P) => <div>{children}</div>,
  Pressable: ({ children, onPress, disabled, accessibilityLabel }: P) =>
    <button aria-label={accessibilityLabel} disabled={disabled} onClick={onPress}>{children}</button>,
  TextInput: ({ value, onChangeText, accessibilityLabel }: P) =>
    <input aria-label={accessibilityLabel} value={value ?? ""} onChange={e => onChangeText?.(e.target.value)} />,
  Modal: ({ visible, children }: P) => visible ? <div role="dialog">{children}</div> : null,
  StyleSheet: { create: (s: unknown) => s, hairlineWidth: 1 },
  AppState: { addEventListener: () => ({ remove: vi.fn() }) },
}));
vi.mock("expo-router", () => ({ useLocalSearchParams: () => ({ moduleId: "2" }), useFocusEffect: () => {} }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({
  invalidateQueries: hook.invalidate, refetchQueries: hook.refetch,
}) }));
vi.mock("@workspace/api-client-react", () => ({
  getListMeetingsQueryKey: () => ["/api/meetings"],
  useCreateMeeting: () => ({ mutateAsync: hook.meeting, isPending: false }),
  getGetModuleWorkPlanQueryKey: (id: number) => [`/api/modules/${id}/work-plan`],
  useGetModuleWorkPlan: () => ({ data: hook.data, isError: hook.error, isLoading: false, refetch: hook.refetch }),
  useOperateModuleWorkPlan: () => ({ mutateAsync: hook.mutate, isPending: false }),
}));
vi.mock("../../../movil/components/AppHeader", () => ({ AppHeader: ({ title }: P) => <h1>{title}</h1> }));
vi.mock("../../../movil/components/ui", () => ({
  Card: ({ children }: P) => <section>{children}</section>,
  Button: ({ label, onPress, disabled }: P) => <button disabled={disabled} onClick={onPress}>{label}</button>,
  Loading: () => <p>Cargando</p>, ErrorState: () => <p>Error de lectura</p>,
}));
vi.mock("../../../movil/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: 5 } }) }));
vi.mock("../../../movil/hooks/useColors", () => ({ useColors: () => new Proxy({}, { get: () => "#123" }) }));
vi.mock("../../../movil/lib/browser-link", () => ({ openBrowserLink: vi.fn() }));
vi.mock("../../../movil/lib/web-links", () => ({ webAppUrl: (href: string) => `https://example.test${href}` }));
const base = {
  moduleId: 2, moduleName: "Módulo ficticio", academicYear: "2026/2027", revision: 3,
  phase: "proposal", title: "Plan ficticio móvil", objective: "Objetivo",
  canOrganize: true, canConfirm: true, curriculumChanged: false, diagnostics: [],
  tasks: [], delegations: [], history: [], sources: [],
};
async function renderMobile() {
  const { default: Screen } = await vi.importActual<{ default: React.ComponentType }>("../../../movil/app/plan-modulo.tsx");
  return { Screen, ...render(<Screen />) };
}
beforeEach(() => { hook.meeting.mockReset().mockResolvedValue({ id: 60 }); hook.data = structuredClone(base); hook.error = false; hook.mutate.mockResolvedValue(base); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });
describe("mobile and PWA shared work plan", () => {
  it("convenes the delegated module from mobile and disables creation after revocation", async () => {
    const delegation = { id: 8, userId: 5, userName: "Docente ficticio", grantorId: 1, grantorName: "Coordinación",
      kind: "delegation", reason: "Ensayo", startsAt: "2026-01-01T00:00:00Z", endsAt: "2030-01-01T00:00:00Z",
      accepted: false, revoked: false };
    hook.data = { ...base, canConfirm: false, canOrganize: false, delegations: [delegation] };
    const { Screen, rerender } = await renderMobile();
    expect(screen.queryByText("Convocar reunión")).toBeNull();
    fireEvent.click(screen.getByText("Aceptar"));
    await waitFor(() => expect(hook.mutate).toHaveBeenCalledWith(expect.objectContaining({
      moduleId: 2, data: expect.objectContaining({ action: "accept_delegation", delegationId: 8 }),
    })));
    hook.data = { ...hook.data, canOrganize: true, delegations: [{ ...delegation, accepted: true }] };
    rerender(<Screen />);
    fireEvent.click(screen.getByText("Convocar reunión"));
    fireEvent.change(screen.getByLabelText("Título de la reunión"), { target: { value: "Reunión móvil" } });
    fireEvent.click(screen.getByText("Crear reunión"));
    await waitFor(() => expect(hook.meeting).toHaveBeenCalledWith({ data: {
      title: "Reunión móvil", description: null, audienceType: "module", audienceIds: [2], scheduledAt: null,
    } }));
    await waitFor(() => expect(screen.queryByLabelText("Título de la reunión")).toBeNull());
    fireEvent.click(screen.getByText("Convocar reunión"));
    fireEvent.change(screen.getByLabelText("Título de la reunión"), { target: { value: "Borrador revocado" } });
    hook.data = { ...hook.data, canOrganize: false, delegations: [{ ...delegation, accepted: true, revoked: true }] };
    rerender(<Screen />);
    expect((screen.getByText("Crear reunión") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText("Crear reunión"));
    expect(hook.meeting).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText("Título de la reunión") as HTMLInputElement).value).toBe("Borrador revocado");
  });
  it("offers real list/calendar/board navigation", async () => {
    hook.data.tasks = [{
      id: 3, title: "Tarea ficticia", status: "pending", priority: "normal", description: "", objective: "",
      deliverable: "", links: [], sectionKeys: [], participants: [], startDate: null, dueDate: null, stableKey: null,
    }];
    await renderMobile();
    expect(screen.getByText("Lista")).toBeTruthy();
    expect(screen.getByText("Calendario")).toBeTruthy();
    fireEvent.click(screen.getByText("Tablero"));
    expect(screen.getByText(/Pendiente de revisión \(0\)/)).toBeTruthy();
  });
  it("confirms using a visible modal rather than the unavailable browser Alert", async () => {
    await renderMobile();
    fireEvent.click(screen.getByText("Confirmar plan"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(hook.mutate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Continuar"));
    await waitFor(() => expect(hook.mutate).toHaveBeenCalledWith({ moduleId: 2,
      data: { action: "confirm", academicYear: "2026/2027", revision: 3 } }));
  });
  it("hides stale workspace after a read error", async () => {
    hook.error = true;
    await renderMobile();
    expect(screen.getByText("Error de lectura")).toBeTruthy();
    expect(screen.queryByText("Plan ficticio móvil")).toBeNull();
    expect(screen.queryByText("Confirmar plan")).toBeNull();
  });
  it("preserves typing focus and refuses to save into a new academic year", async () => {
    const { Screen, rerender } = await renderMobile();
    fireEvent.click(screen.getByText("Editar plan"));
    const input = screen.getByLabelText("Título");
    input.focus();
    fireEvent.change(input, { target: { value: "Borrador humano móvil" } });
    expect(screen.getByLabelText("Título")).toBe(input);
    expect(document.activeElement).toBe(input);
    hook.data = { ...hook.data, academicYear: "2027/2028" };
    rerender(<Screen />);
    fireEvent.click(screen.getByText("Guardar"));
    expect(hook.mutate).not.toHaveBeenCalled();
    expect((screen.getByLabelText("Título") as HTMLInputElement).value).toBe("Borrador humano móvil");
    expect(screen.getAllByText(/El curso activo ha cambiado/).length).toBeGreaterThan(0);
  });
});
