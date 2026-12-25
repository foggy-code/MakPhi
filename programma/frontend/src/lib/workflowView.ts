// Presentazione delle pagine del flusso di lavoro (Sequenze, Libreria template, Ricerca template, procedura guidata):
// sequenza numerata, composizione per classe e per residuo, struttura secondaria, residui mancanti a intervalli,
// risoluzione, filtro della libreria, tracce di copertura degli hit e riepilogo dei passi. Logica pura, testata in
// workflowView.test.ts.
import type { RankReason, SearchEngine, SearchHit, TemplateItem, TemplateRef } from "../api/types";
import type { StackPart, Track } from "../components/charts";
import { fmtEvalue, fmtNum } from "./format";
import { SS3_LABEL } from "./residues";
import { rankTone, sortedReasons } from "./templateRank";
import { cleanSequence, type Refinement, type WizardOptions, type WizardState, type WizardStep } from "./wizard";
import { WORKFLOW_VIEW as T } from "../text/lib/workflowView";

// ---------------------------------------------------------------------------------- sequenza
/** Sequenza a righe di `width` residui, in blocchi di `block`, con la posizione del primo residuo di ogni riga. */
export function numberedSequence(seq: string, width = 60, block = 10): string {
  const pad = String(Math.max(1, seq.length)).length;
  const lines: string[] = [];
  for (let i = 0; i < seq.length; i += width) {
    const row = seq.slice(i, i + width);
    const blocks: string[] = [];
    for (let j = 0; j < row.length; j += block) blocks.push(row.slice(j, j + block));
    lines.push(`${String(i + 1).padStart(pad, " ")}  ${blocks.join(" ")}`);
  }
  return lines.join("\n");
}

/**
 * Classi di residui della barra di composizione (codici a una lettera, colore della barra): 5 gruppi larghi (His tra i
 * carichi positivi). Colori dai token --aa-* (styles/sequences.css): nel tema scuro sono i colori Clustal X del residuo
 * rappresentativo (A, K, D, N, G), gli stessi dell'allineamento (lib/aminoAcids); nel tema chiaro le stesse tinte più
 * scure, per restare ≥ 3:1 sui pannelli (sequenceTokens.test.ts).
 */
export const AA_CLASSES: { label: string; letters: string; color: string; clustal: string }[] = [
  { label: T.hydrophobic, letters: "AILMFWV", color: "var(--aa-hydrophobic)", clustal: "A" },
  { label: T.charged, letters: "KRH", color: "var(--aa-positive)", clustal: "K" },
  { label: T.charged2, letters: "DE", color: "var(--aa-negative)", clustal: "D" },
  { label: T.polar, letters: "NQSTY", color: "var(--aa-polar)", clustal: "N" },
  { label: "G, P, C", letters: "GPC", color: "var(--aa-special)", clustal: "G" },
];

export const AA_NAME: Record<string, string> = {
  A: T.alanine, R: T.arginine, N: T.asparagine, D: T.aspartate, C: T.cysteine, Q: T.glutamine, E: T.glutamate,
  G: T.glycine, H: T.histidine, I: T.isoleucine, L: T.leucine, K: T.lysine, M: T.methionine, F: T.phenylalanine,
  P: T.proline, S: T.serine, T: T.threonine, W: T.tryptophan, Y: T.tyrosine, V: T.valine,
};

/** Percentuale di ogni classe sulla lunghezza della sequenza (i residui non standard non entrano in alcuna classe). */
export function compositionParts(comp: Record<string, number>, length: number): StackPart[] {
  const n = Math.max(1, length);
  return AA_CLASSES.map((c) => ({ label: c.label, color: c.color, value: ([...c.letters].reduce((s, l) => s + (comp[l] ?? 0), 0) / n) * 100 }));
}

export interface CompositionRow {
  letter: string;
  name: string;
  group: string;
  count: number;
  pct: number;
}

/** Una riga per amminoacido standard (anche quelli assenti), per conteggio decrescente. */
export function compositionRows(comp: Record<string, number>, length: number): CompositionRow[] {
  const n = Math.max(1, length);
  return Object.keys(AA_NAME)
    .map((l) => ({
      letter: l,
      name: AA_NAME[l],
      group: AA_CLASSES.find((c) => c.letters.includes(l))?.label ?? "—",
      count: comp[l] ?? 0,
      pct: ((comp[l] ?? 0) / n) * 100,
    }))
    .sort((a, b) => b.count - a.count || a.letter.localeCompare(b.letter));
}

