import { Link } from "wouter";
import type { OnboardingOperation } from "@workspace/api-client-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Send, X } from "lucide-react";
import { DELIVERY_LABELS, ErrorBox, OPERATION_DRAFT } from "./shared";

export type OperationPanelProps = {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  operation: OnboardingOperation | undefined;
  centerName: (id: number) => string;
  confirmError: string | null;
  confirming: boolean;
  stale: boolean;
  onConfirm: () => void;
  onDismiss: () => void;
};

export function OperationPanel({
  loading, error, onRetry, operation, centerName, confirmError, confirming, stale, onConfirm, onDismiss,
}: OperationPanelProps) {
  if (loading) return <Skeleton className="h-40" />;
  if (error) return <ErrorBox testId="error-operation" message={error} onRetry={onRetry} />;
  if (!operation) return null;
  const isDraft = operation.status === OPERATION_DRAFT;
  const counts = operation.deliveries.reduce<Record<string, number>>((acc, d) => {
    acc[d.status] = (acc[d.status] ?? 0) + 1;
    return acc;
  }, {});
  return (
    <div className="rounded-lg border bg-card" data-testid="panel-operation">
      <div className="flex items-start gap-2 border-b px-3 py-2">
        <div className="min-w-0 flex-1 text-xs text-muted-foreground">
          {isDraft ? "Vista previa" : "Resultado del envío"} · {operation.schoolYear}
        </div>
        <Badge variant="outline" data-testid="status-operation">{operation.status}</Badge>
        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={onDismiss} aria-label="Cerrar" data-testid="button-dismiss-operation">
          <X className="h-4 w-4" />
        </Button>
      </div>
      <div className="space-y-1 border-b bg-muted/30 px-3 py-2 text-xs" data-testid="panel-operation-content">
        <div><span className="text-muted-foreground">Asunto: </span><span className="font-medium" data-testid="text-operation-subject">{operation.subject}</span></div>
        <p className="max-h-32 overflow-y-auto whitespace-pre-wrap" data-testid="text-operation-message">{operation.message}</p>
      </div>
      {operation.deliveries.length === 0 ? (
        <div className="space-y-2 p-3 text-xs" data-testid="status-no-recipients">
          <p>Ninguno de los centros seleccionados tiene cuentas registradas relacionadas que puedan recibir el recordatorio (jefaturas, contactos autorizados o profesorado, aunque su perfil esté incompleto).</p>
          <p className="text-muted-foreground">
            Invita al profesorado desde <Link href="/invitaciones" className="text-primary hover:underline">Invitaciones</Link>. No se usan correos del directorio general.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 px-3 py-2 text-[11px] text-muted-foreground">
            {Object.entries(counts).map(([k, v]) => (
              <span key={k}>{DELIVERY_LABELS[k] ?? k}: <b className="text-foreground">{v}</b></span>
            ))}
          </div>
          <ul className="max-h-72 divide-y overflow-y-auto border-t">
            {operation.deliveries.map((d) => (
              <li key={`${d.userId}-${d.centerId}`} className="px-3 py-1.5 text-xs" data-testid={`row-delivery-${d.userId}`}>
                <div className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-medium">{d.name}</span>
                  <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] ${d.status === "failed" ? "bg-destructive/10 text-destructive" : d.status === "accepted" ? "bg-primary/10 text-primary" : "bg-muted"}`}>
                    {DELIVERY_LABELS[d.status] ?? d.status}
                  </span>
                </div>
                <div className="truncate text-muted-foreground">{d.email} · {centerName(d.centerId)} · {d.reason}</div>
              </li>
            ))}
          </ul>
          {!isDraft && (
            <p className="border-t px-3 py-2 text-[11px] text-muted-foreground">
              "Aceptado" significa que el servidor de correo admitió el mensaje, no que haya llegado al buzón.
            </p>
          )}
        </>
      )}
      {confirmError && <div className="p-3"><ErrorBox testId="error-confirm" message={confirmError} onRetry={onRetry} /></div>}
      {isDraft && operation.deliveries.length > 0 && (
        <div className="border-t p-3">
          {stale && <p className="mb-2 text-[11px] text-destructive">El borrador ya no coincide con el formulario. Prepara una nueva vista previa.</p>}
          <Button className="w-full gap-2" disabled={confirming || stale} onClick={onConfirm} data-testid="button-open-confirm">
            <Send className="h-4 w-4" /> Enviar a {operation.deliveries.length} destinatarios
          </Button>
        </div>
      )}
    </div>
  );
}
