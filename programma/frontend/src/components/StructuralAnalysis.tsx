// Analisi strutturale (F7): scheda "Interazioni" della pagina Qualità e vista di un job `analysis` (/quality?ajob=).
// Tabelle filtrabili di legami idrogeno, ponti salini, disolfuri e interazioni aromatiche (con il dettaglio geometrico
// dell'interazione scelta), interfacce fra catene, conservazione da un allineamento multiplo; il 3D si colora per
// interfaccia o conservazione (API di colorazione di Viewer3D) e un clic su un'interazione evidenzia i due residui.
// La logica sta in lib/interactions.ts, grafici e dettagli in lib/toolsView.ts.
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api/client";
import type { AnalysisResult, InterfacePair, JobSummary, StructureSource } from "../api/types";
import { encodeSource } from "../lib/compare";
import { useProject, useToast } from "../lib/context";
import { fmtNum, relTime } from "../lib/format";
import { useAsync, useJob } from "../lib/hooks";
import {
  analysisColoring, analysisColorOptions, chainFilterOptions, conservationStripRows, endLabel, fastaFromParsed, filterRows, followedAnalysis, highlightFor,
  initialPanelState, INTERACTION_LABEL, interactionCounts, interactionRows, INTERFACE_SCALE, interfaceHighlight, msaRequest, PLAUSIBILITY_TONE,
  residueFilterText, type AnalysisColorBy, type AnalysisPanelMemory, type InteractionKind, type InteractionRow, type MsaMode,
} from "../lib/interactions";
import { resiNumber, type ResidueRef } from "../lib/residueColoring";
import { conservationData, conservationSeries, interactionDetail, interfaceData, interfaceSeries } from "../lib/toolsView";
import { TABLE_ROW_HEIGHT, useVirtualRows } from "../lib/virtual";
import { ResidueStrip } from "./charts";
import { SequenceFileButton } from "./FileLoad";
import { Icon } from "./Icon";
import { JobPanel } from "./JobPanel";
import { DetailPanel } from "./ToolParts";
import { ValueBars } from "./ValueBars";
import { Viewer3D } from "./Viewer3D";
import { Alert, Badge, Card, DetailGrid, Disclosure, Empty, rowActivate, Segmented, Stat } from "./ui";
import { STRUCTURAL_ANALYSIS as T } from "../text/components/structuralAnalysis";

type Focus = { chain: string; resi: number }[];

/** File della struttura per il viewer (come nella pagina Qualità). */
export function sourceFileUrl(source: StructureSource | null | undefined): string | null {
  if (!source) return null;
  if (source.type === "template" && source.id) return api.templateFileUrl(source.id);
  if (source.type === "job" && source.job_id && source.file) return api.jobFileUrl(source.job_id, source.file);
  if (source.type === "upload" && source.file) return api.uploadFileUrl(source.file);
  return null;
}

const KINDS: InteractionKind[] = ["hbonds", "salt_bridges", "disulfides", "aromatic"];
const residueId = (r: { chain: string; resnum: string }) => `${r.chain}:${r.resnum}`;

/** Tabella delle interazioni, a finestra oltre 200 righe (altezza fissa): il dettaglio va nel pannello sotto. */
function InteractionTable({ rows, selected, onPick, kind }: { rows: InteractionRow[]; selected: string | null; onPick: (r: InteractionRow) => void; kind: InteractionKind }) {
  const virtual = useVirtualRows<HTMLDivElement>({ count: rows.length, rowHeight: TABLE_ROW_HEIGHT, measure: true });
  if (!rows.length) return <p className="small text-2">{T.noInteractionsWithTheseFilters}</p>;
  const rowStyle = virtual.active ? { height: TABLE_ROW_HEIGHT } : undefined;
  const [first, second] = kind === "hbonds" ? [T.donor, T.acceptor] : kind === "salt_bridges" ? [T.cation, T.anion] : kind === "aromatic" ? [T.residue1CationOrRing, T.ring] : [T.cysteine, T.cysteine];
  return (
    <div ref={virtual.ref} onScroll={virtual.onScroll} className="table-wrap" style={{ maxHeight: 380, overflowY: "auto" }}>
      <table className="table">
        <thead><tr><th>{first}</th><th>{second}</th><th className="num">{T.distance}</th><th>{T.type}</th><th>{T.geometry}</th></tr></thead>
        <tbody>
          {virtual.range.padTop > 0 && <tr className="virtual-spacer" aria-hidden="true" style={{ height: virtual.range.padTop }}><td colSpan={5} /></tr>}
          {rows.slice(virtual.range.start, virtual.range.end).map((r, n) => (
            <tr key={r.key} data-vrow={virtual.range.start + n} style={rowStyle} aria-selected={r.key === selected}
              className={`clickable${r.key === selected ? " selected" : ""}${virtual.active ? " virtual-row" : ""}`} {...rowActivate(() => onPick(r))}
              title={T.highlightTheTwoResiduesIn}>
              <td className="nowrap mono">{endLabel(r.a)}</td>
              <td className="nowrap mono">{endLabel(r.b)}</td>
              <td className="num">{fmtNum(r.distance, 2)}</td>
              <td className="nowrap">{r.type}{r.interChain && <> <Badge tone="info">{T.betweenChains}</Badge></>}</td>
              <td className="small">{r.detail}</td>
            </tr>
          ))}
          {virtual.range.padBottom > 0 && <tr className="virtual-spacer" aria-hidden="true" style={{ height: virtual.range.padBottom }}><td colSpan={5} /></tr>}
        </tbody>
      </table>
    </div>
  );
}