/** Nome di uno stato della struttura secondaria a 3 stati con l'iniziale maiuscola ("Coil"), da SS3_LABEL; una lettera greca resta com'è ("β-strand"). */
export const ssLabel = (state: "H" | "E" | "C") => SS3_LABEL[state].replace(/^[a-z]/, (c) => c.toUpperCase());

/** Elica (H), filamento β (E) e coil (il resto) in percentuale, da una stringa a tre stati (DSSP o predizione). */
export function ssParts(ss: string): StackPart[] {
  let h = 0;
  let e = 0;
  for (const c of ss) {
    if (c === "H") h++;
    else if (c === "E") e++;
  }
  const n = ss.length || 1;
  return [
    { label: ssLabel("H"), value: (h / n) * 100, color: "var(--helix)" },
    { label: ssLabel("E"), value: (e / n) * 100, color: "var(--strand)" },
    { label: ssLabel("C"), value: ss.length ? ((ss.length - h - e) / n) * 100 : 0, color: "var(--coil)" },
  ];
}

const UNIPROT_COMMENT: Record<string, string> = {
  FUNCTION: T.function, "CATALYTIC ACTIVITY": T.catalyticActivity, COFACTOR: T.cofactor, "ACTIVITY REGULATION": T.regulation,
  PATHWAY: T.metabolicPathway, SUBUNIT: T.subunit, "SUBCELLULAR LOCATION": T.localization, DOMAIN: T.domains, PTM: T.postTranslationalModifications,
  DISEASE: T.diseases, SIMILARITY: T.similarity, "TISSUE SPECIFICITY": T.tissueSpecificity, INDUCTION: T.induction,
  "DEVELOPMENTAL STAGE": T.developmentalStage, MISCELLANEOUS: T.miscellaneous, CAUTION: T.caution, "BIOPHYSICOCHEMICAL PROPERTIES": T.biophysicalProperties,
  POLYMORPHISM: T.polymorphisms, "DISRUPTION PHENOTYPE": T.knockoutPhenotype, "ALTERNATIVE PRODUCTS": T.isoforms,
};

