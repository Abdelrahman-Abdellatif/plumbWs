import { useEffect, useState } from "react";

export type Theme = "light" | "dark";
export type ThemePref = Theme | "system";
const KEY = "chalk-theme";

const media = window.matchMedia?.("(prefers-color-scheme: dark)");

function readPref(): ThemePref {
  try {
    const t = localStorage.getItem(KEY);
    if (t === "light" || t === "dark" || t === "system") return t;
  } catch {}
  return "system";
}

let pref: ThemePref = readPref();
const resolve = (p: ThemePref): Theme => (p === "system" ? (media?.matches ? "dark" : "light") : p);
let current: Theme = resolve(pref);
const listeners = new Set<() => void>();
document.documentElement.dataset.theme = current;

function apply() {
  current = resolve(pref);
  document.documentElement.dataset.theme = current;
  listeners.forEach((l) => l());
}
media?.addEventListener?.("change", () => pref === "system" && apply());

export function setThemePref(p: ThemePref) {
  pref = p;
  try {
    localStorage.setItem(KEY, p);
  } catch {}
  apply();
}
/** Switch to an explicit light/dark theme. */
export const setTheme = (t: Theme) => setThemePref(t);

export function useTheme(): [Theme, (t: Theme) => void] {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((x) => x + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return [current, setTheme];
}

export function useThemePref(): [ThemePref, (p: ThemePref) => void] {
  useTheme();
  return [pref, setThemePref];
}

/** A stable, pleasant color for any id (folders, files, decks…). */
export const COLORS = ["#8b3fd9", "#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#ec4899", "#06b6d4", "#84cc16", "#f97316", "#6366f1"];
export function colorFor(id: string) {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return COLORS[h % COLORS.length];
}