/** Una coppia di catene in contatto. Memo con callback stabili e `picked` solo se il residuo è della coppia: scrivere
 *  nel filtro o scegliere un residuo altrove non ridisegna le altre coppie (con complessi grandi sono decine). */
const InterfaceCard = memo(function InterfaceCard({ pair, picked, onHighlight, onResidue }: {
  pair: InterfacePair;
  picked: string | null;
  onHighlight: (pair: InterfacePair) => void;
  onResidue: (ref: ResidueRef, center: boolean) => void;
}) {
  const p = pair.plausibility;
  const i = pair.interactions;
  const series = useMemo(() => interfaceSeries(pair), [pair]);
  const name = pair.chains.join("–");
  return (
    <div className="stack-sm" style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
      <div className="row" style={{ gap: 14, alignItems: "center" }}>
        <b>{T.chains(pair.chains[0], pair.chains[1])}</b>
        <Badge tone={PLAUSIBILITY_TONE[p.level]} title={p.limits}>{T.plausibility(p.level)}</Badge>
        <button type="button" className="btn btn-sm" onClick={() => onHighlight(pair)}><Icon name="cube" size={13} /> {T.highlightTheInterface}</button>
      </div>
      <div className="grid grid-4">
        <Stat label={T.interfaceArea} value={<>{fmtNum(pair.area, 0)}<small> Å²</small></>} note={T.totalBuriedArea2(fmtNum(pair.buried, 0))} tone={PLAUSIBILITY_TONE[p.level]}
          detail={<span>{T.belowLowPlausibilityUpTo(fmtNum(p.thresholds.low, 0), fmtNum(p.thresholds.high, 0))}</span>} />
        <Stat label={T.residues} value={pair.chains.map((c) => pair.counts[c] ?? 0).join(" + ")} note={`ΔSASA > 1 Å² · ${pair.chains.join(" / ")}`} />
        <Stat label={T.interactionsBetweenTheChains} value={i.hbonds + i.salt_bridges + i.disulfides + i.pi_stacking + i.cation_pi}
          note={T.hBondsSaltBridgesDisulfides(i.hbonds, i.salt_bridges, i.disulfides, i.pi_stacking + i.cation_pi)} />
        <Stat label={T.apolarArea} value={pair.apolar_fraction != null ? <>{fmtNum(pair.apolar_fraction * 100, 0)}<small>%</small></> : "—"} note={T.residuesApolarPolarCharged(pair.composition.counts.apolar, pair.composition.counts.polar, pair.composition.counts.charged)}
          detail={<span>{T.compositionOfTheInterfaceResidues(Object.entries(pair.composition.percent).map(([k, v]) => `${k} ${fmtNum(v, 0)}%`).join(", "))}</span>} />
      </div>
      <p className="small text-2">{p.text}. {p.limits}</p>
      {pair.chains.map((c) => (
        <div key={c} className="row small" style={{ gap: 4 }}>
          <span className="text-2" style={{ minWidth: 70 }}>{T.chain(c)}</span>
          {(pair.residues[c] ?? []).map((r) => (
            <button key={r.resnum} type="button" className="chip" title={T.sasaApolar(fmtNum(r.delta, 1), fmtNum(r.apolar_delta, 1))} onClick={() => onResidue({ chain: c, resnum: r.resnum }, true)}>
              {r.resname} {r.resnum}
            </button>
          ))}
        </div>
      ))}
      {series.items.length > 0 && (
        // il grafico si monta alla prima apertura; il titolo resta per il PNG e la vista espansa (qui lo dice la sezione)
        <Disclosure lazy title={T.buriedSurfacePerResidueSasa} extra={T.residues2(series.items.length)}>
          <ValueBars
            titleHidden
            className="flat"
            title={T.sasaOfTheInterfaceResidues(name)}
            subtitle={T.accessibleSurfaceLostInThe}
            filename={`interface_${name}`}
            series={series}
            data={() => interfaceData(pair)}
            noun={T.residues3}
            selected={picked}
            onSelect={(k) => {
              const [chain, resnum] = series.items[k].key.split(":");
              onResidue({ chain, resnum }, true);
            }}
            legend={
              <div className="legend">
                {INTERFACE_SCALE.bins.filter((b) => b.gt !== undefined).map((b) => <span key={b.label}><i style={{ background: b.color }} />{b.label}</span>)}
              </div>
            }
          />
        </Disclosure>
      )}
    </div>
  );
});