/** Titolo italiano di un commento di UniProtKB ("SUBCELLULAR LOCATION" → "Localizzazione"); gli altri in minuscolo. */
export function uniprotCommentLabel(type: string): string {
  const known = UNIPROT_COMMENT[type];
  if (known) return known;
  const text = type.toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// ---------------------------------------------------------------------------------- template
/** Residui per catena a intervalli: "A 1–5, 9, 52A; B 12–14" (numeri consecutivi uniti, codici di inserzione a parte). */
export function residueRanges(list: { chain: string; resnum: string }[]): string {
  const byChain = new Map<string, string[]>();
  for (const r of list) {
    const nums = byChain.get(r.chain) ?? [];
    nums.push(r.resnum.trim());
    byChain.set(r.chain, nums);
  }
  const parts: string[] = [];
  for (const [chain, nums] of byChain) {
    const out: string[] = [];
    let start: number | null = null;
    let prev: number | null = null;
    const flush = () => {
      if (start !== null && prev !== null) out.push(start === prev ? `${start}` : `${start}–${prev}`);
      start = prev = null;
    };
    for (const s of nums) {
      if (!/^-?\d+$/.test(s)) {
        flush();
        out.push(s);
        continue;
      }
      const v = Number(s);
      if (prev !== null && v === prev + 1) prev = v;
      else {
        flush();
        start = prev = v;
      }
    }
    flush();
    parts.push(`${chain || "—"} ${out.join(", ")}`);
  }
  return parts.join("; ");
}

/** Fascia della risoluzione come nel punteggio dei template (domain/template_rank.py, Wlodawer et al. 2008). */
export function resolutionTone(res: number | null | undefined): "ok" | "warn" | "err" | undefined {
  if (res === null || res === undefined || !Number.isFinite(res) || res <= 0) return undefined;
  return res <= 2.5 ? "ok" : res <= 3.5 ? "warn" : "err";
}

export function resolutionNote(res: number | null | undefined): string {
  const tone = resolutionTone(res);
  if (!tone) return T.resolutionNotAvailableNmrPredicted;
  return {
    ok: T.upTo25Well,
    warn: T.between25And3,
    err: T.above35OnlyThe,
  }[tone];
}

/** Template della libreria che contengono il testo (codice, titolo, origine, metodo, catene, AlphaFold, etichette). */
export function templateMatches(t: TemplateItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [t.id, t.title, t.source, t.method, t.chains?.join(" "), t.alphafold?.accession, t.alphafold?.gene, t.alphafold?.organism, ...(t.tags ?? [])]
    .some((v) => !!v && v.toLowerCase().includes(q));
}

export const templateLabel = (t: TemplateRef) => (t.chains.length ? `${t.id}:${t.chains.join("")}` : t.id);

// ---------------------------------------------------------------------------------- ricerca
const TONE_COLOR = { ok: "var(--ok)", warn: "var(--warn)", err: "var(--err)" } as const;

export const toneColor = (tone: "ok" | "warn" | "err" | undefined) => (tone ? TONE_COLOR[tone] : "var(--accent)");

/**
 * Componenti del punteggio con i punti di ciascuna: il punteggio è la media pesata delle componenti conteggiate
 * (domain/template_rank.score_hit), quindi i punti sommano al punteggio. Informative e non disponibili: null.
 */
export function rankContributions(reasons: RankReason[] | undefined): (RankReason & { points: number | null })[] {
  const weights = (reasons ?? []).reduce((s, r) => s + (r.score !== null && r.weight > 0 ? r.weight : 0), 0);
  return sortedReasons(reasons).map((r) => ({ ...r, points: r.score !== null && r.weight > 0 && weights ? (r.score * r.weight) / weights : null }));
}

/** Tracce della mappa di copertura: un hit per traccia (i primi `limit`), colorato per fascia del punteggio. */
export function hitTracks(hits: SearchHit[], limit = 20): Track[] {
  return hits.slice(0, limit).map((h) => {
    const tone = rankTone(h.rank_score);
    const score = h.rank_score !== undefined ? T.score(fmtNum(h.rank_score, 1)) : "";
    return {
      label: h.template_id,
      color: toneColor(tone),
      items: [{
        start: h.query_start,
        end: h.query_end,
        title: T.identityPercentCoveragePercentE(h.template_id, fmtNum(h.identity, 1), fmtNum(h.coverage, 1), fmtEvalue(h.evalue), score),
      }],
    };
  });
}

// ---------------------------------------------------------------------------------- procedura guidata
export const ENGINE_LABEL: Record<SearchEngine, string> = {
  rcsb: "RCSB PDB", ncbi: "NCBI BLAST", local: T.localBlast, mmseqs: T.localMMseqs2, alphafold: "AlphaFold DB",
};

/**
 * Avviso di privacy sotto la scelta del motore: RCSB (il predefinito) e NCBI ricevono la sequenza. AlphaFold DB ha già
 * il suo avviso (accessione a EBI, sequenze senza accessione a NCBI); i motori locali non inviano nulla.
 */
export function remoteSearchNotice(engine: SearchEngine): string | null {
  const service = engine === "rcsb" ? "RCSB PDB" : engine === "ncbi" ? "NCBI" : null;
  if (!service) return null;
  return T.theSequenceIsSentTo(service);
}

export const REFINEMENT_LABEL: Record<Refinement, string> = { very_fast: T.veryFast, fast: T.fast, normal: "Standard", thorough: T.thorough };

const QUALITY_TEXT: Record<WizardOptions["quality"], string> = { best: T.qualityOnTheBest, all: T.qualityOnAll, none: T.withoutQualityAnalysis };

/** Opzioni in una riga: "5 modelli · Rapido · qualità sul migliore con PROCHECK e ProSA · ligandi". */
export function optionsSummary(o: WizardOptions, predicted = false): string {
  const parts = [`${o.models} ${o.models === 1 ? T.model : T.models}`, REFINEMENT_LABEL[o.refinement]];
  parts.push(`${QUALITY_TEXT[o.quality]}${o.quality !== "none" && o.extended ? T.withProcheckAndProSA : ""}`);
  if (o.ligands) parts.push(T.ligandsTransferred);
  if (predicted && o.plddtTrim) parts.push(T.pLDDTTrimming(o.plddtMin));
  return parts.join(" · ");
}

/** Riepilogo breve di un passo (indicatori della procedura); null finché il passo non ha una scelta. */
export function stepSummary(state: WizardState, step: WizardStep): string | null {
  switch (step) {
    case 1: {
      const n = cleanSequence(state.target.sequence).length;
      return n ? T.aa(state.target.name || T.target, n) : null;
    }
    case 2:
      return state.templates.length ? state.templates.map(templateLabel).join(", ") : null;
    case 3:
      return state.pirDoc ? T.pirDocumentOfTheProject : state.alignJob ? "MODELLER align2d" : null;
    case 4:
      return state.alignJob || state.pirDoc ? `${state.options.models} ${state.options.models === 1 ? T.model : T.models} · ${REFINEMENT_LABEL[state.options.refinement]}` : null;
    case 5:
      return state.modelJob ? T.modelingStarted : null;
    default:
      return null;
  }
}
