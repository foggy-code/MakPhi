// Pannelli di analisi (mutagenesi, tasche, elettrostatica, interazioni, confronto con una predizione, job): serie dei
// grafici a barre (una barra per elemento o per residuo), dati per la tabella e il CSV dei grafici, campi dei dettagli
// espansi. Logica pura; i componenti sono ValueBars e i pannelli che la usano.

import type {
  AlaScanResult, AlaScanRow, AnalysisResult, ConservationResult, ElectrostaticsResidue, ElectrostaticsResult, InterfacePair, JobSummary,
  MutationDope, MutationEnergy, MutationInteraction, MutationSite, Plausibility, Pocket,
} from "../api/types";
import { PLDDT_BAND_LABEL, type PlddtBand } from "./alphafold";
import { colorFor } from "./colorscale";
import type { ChartData } from "./exportImage";
import { fmtDate, fmtDuration, fmtNum, fmtSigned, fmtUnit, isActive } from "./format";
import { endLabel, INTERFACE_SCALE, interactionRows, type InteractionKind } from "./interactions";
import { CLASS_COLOR, CLASS_LABEL } from "./mutations";
import { DRUGGABLE, pocketColor } from "./pockets";
import { RAMA_SHORT_LABEL, type RamaRegion } from "./ramachandran";
import { PLDDT_SCALE } from "./residueColoring";
import type { Domain } from "./zoom";
import { TOOLS_VIEW as T } from "../text/lib/toolsView";

/** Campo di un dettaglio espanso (DetailGrid). */
export interface DetailItem {
  label: string;
  value: string;
}

// ---------------------------------------------------------------------------------- barre
/** Barra di un grafico: un elemento (tasca, mutazione) o un residuo. */
export interface BarItem {
  /** chiave stabile (selezione condivisa con tabelle e 3D) */
  key: string;
  /** nome completo (suggerimento): "LEU A43", "Tasca 3" */
  label: string;
  /** etichetta breve sull'asse x: "43", "A:L43", "3" */
  tick: string;
  /** null: nessun valore (residuo sepolto, colonna con troppi gap), segnato sulla linea dello zero */
  value: number | null;
  /** colore della barra: token del tema o esadecimale */
  color: string;
  /** barra attenuata (sotto la soglia d'interesse) */
  faded?: boolean;
}

/** Linea di riferimento tratteggiata (soglia), con l'etichetta a destra. */
export interface BarReference {
  value: number;
  label: string;
  color?: string;
}

export interface BarSeries {
  items: BarItem[];
  /** nome del valore: asse y, suggerimento, colonna dei dati */
  label: string;
  unit?: string;
  digits: number;
  references: BarReference[];
  /** estremi fissi dell'asse y (es. 0–1) */
  domain?: [number, number];
  /** asse y simmetrico attorno allo zero (valori con segno) */
  symmetric?: boolean;
}

