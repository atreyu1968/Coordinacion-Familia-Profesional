import React, { useEffect, useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateMeeting, getListMeetingsQueryKey } from "@workspace/api-client-react";
import { Button, Card } from "./ui";
import { WorkInput } from "./ModuleWorkControls";
import { useColors } from "../hooks/useColors";

export function ModuleWorkMeeting({ open, onClose, moduleId, moduleName, academicYear, canOrganize }: {
  open: boolean; onClose: () => void; moduleId: number; moduleName: string; academicYear: string; canOrganize: boolean;
}) {
  const c = useColors(), qc = useQueryClient(), create = useCreateMeeting();
  const [title, setTitle] = useState(""), [description, setDescription] = useState("");
  const [date, setDate] = useState(""), [error, setError] = useState("");
  const [base, setBase] = useState({ moduleId, academicYear });
  useEffect(() => {
    if (open) { setBase({ moduleId, academicYear }); setError(""); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const allowed = canOrganize && moduleId === base.moduleId && academicYear === base.academicYear;
  const save = async () => {
    if (!allowed || !title.trim()) return;
    // Explicit timezone avoids silently scheduling a different hour on devices.
    if (date && (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2})?(Z|[+-]\d{2}:\d{2})$/.test(date) || Number.isNaN(Date.parse(date)))) {
      setError("Usa una fecha con zona horaria, por ejemplo 2027-01-15T10:00+00:00."); return;
    }
    try {
      await create.mutateAsync({ data: { title: title.trim(), description: description.trim() || null,
        audienceType: "module", audienceIds: [base.moduleId], scheduledAt: date ? new Date(date).toISOString() : null } });
      await Promise.all([qc.invalidateQueries({ queryKey: getListMeetingsQueryKey() }),
        qc.invalidateQueries({ queryKey: ["/api/my-collaborative-work"] })]);
      setTitle(""); setDescription(""); setDate(""); onClose();
    } catch (e) {
      const err = e as { data?: { message?: string }; message?: string };
      setError(err.data?.message ?? err.message ?? "No se pudo convocar la reunión.");
    }
  };
  return <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
    <View style={s.overlay}><ScrollView contentContainerStyle={s.content}><Card style={{ gap: 12 }}>
      <Text style={{ color: c.foreground, fontSize: 18 }}>Convocar reunión del módulo</Text>
      <Text style={{ color: c.mutedForeground }}>Destinatarios: {moduleName}. La audiencia queda fijada a este módulo.</Text>
      <WorkInput label="Título de la reunión" value={title} onChangeText={setTitle} maxLength={240} />
      <WorkInput label="Descripción de la reunión" value={description} onChangeText={setDescription} multiline />
      <WorkInput label="Fecha prevista con zona horaria" value={date} onChangeText={setDate} placeholder="2027-01-15T10:00+00:00" />
      {!allowed && <Text accessibilityRole="alert" style={{ color: c.destructive }}>Ya no puedes convocar en este contexto. El borrador se conserva.</Text>}
      {error ? <Text accessibilityRole="alert" style={{ color: c.destructive }}>{error}</Text> : null}
      <Button variant="ghost" label="Cancelar" onPress={onClose} />
      <Button label="Crear reunión" disabled={!allowed || !title.trim() || create.isPending} onPress={save} />
    </Card></ScrollView></View>
  </Modal>;
}
const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.45)", padding: 20 },
  content: { flexGrow: 1, justifyContent: "center" },
});
