import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { OnboardingOperation } from "@workspace/api-client-react";
import { OperationPanel } from "./operation-panel";
import { DefinitionsPanel } from "./metrics";
import { formatCalendarDate } from "./shared";

afterEach(cleanup);
const operation: OnboardingOperation = {
  id: "fictional-preview", schoolYear: "2026/2027", subject: "Asunto ficticio",
  message: "Contenido revisable tras recargar", status: "draft",
  deliveries: [{ userId: 1, centerId: 2, name: "Docente ficticio", email: "docente@example.test",
    reason: "Cuenta relacionada", status: "preview" }],
};
function panel(overrides: Partial<React.ComponentProps<typeof OperationPanel>> = {}) {
  const onConfirm = vi.fn();
  render(<OperationPanel loading={false} error={null} operation={operation} centerName={() => "Centro ficticio"}
    confirming={false} stale={false} confirmError={null} onConfirm={onConfirm}
    onDismiss={vi.fn()} onRetry={vi.fn()} {...overrides} />);
  return onConfirm;
}
describe("incorporation communication controls", () => {
  it("renders saved subject and message and opens confirmation only for a current draft", () => {
    const onConfirm = panel();
    expect(screen.getByText(operation.subject)).toBeTruthy();
    expect(screen.getByText(operation.message)).toBeTruthy();
    fireEvent.click(screen.getByTestId("button-open-confirm"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
  it("blocks a draft that no longer matches the edited selection", () => {
    const onConfirm = panel({ stale: true });
    fireEvent.click(screen.getByTestId("button-open-confirm"));
    expect(onConfirm).not.toHaveBeenCalled();
  });
  it("does not offer sending again after confirmation and explains transport acceptance", () => {
    panel({ operation: { ...operation, status: "finished", deliveries: [{ ...operation.deliveries[0], status: "accepted" }] } });
    expect(screen.queryByTestId("button-open-confirm")).toBeNull();
    expect(screen.getByText(/no que haya llegado al buzón/)).toBeTruthy();
  });
  it("offers invitations instead of sending to directory addresses without eligible people", () => {
    panel({ operation: { ...operation, deliveries: [] } });
    expect(screen.queryByTestId("button-open-confirm")).toBeNull();
    expect(screen.getByText(/No se usan correos del directorio/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Invitaciones" }).getAttribute("href")).toBe("/invitaciones");
  });
  it("explains that one incorporated participant is not the entire staff", () => {
    render(<DefinitionsPanel metrics={[]} />);
    expect(screen.getByText(/No significa que todo su profesorado/)).toBeTruthy();
  });
  it("keeps the reference calendar day without timezone conversion", () => {
    expect(formatCalendarDate("2027-01-31")).toBe("31/01/2027");
  });
});
