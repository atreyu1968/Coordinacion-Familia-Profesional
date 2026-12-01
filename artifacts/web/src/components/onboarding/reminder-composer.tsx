import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Mail } from "lucide-react";
import { ErrorBox } from "./shared";

export type ReminderComposerProps = {
  subject: string;
  message: string;
  centerCount: number;
  pending: boolean;
  canPreview: boolean;
  error: string | null;
  onSubject: (v: string) => void;
  onMessage: (v: string) => void;
  onPreview: () => void;
};

export function ReminderComposer({
  subject, message, centerCount, pending, canPreview, error, onSubject, onMessage, onPreview,
}: ReminderComposerProps) {
  return (
    <div className="rounded-lg border bg-card p-3" data-testid="panel-reminder">
      <div className="mb-2 flex items-center gap-2 font-semibold"><Mail className="h-4 w-4 text-primary" /> Recordatorio a centros pendientes</div>
      <p className="mb-3 text-xs text-muted-foreground">Se escribe solo a cuentas registradas relacionadas con los centros seleccionados. Primero se prepara una vista previa; nada se envía sin confirmación.</p>
      <div className="space-y-2">
        <Input placeholder="Asunto" value={subject} maxLength={200} data-testid="input-reminder-subject" onChange={(e) => onSubject(e.target.value)} />
        <Textarea placeholder="Mensaje" value={message} rows={5} maxLength={10000} data-testid="input-reminder-message" onChange={(e) => onMessage(e.target.value)} />
        <Button className="w-full gap-2" disabled={!canPreview} onClick={onPreview} data-testid="button-preview-reminder">
          {pending ? "Preparando…" : `Preparar vista previa (${centerCount} centros)`}
        </Button>
        {centerCount === 0 && <p className="text-[11px] text-muted-foreground">Selecciona centros pendientes en la lista.</p>}
      </div>
      {error && <div className="mt-3"><ErrorBox testId="error-preview" message={error} /></div>}
    </div>
  );
}
