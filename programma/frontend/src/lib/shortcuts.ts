/**
 * Scorciatoie da tastiera globali (gestite nel Layout, elencate nel pannello "?").
 *
 * - Ctrl+K / ⌘K: ricerca globale, anche dentro un campo di testo (come negli editor e nei browser);
 * - `/`: ricerca globale, fuori dai campi di testo;
 * - `?`: pannello delle scorciatoie;
 * - `g` e poi una lettera (entro 1,5 s): vai a una pagina principale (`g s` Sequenze, `g j` Job…);
 * - Esc: chiude il dialogo aperto (la gestisce ogni dialogo).
 *
 * Mentre si scrive in un campo (input di testo, textarea, select, contenuto modificabile) valgono solo Ctrl+K / ⌘K:
 * `/`, `?` e `g` sono caratteri da scrivere. Con un dialogo aperto non si cambia pagina sotto di lui.
 */

import { SHORTCUTS as T } from "../text/lib/shortcuts";

export const PENDING_MS = 1500;

export interface NavShortcut {
  key: string;
  path: string;
  label: string;
}

export const NAV_SHORTCUTS: NavShortcut[] = [
  { key: "h", path: "/", label: T.overview },
  { key: "s", path: "/sequences", label: T.sequences },
  { key: "r", path: "/search", label: T.templateSearch },
  { key: "t", path: "/templates", label: T.templateLibrary },
  { key: "a", path: "/alignment", label: T.alignments },
  { key: "e", path: "/pir", label: T.pirEditor },
  { key: "m", path: "/modeling", label: T.modeling },
  { key: "q", path: "/quality", label: T.quality },
  { key: "c", path: "/compare", label: T.comparison },
  { key: "p", path: "/pipeline", label: T.batchPipeline },
  { key: "j", path: "/jobs", label: T.jobs },
  { key: "i", path: "/settings", label: T.settings },
];

/** Righe del pannello "?": tasti (per la piattaforma) e descrizione. */
export function shortcutHelp(mac: boolean): { keys: string[]; label: string }[] {
  const mod = mac ? "⌘" : "Ctrl";
  return [
    { keys: [`${mod} K`, "/"], label: T.globalSearchProjectsSequencesDocuments },
    { keys: ["↑", "↓", T.enter], label: T.inTheSearchChooseA },
    { keys: ["#tag", "type:job"], label: T.inTheSearchOnlyItems },
    { keys: ["?"], label: T.thisPanel },
    { keys: ["Esc"], label: T.closesTheDialogOrThe },
    ...NAV_SHORTCUTS.map((n) => ({ keys: ["g", n.key], label: T.goTo(n.label) })),
  ];
}

export function isMacPlatform(nav: { platform?: string; userAgent?: string } | null | undefined): boolean {
  const text = `${nav?.platform ?? ""} ${nav?.userAgent ?? ""}`;
  return /Mac|iPhone|iPad|iPod/i.test(text);
}

/** Ciò che serve di un elemento per capire se si sta scrivendo (un HTMLElement nel browser). */
export interface TargetLike {
  tagName?: string;
  type?: string;
  isContentEditable?: boolean;
}

const NOT_TYPING_INPUTS = new Set(["button", "checkbox", "radio", "range", "color", "file", "submit", "reset", "image"]);

export function isEditableTarget(target: TargetLike | null | undefined): boolean {
  if (!target) return false;
  if (target.isContentEditable) return true;
  const tag = (target.tagName ?? "").toUpperCase();
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") return !NOT_TYPING_INPUTS.has((target.type ?? "text").toLowerCase());
  return false;
}

export interface KeyLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  repeat?: boolean;
  target?: TargetLike | null;
}

export type ShortcutAction =
  | { type: "search" }
  | { type: "help" }
  | { type: "pending" }
  | { type: "navigate"; path: string }
  | null;

export interface ShortcutState {
  /** è stato premuto `g` da meno di `PENDING_MS` */
  pending: boolean;
  /** c'è un dialogo aperto (role="dialog") */
  dialogOpen: boolean;
  mac: boolean;
}

/** Azione di un tasto premuto, null = lasciarlo alla pagina. */
export function shortcutFor(e: KeyLike, state: ShortcutState): ShortcutAction {
  const mod = state.mac ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
  if (mod && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "k") return { type: "search" };
  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return null;
  if (isEditableTarget(e.target) || state.dialogOpen) return null;
  if (state.pending) {
    const nav = NAV_SHORTCUTS.find((n) => n.key === e.key.toLowerCase());
    return nav ? { type: "navigate", path: nav.path } : null;
  }
  if (e.key === "/") return { type: "search" };
  if (e.key === "?") return { type: "help" };
  if (e.key === "g" || e.key === "G") return e.shiftKey ? null : { type: "pending" };
  return null;
}

/** Tasti della griglia degli allineamenti (Editor PIR e Allineamenti), per il pannello "?". */
export function gridHelp(mac: boolean): { keys: string[]; label: string }[] {
  const mod = mac ? "⌘" : "Ctrl";
  return [
    { keys: ["← → ↑ ↓", `${mod} ← →`], label: T.moveTheCursorBy10 },
    { keys: [T.shiftArrows], label: T.selectABlockAlsoBy },
    { keys: [T.space, "-"], label: T.insertsAGapBeforeThe },
    { keys: [T.deleteKey, "Backspace"], label: T.removesTheGapInThe },
    { keys: ["Alt ←", "Alt →"], label: T.movesTheSelectedBlockA },
    { keys: ["A…Y"], label: T.replacesTheResidueUnderThe },
    { keys: [T.enter], label: T.substitutionPaletteWithBlosum62Also },
    { keys: ["F8", T.shiftF8], label: T.nextPreviousCheck },
    { keys: [`${mod} Z`, `${mod} Y`], label: T.undoRedo },
    { keys: [`${mod} A`], label: T.selectAll },
    { keys: ["Esc"], label: T.closesThePaletteShrinksThe },
  ];
}
