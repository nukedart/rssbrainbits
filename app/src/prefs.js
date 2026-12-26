import { useSyncExternalStore } from "react";

const KEY = "feedbox-new-prefs";
const DEFAULTS = { appearance: "system", theme: "auto", font: "literata", size: 20, spacing: "normal" };
let prefs = DEFAULTS;
try { prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { /* first visit */ }
const subs = new Set();

export function setPref(patch) {
  prefs = { ...prefs, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* not kept */ }
  subs.forEach(f => f());
}
export const usePrefs = () => useSyncExternalStore(f => { subs.add(f); return () => subs.delete(f); }, () => prefs);

// Name, CSS family, and the height of the font's own text box (keeps highlight bands level).
export const FONTS = { literata: ["Literata", "'Literata', Georgia, serif", 1.485], lora: ["Lora", "'Lora', Georgia, serif", 1.28], sans: ["Sans", "'DM Sans', system-ui, sans-serif", 1.302], legible: ["Legible", "'Atkinson Hyperlegible', system-ui, sans-serif", 1.24] };
export const SPACING = { tight: ["Tight", 1.45], normal: ["Normal", 1.62], loose: ["Loose", 1.85] };
