// Lettura delle metriche (pagine Confronto e Allineamenti): cosa misurano, soglie interpretative e toni delle
// statistiche, dettagli di una coppia allineata e di un tratto che devia, intervallo visibile del profilo.
// Logica pura e testata; le metriche le calcola il backend (domain/comparison.py, domain/sequences.py).

import type { StructuralPair } from "../api/types";
import { TWILIGHT_IDENTITY } from "./alignConfidence";
import { AMINO, residueClass } from "./aminoAcids";
import { DISTANCE_MAX, type DeviatingSegment } from "./compare";
import type { Tone } from "./format";
import { resiNumber } from "./residueColoring";
import { COMPARE_METRICS as T } from "../text/lib/compareMetrics";

// tono e valore con unità sono comuni (lib/format); classi chimiche in lib/aminoAcids: riesportati per chi li prende da qui
export { fmtUnit, type Tone } from "./format";
export { RESIDUE_CLASSES, residueClass } from "./aminoAcids";

export interface Threshold {
  range: string;
  reading: string;
  tone: Tone;
}

export interface MetricGuide {
  name: string;
  /** scala e soglia principale in poche parole: il riepilogo della sezione chiusa (guida della pagina Confronto) */
  brief: string;
  /** cosa misura e come si calcola */
  what: string;
  /** soglie di lettura, dalla migliore */
  thresholds: Threshold[];
  source: string;
}

export type MetricKey = "tm" | "rmsd" | "gdt" | "lddt" | "identity";

/** Spiegazioni e soglie (indicative: vanno lette insieme, e con la lunghezza allineata). */
export const METRIC_GUIDE: Record<MetricKey, MetricGuide> = {
  tm: {
    name: "TM-score",
    brief: T.n01Above05,
    what: T.shapeSimilarityFrom0To,
    thresholds: [
      { range: "> 0.5", reading: T.sameFold, tone: "ok" },
      { range: "0.17–0.5", reading: T.weakSimilarity, tone: "warn" },
      { range: "< 0.17", reading: T.likeTwoRandomStructures, tone: "err" },
    ],
    source: T.zhangSkolnick200405,
  },
  rmsd: {
    name: "RMSD",
    brief: T.overTheAlignedCUp,
    what: T.rootMeanSquareDeviationBetween,
    thresholds: [
      { range: "≤ 2 Å", reading: T.verySimilarStructures, tone: "ok" },
      { range: "2–4 Å", reading: T.sameFoldLocalDifferences, tone: "info" },
      { range: "> 4 Å", reading: T.extendedDifferencesOrShiftedDomains, tone: "warn" },
    ],
    source: T.kabsch1976SuperpositionTmAlign,
  },
  gdt: {
    name: "GDT-TS / GDT-HA",
    brief: T.percentOfTheCOf,
    what: T.percentageOfTheCOf,
    thresholds: [
      { range: "≥ 80", reading: T.highAccuracy, tone: "ok" },
      { range: "50–80", reading: T.correctFoldLocalDifferences, tone: "ok" },
      { range: "30–50", reading: T.partialSimilarity, tone: "warn" },
      { range: "< 30", reading: T.differentStructures, tone: "err" },
    ],
    source: T.zemla2003LgaUsedIn,
  },
  lddt: {
    name: "lDDT",
    brief: T.n01WithoutSuperpositionGood,
    what: T.fractionOfTheDistancesBetween,
    thresholds: [
      { range: "≥ 0.9", reading: T.veryHighAgreement, tone: "ok" },
      { range: "0.7–0.9", reading: T.goodAgreement, tone: "ok" },
      { range: "0.5–0.7", reading: T.lowAgreement, tone: "warn" },
      { range: "< 0.5", reading: T.theResidueOrRegionDiverges, tone: "err" },
    ],
    source: T.marianiEtAl2013Same,
  },
  identity: {
    name: T.sequenceIdentity,
    brief: T.reliableModelingFrom30Percent(TWILIGHT_IDENTITY),
    what: T.identicalResiduesOverTheAligned,
    thresholds: [
      { range: "≥ 50%", reading: T.generallyAccurateModels, tone: "ok" },
      { range: "30–50%", reading: T.reliableModelingCheckLoopsAnd, tone: "ok" },
      { range: `${TWILIGHT_IDENTITY}–30%`, reading: T.borderlineCheckTheAlignment, tone: "warn" },
      { range: `< ${TWILIGHT_IDENTITY}%`, reading: T.twilightZoneHomologyUncertainFrom, tone: "err" },
    ],
    source: T.rost1999TwilightZoneIndicative,
  },
};

