import { useMemo, useSyncExternalStore } from "react";
import { StyleSheet, type ImageStyle, type TextStyle, type ViewStyle } from "react-native";
import { readPreference, writePreference } from "../preferences/storage";

export type ThemeMode = "light" | "dark";
let mode: ThemeMode = "light";
let revision = 0;
let writes: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();
const getMode = () => mode;
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};
function publish(next: ThemeMode) { mode = next; listeners.forEach((listener) => listener()); }
export async function initializeAppearance() {
  const startedAt = revision;
  try {
    const saved = await readPreference("stock_ai_theme_v1");
    if (startedAt === revision && (saved === "light" || saved === "dark")) publish(saved);
  } catch { /* Storage errors leave the usable default theme. */ }
}
export async function setThemeMode(next: ThemeMode) {
  revision++;
  publish(next);
  const write = writes.then(() => writePreference("stock_ai_theme_v1", next));
  writes = write.catch(() => {});
  await write;
}
export const palettes = {
  light: { background: "#F3F6FA", surface: "#FFFFFF", text: "#111827", muted: "#6B7280", border: "#E5E7EB", accent: "#2563EB" },
  dark: { background: "#111315", surface: "#1C1F23", text: "#F3F4F6", muted: "#A7ADB5", border: "#34383E", accent: "#7CB5FF" },
};
export function useAppearance() {
  const mode = useSyncExternalStore(subscribe, getMode, getMode);
  return { mode, colors: palettes[mode], setThemeMode };
}

// Shared migration of existing light styles; preserve white button/hero text.
export function themeColor(property: string, value: unknown): unknown {
  if (typeof value !== "string" || !value.startsWith("#")) return value;
  const color = value.toUpperCase();
  if (property === "backgroundColor") {
    const backgrounds: Record<string, string> = {
      "#FFF": "#1C1F23", "#FFFFFF": "#1C1F23", "#F3F6FA": "#111315",
      "#0B1220": "#25292F", "#F8FAFC": "#25292F", "#EFF6FF": "#242F3E", "#DBEAFE": "#293D55",
      "#FEE2E2": "#40202C", "#FEF3C7": "#3B301B", "#ECFDF5": "#123B30",
      "#F1F5F9": "#25292F", "#E0F2FE": "#243842", "#DCFCE7": "#20372B",
    };
    return backgrounds[color] ?? value;
  }
  if (property === "borderColor") return "#34383E";
  if (property === "color") {
    const foregrounds: Record<string, string> = {
      "#111827": "#F1F5F9", "#0F172A": "#F1F5F9", "#0B1220": "#F1F5F9",
      "#334155": "#CBD5E1", "#374151": "#CBD5E1", "#4B5563": "#CBD5E1",
      "#6B7280": "#A3B2C7", "#64748B": "#A3B2C7", "#475569": "#A3B2C7",
      "#2563EB": "#60A5FA", "#1D4ED8": "#93C5FD", "#B45309": "#FBBF24",
      "#B91C1C": "#FCA5A5", "#92400E": "#FCD34D", "#065F46": "#6EE7B7", "#166534": "#86EFAC",
    };
    return foregrounds[color] ?? value;
  }
  return value;
}
export function useThemedStyles<T extends StyleSheet.NamedStyles<T>>(base: T): T {
  const { mode } = useAppearance();
  return useMemo(() => {
    if (mode === "light") return base;
    const entries = Object.entries(base) as [string, ViewStyle | TextStyle | ImageStyle][];
    return Object.fromEntries(entries.map(([name, style]) => [name,
      Object.fromEntries(Object.entries(StyleSheet.flatten(style)).map(([property, value]) =>
        [property, themeColor(property, value)]
      )),
    ])) as unknown as T;
  }, [base, mode]);
}
