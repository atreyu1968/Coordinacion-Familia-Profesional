import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getListMeetingsQueryKey, useCreateMeeting } from "@workspace/api-client-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "./model";

export function PlanMeetingDialog({ open, onOpenChange, moduleId, moduleName, academicYear, canOrganize }: {
  open: boolean; onOpenChange: (open: boolean) => void; moduleId: number; moduleName: string;
  academicYear: string; canOrganize: boolean;
}) {
  const qc = useQueryClient(), create = useCreateMeeting();
  const [title, setTitle] = useState(""), [description, setDescription] = useState("");
  const [date, setDate] = useState(""), [error, setError] = useState("");
  const [base, setBase] = useState({ moduleId, academicYear });
  useEffect(() => {
    if (open) { setBase({ moduleId, academicYear }); setError(""); }
    // Capture the original context; polling must not retarget a draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const allowed = canOrganize && base.moduleId === moduleId && base.academicYear === academicYear;
  const save = async () => {
    if (!allowed || !title.trim()) return;
    if (date && Number.isNaN(Date.parse(date))) { setError("Revisa la fecha prevista."); return; }
    try {
      await create.mutateAsync({ data: { title: title.trim(), description: description.trim() || null,
        audienceType: "module", audienceIds: [base.moduleId], scheduledAt: date ? new Date(date).toISOString() : null } });
      await Promise.all([qc.invalidateQueries({ queryKey: getListMeetingsQueryKey() }),
        qc.invalidateQueries({ queryKey: ["/api/my-collaborative-work"] })]);
      setTitle(""); setDescription(""); setDate(""); onOpenChange(false);
    } catch (e) { setError(errorMessage(e)); }
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent>
    <DialogHeader><DialogTitle>Convocar reunión del módulo</DialogTitle>
      <DialogDescription>Solo para {moduleName}. No concede permisos sobre otros módulos ni sobre formularios o encuestas.</DialogDescription>
    </DialogHeader>
    <Label htmlFor="plan-meeting-title">Título de la reunión</Label>
    <Input id="plan-meeting-title" value={title} maxLength={240} onChange={e => setTitle(e.target.value)} />
    <Label htmlFor="plan-meeting-description">Descripción de la reunión</Label>
    <Textarea id="plan-meeting-description" value={description} onChange={e => setDescription(e.target.value)} />
    <Label htmlFor="plan-meeting-date">Fecha prevista de la reunión</Label>
    <Input id="plan-meeting-date" type="datetime-local" value={date} onChange={e => setDate(e.target.value)} />
    {!allowed && <p role="alert">Ya no puedes convocar en este contexto. El borrador se conserva.</p>}
    {error && <p role="alert">{error}</p>}
    <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
      <Button disabled={!allowed || !title.trim() || create.isPending} onClick={save}>Crear reunión</Button></DialogFooter>
  </DialogContent></Dialog>;
}
