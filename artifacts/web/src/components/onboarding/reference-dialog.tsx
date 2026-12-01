import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useSetOnboardingReference, getGetOnboardingQueryKey } from "@workspace/api-client-react";
import { getApiErrorMessage } from "@/lib/user-management";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { ErrorBox } from "./shared";

export type ReferenceDialogProps = { schoolYear: string; initial: string | null; onClose: () => void };

export function ReferenceDialog({ schoolYear, initial, onClose }: ReferenceDialogProps) {
  const qc = useQueryClient();
  const [value, setValue] = useState(initial?.slice(0, 10) ?? "");
  const [error, setError] = useState<string | null>(null);
  const mut = useSetOnboardingReference();
  const save = (referenceDate: string | null) => {
    setError(null);
    mut.mutate(
      { data: { schoolYear, referenceDate } },
      {
        onSuccess: () => {
          void qc.invalidateQueries({ queryKey: getGetOnboardingQueryKey() });
          toast({ title: "Fecha de referencia guardada" });
          onClose();
        },
        onError: (e) => setError(getApiErrorMessage(e) ?? "No se pudo guardar la fecha."),
      },
    );
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !mut.isPending) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Fecha de referencia · {schoolYear}</DialogTitle>
          <DialogDescription>Es solo orientativa: ayuda a leer el avance del curso pero no cierra plazos ni impide registrarse.</DialogDescription>
        </DialogHeader>
        <Input type="date" value={value} onChange={(e) => setValue(e.target.value)} data-testid="input-reference-date" />
        {error && <ErrorBox testId="error-reference" message={error} />}
        <DialogFooter className="gap-2">
          <Button variant="ghost" disabled={mut.isPending} onClick={() => save(null)} data-testid="button-clear-reference">Quitar fecha</Button>
          <Button disabled={mut.isPending || !value} onClick={() => save(value)} data-testid="button-save-reference">
            {mut.isPending ? "Guardando…" : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
