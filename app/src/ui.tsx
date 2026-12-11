import React from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from "react-native";

export const colors = { primary: "#0b6b4f", bg: "#f6f7f6", text: "#14211c", muted: "#6b7a73", danger: "#b42318" };

export function Button({ title, onPress, kind, disabled }: { title: string; onPress: () => void; kind?: "ghost" | "danger"; disabled?: boolean }) {
  const bg = kind === "ghost" ? "transparent" : kind === "danger" ? colors.danger : colors.primary;
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[s.btn, { backgroundColor: bg, opacity: disabled ? 0.5 : 1, borderWidth: kind === "ghost" ? 1 : 0, borderColor: colors.primary }]}>
      <Text style={{ color: kind === "ghost" ? colors.primary : "#fff", fontWeight: "600" }}>{title}</Text>
    </Pressable>
  );
}
export const Input = (p: TextInputProps) => <TextInput placeholderTextColor={colors.muted} autoCapitalize="none" {...p} style={[s.input, p.style]} />;
export const Card = ({ children }: { children: React.ReactNode }) => <View style={s.card}>{children}</View>;
export const H = ({ children }: { children: React.ReactNode }) => <Text style={s.h}>{children}</Text>;
export const Muted = ({ children }: { children: React.ReactNode }) => <Text style={{ color: colors.muted }}>{children}</Text>;
export const Spinner = () => <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />;
export const fail = (e: unknown) => Alert.alert("Error", e instanceof Error ? e.message : (e as { message?: string })?.message ?? String(e));
export const when = (iso: string) => new Date(iso).toLocaleString([], { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

const s = StyleSheet.create({
  btn: { padding: 14, borderRadius: 10, alignItems: "center", marginVertical: 6 },
  input: { borderWidth: 1, borderColor: "#cfd8d3", borderRadius: 10, padding: 12, marginVertical: 6, backgroundColor: "#fff", color: colors.text },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 14, marginVertical: 6, gap: 4 },
  h: { fontSize: 22, fontWeight: "700", color: colors.text, marginVertical: 8 },
});
