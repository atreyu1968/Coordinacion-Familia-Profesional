import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ModuleWorkWorkspace, ModuleWorkTask } from "@workspace/api-client-react";
const hook = vi.hoisted(() => ({ state: {} as any, operate: vi.fn(), retry: vi.fn(), meeting: vi.fn(), invalidate: vi.fn() }));
vi.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: hook.invalidate }) }));
vi.mock("@workspace/api-client-react", () => ({
  getListMeetingsQueryKey: () => ["/api/meetings"],
  useCreateMeeting: () => ({ mutateAsync: hook.meeting, isPending: false }),
}));
vi.mock("./use-work-plan", () => ({
  useWorkPlan: () => ({ ...hook.state, operate: hook.operate, userId: 5, pending: false }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
import { ModuleWorkPlan } from "./module-work-plan";
import { TaskDialog } from "./task-dialog";
import { TaskDetail } from "./task-detail";
import { CalendarView, KanbanView } from "./views";
import { taskFields } from "./model";

const task: ModuleWorkTask = {
  id: 41, stableKey: "v1:collect", title: "Tarea ficticia", objective: "Objetivo visible",
  description: "Descripción visible", priority: "normal", status: "pending",
  startDate: "2027-01-02", dueDate: "2027-01-05", deliverable: "Entregable visible",
  sectionKeys: ["PD-01"], links: [{ kind: "resource", id: 88 }], participants: [],
};
const base: ModuleWorkWorkspace = {
  moduleId: 2, moduleName: "Módulo ficticio", academicYear: "2026/2027", revision: 3,
  phase: "confirmed", title: "Plan ficticio", objective: "Objetivo del plan",
  canOrganize: true, canConfirm: true, curriculumChanged: false, diagnostics: [],
  tasks: [task], delegations: [], history: [], sources: [],
};
beforeEach(() => {
  hook.meeting.mockReset().mockResolvedValue({ id: 60 });
  hook.state = { data: base, query: { isLoading: false, isError: false, isFetching: false, refetch: hook.retry } };
  hook.operate.mockResolvedValue(base);
  vi.spyOn(window, "confirm").mockReturnValue(true);
});
afterEach(() => { cleanup(); localStorage.clear(); vi.clearAllMocks(); });

describe("module work plan presentation", () => {
  it("lets an ordinary teacher accept delegation and convene only their module, then blocks a revoked draft", async () => {
    const delegation = { id: 8, userId: 5, userName: "Docente ficticio", grantorId: 1, grantorName: "Coordinación",
      kind: "delegation", reason: "Ensayo", startsAt: "2026-01-01T00:00:00Z", endsAt: "2030-01-01T00:00:00Z",
      accepted: false, revoked: false };
    hook.state.data = { ...base, canConfirm: false, canOrganize: false, delegations: [delegation] };
    const { rerender } = render(<ModuleWorkPlan moduleId={2} />);
    expect(screen.queryByText("Convocar reunión")).toBeNull();
    fireEvent.click(screen.getByTestId("button-accept-delegation-8"));
    await waitFor(() => expect(hook.operate).toHaveBeenCalledWith(expect.objectContaining({ action: "accept_delegation", delegationId: 8 }), undefined));
    hook.state.data = { ...hook.state.data, canOrganize: true, delegations: [{ ...delegation, accepted: true }] };
    rerender(<ModuleWorkPlan moduleId={2} />);
    fireEvent.click(screen.getByText("Convocar reunión"));
    fireEvent.change(screen.getByLabelText("Título de la reunión"), { target: { value: "Reunión voluntaria" } });
    fireEvent.click(screen.getByText("Crear reunión"));
    await waitFor(() => expect(hook.meeting).toHaveBeenCalledWith({ data: {
      title: "Reunión voluntaria", description: null, audienceType: "module", audienceIds: [2], scheduledAt: null,
    } }));
    await waitFor(() => expect(screen.queryByLabelText("Título de la reunión")).toBeNull());
    fireEvent.click(screen.getByText("Convocar reunión"));
    fireEvent.change(screen.getByLabelText("Título de la reunión"), { target: { value: "Borrador retenido" } });
    hook.state.data = { ...hook.state.data, canOrganize: false, delegations: [{ ...delegation, accepted: true, revoked: true }] };
    rerender(<ModuleWorkPlan moduleId={2} />);
    expect((screen.getByText("Crear reunión") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText("Crear reunión"));
    expect(hook.meeting).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText("Título de la reunión") as HTMLInputElement).value).toBe("Borrador retenido");
  });
  it("offers the three views and links to task detail without forced assignment", () => {
    render(<ModuleWorkPlan moduleId={2} />);
    expect(screen.getByTestId("tab-list")).toBeTruthy();
    expect(screen.getByTestId("tab-calendar")).toBeTruthy();
    expect(screen.getByTestId("tab-kanban")).toBeTruthy();
    expect(screen.queryByText("Asignar responsable")).toBeNull();
    expect(document.querySelector("#plan-trabajo")).toBeTruthy();
  });
  it("only generates when absent and never promises to overwrite existing plans", async () => {
    const { unmount } = render(<ModuleWorkPlan moduleId={2} />);
    expect(screen.queryByTestId("button-generate-plan")).toBeNull();
    unmount();
    hook.state.data = { ...base, phase: "absent", revision: 0, tasks: [] };
    render(<ModuleWorkPlan moduleId={2} />);
    fireEvent.click(screen.getByTestId("button-generate-plan"));
    await waitFor(() => expect(hook.operate).toHaveBeenCalled());
    expect(hook.operate.mock.calls[0][0]).toEqual({ action: "generate" });
  });
  it("hides old workspace after a read failure", () => {
    hook.state = { data: undefined, query: { isError: true, refetch: hook.retry, error: new Error("Error ficticio") } };
    render(<ModuleWorkPlan moduleId={2} />);
    expect(screen.queryByText("Plan ficticio")).toBeNull();
    fireEvent.click(screen.getByTestId("button-retry-work-plan"));
    expect(hook.retry).toHaveBeenCalled();
  });
  it("keeps a plan editor open but disables saving across a read error", () => {
    const { rerender } = render(<ModuleWorkPlan moduleId={2} />);
    fireEvent.click(screen.getByTestId("button-edit-plan"));
    fireEvent.change(screen.getByTestId("input-plan-title"), { target: { value: "Mi plan sin guardar" } });
    hook.state = { data: undefined, query: { isError: true, refetch: hook.retry, error: new Error("Error ficticio") } };
    rerender(<ModuleWorkPlan moduleId={2} />);
    expect((screen.getByTestId("input-plan-title") as HTMLInputElement).value).toBe("Mi plan sin guardar");
    expect((screen.getByTestId("button-save-plan") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByTestId("text-plan-title")).toBeNull();
  });
  it("shows unavailable links explicitly and sends only own voluntary actions", () => {
    const action = vi.fn();
    render(<TaskDetail task={task} sources={[]} userId={5} confirmed canOrganize={false} busy={false}
      onClose={vi.fn()} onEdit={vi.fn()} onAction={action} />);
    expect(screen.getByText("Recurso no disponible")).toBeTruthy();
    expect(screen.getByText("Entregable visible")).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-volunteer"));
    expect(action).toHaveBeenCalledWith("volunteer");
    expect(screen.queryByTestId("button-edit-task")).toBeNull();
  });
  it("supports keyboard-friendly board moves and a dated calendar entry", () => {
    const move = vi.fn(), open = vi.fn();
    const { unmount } = render(<KanbanView tasks={[task]} onOpen={open} onMove={move} canMove={() => true} busy={false} />);
    const select = screen.getByRole("combobox");
    fireEvent.change(select, { target: { value: "review" } });
    expect(move).toHaveBeenCalledWith(task, "review");
    expect(screen.getAllByText("Pendiente de revisión").length).toBeGreaterThan(0);
    unmount();
    render(<CalendarView tasks={[task]} onOpen={open} />);
    fireEvent.click(screen.getByText(task.title));
    expect(open).toHaveBeenCalledWith(task.id);
  });
  it("keeps an editor draft and its original revision when data refreshes", async () => {
    const save = vi.fn().mockResolvedValue(false);
    const props = { open: true, onOpenChange: vi.fn(), draftKey: "test-draft",
      initial: taskFields(task), current: { revision: 3, academicYear: "2026/2027" },
      sources: [], title: "Editar", busy: false, onSubmit: save };
    const { rerender } = render(<TaskDialog {...props} />);
    fireEvent.change(screen.getByTestId("input-task-title"), { target: { value: "Mi borrador humano" } });
    rerender(<TaskDialog {...props} initial={{ ...taskFields(task), title: "Edición de otra persona" }}
      current={{ revision: 4, academicYear: "2026/2027" }} />);
    expect((screen.getByTestId("input-task-title") as HTMLInputElement).value).toBe("Mi borrador humano");
    fireEvent.click(screen.getByTestId("button-save-task"));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({ title: "Mi borrador humano" }),
      { revision: 3, academicYear: "2026/2027" }));
  });
  it("blocks a draft from another academic year without deleting its text", () => {
    const save = vi.fn();
    const props = { open: true, onOpenChange: vi.fn(), draftKey: "year-draft",
      initial: taskFields(task), current: { revision: 3, academicYear: "2026/2027" },
      sources: [], title: "Editar", busy: false, onSubmit: save };
    const { rerender } = render(<TaskDialog {...props} />);
    fireEvent.change(screen.getByTestId("input-task-title"), { target: { value: "Borrador del curso anterior" } });
    rerender(<TaskDialog {...props} current={{ revision: 3, academicYear: "2027/2028" }} />);
    expect((screen.getByTestId("input-task-title") as HTMLInputElement).value).toBe("Borrador del curso anterior");
    expect((screen.getByTestId("button-save-task") as HTMLButtonElement).disabled).toBe(true);
    expect(save).not.toHaveBeenCalled();
  });
});
