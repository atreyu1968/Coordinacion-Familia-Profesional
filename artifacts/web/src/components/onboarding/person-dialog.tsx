import { Link } from "wouter";
import type { OnboardingPerson } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { UserRound } from "lucide-react";
import { YesNo, capacityLabel, personRoleLabel } from "./shared";

export type PersonDialogProps = { person: OnboardingPerson | null; onClose: () => void };

export function PersonDialog({ person, onClose }: PersonDialogProps) {
  return (
    <Dialog open={!!person} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent>
        {person && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><UserRound className="h-4 w-4" /> {person.name}</DialogTitle>
              <DialogDescription>{person.email}</DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-2 gap-2 text-sm" data-testid="panel-person-detail">
              <dt className="text-muted-foreground">Rol</dt><dd>{personRoleLabel(person)}</dd>
              <dt className="text-muted-foreground">Perfil completo</dt><dd><YesNo v={person.complete} /></dd>
              <dt className="text-muted-foreground">Curso confirmado</dt><dd><YesNo v={person.confirmed} /></dd>
              <dt className="text-muted-foreground">Participa</dt><dd><YesNo v={person.participating} /></dd>
              <dt className="text-muted-foreground">Contacto</dt><dd>{capacityLabel(person.contactCapacity) ?? "No autorizado"}</dd>
              {person.authorization && (
                <><dt className="text-muted-foreground">Evidencia</dt><dd className="whitespace-pre-wrap">{person.authorization}</dd></>
              )}
            </dl>
            <DialogFooter><Button variant="outline" asChild><Link href="/usuarios">Ir a Usuarios</Link></Button></DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