/** Risultato dell'analisi: 3D colorato, tabelle con il dettaglio dell'interazione scelta, interfacce, conservazione e
 *  criteri. */
export function AnalysisView({ result, url }: { result: AnalysisResult; url: string | null }) {
  const [kind, setKind] = useState<InteractionKind>("hbonds");
  const [chain, setChain] = useState("all");
  const [residue, setResidue] = useState("");
  const [colorBy, setColorBy] = useState<AnalysisColorBy>("none");
  const [focus, setFocus] = useState<Focus>([]);
  const [centerKey, setCenterKey] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [picked, setPicked] = useState<ResidueRef | null>(null);
  const counts = interactionCounts(result);
  const all = useMemo(() => interactionRows(result, kind), [result, kind]);
  const rows = useMemo(() => filterRows(all, chain, residue), [all, chain, residue]);
  const options = analysisColorOptions(result);
  const shownBy = options.find((o) => o.value === colorBy)?.available ? colorBy : "none";
  const coloring = useMemo(() => analysisColoring(result, shownBy), [result, shownBy]);
  const chains = result.structure.chains_detail.map((c) => c.chain);
  const s = result.interactions.summary;
  const iface = result.interfaces;
  const cons = result.conservation;
  const consSeries = useMemo(() => (cons ? conservationSeries(cons) : null), [cons]);
  const current = selected ? all.find((r) => r.key === selected) ?? null : null;
  const detail = useMemo(() => (selected ? interactionDetail(result, kind, selected) : null), [result, kind, selected]);

  // solo setter: callback stabili per le coppie d'interfaccia (memo)
  const show = useCallback((target: Focus) => {
    setFocus(target);
    setCenterKey((k) => k + 1);
  }, []);
  const pickRow = (r: InteractionRow) => {
    setSelected(r.key);
    show(highlightFor(r));
  };
  /** Un residuo (dal 3D, da un grafico, da un'interfaccia) diventa il filtro delle tabelle. */
  const pickResidue = useCallback((ref: ResidueRef, center: boolean) => {
    setResidue(residueFilterText(ref));
    setPicked({ chain: ref.chain, resnum: ref.resnum });
    const target = [{ chain: ref.chain, resi: resiNumber(ref.resnum) }];
    if (center) show(target);
    else setFocus(target);
  }, [show]);
  const highlightPair = useCallback((p: InterfacePair) => {
    setColorBy("interface");
    show(interfaceHighlight(p));
  }, [show]);

  return (
    <div className="stack">
      {result.warnings.map((w, k) => <Alert key={k} tone="warn">{w}</Alert>)}
      <div className="grid grid-4">
        <Stat label={T.hydrogenBonds} value={s.hbonds}
          note={T.backboneMixedSideChainsHydrogens(s.hbonds_backbone, s.hbonds_mixed, s.hbonds_sidechain, result.interactions.hydrogens === "explicit" ? T.fromTheFile : T.placed)}
          detail={s.chains > 1 ? <span>{T.betweenDifferentChains(s.inter_chain.hbonds)}</span> : undefined} />
        <Stat label={T.saltBridges} value={s.salt_bridges} note={T.nO40Barlow}
          detail={s.chains > 1 ? <span>{T.betweenDifferentChains2(s.inter_chain.salt_bridges)}</span> : undefined} />
        <Stat label={T.disulfideBridges} value={s.disulfides} note={T.sgSg200}
          detail={s.chains > 1 ? <span>{T.betweenDifferentChains3(s.inter_chain.disulfides)}</span> : undefined} />
        <Stat label={T.aromatic} value={s.pi_stacking + s.cation_pi} note={T.stackingCation(s.pi_stacking, s.cation_pi)}
          detail={s.chains > 1 ? <span>{T.betweenDifferentChains4(s.inter_chain.aromatic)}</span> : undefined} />
      </div>
      {url ? (
        <div className="stack-sm">
          <div className="tools-bar small">
            <label className="check">
              {T.colorBy}
              <select className="input input-sm" style={{ width: 240 }} value={shownBy} onChange={(e) => setColorBy(e.target.value as AnalysisColorBy)}>
                {options.map((o) => <option key={o.value} value={o.value} disabled={!o.available}>{o.label}{!o.available && o.note ? ` (${o.note})` : ""}</option>)}
              </select>
            </label>
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setFocus([]); setSelected(null); setPicked(null); }}>{T.noHighlight}</button>
            <span className="text-2">{T.clickAnInteractionTheTwo}</span>
          </div>
          <Viewer3D url={url} format={url.endsWith(".cif") ? "cif" : "pdb"} highlight={focus} centerKey={centerKey} coloring={coloring} onPickResidue={(r) => pickResidue(r, false)} height={380} />
          {coloring?.key === "conservation" && (
            <ResidueStrip residues={conservationStripRows(cons)} coloring={coloring} selected={picked} onSelect={(r) => pickResidue(r, true)} />
          )}
        </div>
      ) : <p className="small text-2">{T.structureNotAvailableForThe}</p>}

      <div className="stack-sm">
        <div className="tools-bar small">
          <Segmented label={T.typeOfInteraction} value={kind} onChange={(k) => { setKind(k); setSelected(null); }} options={KINDS.map((k) => ({ value: k, label: `${INTERACTION_LABEL[k]} (${counts[k]})` }))} />
          <select className="input input-sm" style={{ width: 200 }} value={chain} onChange={(e) => setChain(e.target.value)} aria-label={T.filterByChain}>
            {chainFilterOptions(chains).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
          <input className="input input-sm" style={{ width: 200 }} value={residue} onChange={(e) => setResidue(e.target.value)} placeholder={T.residue27K27Lys27A} aria-label={T.filterByResidue} />
          {residue && <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setResidue(""); setPicked(null); }}>{T.allResidues}</button>}
          <span className="text-2">{T.of(rows.length, all.length)}</span>
        </div>
        <InteractionTable key={kind} rows={rows} selected={selected} onPick={pickRow} kind={kind} />
        {current && detail && (
          <DetailPanel title={`${endLabel(current.a, false)} – ${endLabel(current.b, false)}`} label={T.detailsOfTheInteraction}
            badges={<><Badge tone="accent">{current.type}</Badge>{current.interChain && <Badge tone="info">{T.betweenChains}</Badge>}</>}
            actions={
              <button type="button" className="btn btn-sm" onClick={() => show(highlightFor(current))} title={T.highlightAndCenterTheTwo}>
                <Icon name="cube" size={13} /> {T.showIn3d}
              </button>
            }
            onClose={() => setSelected(null)}>
            <DetailGrid items={detail} />
          </DetailPanel>
        )}
      </div>

      {iface.chains.length > 1 && (
        <Card icon="layers" title={T.interfacesBetweenChains} sub={T.residuesWithSasa(iface.method, fmtNum(iface.min_delta, 0))}>
          {iface.pairs.length ? (
            <div className="stack">
              {iface.pairs.map((p) => (
                <InterfaceCard key={p.chains.join("-")} pair={p} picked={picked && p.chains.includes(picked.chain) ? residueId(picked) : null}
                  onHighlight={highlightPair} onResidue={pickResidue} />
              ))}
            </div>
          ) : <p className="small text-2">{T.noPairOfChainsIs}</p>}
          {iface.note && <p className="small text-2" style={{ marginTop: 8 }}>{iface.note}</p>}
        </Card>
      )}

      {cons && consSeries && (
        <Card icon="activity" title={T.conservation} sub={cons.method}>
          <div className="stack">
            <div className="stack-sm small">
              <div>{T.sequencesColumns(cons.sequences, cons.columns, cons.source)}</div>
              {cons.chains.map((c) => (
                <div key={c.chain}>{T.chain2} <b>{c.chain}</b>{T.row} <span className="mono">{c.row}</span> {T.identityPercentCoveragePercentOf(fmtNum(c.identity, 1), fmtNum(c.coverage, 1), c.scored, c.residues, fmtNum(c.mean, 2))}</div>
              ))}
              {cons.unmatched.map((u) => (
                <div key={u.chain} className="text-2">{T.chain2} <b>{u.chain}</b> {T.withoutConservationTheMostSimilar(u.best_row, fmtNum(u.identity, 1), fmtNum(u.coverage, 1))}</div>
              ))}
            </div>
            {cons.warnings.map((w, k) => <Alert key={k} tone="warn">{w}</Alert>)}
            <ValueBars
              title={T.conservationPerResidue}
              subtitle={T.score011Conserved}
              filename={`conservation_${result.label}`}
              series={consSeries}
              data={() => conservationData(cons)}
              noun={T.residues3}
              selected={picked ? residueId(picked) : null}
              onSelect={(k) => pickResidue(cons.residues[k], true)}
              describe={(k) => {
                const r = cons.residues[k];
                return (
                  <div className="text-2">
                    {r.column == null ? T.notAlignedToTheRow : T.column(r.column, r.row_aa && r.row_aa !== r.aa ? T.inTheRow(r.row_aa) : "")}
                    {r.gap_fraction != null && ` · gap ${fmtNum(r.gap_fraction * 100, 0)}%`}
                  </div>
                );
              }}
              legend={
                <div className="legend">
                  <span><i style={{ background: "var(--accent)" }} />{T.conservationScore}</span>
                  <span><i style={{ background: "var(--coil)", height: 3, verticalAlign: 3 }} />{T.noScoreGapOrNot}</span>
                </div>
              }
            />
            <p className="small text-2">{T.score011Normalized(Math.round(cons.gap_cutoff * 100))}</p>
          </div>
        </Card>
      )}

      <Disclosure title={T.criteriaAndSources}>
        <ul className="tools-list">
          <li><b>{T.hydrogenBonds}</b>{T.dA35And}</li>
          <li><b>{T.saltBridges}</b>{T.aChargedOOfAsp}</li>
          <li><b>{T.aromatic}</b>{T.stackingWithCentroids55}</li>
          <li><b>{T.disulfideBridges}</b>{T.sgSg2002}</li>
          <li><b>{T.interfaces}</b>{T.sasa1BetweenTheIsolated}</li>
          <li>{T.onlyAminoAcidsAreConsidered}</li>
        </ul>
      </Disclosure>
    </div>
  );
}

