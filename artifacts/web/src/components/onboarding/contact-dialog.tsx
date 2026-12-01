import { useState } from "react";
import {
  useSetOnboardingContact,
  type OnboardingCenter,
  type OnboardingContactInputCapacity,
  type OnboardingPerson,
} from "@workspace/api-client-react";
import { getApiErrorMessage } from "@/lib/user-management";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { CAPACITY_LABELS, ErrorBox } from "./shared";

export type ContactDialogProps = {
  schoolYear: string;
  center: OnboardingCenter;
  person: OnboardingPerson;
  onClose: () => void;
  onSaved: () => void;
};

export function ContactDialog({ schoolYear, center, person, onClose, onSaved }: ContactDialogProps) {
  const existing = person.contactCapacity as OnboardingContactInputCapacity | null;
  const [capacity, setCapacity] = useState<OnboardingContactInputCapacity>(existing ?? "liaison");
  const [authorization, setAuthorization] = useState(person.authorization ?? "");
  const [error, setError] = useState<string | null>(null);
  const mut = useSetOnboardingContact();
  const valid = authorization.trim().length >= 5;
  const submit = (authorized: boolean) => {
    setError(null);
    mut.mutate(
      { data: { schoolYear, centerId: center.id, userId: person.id, capacity, authorization: authorization.trim(), authorized } },
      {
        onSuccess: () => {
          toast({ title: authorized ? "Contacto autorizado" : "Autorización retirada", description: `${person.name} · ${center.name}` });
          onSaved();
        },
        onError: (e) => setError(getApiErrorMessage(e) ?? "No se pudo guardar el contacto."),
      },
    );
  };
  return (
    <Dialog open onOpenChange={(o) => { if (!o && !mut.isPending) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Contacto autorizado</DialogTitle>
          <DialogDescription>{person.name} en {center.name}, solo para el curso {schoolYear}. No cambia su rol en la plataforma.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label>Capacidad</Label>
            <Select value={capacity} onValueChange={(v) => setCapacity(v as OnboardingContactInputCapacity)}>
              <SelectTrigger data-testid="select-contact-capacity"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(CAPACITY_LABELS) as OnboardingContactInputCapacity[]).map((k) => (
                  <SelectItem key={k} value={k}>{CAPACITY_LABELS[k]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Evidencia de la autorización</Label>
            <Textarea rows={3} maxLength={1000} value={authorization} onChange={(e) => setAuthorization(e.target.value)}
              placeholder="Quién lo autoriza, cuándo y por qué medio" data-testid="input-contact-authorization" />
            <p className="text-[11px] text-muted-foreground">Mínimo 5 caracteres. También se registra al retirar la autorización.</p>
          </div>
          {error && <ErrorBox testId="error-contact" message={error} />}
        </div>
        <DialogFooter className="gap-2">
          {existing && (
            <Button variant="outline" className="gap-1" disabled={!valid || mut.isPending} onClick={() => submit(false)} data-testid="button-revoke-contact">
              <ShieldOff className="h-4 w-4" /> Retirar
            </Button>
          )}
          <Button className="gap-1" disabled={!valid || mut.isPending} onClick={() => submit(true)} data-testid="button-grant-contact">
            <ShieldCheck className="h-4 w-4" /> {mut.isPending ? "Guardando…" : existing ? "Actualizar" : "Autorizar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
