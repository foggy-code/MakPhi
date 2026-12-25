import type { JobKind, JobStatus } from "../api/types";
import { saveFile } from "./exportImage";
import { FORMAT as T } from "../text/lib/format";

/** Esito di un valore (statistiche, badge, fasce dei metodi): stesso significato e colore ovunque. */
export type Tone = "ok" | "info" | "warn" | "err";

export const STATUS_LABEL: Record<string, string> = {
  queued: T.queued,
  running: T.running,
  cancelling: T.cancelling,
  completed: T.completed,
  failed: T.failed,
  cancelled: T.cancelled,
  pending: T.pending,
  searching: T.templateSearch,
  modeling: T.modeling,
  filtered: T.filtered,
};

/**
 * Tono di ogni stato di job o di elemento di pipeline, l'unico usato nell'interfaccia: badge (StatusBadge), barre di
 * composizione degli stati, legende. Per un colore: `var(--${JOB_STATUS_TONE[s]})`, "var(--muted)" se manca.
 */
export const JOB_STATUS_TONE: Record<string, Tone | "accent"> = {
  completed: "ok",
  running: "accent",
  searching: "accent",
  modeling: "accent",
  queued: "info",
  pending: "info",
  cancelling: "warn",
  failed: "err",
  cancelled: "warn",
  filtered: "warn",
};

export const KIND_LABEL: Record<JobKind, string> = {
  search: T.templateSearch,
  align: T.alignment,
  align2d: T.modellerAlignment,
  model: T.modeling,
  loop: T.loopRefinement,
  quality: T.qualityAnalysis,
  qmean: "QMEAN",
  pipeline: T.batchPipeline,
  selftest: T.installationCheck,
  db_update_pdbaa: T.pdbaaUpdate,
  db_build_mmseqs: T.mMseqs2Database,
  db_index_mmseqs: T.mMseqs2Index,
  db_convert_uniclust: T.uniClust30Conversion,
  db_local_uniclust: T.localCopyOfUniClust30,
  analysis: T.structuralAnalysis,
  pockets: T.pocketsFpocket,
  electrostatics: T.electrostaticsApbs,
  refine: T.energyRefinement,
  rerun: T.rerunFromPackage,
  mutate: T.mutagenesis,
  alascan: T.alanineScan,
  predict: T.comparisonWithAPrediction,
  pipeline_export: T.pipelineZip,
};

export const ACTIVE_STATUSES: JobStatus[] = ["queued", "running", "cancelling"];
export const isActive = (s: string) => (ACTIVE_STATUSES as string[]).includes(s);

/**
 * Numero con il punto decimale con `digits` decimali: metà lontano da zero sulla rappresentazione decimale
 * (−22.5 → −23), come `_n` nei testi del server, e senza segno per un valore che arrotonda a zero («0», non «-0»).
 */
export function fmtNum(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  const text = v.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return /^-0(\.0*)?$/.test(text) ? text.slice(1) : text;
}