/** Scheda "Interazioni" per una struttura: mostra l'analisi più recente (o quella indicata) e la rilancia.
 *  `memory`/`onMemory`: stato conservato dalla pagina (job seguito e scelte dell'allineamento), perché il pannello si
 *  smonta cambiando scheda; un'analisi in coda o in corso si riprende anche da `/api/analysis/latest`. */
export function StructuralAnalysisPanel({ source, url, initialJob, memory, onMemory }: {
  source: StructureSource;
  url: string | null;
  initialJob?: string | null;
  memory?: AnalysisPanelMemory | null;
  onMemory?: (memory: AnalysisPanelMemory) => void;
}) {
  const { projectId } = useProject();
  const toast = useToast();
  const sourceKey = encodeSource(source) ?? "";
  const restored = useRef(initialPanelState(sourceKey, memory, initialJob));
  const [jobId, setJobId] = useState<string | null>(restored.current.jobId);
  const [msaMode, setMsaMode] = useState<MsaMode>(restored.current.msaMode);
  const [msaJob, setMsaJob] = useState(restored.current.msaJob);
  const [msaText, setMsaText] = useState(restored.current.msaText);
  const [row, setRow] = useState(restored.current.row);
  const { data: alignJobs } = useAsync<JobSummary[]>(() => api.jobs({ project_id: projectId ?? undefined, kind: "align", status: "completed", limit: 30 }), [projectId]);
  const { job, summary, cancel } = useJob<AnalysisResult>(jobId);
  useEffect(() => {
    onMemory?.({ sourceKey, jobId, msaMode, msaJob, msaText, row });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- si avvisa solo il cambio; onMemory può cambiare a ogni disegno del genitore
  }, [sourceKey, jobId, msaMode, msaJob, msaText, row]);

  useEffect(() => {
    if (initialJob) return;
    let stop = false;
    // la stessa struttura di prima (ritorno alla scheda): il job seguito; un'altra: la sua analisi, non quella della
    // precedente
    const kept = restored.current.sourceKey === sourceKey ? restored.current.jobId : null;
    restored.current = { ...restored.current, sourceKey: "" };
    setJobId(kept);
    api.latestAnalysis(source)
      .then((r) => { if (!stop) setJobId((cur) => followedAnalysis(cur, r)); })
      .catch(() => undefined);
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sourceKey riassume source: il job seguito si sceglie solo cambiando struttura
  }, [sourceKey, initialJob]);

  const result = job?.status === "completed" ? job.result : null;
  const running = !!summary && ["queued", "running", "cancelling"].includes(summary.status);
  const req = msaRequest(msaMode, msaJob, msaText, row);
  const run = () =>
    api.analysis({ project_id: projectId ?? undefined, source, msa: req.msa ?? undefined })
      .then((j) => setJobId(j.id))
      .catch(toast.error);

  return (
    <div className="stack">
      <div className="stack-sm">
        <div className="tools-bar small">
          <span className="text-2" style={{ fontWeight: 600 }}>{T.conservation}</span>
          <Segmented label={T.conservationFrom} value={msaMode} onChange={setMsaMode} options={[
            { value: "none", label: T.none },
            { value: "job", label: T.fromAnAlignmentOfThe },
            { value: "text", label: T.fromSequencesOrAFile },
          ]} />
        </div>
        {msaMode === "job" && (
          alignJobs?.length ? (
            <select className="input" style={{ maxWidth: "100%" }} value={msaJob} onChange={(e) => setMsaJob(e.target.value)} aria-label={T.alignmentOfTheProject}>
              <option value="">{T.chooseAnAlignment}</option>
              {alignJobs.map((j) => <option key={j.id} value={j.id}>{j.title} · {relTime(j.finished_at)}</option>)}
            </select>
          ) : <p className="small text-2">{T.noCompletedAlignmentInThe}</p>
        )}
        {msaMode === "text" && (
          <div className="stack-sm">
            <textarea className="input mono" rows={6} value={msaText} onChange={(e) => setMsaText(e.target.value)} aria-label={T.multipleAlignment}
              placeholder={T.n1ubqMqifvktltgHomologMqifvktltgFasta} />
            <div className="row"><SequenceFileButton onLoaded={(p) => setMsaText(fastaFromParsed(p))}>{T.loadAnAlignmentFromA}</SequenceFileButton></div>
          </div>
        )}
        {msaMode !== "none" && (
          <input className="input" style={{ maxWidth: "100%" }} value={row} onChange={(e) => setRow(e.target.value)} aria-label={T.rowOfTheStructureSequence}
            placeholder={T.rowOfTheStructureSequenceOptional} />
        )}
        <div className="tools-bar small">
          <button type="button" className="btn btn-primary btn-sm" disabled={running || !!req.error} onClick={run}>
            <Icon name="play" size={13} /> {result ? T.recomputeTheAnalysis : T.analyzeInteractions}
          </button>
          {req.error && <span className="text-2">{req.error}</span>}
          {result && job && <span className="text-2">{T.analysisComputed(relTime(job.finished_at), result.conservation ? T.withConservation : "")}</span>}
        </div>
      </div>
      {jobId && !result && <JobPanel summary={summary} onCancel={cancel} compact />}
      {result ? <AnalysisView result={result} url={url} /> : !jobId && (
        <Empty icon="layers" title={T.structuralAnalysisNotComputedYet}>
          {T.hydrogenBondsSaltBridgesDisulfide}
        </Empty>
      )}
    </div>
  );
}

/** Vista di un job `analysis` dal suo link (/quality?ajob=<id>), senza un'analisi di qualità. */
export function AnalysisJobCard({ jobId }: { jobId: string }) {
  // solo i parametri (la struttura): stato e risultato li segue il pannello
  const { data: job, error } = useAsync(() => api.job<AnalysisResult>(jobId), [jobId]);
  const source = job?.kind === "analysis" ? ((job.params?.source ?? null) as StructureSource | null) : null;
  return (
    <Card icon="layers" title={T.structuralAnalysis(job ? ` · ${job.title.replace(/^(Structural analysis|Analisi strutturale) · /, "")}` : "")}>
      {error ? <Alert tone="err">{T.analysisNotFound(error.message)}</Alert>
        : source ? <StructuralAnalysisPanel source={source} url={sourceFileUrl(source)} initialJob={jobId} />
          : job ? <Alert tone="warn">{T.jobIsNotAStructural(jobId)}</Alert> : null}
    </Card>
  );
}
