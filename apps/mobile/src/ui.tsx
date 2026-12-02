import React from "react";
import { Platform, Pressable, StyleSheet, Text, TextInput, useColorScheme, View } from "react-native";

const light = {
  background: "#F3F5F4", surface: "#FFFFFF", ink: "#1F2A29", muted: "#556360",
  line: "#D5DDDB", accent: "#256873", accentSoft: "#E0EEEF", onAccent: "#FFFFFF", danger: "#9B3636",
};
const dark: typeof light = {
  background: "#131A1A", surface: "#1C2525", ink: "#E2EAE8", muted: "#ADB9B6",
  line: "#404F4D", accent: "#85C7D0", accentSoft: "#223D40", onAccent: "#142120", danger: "#F9A4A1",
};

export function usePalette() {
  return useColorScheme() === "dark" ? dark : light;
}

export const layout = StyleSheet.create({
  stack: { gap: 16 },
  compact: { gap: 8 },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  columns: { flexDirection: "row", gap: 10, alignItems: "stretch" },
});

export function Copy({ children, kind = "body", testID }: {
  children: React.ReactNode;
  kind?: "title" | "strong" | "body" | "muted" | "error" | "clock";
  testID?: string;
}) {
  const p = usePalette();
  const textStyle = {
    title: { color: p.ink, fontSize: 27, fontWeight: "700" },
    strong: { color: p.ink, fontSize: 20, fontWeight: "700" },
    body: { color: p.ink, fontSize: 16 },
    muted: { color: p.muted, fontSize: 14 },
    error: { color: p.danger, fontSize: 15 },
    clock: { color: p.ink, fontSize: 56, fontWeight: "700", fontVariant: ["tabular-nums"] },
  } as const;
  return <Text testID={testID} accessibilityRole={kind === "title" ? "header" : undefined}
    accessibilityLiveRegion={kind === "error" ? "polite" : undefined}
    style={textStyle[kind]}>{children}</Text>;
}

export function Button({ label, onPress, variant = "primary", selected, disabled }: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary" | "danger";
  disabled?: boolean;
  selected?: boolean;
}) {
  const p = usePalette();
  const primary = variant === "primary";
  const webSelection = Platform.OS === "web" && selected !== undefined ? { "aria-pressed": selected } : {};
  return (
    <Pressable {...webSelection} accessibilityRole="button" accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      onPress={onPress} disabled={disabled}
      style={({ pressed }) => ({
        minHeight: 48, minWidth: 48, justifyContent: "center", alignItems: "center",
        paddingHorizontal: 14, paddingVertical: 10, borderRadius: 13, borderWidth: 1,
        borderColor: primary || selected ? p.accent : p.line,
        backgroundColor: primary ? p.accent : selected ? p.accentSoft : p.surface,
        opacity: disabled ? 0.5 : pressed ? 0.78 : 1,
      })}>
      <Text style={{
        textAlign: "center", fontSize: 15, fontWeight: "700",
        color: primary ? p.onAccent : variant === "danger" ? p.danger : p.ink,
      }}>{selected ? `✓ ${label}` : label}</Text>
    </Pressable>
  );
}

export function Tile({ children, emphasized = false, equalWidth = false }: {
  children: React.ReactNode; emphasized?: boolean; equalWidth?: boolean;
}) {
  const p = usePalette();
  return <View style={{
    flex: equalWidth ? 1 : undefined, minWidth: 0, gap: 6, padding: 13,
    borderWidth: 1, borderColor: emphasized ? p.accent : p.line,
    borderRadius: 14, backgroundColor: emphasized ? p.accentSoft : p.surface,
  }}>{children}</View>;
}

export function Field({ label, value, onChange, numeric }: {
  label: string; value: string; onChange: (text: string) => void; numeric?: boolean;
}) {
  const p = usePalette();
  return (
    <View style={layout.compact}>
      <Copy kind="muted">{label}</Copy>
      <TextInput accessibilityLabel={label} value={value} onChangeText={onChange}
        selectTextOnFocus inputMode={numeric ? "decimal" : "text"}
        autoCorrect={!numeric} maxLength={numeric ? 8 : 80}
        style={{
          minHeight: 48, color: p.ink, backgroundColor: p.surface, fontSize: 16,
          borderWidth: 1, borderColor: p.line, borderRadius: 11, paddingHorizontal: 12, paddingVertical: 8,
        }} />
    </View>
  );
}

export function timeLabel(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