// ---------------------------------------------------------------------------------- toni delle statistiche
const missing = (v: number | null | undefined): v is null | undefined => v === null || v === undefined || Number.isNaN(v);

/** Come `tmVerdict`: oltre 0,5 stesso ripiegamento, sotto 0,17 casuale. */
export function tmTone(v: number | null | undefined): Tone | undefined {
  if (missing(v)) return undefined;
  return v > 0.5 ? "ok" : v >= 0.17 ? "warn" : "err";
}

/** Esito del TM-score a parole, per la statistica: la lettura della sua soglia (senza i numeri di `tmVerdict`). */
export function tmReading(v: number | null | undefined): string | undefined {
  const tone = tmTone(v);
  return tone && METRIC_GUIDE.tm.thresholds.find((t) => t.tone === tone)?.reading;
}

export function rmsdTone(v: number | null | undefined): Tone | undefined {
  if (missing(v)) return undefined;
  return v <= 2 ? "ok" : v <= 4 ? "info" : "warn";
}

/** GDT-TS in percentuale. */
export function gdtTone(v: number | null | undefined): Tone | undefined {
  if (missing(v)) return undefined;
  return v >= 50 ? "ok" : v >= 30 ? "warn" : "err";
}

/** lDDT da 0 a 1 (globale o per residuo). */
export function lddtTone(v: number | null | undefined): Tone | undefined {
  if (missing(v)) return undefined;
  return v >= 0.7 ? "ok" : v >= 0.5 ? "warn" : "err";
}

/** Identità in percentuale. */
export function identityTone(v: number | null | undefined): Tone | undefined {
  if (missing(v)) return undefined;
  return v >= 30 ? "ok" : v >= TWILIGHT_IDENTITY ? "warn" : "err";
}

/** Percentuale di `part` su `total`; null senza totale. */
export function percentOf(part: number | null | undefined, total: number | null | undefined): number | null {
  if (missing(part) || missing(total) || total <= 0) return null;
  return (100 * part) / total;
}

// ---------------------------------------------------------------------------------- lettura per coppia
/** Distanza Cα di una coppia dopo la sovrapposizione. */
export function distanceReading(d: number): { tone: Tone; text: string } {
  if (d < 1) return { tone: "ok", text: T.coincident1 };
  if (d < 2) return { tone: "ok", text: T.close12 };
  if (d < DISTANCE_MAX) return { tone: "warn", text: T.shifted2(DISTANCE_MAX) };
  return { tone: "err", text: T.far(DISTANCE_MAX) };
}

/** lDDT di un residuo (fasce come il pLDDT). */
export function lddtReading(v: number | null): { tone: Tone; text: string } | null {
  if (missing(v)) return null;
  if (v >= 0.9) return { tone: "ok", text: T.veryHighAgreement };
  if (v >= 0.7) return { tone: "ok", text: T.goodAgreement };
  if (v >= 0.5) return { tone: "warn", text: T.lowAgreement };
  return { tone: "err", text: T.diverges };
}

/** Residuo per esteso: "K (LYS)"; il codice a tre lettere solo per i 20 standard. */
export function residueText(aa: string): string {
  const three = AMINO[aa.toUpperCase()];
  return three ? `${aa} (${three})` : aa || "—";
}