/** Con segno esplicito e meno tipografico: "+1,2", "−0,8", "0". */
export function fmtSigned(v: number, digits = 1): string {
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmtNum(Math.abs(v), digits)}`;
}

/** Valore con la sua unità ("2,31 Å"); "—" se manca o non è un numero. */
export function fmtUnit(v: number | null | undefined, digits: number, unit: string): string {
  return v === null || v === undefined || Number.isNaN(v) ? "—" : `${fmtNum(v, digits)} ${unit}`;
}

/** "1 sequenza", "3 sequenze". */
export function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function fmtInt(v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  return v.toLocaleString("en-US");
}

export function fmtEvalue(v: number | null | undefined): string {
  if (v === null || v === undefined) return "—";
  if (v === 0) return "0";
  return v < 0.001 ? v.toExponential(1).replace("e", "·10^") : v.toPrecision(2);
}

export function fmtBytes(n: number | null | undefined): string {
  if (!n && n !== 0) return "—";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toLocaleString("en-US", { maximumFractionDigits: v < 10 && i > 0 ? 1 : 0 })} ${units[i]}`;
}

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString("en-US", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

/** Nota "dalla cache (data)" per un risultato riusato dalla cache dei calcoli; null se calcolato ora. */
export function cachedLabel(result: { cached?: boolean; cached_at?: string | null } | null | undefined): string | null {
  if (!result?.cached) return null;
  const when = result.cached_at ? new Date(result.cached_at) : null;
  return when && !Number.isNaN(when.getTime()) ? T.fromTheCache(fmtDate(result.cached_at)) : T.fromTheCache2;
}

/** Nota sulle ricerche di template riusate dalla cache in una pipeline; null se nessuna. */
export function searchCacheHitsLabel(hits: number | null | undefined): string | null {
  if (!hits) return null;
  return T.templateFromTheCache(hits, hits === 1 ? T.search : T.searches);
}

export function fmtDuration(start: string | null, end: string | null): string {
  if (!start) return "—";
  const s = new Date(start).getTime();
  const e = end ? new Date(end).getTime() : Date.now();
  const sec = Math.max(0, Math.round((e - s) / 1000));
  if (sec < 60) return `${sec} s`;
  const m = Math.floor(sec / 60);
  if (m < 60) return `${m} min ${sec % 60} s`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/**
 * Tempo residuo stimato dal server (`eta_seconds`), approssimato come la stima: "circa 3 min rimanenti",
 * "meno di un minuto rimanente", "circa 1 h 20 min rimanenti". null se non c'è una stima.
 */
export function fmtEta(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return null;
  if (seconds < 60) return T.lessThanAMinuteLeft;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return T.aboutMinLeft(minutes);
  // oltre l'ora la stima è a passi di 5 minuti
  const total = Math.round(seconds / 300) * 5;
  const h = Math.floor(total / 60);
  const m = total % 60;
  return T.aboutHLeft(h, m ? ` ${m} min` : "");
}

/**
 * Posizione di un job in coda (`queue_position` del server, da 1, nella coda del suo pool): "2° in coda".
 * null se il job non è in coda o la posizione non è nota (es. ripresa in preparazione).
 */
export function fmtQueuePosition(position: number | null | undefined): string | null {
  if (position === null || position === undefined || !Number.isInteger(position) || position < 1) return null;
  return T.inTheQueue(position);
}

/**
 * Budget di CPU condiviso fra i job (`cpu_slots` di /api/system/stats): "2 di 7 slot di calcolo in uso", con i
 * processi in attesa se ce ne sono. null con un server che non lo riporta.
 */
export function fmtCpuSlots(slots: { total: number; used: number; waiting: number } | null | undefined): string | null {
  if (!slots || !(slots.total > 0)) return null;
  const used = T.ofComputeSlotsInUse(Math.min(slots.used, slots.total), slots.total);
  if (!(slots.waiting > 0)) return used;
  return T.waiting(used, slots.waiting, slots.waiting === 1 ? T.process : T.processes);
}

/** Nota della posizione in coda per un riepilogo di job: solo per i job ancora in coda. */
export function queueLabel(job: { status: string; queue_position?: number | null } | null | undefined): string | null {
  return job?.status === "queued" ? fmtQueuePosition(job.queue_position) : null;
}

export function relTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return T.justNow;
  if (diff < 3600) return T.minAgo(Math.floor(diff / 60));
  if (diff < 86400) return T.hAgo(Math.floor(diff / 3600));
  return fmtDate(iso);
}

export function gradeTone(grade?: string | null): "ok" | "info" | "warn" | "err" | "muted" {
  switch (grade) {
    case "A":
      return "ok";
    case "B":
      return "info";
    case "C":
      return "warn";
    case "D":
      return "err";
    default:
      return "muted";
  }
}

/** Scarica un testo come file (FASTA, log, PIR). */
export function downloadText(filename: string, text: string, type = "text/plain") {
  saveFile(new Blob([text], { type }), filename);
}

export function wrapSequence(seq: string, width = 60): string {
  const out: string[] = [];
  for (let i = 0; i < seq.length; i += width) out.push(seq.slice(i, i + width));
  return out.join("\n");
}
