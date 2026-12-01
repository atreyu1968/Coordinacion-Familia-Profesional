import React from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useColors } from "../hooks/useColors";

// Keep form controls at module scope. A component declared inside the screen
// remounts its TextInput on every keystroke and loses keyboard focus in the PWA.
export function WorkInput({ label, ...props }: React.ComponentProps<typeof TextInput> & { label: string }) {
  const colors = useColors();
  return <View style={{ gap: 4 }}>
    <Text style={[styles.label, { color: colors.mutedForeground }]}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={colors.mutedForeground} {...props}
      style={[styles.input, { borderColor: colors.border, color: colors.foreground,
        backgroundColor: colors.card, minHeight: props.multiline ? 72 : 42 }]} />
  </View>;
}
export function WorkChip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  const colors = useColors();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: !!active }} aria-pressed={!!active}
    onPress={onPress} style={[styles.chip, { borderColor: active ? colors.primary : colors.border,
      backgroundColor: active ? colors.primary : colors.card }]}>
    <Text style={[styles.chipText, { color: active ? colors.primaryForeground : colors.foreground }]}>{label}</Text>
  </Pressable>;
}
const styles = StyleSheet.create({
  label: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, fontSize: 14, textAlignVertical: "top" },
  chip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 12, fontFamily: "Inter_500Medium" },
});