/** Differenza tra i due residui di una coppia: identici, sostituzione nella stessa classe chimica o tra classi. */
export function residueChange(a: string, b: string): { kind: "identical" | "conservative" | "different"; text: string } {
  if (a.toUpperCase() === b.toUpperCase()) return { kind: "identical", text: T.identical };
  const ca = residueClass(a);
  const cb = residueClass(b);
  if (ca && ca === cb) return { kind: "conservative", text: T.conservativeSubstitutionBoth(ca.one) };
  return { kind: "different", text: T.substitution(ca?.one ?? a, cb?.one ?? b) };
}

/** Scarto tra le numerazioni dei due file: "stessa numerazione", "B = A + 2". */
export function numberingText(p: Pick<StructuralPair, "resnum_a" | "resnum_b">): string {
  const offset = resiNumber(p.resnum_b) - resiNumber(p.resnum_a);
  if (!Number.isFinite(offset)) return "—";
  if (offset === 0) return T.sameNumbering;
  return `B = A ${offset > 0 ? "+" : "−"} ${Math.abs(offset)}`;
}

/** Residuo di A o B come nelle etichette: "K48", con la catena davanti se richiesta ("A:K48"). */
export function pairResidue(p: StructuralPair, side: "a" | "b", withChain = false): string {
  const chain = side === "a" ? p.chain_a : p.chain_b;
  const label = side === "a" ? `${p.aa_a}${p.resnum_a}` : `${p.aa_b}${p.resnum_b}`;
  return withChain && chain ? `${chain}:${label}` : label;
}

/** Percentuale di coppie con lo stesso residuo (null senza coppie). */
export function pairIdentity(pairs: StructuralPair[]): number | null {
  if (!pairs.length) return null;
  return (100 * pairs.filter((p) => p.aa_a.toUpperCase() === p.aa_b.toUpperCase()).length) / pairs.length;
}

// ---------------------------------------------------------------------------------- tratti e intervallo visibile
export interface SegmentDetail {
  count: number;
  /** residui di B, estremi del tratto */
  fromB: string;
  toB: string;
  chainA: string;
  chainB: string;
  meanDistance: number;
  maxDistance: number;
  /** null se nessun residuo del tratto ha l'lDDT */
  meanLddt: number | null;
  /** coppie con residui diversi */
  differing: number;
}

export function segmentDetail(pairs: StructuralPair[], seg: Pick<DeviatingSegment, "start" | "end">): SegmentDetail {
  const part = pairs.slice(seg.start, seg.end + 1);
  const lddt = part.map((p) => p.lddt).filter((v): v is number => v !== null && Number.isFinite(v));
  const distances = part.map((p) => p.distance);
  return {
    count: part.length,
    fromB: part[0]?.resnum_b ?? "",
    toB: part[part.length - 1]?.resnum_b ?? "",
    chainA: part[0]?.chain_a ?? "",
    chainB: part[0]?.chain_b ?? "",
    meanDistance: distances.length ? distances.reduce((s, v) => s + v, 0) / distances.length : 0,
    maxDistance: distances.length ? Math.max(...distances) : 0,
    meanLddt: lddt.length ? lddt.reduce((s, v) => s + v, 0) / lddt.length : null,
    differing: part.filter((p) => p.aa_a.toUpperCase() !== p.aa_b.toUpperCase()).length,
  };
}

/** Intervallo visibile del profilo per la barra dello zoom: "A: 12–48 · 37 di 300 coppie" (coppie con il centro dentro). */
export function pairSpan(pairs: StructuralPair[], lo: number, hi: number): string {
  const n = pairs.length;
  const first = Math.max(0, Math.ceil(lo - 1e-6));
  const last = Math.min(n - 1, Math.floor(hi + 1e-6));
  if (!n || last < first) return T.pairs(n);
  const multi = pairs.some((p) => p.chain_a !== pairs[0].chain_a);
  const at = (i: number) => (multi ? `${pairs[i].chain_a}${pairs[i].resnum_a}` : pairs[i].resnum_a);
  const count = last - first + 1;
  return T.aPairs(at(first), at(last), count === n ? n : T.of(count, n));
}
