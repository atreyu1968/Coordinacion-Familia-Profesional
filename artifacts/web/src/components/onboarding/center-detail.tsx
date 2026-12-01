import { Link } from "wouter";
import type { OnboardingCenter, OnboardingPerson } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { ShieldCheck, X } from "lucide-react";
import { StateBadge, capacityLabel, personRoleLabel } from "./shared";

export type CenterDetailProps = {
  center: OnboardingCenter;
  geo: string;
  onClose: () => void;
  onPerson: (p: OnboardingPerson) => void;
  onContact: (p: OnboardingPerson) => void;
};

export function CenterDetail({ center, geo, onClose, onPerson, onContact }: CenterDetailProps) {
  return (
    <div className="rounded-lg border bg-card" data-testid="panel-center-detail">
      <div className="flex items-start gap-2 border-b px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{center.name}</div>
          <div className="text-xs text-muted-foreground">{geo}</div>
        </div>
        <Button size="icon" variant="ghost" className="h-7 w-7" onClick={onClose} aria-label="Cerrar detalle" data-testid="button-close-detail"><X className="h-4 w-4" /></Button>
      </div>
      <div className="flex flex-wrap items-center gap-3 px-3 py-2 text-xs">
        <StateBadge state={center.state} />
        <span>{center.heads} jefaturas</span><span>{center.contacts} contactos</span><span>{center.participants} participantes</span>
        <Link href={`/centros/${center.id}`} className="ml-auto text-primary hover:underline" data-testid="link-center-page">Ficha</Link>
      </div>
      {center.people.length === 0 ? (
        <div className="px-3 pb-3 text-xs text-muted-foreground" data-testid="status-no-people">
          Nadie de este centro se ha registrado todavía. Puedes enviar una invitación desde <Link href="/invitaciones" className="text-primary hover:underline">Invitaciones</Link>.
        </div>
      ) : (
        <ul className="divide-y border-t">
          {center.people.map((p) => {
            const cap = capacityLabel(p.contactCapacity);
            return (
              <li key={p.id} className="flex items-center gap-2 px-3 py-2 text-xs" data-testid={`row-person-${p.id}`}>
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => onPerson(p)} data-testid={`button-person-${p.id}`}>
                  <div className="truncate text-sm font-medium hover:text-primary">{p.name}</div>
                  <div className="truncate text-muted-foreground">{personRoleLabel(p)}{cap ? ` · ${cap}` : ""}</div>
                </button>
                {p.contactCapacity && <ShieldCheck className="h-4 w-4 text-primary" aria-label="Contacto autorizado" />}
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => onContact(p)} data-testid={`button-contact-${p.id}`}>Contacto</Button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