/** Estremi dell'asse y: comprendono lo zero, i valori e le soglie; un margine del 6% oltre il valore più lontano. */
export function barRange(values: (number | null)[], references: number[] = [], opts: { domain?: [number, number]; symmetric?: boolean } = {}): { min: number; max: number } {
  let min = 0;
  let max = 0;
  for (const v of [...values, ...references]) {
    if (v === null || !Number.isFinite(v)) continue;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  if (opts.domain) {
    min = Math.min(min, opts.domain[0]);
    max = Math.max(max, opts.domain[1]);
  } else {
    if (opts.symmetric) {
      const m = Math.max(Math.abs(min), Math.abs(max));
      min = -m;
      max = m;
    }
    const pad = (max - min) * 0.06;
    if (max > 0) max += pad;
    if (min < 0) min -= pad;
  }
  if (!(max > min)) max = min + 1;
  return { min, max };
}

/** Ogni quante barre un'etichetta sull'asse x: passi tondi (1, 2, 5, 10, 20…) con almeno `minPx` fra due etichette. */
export function labelEvery(pxPerBar: number, minPx: number): number {
  if (!(pxPerBar > 0)) return 1;
  const raw = Math.max(1, Math.ceil(minPx / pxPerBar));
  for (let mag = 1; ; mag *= 10) {
    for (const m of [1, 2, 5]) if (m * mag >= raw) return m * mag;
  }
}

/** Intervallo visibile per la barra dello zoom: "A12–A48 di 300 residui". */
export function barSpan(items: Pick<BarItem, "tick">[], d: Domain, noun: string): string {
  const first = Math.max(0, Math.ceil(d.lo));
  const last = Math.min(items.length - 1, Math.floor(d.hi));
  if (last < first) return `${items.length} ${noun}`;
  return T.of(items[first].tick, items[last].tick, items.length, noun);
}

/** Ordine dei residui: catena, numero, codice d'inserzione ("52" < "52A" < "100"). */
export function compareResidues(a: { chain: string; resnum: string }, b: { chain: string; resnum: string }): number {
  if (a.chain !== b.chain) return a.chain.localeCompare(b.chain);
  const na = parseInt(a.resnum, 10);
  const nb = parseInt(b.resnum, 10);
  if (na !== nb && Number.isFinite(na) && Number.isFinite(nb)) return na - nb;
  return a.resnum.localeCompare(b.resnum, "en", { numeric: true });
}

const yesNo = (v: boolean) => (v ? T.yes : "no");
const pct = (v: number | null | undefined) => (v == null ? "—" : `${fmtNum(v * 100, 0)}%`);

// ---------------------------------------------------------------------------------- scansione di alanina
export type ScanMetric = "eq" | "dope" | "interchain" | "energy";
export type ScanOrder = "position" | "effect";

const SCAN_METRIC: Record<ScanMetric, { short: string; label: string; unit?: string; digits: number; value: (r: AlaScanRow) => number | null }> = {
  eq: { short: "ΔDOPE (eq.)", label: T.dopeInEquivalentResidues, digits: 2, value: (r) => r.dope.delta_eq },
  dope: { short: "ΔDOPE", label: "ΔDOPE", digits: 0, value: (r) => r.dope.delta },
  interchain: { short: T.betweenChains, label: T.dopeBetweenTheChainsEquivalent, digits: 2, value: (r) => r.dope.interchain_delta_eq },
  energy: { short: "ΔΔE", label: "ΔΔE (OpenMM)", unit: "kJ/mol", digits: 0, value: (r) => r.energy?.ddE ?? null },
};

/** Valori disponibili per il grafico della scansione: fra catene solo con più catene, ΔΔE solo se calcolata. */
export function scanMetrics(result: Pick<AlaScanResult, "rows" | "interface">): { value: ScanMetric; label: string }[] {
  const keys: ScanMetric[] = ["eq", "dope"];
  if (result.interface) keys.push("interchain");
  if (result.rows.some((r) => r.energy?.ddE != null)) keys.push("energy");
  return keys.map((k) => ({ value: k, label: SCAN_METRIC[k].short }));
}

function references(pairs: [number | undefined, string, string][]): BarReference[] {
  return pairs.filter((p): p is [number, string, string] => p[0] != null && Number.isFinite(p[0])).map(([value, label, color]) => ({ value, label, color }));
}

/** Barre della scansione (colore della classe stimata) nell'ordine della sequenza o dell'effetto, con le soglie dei
 *  segnali del backend; `rows` sono le righe nello stesso ordine delle barre. */
export function scanSeries(result: Pick<AlaScanResult, "rows" | "protocol">, metric: ScanMetric, order: ScanOrder): BarSeries & { rows: AlaScanRow[] } {
  const m = SCAN_METRIC[metric];
  const rows = order === "position" ? [...result.rows].sort((a, b) => compareResidues(a.mutation, b.mutation)) : result.rows;
  const multi = new Set(result.rows.map((r) => r.mutation.chain)).size > 1;
  const t = result.protocol.thresholds ?? {};
  const refs = metric === "eq"
    ? references([[t.dope_moderate, T.moderateSignal, "var(--warn)"], [t.dope_strong, T.strongSignal, "var(--err)"]])
    : metric === "energy"
      ? references([[t.energy_moderate, T.moderateSignal, "var(--warn)"], [t.energy_strong, T.strongSignal, "var(--err)"]])
      : [];
  return {
    rows,
    items: rows.map((r) => ({
      key: r.label, label: `${r.label} · ${r.assessment.label}`, tick: `${multi ? `${r.mutation.chain}:` : ""}${r.mutation.wt}${r.mutation.resnum}`,
      value: m.value(r), color: CLASS_COLOR[r.assessment.code],
    })),
    label: m.label, unit: m.unit, digits: m.digits, references: refs,
  };
}

/** Tabella dei dati (e CSV) del grafico della scansione, nell'ordine delle barre. */
export function scanData(rows: AlaScanRow[]): ChartData {
  return {
    columns: [
      { key: "mutation", label: T.mutation2 }, { key: "class", label: T.estimatedEffect },
      { key: "dope", label: "ΔDOPE", num: true }, { key: "eq", label: T.dopeEquivalentResidues, num: true },
      { key: "between", label: T.dopeBetweenTheChainsEq, num: true }, { key: "ddE", label: "ΔΔE (kJ/mol)", num: true },
      { key: "rsa", label: "RSA (%)", num: true }, { key: "dssp", label: "DSSP" }, { key: "hotspot", label: "Hot spot" },
      { key: "reason", label: T.mainReason },
    ],
    rows: rows.map((r) => ({
      mutation: r.label, class: CLASS_LABEL[r.assessment.code], dope: r.dope.delta, eq: r.dope.delta_eq, between: r.dope.interchain_delta_eq,
      ddE: r.energy?.ddE ?? null, rsa: r.site.rsa_wt != null ? Math.round(r.site.rsa_wt * 1000) / 10 : null, dssp: r.site.ss,
      hotspot: r.assessment.binding?.hotspot ?? "", reason: r.assessment.reasons[0] ?? "",
    })),
  };
}

// ---------------------------------------------------------------------------------- siti, DOPE ed energia di una mutazione
const INTERACTION_TYPE: Record<MutationInteraction["type"], string> = { hbond: T.hBond, salt_bridge: T.saltBridge, disulfide: T.disulfide, aromatic: T.aromatic };
const ramaText = (region: string) => RAMA_SHORT_LABEL[region as RamaRegion] ?? region;

/** "VAL A26 (legame H, NH della catena principale)". */
export function interactionText(x: MutationInteraction): string {
  return `${x.partner} (${x.type === "hbond" ? `${INTERACTION_TYPE.hbond}, ${x.role}` : INTERACTION_TYPE[x.type] ?? x.type})`;
}

/** Interazione con atomo, distanza e catene: "VAL A26 (legame H, NH della catena principale) · atomo N · 2,97 Å". */
export function interactionLine(x: MutationInteraction): string {
  return [interactionText(x), x.atom ? T.atom(x.atom) : "", x.distance != null ? `${fmtNum(x.distance, 2)} Å` : "", x.inter_chain ? T.betweenChains2 : ""]
    .filter(Boolean).join(" · ");
}

/** Campi del dettaglio di un sito mutato: esposizione, superficie sepolta, geometria, contatti, interfaccia. */
export function siteDetail(s: MutationSite): DetailItem[] {
  const out: DetailItem[] = [
    { label: T.exposureRsa, value: `${pct(s.rsa_wt)} → ${pct(s.rsa_mut)} · ${s.core ? T.inTheCore : T.onTheSurface}` },
    { label: T.buriedSurface, value: `${fmtNum(s.buried_wt.total, 0)} → ${fmtNum(s.buried_mut.total, 0)} Å² (${fmtSigned(s.buried_delta.total, 0)})` },
    { label: T.buriedApolarSurface, value: `${fmtNum(s.buried_wt.apolar, 0)} → ${fmtNum(s.buried_mut.apolar, 0)} Å² (${fmtSigned(s.buried_delta.apolar, 0)})` },
    { label: "DSSP", value: s.ss ? `${s.ss}${s.ss_length > 1 ? T.positionOf(s.ss_position + 1, s.ss_length) : ""}` : "coil" },
    {
      label: "Ramachandran (φ, ψ)",
      value: s.rama ? `${fmtNum(s.rama.phi, 0)}°, ${fmtNum(s.rama.psi, 0)}° · ${ramaText(s.rama.wt)} → ${ramaText(s.rama.mut)}` : "—",
    },
    { label: "BLOSUM62", value: fmtSigned(s.blosum62, 0) },
  ];
  if (s.helix_propensity != null) out.push({ label: T.helixPropensity, value: `${fmtSigned(s.helix_propensity, 2)} kcal/mol` });
  out.push(
    { label: T.interactions, value: T.inTheWildTypeIn(s.interactions.wild_type, s.interactions.mutant) },
    { label: T.severeStericContacts, value: `${s.clashes.wild_type} → ${s.clashes.mutant}${s.clashes.worst != null ? T.worst(fmtNum(s.clashes.worst, 2)) : ""}` },
    {
      label: T.interface,
      value: s.interface
        ? T.sasaInteractionsBetweenChainsLost(fmtNum(s.interface.delta, 0), s.interface.rsa_complex != null ? T.rsaInTheComplex(pct(s.interface.rsa_complex)) : "", s.interface.lost_inter_chain)
        : "no",
    },
  );
  return out;
}

/** Campi del DOPE di una variante: globale, locale, fra le catene, unità dei residui equivalenti, rumore dei modelli. */
export function dopeDetail(d: MutationDope): DetailItem[] {
  const out: DetailItem[] = [
    { label: T.dopeWildTypeMutant, value: `${fmtNum(d.wild_type, 1)} → ${fmtNum(d.mutant, 1)}` },
    {
      label: T.localDopeResiduesWithin(d.local_residues, fmtNum(d.local_radius, 0)),
      value: `${fmtNum(d.local_wild_type, 1)} → ${fmtNum(d.local_mutant, 1)}${d.delta_local != null ? ` (${fmtSigned(d.delta_local, 0)})` : ""}`,
    },
  ];
  if (d.interchain_delta != null) {
    out.push({
      label: T.dopeBetweenTheChains,
      value: `${fmtNum(d.interchain_wild_type, 1)} → ${fmtNum(d.interchain_mutant, 1)} (${fmtSigned(d.interchain_delta, 0)}${d.interchain_delta_eq != null ? `; ${fmtSigned(d.interchain_delta_eq, 2)} eq.` : ""})`,
    });
  }
  out.push({ label: T.equivalentResidue, value: d.per_residue != null ? T.dopeOfTheWildType(fmtNum(d.per_residue, 1)) : "—" });
  const spread = [d.spread.wild_type != null ? T.wildType(fmtNum(d.spread.wild_type, 1)) : "", d.spread.mutant != null ? T.mutant(fmtNum(d.spread.mutant, 1)) : ""].filter(Boolean);
  if (spread.length) out.push({ label: T.spreadBetweenTheModels, value: spread.join(", ") });
  return out;
}

/** Campi dell'energia di OpenMM (kJ/mol); vuoto se non calcolata. */
export function energyDetail(e: MutationEnergy | null | undefined): DetailItem[] {
  if (!e || e.ddE == null) return [];
  const kj = (v: number | null | undefined) => fmtUnit(v, 1, "kJ/mol");
  return [
    { label: T.eWildTypeMutant, value: `${fmtNum(e.wild_type ?? null, 1)} → ${kj(e.mutant)}` },
    { label: T.referencesTripeptides, value: `${fmtNum(e.reference_wild_type ?? null, 1)} → ${kj(e.reference_mutant)}` },
    { label: T.foldedReference, value: `${kj(e.delta_folded)} − ${kj(e.delta_reference)}` },
    { label: "ΔΔE", value: `${kj(e.ddE)}${e.ddE_kcal != null ? ` (${fmtNum(e.ddE_kcal, 1)} kcal/mol)` : ""}` },
  ];
}

// ---------------------------------------------------------------------------------- tasche
export type PocketMetric = "druggability" | "score" | "volume" | "hydrophobicity" | "spheres";

const POCKET_METRIC: Record<PocketMetric, { short: string; label: string; unit?: string; digits: number; value: (p: Pocket) => number | null; domain?: [number, number] }> = {
  druggability: { short: "Druggability", label: "Druggability (0–1)", digits: 2, value: (p) => p.druggability ?? null, domain: [0, 1] },
  score: { short: T.score, label: T.fpocketScore, digits: 3, value: (p) => p.score ?? null },
  volume: { short: "Volume", label: "Volume", unit: "Å³", digits: 0, value: (p) => p.volume ?? null },
  hydrophobicity: { short: T.hydrophobicity, label: T.hydrophobicityScore, digits: 1, value: (p) => p.hydrophobicity_score ?? null },
  spheres: { short: T.spheres, label: T.alphaSpheres, digits: 0, value: (p) => p.alpha_spheres ?? null },
};

export const POCKET_METRICS: { value: PocketMetric; label: string }[] = (Object.keys(POCKET_METRIC) as PocketMetric[]).map((k) => ({ value: k, label: POCKET_METRIC[k].short }));

/** Barre delle tasche nell'ordine della tabella (druggability), con il colore della tasca nel 3D. */
export function pocketSeries(pockets: Pocket[], metric: PocketMetric): BarSeries {
  const m = POCKET_METRIC[metric];
  return {
    items: pockets.map((p) => ({ key: String(p.id), label: T.pocketRank(p.id, p.rank), tick: String(p.id), value: m.value(p), color: pocketColor(p.rank) })),
    label: m.label, unit: m.unit, digits: m.digits, domain: m.domain,
    references: metric === "druggability" ? [{ value: DRUGGABLE, label: T.probablyDruggable, color: "var(--ok)" }] : [],
  };
}

/** Tutti i descrittori delle tasche (tabella dei dati e CSV), nell'ordine della tabella. */
export function pocketsData(pockets: Pocket[]): ChartData {
  return {
    columns: [
      { key: "rank", label: T.rank2, num: true }, { key: "pocket", label: T.pocket2, num: true }, { key: "druggability", label: "Druggability", num: true },
      { key: "score", label: T.score, num: true }, { key: "volume", label: "Volume (Å³)", num: true }, { key: "spheres", label: T.spheres, num: true },
      { key: "radius", label: T.meanRadiusOfTheSpheres, num: true }, { key: "hydrophobicity", label: T.hydrophobicity, num: true },
      { key: "polarity", label: T.polarity2, num: true }, { key: "charge", label: T.charge2, num: true }, { key: "polar", label: T.polarAtomsPercent, num: true },
      { key: "sasa", label: "SASA (Å²)", num: true }, { key: "sasa_polar", label: T.polarSasa, num: true }, { key: "sasa_apolar", label: T.apolarSasa, num: true },
      { key: "flexibility", label: T.flexibility2, num: true }, { key: "n", label: T.residues, num: true }, { key: "residues", label: T.listOfResidues },
    ],
    rows: pockets.map((p) => ({
      rank: p.rank, pocket: p.id, druggability: p.druggability ?? null, score: p.score ?? null, volume: p.volume ?? null, spheres: p.alpha_spheres ?? null,
      radius: p.mean_sphere_radius ?? null, hydrophobicity: p.hydrophobicity_score ?? null, polarity: p.polarity_score ?? null, charge: p.charge_score ?? null,
      polar: p.polar_atoms_pct ?? null, sasa: p.sasa_total ?? null, sasa_polar: p.sasa_polar ?? null, sasa_apolar: p.sasa_apolar ?? null,
      flexibility: p.flexibility ?? null, n: p.residues.length, residues: p.residues.map((r) => `${r.resname} ${r.chain}${r.resnum}`).join(" "),
    })),
  };
}

/** Campi del dettaglio di una tasca: descrittori di fpocket, superfici, centro, altri valori del programma. */
export function pocketDetail(p: Pocket): DetailItem[] {
  const out: DetailItem[] = [
    { label: "Druggability", value: p.druggability != null ? `${fmtNum(p.druggability, 3)} (${p.druggability >= DRUGGABLE ? "≥" : "<"} ${fmtNum(DRUGGABLE, 1)})` : "—" },
    { label: T.fpocketScore, value: fmtNum(p.score ?? null, 3) },
    { label: "Volume", value: fmtUnit(p.volume, 0, "Å³") },
    { label: T.alphaSpheres, value: p.alpha_spheres != null ? `${p.alpha_spheres}${p.mean_sphere_radius != null ? T.meanRadius(fmtNum(p.mean_sphere_radius, 2)) : ""}` : "—" },
    { label: T.totalSasa, value: fmtUnit(p.sasa_total, 0, "Å²") },
    { label: T.polarApolarSasa, value: `${fmtNum(p.sasa_polar ?? null, 0)} / ${fmtNum(p.sasa_apolar ?? null, 0)} Å²` },
    { label: T.hydrophobicity, value: fmtNum(p.hydrophobicity_score ?? null, 1) },
    { label: T.polarityCharge, value: `${p.polarity_score ?? "—"} · ${p.charge_score ?? "—"}` },
    { label: T.polarAtoms, value: p.polar_atoms_pct != null ? `${fmtNum(p.polar_atoms_pct, 0)}%` : "—" },
    { label: T.flexibility2, value: fmtNum(p.flexibility ?? null, 2) },
    { label: T.liningAtoms, value: String(p.atoms) },
    { label: T.centerXYZ, value: p.center ? `${p.center.map((v) => fmtNum(v, 1)).join(", ")} Å` : "—" },
  ];
  for (const [k, v] of Object.entries(p.other ?? {})) if (v != null) out.push({ label: k, value: fmtNum(v, Number.isInteger(v) ? 0 : 3) });
  return out;
}

// ---------------------------------------------------------------------------------- potenziale elettrostatico
const residueTick = (r: { chain: string; resnum: string }, multi: boolean) => (multi ? `${r.chain}${r.resnum}` : r.resnum);
const manyChains = (rows: { chain: string }[]) => rows.some((r) => r.chain !== rows[0].chain);

/** Potenziale per residuo: rosso negativo, blu positivo come nel 3D; attenuate le barre entro la soglia dei residui
 *  marcati, nessuna barra per i residui sepolti. */
export function potentialSeries(result: Pick<ElectrostaticsResult, "residues" | "summary">): BarSeries {
  const multi = manyChains(result.residues);
  const t = result.summary.threshold;
  return {
    items: result.residues.map((r) => ({
      key: `${r.chain}:${r.resnum}`, label: `${r.resname} ${r.chain}${r.resnum}`, tick: residueTick(r, multi), value: r.potential,
      color: (r.potential ?? 0) < 0 ? "var(--err)" : "var(--info)", faded: r.potential == null || Math.abs(r.potential) <= t,
    })),
    label: T.surfacePotential, unit: "kT/e", digits: 2, symmetric: true,
    references: [
      { value: t, label: `+${fmtNum(t, 0)} kT/e`, color: "var(--info)" },
      { value: -t, label: `−${fmtNum(t, 0)} kT/e`, color: "var(--err)" },
    ],
  };
}

export function potentialData(result: Pick<ElectrostaticsResult, "residues" | "scale">): ChartData {
  const mv = result.scale?.mv_per_unit;
  return {
    columns: [
      { key: "residue", label: T.residue2 }, { key: "chain", label: T.chain2 }, { key: "number", label: T.number2 },
      { key: "potential", label: T.potentialKTE, num: true }, { key: "mv", label: T.potentialMV, num: true },
      { key: "charge", label: T.charge2, num: true }, { key: "atoms", label: T.exposedAtoms, num: true }, { key: "points", label: T.surfacePoints, num: true },
    ],
    rows: result.residues.map((r) => ({
      residue: r.resname, chain: r.chain, number: r.resnum, potential: r.potential, mv: r.potential != null && mv ? Math.round(r.potential * mv) : null,
      charge: r.charge, atoms: r.exposed_atoms, points: r.points,
    })),
  };
}

/** Campi del dettaglio di un residuo nel calcolo elettrostatico. */
export function potentialDetail(r: ElectrostaticsResidue, mvPerUnit: number, threshold: number): DetailItem[] {
  const v = r.potential;
  return [
    { label: T.potential2, value: v == null ? T.buriedNoExposedAtom : `${fmtSigned(v, 2)} kT/e (${fmtSigned(Math.round(v * mvPerUnit), 0)} mV)` },
    { label: T.marked, value: v == null ? "—" : Math.abs(v) > threshold ? T.yesPotentialKTE(fmtNum(threshold, 0)) : "no" },
    { label: T.chargeInThePqr, value: r.charge == null ? "—" : fmtSigned(r.charge, 2) },
    { label: T.exposedAtoms, value: String(r.exposed_atoms) },
    { label: T.surfacePoints, value: String(r.points) },
  ];
}

// ---------------------------------------------------------------------------------- conservazione e interfacce
/** Conservazione 0–1 per residuo (barre dell'accento: l'altezza è il punteggio); senza barra i residui senza
 *  punteggio (troppi gap o non allineati). */
export function conservationSeries(cons: Pick<ConservationResult, "residues">): BarSeries {
  const multi = manyChains(cons.residues);
  return {
    items: cons.residues.map((r) => ({
      key: `${r.chain}:${r.resnum}`, label: `${r.chain}:${r.aa}${r.resnum}`, tick: residueTick(r, multi), value: r.score, color: "var(--accent)",
    })),
    label: T.conservation01, digits: 2, domain: [0, 1], references: [],
  };
}

export function conservationData(cons: Pick<ConservationResult, "residues">): ChartData {
  return {
    columns: [
      { key: "chain", label: T.chain2 }, { key: "number", label: T.number2 }, { key: "aa", label: T.residue2 }, { key: "column", label: T.column2, num: true },
      { key: "row", label: T.inTheRow }, { key: "score", label: T.conservation, num: true }, { key: "entropy", label: T.entropy2, num: true },
      { key: "gap", label: T.gapFraction, num: true },
    ],
    rows: cons.residues.map((r) => ({
      chain: r.chain, number: r.resnum, aa: r.aa, column: r.column, row: r.row_aa ?? "", score: r.score, entropy: r.entropy, gap: r.gap_fraction,
    })),
  };
}

/** ΔSASA dei residui d'interfaccia di una coppia di catene (prima una catena, poi l'altra), con i colori del 3D. */
export function interfaceSeries(pair: Pick<InterfacePair, "chains" | "residues">): BarSeries {
  const rows = pair.chains.flatMap((c) => [...(pair.residues[c] ?? [])].sort(compareResidues));
  return {
    items: rows.map((r) => ({
      key: `${r.chain}:${r.resnum}`, label: `${r.resname} ${r.chain}${r.resnum}`, tick: `${r.chain}${r.resnum}`, value: r.delta, color: colorFor(INTERFACE_SCALE, r.delta),
    })),
    label: "ΔSASA", unit: "Å²", digits: 1, references: [],
  };
}

export function interfaceData(pair: Pick<InterfacePair, "chains" | "residues">): ChartData {
  const rows = pair.chains.flatMap((c) => [...(pair.residues[c] ?? [])].sort(compareResidues));
  return {
    columns: [
      { key: "chain", label: T.chain2 }, { key: "number", label: T.number2 }, { key: "name", label: T.residue2 },
      { key: "delta", label: "ΔSASA (Å²)", num: true }, { key: "apolar", label: T.apolarSasa2, num: true },
    ],
    rows: rows.map((r) => ({ chain: r.chain, number: r.resnum, name: r.resname, delta: r.delta, apolar: r.apolar_delta })),
  };
}

// ---------------------------------------------------------------------------------- interazioni
const HYDROGEN_TEXT: Record<string, string> = { explicit: T.fromTheFile, placed: T.placed };
const deg = (v: number | null | undefined) => (v == null ? "—" : `${fmtNum(v, 0)}°`);
const ang = (v: number | null | undefined) => fmtUnit(v, 2, "Å");

/** Campi del dettaglio di un'interazione (tutti i valori geometrici del backend); null se la chiave non c'è. */
export function interactionDetail(result: AnalysisResult, kind: InteractionKind, key: string): DetailItem[] | null {
  const rows = interactionRows(result, kind);
  const i = rows.findIndex((r) => r.key === key);
  if (i < 0) return null;
  const row = rows[i];
  const inter = result.interactions;
  const chains = { label: T.betweenDifferentChains, value: yesNo(row.interChain) };
  switch (kind) {
    case "hbonds": {
      const h = inter.hbonds[i];
      return [
        { label: T.donor, value: endLabel(h.a) }, { label: T.acceptor, value: endLabel(h.b) }, { label: T.type, value: row.type },
        { label: T.dADistance, value: ang(h.distance) }, { label: T.hADistance, value: ang(h.ha_distance) }, { label: T.dHAAngle, value: deg(h.angle) },
        { label: T.aaDAAngle, value: deg(h.donor_angle) }, { label: T.dAAaAngle, value: deg(h.acceptor_angle) },
        { label: T.hydrogen, value: h.hydrogen ? HYDROGEN_TEXT[h.hydrogen] : T.noneRotatingGroup }, chains,
      ];
    }
    case "salt_bridges": {
      const s = inter.salt_bridges[i];
      return [
        { label: T.cation, value: endLabel(s.a) }, { label: T.anion, value: endLabel(s.b) }, { label: T.minimumNODistance, value: ang(s.distance) },
        { label: T.nOPairsWithin4, value: String(s.pairs) }, { label: T.histidine, value: s.his ? T.yesChargedOnlyIfProtonated : "no" }, chains,
      ];
    }
    case "disulfides": {
      const d = inter.disulfides[i];
      return [
        { label: T.cysteine1, value: endLabel(d.a) }, { label: T.cysteine2, value: endLabel(d.b) }, { label: T.sgSgDistance, value: ang(d.distance) },
        { label: T.cCDistance, value: ang(d.ca_distance) }, { label: "χ3 (CB–SG–SG–CB)", value: deg(d.chi3) }, chains,
      ];
    }
    case "aromatic": {
      const e = inter.aromatic[i];
      const cation = e.type === "cation_pi";
      return [
        { label: cation ? T.cation : T.ring1, value: endLabel(e.a) }, { label: cation ? T.ring : T.ring2, value: endLabel(e.b) }, { label: T.type, value: row.type },
        { label: cation ? T.cationCentroidDistance : T.distanceBetweenTheCentroids, value: ang(e.distance) },
        { label: cation ? T.angleWithTheNormal : T.angleBetweenThePlanes, value: deg(e.angle) }, { label: T.offset, value: ang(e.offset) }, chains,
      ];
    }
  }
}

// ---------------------------------------------------------------------------------- confronto con una predizione
export type LddtMetric = "lddt" | "plddt";

/** Accordo per residuo con la predizione: lDDT (accento; arancione dove diverge e la predizione è sicura, grigio dove
 *  diverge ma la predizione è incerta o vicino a una giunzione) oppure il pLDDT con i colori di AlphaFold DB. */
export function lddtSeries(p: Pick<Plausibility, "residues" | "thresholds">, metric: LddtMetric): BarSeries {
  const multi = manyChains(p.residues);
  const t = p.thresholds ?? {};
  if (metric === "plddt") {
    return {
      items: p.residues.map((r) => ({ key: `${r.chain}:${r.resnum}`, label: T.residue3(r.chain, r.resnum), tick: residueTick(r, multi), value: r.plddt, color: colorFor(PLDDT_SCALE, r.plddt) })),
      label: T.pLDDTOfThePrediction, digits: 1, domain: [0, 100],
      references: references([[t.plddt_confident ?? 70, T.confidentPrediction, "var(--ok)"]]),
    };
  }
  return {
    items: p.residues.map((r) => ({
      key: `${r.chain}:${r.resnum}`, label: T.residue3(r.chain, r.resnum), tick: residueTick(r, multi), value: r.lddt,
      color: r.junction || (r.divergent && !r.confident) ? "var(--coil)" : r.divergent ? "var(--warn)" : "var(--accent)",
    })),
    label: T.lDDTCWithRespectTo, digits: 2, domain: [0, 1],
    references: references([[t.lddt_divergent ?? 0.5, T.divergesBelow, "var(--warn)"]]),
  };
}

/** "molto alta 82% · confidente 12% · bassa 6%": frazioni dei residui per fascia di pLDDT (vuote omesse). */
export function plddtFractionsText(fractions: Record<string, number>): string {
  return (Object.keys(PLDDT_BAND_LABEL) as PlddtBand[])
    .filter((k) => (fractions[k] ?? 0) > 0)
    .map((k) => `${PLDDT_BAND_LABEL[k]} ${fmtNum(fractions[k] * 100, 0)}%`)
    .join(" · ");
}

export function lddtData(p: Pick<Plausibility, "residues">): ChartData {
  return {
    columns: [
      { key: "chain", label: T.chain2 }, { key: "number", label: T.number2 }, { key: "lddt", label: "lDDT", num: true }, { key: "plddt", label: "pLDDT", num: true },
      { key: "diverges", label: T.diverges2 }, { key: "confident", label: T.confidentPrediction2 }, { key: "junction", label: T.nearAJunction },
    ],
    rows: p.residues.map((r) => ({
      chain: r.chain, number: r.resnum, lddt: r.lddt, plddt: r.plddt, diverges: yesNo(r.divergent), confident: yesNo(r.confident), junction: yesNo(!!r.junction),
    })),
  };
}

// ---------------------------------------------------------------------------------- job
/** Tempi di un job leggibili: creazione, attesa in coda, avvio, durata (in corso o finale), fine. */
export function jobTimes(s: Pick<JobSummary, "status" | "created_at" | "started_at" | "finished_at">): DetailItem[] {
  const running = isActive(s.status);
  const out: DetailItem[] = [{ label: T.created, value: fmtDate(s.created_at) }];
  if (s.started_at) {
    out.push({ label: T.started, value: fmtDate(s.started_at) });
    const wait = fmtDuration(s.created_at, s.started_at);
    if (wait !== "0 s") out.push({ label: T.queuedFor, value: wait });
    out.push({ label: running ? T.runningFor : T.duration, value: fmtDuration(s.started_at, s.finished_at) });
  } else if (running) {
    out.push({ label: T.queuedFor, value: fmtDuration(s.created_at, null) });
  }
  if (s.finished_at && !running) out.push({ label: T.finished, value: fmtDate(s.finished_at) });
  return out;
}

/** Righe del log (l'ultima riga senza a capo conta). */
export function logLineCount(log: string): number {
  if (!log) return 0;
  let n = 0;
  for (let i = 0; i < log.length; i++) if (log.charCodeAt(i) === 10) n++;
  return log.endsWith("\n") ? n : n + 1;
}
