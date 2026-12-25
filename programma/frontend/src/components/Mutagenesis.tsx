// Mutagenesi in silico e scansione di alanina (F9.2): scheda "Mutagenesi" della pagina Qualità, finestra di avvio dalla
// tabella dei modelli (Modellazione) e risultati dei job `mutate` e `alascan` (Modellazione, /modeling?job=).
// Mutazioni scritte nella notazione A:K48R oppure scelte fra le varianti di UniProt mappate sulla struttura; controlli
// preventivi con PreflightPanel e LaunchButton come le altre pagine. La logica è in lib/mutations.ts (grafico e dettagli
// in lib/toolsView.ts), il protocollo e le soglie nel backend (domain/mutations.py).
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api } from "../api/client";
import type {
  AlaScanResult, AlaScanRow, JobSummary, LatestToolJob, MutateResult, MutationClass, MutationHistoryItem, MutationSignal, MutationSite, PocketsResult,
  ScanMode, StructureSource, SystemInfo, VariantMapping,
} from "../api/types";
import { encodeSource } from "../lib/compare";
import { useProject, useToast } from "../lib/context";
import { fmtNum, plural, relTime } from "../lib/format";
import { useAsync, useJob } from "../lib/hooks";
import { followedAnalysis } from "../lib/interactions";
import {
  addNotation, CATEGORY_LABEL, CATEGORY_TONE, CLASS_COLOR, CLASS_LABEL, CLASS_TONE, dopeText, energyText, historyOption, LEVEL_LABEL, LEVEL_TONE, MAX_SCAN,
  MAX_SCAN_ENERGY, modelQualityLink, mutateRequest, mutationCompareLinks, mutationPreflight, parseMutations, pocketsView, scanColoring, scanRequest,
  scanRowOf, scanRows, siteSummary, sitesFocus, variantRows, variantText, type VariantFilter,
} from "../lib/mutations";
import { fmtDelta, fmtRefineValue, verdictTone } from "../lib/refine";
import { resiNumber, type ResidueRef } from "../lib/residueColoring";
import { missingTools, rememberedJob, type ToolJobMemory } from "../lib/toolJobs";
import {
  dopeDetail, energyDetail, interactionLine, interactionText, scanData, scanMetrics, scanSeries, siteDetail, type ScanMetric, type ScanOrder,
} from "../lib/toolsView";
import { Icon } from "./Icon";
import { JobPanel } from "./JobPanel";
import { LaunchButton, PreflightPanel, usePreflight } from "./Preflight";
import { ReportButton } from "./ReportButton";
import { sourceFileUrl } from "./StructuralAnalysis";
import { ExpandAll, useRevealRow } from "./ToolParts";
import { ValueBars } from "./ValueBars";
import { Viewer3D } from "./Viewer3D";
import { Alert, Badge, Card, DetailGrid, Disclosure, Empty, ExpandButton, Field, Modal, rowActivate, Segmented, Spinner, Stat, useExpanded } from "./ui";
import { MUTAGENESIS as T } from "../text/components/mutagenesis";

type Mode = "mutate" | "alascan";

const PROTOCOL_TEXT = T.modellerReplacesTheResidueAnd;
const CLASSES: MutationClass[] = ["destabilizing", "uncertain", "neutral"];

function ClassBadge({ code, label }: { code: MutationClass; label?: string }) {
  return <Badge tone={CLASS_TONE[code]}>{label ?? CLASS_LABEL[code]}</Badge>;
}

/** Segnali pesati della stima: livello (forte, moderato, …) e testo, con il sito se le mutazioni sono più d'una. */
function SignalList({ signals }: { signals: MutationSignal[] }) {
  if (!signals.length) return <p className="small text-2">{T.noSignals}</p>;
  return (
    <ul className="tools-signals">
      {signals.map((s, i) => (
        <li key={`${s.code}${i}`}>
          <Badge tone={LEVEL_TONE[s.level]}>{LEVEL_LABEL[s.level]}</Badge>
          <span>{s.site && <b>{s.site} </b>}{s.text}</span>
        </li>
      ))}
    </ul>
  );
}

/** Interazioni del selvatico perse con la mutazione, o nuove nel mutante, con atomo e distanza. */
function InteractionList({ title, items }: { title: string; items: MutationSite["interactions"]["lost"] }) {
  return (
    <div className="stack-sm">
      <h4>{title} ({items.length})</h4>
      {items.length ? <ul className="tools-list">{items.map((x, i) => <li key={i}>{interactionLine(x)}</li>)}</ul> : <span className="small text-2">{T.none}</span>}
    </div>
  );
}

/** Dettaglio di un sito mutato: tutti gli indicatori del selvatico e del mutante, interazioni perse e guadagnate. */
function SiteDetail({ site }: { site: MutationSite }) {
  return (
    <div className="stack-sm">
      <DetailGrid items={siteDetail(site)} />
      <div className="grid grid-2">
        <InteractionList title={T.lostInteractions} items={site.interactions.lost} />
        <InteractionList title={T.newInteractions} items={site.interactions.gained} />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------- varianti di UniProt
/** Varianti naturali e di mutagenesi di UniProt mappate sulla struttura: «Aggiungi» porta la notazione nel campo. */
function VariantPicker({ source, onAdd }: { source: StructureSource; onAdd: (notation: string) => void }) {
  const toast = useToast();
  const [accession, setAccession] = useState("");
  const [mapping, setMapping] = useState<VariantMapping | null>(null);
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<VariantFilter>("applicable");
  const [query, setQuery] = useState("");
  const load = async () => {
    setBusy(true);
    try {
      setMapping(await api.uniprotVariants(accession.trim(), source));
    } catch (e) {
      setMapping(null);
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  const rows = variantRows(mapping, filter, query);
  return (
    <div className="stack-sm">
      <div className="row small" style={{ gap: 8, alignItems: "end" }}>
        <Field label={T.uniProtVariants} hint={T.accessionOfTheProteinE}>
          <input className="input" style={{ width: 150 }} placeholder={T.accession} value={accession} onChange={(e) => setAccession(e.target.value.toUpperCase())} />
        </Field>
        <button type="button" className="btn btn-sm" disabled={!accession.trim() || busy} onClick={load}>
          {busy ? <Spinner /> : <Icon name="download" size={13} />} {T.loadTheVariants}
        </button>
      </div>
      {mapping && (
        <div className="stack-sm">
          <div className="small text-2">
            {T.pointVariantsApplicableToChain(mapping.entry_name || mapping.accession, mapping.variants.length, mapping.applicable, mapping.chain.trim() || "_", fmtNum(mapping.identity, 1), fmtNum(mapping.coverage, 1))}
            {mapping.notes.map((n, i) => <div key={i} className="tiny text-2">{n}</div>)}
          </div>
          <div className="row small" style={{ gap: 8 }}>
            <Segmented label={T.variantsToShow} value={filter} onChange={setFilter} options={[
              { value: "applicable", label: T.applicable }, { value: "disease", label: T.disease }, { value: "mutagenesis", label: T.mutagenesis }, { value: "all", label: T.all },
            ]} />
            <input className="input input-sm" style={{ width: 180 }} placeholder={T.searchK48Disease} aria-label={T.searchTheVariants} value={query} onChange={(e) => setQuery(e.target.value)} />
            <span className="text-2">{plural(rows.length, T.variant, T.variants)}</span>
          </div>
          {!rows.length ? <p className="small text-2">{T.noVariantsWithTheseFilters}</p> : (
            <div className="table-wrap" style={{ maxHeight: 280, overflowY: "auto" }}>
              <table className="table">
                <thead><tr><th>UniProt</th><th>{T.structure}</th><th>{T.type}</th><th>{T.description}</th><th aria-label={T.actions} /></tr></thead>
                <tbody>
                  {rows.map((v) => (
                    <tr key={`${v.position}${v.variation}${v.feature_id}`}>
                      <td className="nowrap mono">{v.original}{v.position}{v.variation}{v.segment ? <span className="tiny text-2"> {T.stretch(v.segment)}</span> : null}</td>
                      <td className="nowrap">{v.applicable ? <b className="mono">{v.notation}</b> : <span className="tiny text-2">{v.reason}</span>}</td>
                      <td><Badge tone={CATEGORY_TONE[v.category]}>{CATEGORY_LABEL[v.category]}</Badge></td>
                      <td className="small" style={{ minWidth: 200 }}>{v.description || "—"}{v.ids.length ? <span className="tiny text-2"> · {v.ids.join(", ")}</span> : null}</td>
                      <td>
                        {v.applicable && v.notation && (
                          <button type="button" className="btn btn-sm" title={variantText(v)} onClick={() => onAdd(v.notation!)}><Icon name="plus" size={13} /> {T.add}</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------- avvio
/** Scelta delle tasche per la scansione: il calcolo di fpocket in corso sulla struttura (seguito fino alla fine, poi la
 *  tendina compare da sola), altrimenti il più recente completato (scheda Tasche). */
function usePockets(source: StructureSource, enabled: boolean) {
  const sourceKey = encodeSource(source) ?? "";
  const latest = useAsync<LatestToolJob | null>(async () => (enabled ? api.latestToolJob("pockets", source) : null), [sourceKey, enabled]);
  const jobId = enabled && latest.data ? followedAnalysis(null, latest.data) : null;
  const { job, summary, error: jobError } = useJob<PocketsResult>(jobId);
  const result = job?.status === "completed" && job.kind === "pockets" && job.id === jobId ? job.result ?? null : null;
  const error = latest.error?.message ?? jobError;
  const view = pocketsView({ loading: latest.loading, error, jobId, status: summary?.status, ready: !!result });
  return { view, error, jobId, result, reload: latest.reload };
}

/** Modulo di avvio: mutazioni (con le varianti di UniProt) o scansione di alanina, controlli preventivi, energia. */
export function MutationForm({ source, onLaunched, initialMode = "mutate" }: { source: StructureSource; onLaunched: (job: JobSummary) => void; initialMode?: Mode }) {
  const { projectId } = useProject();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [text, setText] = useState("");
  const [energy, setEnergy] = useState(false);
  const [scanMode, setScanMode] = useState<ScanMode>("residues");
  const [residues, setResidues] = useState("");
  const [chain, setChain] = useState("");
  const [pocket, setPocket] = useState<number | null>(null);
  const { data: info } = useAsync<SystemInfo>(() => api.systemInfo(), []);
  const openmmMissing = missingTools(info, ["openmm", "pdbfixer"]).length > 0;
  const pockets = usePockets(source, mode === "alascan" && scanMode === "pocket");
  const mutate = useMemo(() => mutateRequest({ source, text, energy, projectId }), [source, text, energy, projectId]);
  const pocketJob = pockets.result ? pockets.jobId : null;
  const scan = useMemo(() => scanRequest({ source, mode: scanMode, residues, chain, pocketJob, pocket, energy, projectId }),
    [source, scanMode, residues, chain, pocketJob, pocket, energy, projectId]);
  const request = useMemo(() => (mode === "mutate" ? mutationPreflight("mutate", mutate.body) : mutationPreflight("alascan", scan.body)), [mode, mutate.body, scan.body]);
  const preflight = usePreflight(request);
  const parsed = parseMutations(text);
  const launch = async () => {
    const job = mode === "mutate" ? (mutate.body ? await api.mutate(mutate.body) : null) : (scan.body ? await api.alascan(scan.body) : null);
    if (job) onLaunched(job);
  };
  const error = mode === "mutate" ? (text.trim() ? mutate.error : null) : scan.error;
  return (
    <div className="stack">
      <Segmented label={T.typeOfComputation} value={mode} onChange={setMode} options={[{ value: "mutate", label: T.mutations }, { value: "alascan", label: T.alanineScan }]} />
      {mode === "mutate" ? (
        <div className="stack-sm">
          <Field label={T.mutations} hint={T.chainOriginalResidueNumberNew}>
            <input className="input mono" placeholder="A:K48R, A:E51Q" value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          {parsed.items.length > 0 && !parsed.error && (
            <div className="tools-chips">{parsed.items.map((p) => <span key={p.token} className="chip mono">{p.chain ? `${p.chain}:` : ""}{p.wt}{p.resnum}{p.mut}</span>)}</div>
          )}
          <VariantPicker source={source} onAdd={(n) => setText((t) => addNotation(t, n))} />
        </div>
      ) : (
        <div className="stack-sm">
          <Segmented label={T.residuesToScan} value={scanMode} onChange={setScanMode} options={[{ value: "residues", label: T.residues }, { value: "interface", label: T.interface }, { value: "pocket", label: T.pocket }]} />
          {scanMode === "residues" && (
            <Field label={T.residuesToChangeToAlanine} hint={T.eGA30A(MAX_SCAN, MAX_SCAN_ENERGY)}>
              <input className="input mono" placeholder="A:30, A:43, A:45-48" value={residues} onChange={(e) => setResidues(e.target.value)} />
            </Field>
          )}
          {scanMode === "interface" && (
            <Field label={T.chainOptional} hint={T.interfaceResiduesSasa1Between}>
              <input className="input" style={{ width: 90 }} maxLength={4} value={chain} onChange={(e) => setChain(e.target.value)} />
            </Field>
          )}
          {scanMode === "pocket" && (pockets.view === "loading" ? <p className="small text-2">{T.readingThePockets}</p>
            : pockets.view === "error" ? (
              <Alert tone="err">
                <div className="row" style={{ gap: 8 }}>
                  <span>{T.pocketsNotRead} {pockets.error}</span>
                  <button type="button" className="btn btn-sm" onClick={pockets.reload}><Icon name="refresh" size={13} /> {T.tryAgain}</button>
                </div>
              </Alert>
            ) : pockets.view === "running" ? <p className="small text-2"><Spinner /> {T.pocketComputationRunningYouCan}</p>
              : pockets.view === "failed" ? (
                <Alert tone="warn">
                  <div className="row" style={{ gap: 8 }}>
                    <span>{T.theLastPocketComputationFailed}</span>
                    <button type="button" className="btn btn-sm" onClick={pockets.reload}><Icon name="refresh" size={13} /> {T.readAgain}</button>
                  </div>
                </Alert>
              ) : pockets.view === "none" || !pockets.result ? <Alert tone="info">{T.noPocketComputationOnThis}</Alert> : (
                <Field label={T.fpocketPocket} hint={T.theResiduesLiningThePocket}>
                  <select className="input" style={{ width: 320 }} value={pocket ?? ""} onChange={(e) => setPocket(e.target.value ? Number(e.target.value) : null)}>
                    <option value="">{T.choose}</option>
                    {pockets.result.pockets.map((p) => <option key={p.id} value={p.id}>{T.pocketDruggabilityResidues(p.id, fmtNum(p.druggability ?? null, 2), p.residues.length)}</option>)}
                  </select>
                </Field>
              ))}
        </div>
      )}
      <label className="check">
        <input type="checkbox" checked={energy} disabled={openmmMissing} onChange={(e) => setEnergy(e.target.checked)} />
        {T.energyWithOpenMMMinimizationOf}
      </label>
      {openmmMissing && <span className="tiny text-2">{T.openMMOrPDBFixerAreNot}</span>}
      <p className="small text-2">{PROTOCOL_TEXT}</p>
      {error && <span className="small" style={{ color: "var(--warn)" }}>{error}</span>}
      <PreflightPanel state={preflight} />
      <LaunchButton preflight={preflight} disabled={!request} onLaunch={launch}>{mode === "mutate" ? T.startTheMutagenesis : T.startTheAlanineScan}</LaunchButton>
    </div>
  );
}

/** Finestra di avvio (tabella dei modelli e riquadro delle strutture in Modellazione): apre il job in /modeling?job=. */
export function MutateDialog({ source, label, onClose }: { source: StructureSource; label: string; onClose: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  return (
    <Modal title={T.mutagenesisOf(label)} onClose={onClose} size="wide" footer={<button type="button" className="btn" onClick={onClose}>{T.close}</button>}>
      <MutationForm source={source} onLaunched={(j) => {
        toast.push(j.kind === "alascan" ? T.alanineScanStarted : T.mutagenesisStarted);
        onClose();
        navigate(`/modeling?job=${j.id}`);
      }} />
    </Modal>
  );
}

// ---------------------------------------------------------------------------------- risultati
/** Risultato di un job `mutate`: classe con le motivazioni, DOPE ed energia, siti, confronto, 3D, link e report. */
export function MutationResults({ jobId, result }: { jobId: string; result: MutateResult }) {
  const a = result.assessment;
  const links = mutationCompareLinks(jobId, result);
  const focus = useMemo(() => sitesFocus(result.mutations), [result]);
  // una sola mutazione: il suo dettaglio è già aperto
  const open = useExpanded<string>(result.sites.length === 1 ? [result.sites[0].site] : []);
  const energy = energyDetail(result.energy);
  const allOpen = open.size === result.sites.length;
  return (
    <div className="stack">
      {result.warnings.map((w, i) => <Alert key={i} tone="warn">{w}</Alert>)}
      <Card icon="dna" title={<span className="row" style={{ gap: 8 }}>{result.notation} <ClassBadge code={a.code} label={a.label} /></span>} sub={a.summary}>
        <div className="stack">
          <div className="grid grid-4">
            <Stat label={T.estimatedEffect} tone={CLASS_TONE[a.code]} value={<ClassBadge code={a.code} label={a.label} />} note={T.qualitativeEstimateNotAG}
              detail={<span>{T.rankingScore100PerStrong(fmtNum(a.score, 1))}</span>} />
            <Stat label="ΔDOPE" value={<span style={{ fontSize: 18 }}>{dopeText(result.dope)}</span>}
              note={T.localOverResiduesWithin(result.dope.delta_local != null ? fmtNum(result.dope.delta_local, 0) : "—", result.dope.local_residues, result.dope.local_radius)}
              detail={<DetailGrid items={dopeDetail(result.dope)} />} />
            <Stat label="ΔΔE (OpenMM)" value={<span style={{ fontSize: 16 }}>{energyText(result.energy)}</span>} note={T.energyWithTheTripeptideReference}
              detail={energy.length ? <DetailGrid items={energy} /> : undefined} />
            <Stat label={T.backbone} value={<>{fmtNum(result.rmsd.all, 3)}<small> Å</small></>} note={T.wildTypeMutantRmsdOutside(fmtNum(result.rmsd.outside, 3))}
              detail={<span>{T.backboneAtomsInAllOutside(result.rmsd.atoms, result.rmsd.outside_atoms)}</span>} />
          </div>
          {a.binding && <Alert tone={a.binding.hotspot ? "warn" : "info"}>{a.binding.text}</Alert>}
          <div className="stack-sm">
            <h4>{T.reasons}</h4>
            <SignalList signals={a.signals} />
          </div>
          <Alert tone="info">{result.caveat}</Alert>
        </div>
      </Card>
      <Card icon="list" title={T.sites} sub={T.indicatorsOfTheReOptimized}
        right={result.sites.length > 1 ? <ExpandAll allOpen={allOpen} onExpand={() => open.expandAll(result.sites.map((s) => s.site))} onCollapse={open.collapseAll} /> : undefined}>
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 34 }} aria-label={T.details} />
                <th>{T.mutation}</th><th>{T.context}</th><th className="num">{T.buriedApolarSurface}</th><th>{T.lostInteractions}</th><th className="num">{T.newClashes}</th><th>{T.interface}</th>
              </tr>
            </thead>
            <tbody>
              {result.sites.map((s) => {
                const isOpen = open.has(s.site);
                return (
                  <Fragment key={s.site}>
                    <tr className={`clickable${isOpen ? " row-open" : ""}`} onClick={() => open.toggle(s.site)}>
                      <td><ExpandButton open={isOpen} onClick={() => open.toggle(s.site)} label={T.detailsOf(s.label)} /></td>
                      <td className="nowrap mono"><b>{s.label}</b></td>
                      <td className="small">{siteSummary(s)}{s.helix_propensity != null && <div className="tiny text-2">{T.helixPropensityKcalMol(s.helix_propensity > 0 ? "+" : "", fmtNum(s.helix_propensity, 2))}</div>}</td>
                      <td className="num">{fmtNum(s.buried_delta.apolar, 0)} Å²</td>
                      <td className="small">{s.interactions.lost.length ? s.interactions.lost.map(interactionText).join("; ") : T.none}</td>
                      <td className="num">{Math.max(0, s.clashes.mutant - s.clashes.wild_type)}</td>
                      <td>{s.interface ? <Badge tone="info">ΔSASA {fmtNum(s.interface.delta, 0)} Å²</Badge> : "no"}</td>
                    </tr>
                    {isOpen && (
                      <tr className="row-detail">
                        <td colSpan={7}><SiteDetail site={s} /></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>
      <Card icon="shield" title={T.reOptimizedWildTypeAnd} sub={T.sameQualityMetricsOnThe}
        right={
          <>
            <Link className="btn btn-sm" to={modelQualityLink(jobId, result.files.mutant)}><Icon name="shield" size={13} /> {T.qualityOfTheMutant}</Link>
            <Link className="btn btn-sm" to={modelQualityLink(jobId, result.files.wild_type)}><Icon name="shield" size={13} /> {T.qualityOfTheWildType}</Link>
            <Link className="btn btn-sm" to={links.wildType} title={T.deviationPerResidueWithRespect}><Icon name="compare" size={13} /> {T.compareWithTheWildType}</Link>
            <Link className="btn btn-sm" to={links.original} title={T.deviationPerResidueWithRespectTo}><Icon name="compare" size={13} /> {T.withTheOriginal}</Link>
            <a className="btn btn-sm" href={api.jobFileUrl(jobId, result.files.mutant, true)}><Icon name="download" size={13} /> {T.mutantPdb}</a>
            {result.files.mutant_minimized && (
              <a className="btn btn-sm" href={api.jobFileUrl(jobId, result.files.mutant_minimized, true)} title={T.mutantMinimizedWithOpenMMRestraints}><Icon name="download" size={13} /> {T.refinedOpenMM}</a>
            )}
            <ReportButton jobId={jobId} model={result.files.mutant} />
          </>
        }>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>{T.metric}</th><th className="num">{T.wildType}</th><th className="num">{T.mutant}</th><th className="num">{T.difference}</th><th>{T.outcome}</th></tr></thead>
            <tbody>
              {result.comparison.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}<div className="tiny text-2">{row.higher_is_better ? T.higherIsBetter : T.lowerIsBetter}</div></td>
                  <td className="num">{fmtRefineValue(row, row.before)}</td>
                  <td className="num">{fmtRefineValue(row, row.after)}</td>
                  <td className="num">{fmtDelta(row)}</td>
                  <td>{row.verdict ? <Badge tone={verdictTone(row.verdict)}>{row.verdict}</Badge> : <span className="tiny text-2">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card icon="cube" title={T.mutantFile(result.files.mutant)} sub={T.mutatedResiduesAsOrangeSticks}>
        <Viewer3D url={api.jobFileUrl(jobId, result.files.mutant)} highlight={focus} centerKey={jobId} height={380} />
      </Card>
      <Disclosure title={T.protocolModelsAndSources} extra={T.models(result.models.length)}>
        <div className="stack-sm">
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>{T.variant2}</th><th className="num">{T.seed}</th><th className="num">DOPE</th><th className="num">{T.localDope}</th><th className="num">{T.betweenChains}</th><th className="num">{T.atomsMoved}</th><th>{T.chosen}</th></tr>
              </thead>
              <tbody>
                {result.models.map((m) => (
                  <tr key={`${m.role}${m.seed}`} className={m.chosen ? "row-open" : undefined}>
                    <td>{m.role === "wild_type" ? T.wildType2 : T.mutant2}</td>
                    <td className="num">{m.seed}</td>
                    <td className="num">{fmtNum(m.dope, 1)}</td>
                    <td className="num">{fmtNum(m.local, 1)}</td>
                    <td className="num">{fmtNum(m.interchain, 1)}</td>
                    <td className="num">{m.moved_atoms}</td>
                    <td>{m.chosen ? <Badge tone="ok">{T.chosen2}</Badge> : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="tools-list">
            <li><b>MODELLER</b>{T.feyfantSaliFiser2007Residue(result.protocol.method, fmtNum(result.protocol.randomize, 1), fmtNum(result.protocol.radius, 1), result.protocol.models, result.protocol.seeds.join(", "), result.protocol.selection)}</li>
            <li><b>DOPE</b> {T.shenSali2006EquivalentResidue(fmtNum(result.dope.wild_type, 1), fmtNum(result.dope.mutant, 1), fmtNum(result.dope.per_residue, 1))}</li>
            {result.energy?.ddE != null && <li><b>OpenMM {result.energy.openmm}</b>: {result.energy.protocol}{T.eWildTypeMutantReferences(fmtNum(result.energy.wild_type ?? null, 1), fmtNum(result.energy.mutant ?? null, 1), fmtNum(result.energy.reference_wild_type ?? null, 1), fmtNum(result.energy.reference_mutant ?? null, 1))}</li>}
            <li>{T.thresholdsAndSourcesOfThe(fmtNum(result.protocol.core_rsa * 100, 0))}</li>
          </ul>
        </div>
      </Disclosure>
    </div>
  );
}

const SCAN_FILTERS: { value: MutationClass | "all" | "hotspot"; label: string }[] = [
  { value: "all", label: T.all }, { value: "destabilizing", label: T.destabilizing }, { value: "uncertain", label: T.uncertain },
  { value: "neutral", label: T.neutral }, { value: "hotspot", label: "Hot spot" },
];
const SCAN_COLUMNS = 11;

/** Dettaglio di una riga della scansione: segnali, sito, DOPE ed energia, link ai modelli. */
function ScanRowDetail({ jobId, row, source }: { jobId: string; row: AlaScanRow; source: StructureSource }) {
  const links = mutationCompareLinks(jobId, { files: row.files, source });
  return (
    <div className="stack">
      {row.assessment.binding && <Alert tone={row.assessment.binding.hotspot ? "warn" : "info"}>{row.assessment.binding.text}</Alert>}
      <div className="tools-sub">
        <h4>{T.signals}</h4>
        {row.assessment.summary && <span className="small text-2">{row.assessment.summary}</span>}
        <SignalList signals={row.assessment.signals} />
      </div>
      <div className="tools-sub">
        <h4>{T.site}</h4>
        <SiteDetail site={row.site} />
      </div>
      <div className="tools-sub">
        <h4>{T.dopeAndEnergy}</h4>
        <DetailGrid items={[...dopeDetail(row.dope), ...energyDetail(row.energy), ...(row.energy?.ddE == null ? [{ label: "ΔΔE (OpenMM)", value: energyText(row.energy) }] : [])]} />
      </div>
      <div className="row small" style={{ gap: 6 }}>
        <Link className="btn btn-sm" to={modelQualityLink(jobId, row.files.mutant)}><Icon name="shield" size={13} /> {T.qualityOfTheMutant}</Link>
        <Link className="btn btn-sm" to={links.wildType}><Icon name="compare" size={13} /> {T.compareWithTheWildType}</Link>
        <a className="btn btn-sm" href={api.jobFileUrl(jobId, row.files.mutant, true)}><Icon name="download" size={13} /> {T.mutantPdb}</a>
      </div>
    </div>
  );
}

/** Risultato di un job `alascan`: grafico per residuo, tabella dalla sostituzione più destabilizzante con le righe
 *  espandibili, 3D colorato per effetto; la selezione (riga, barra, residuo nel 3D) è condivisa. */
export function AlaScanResults({ jobId, result }: { jobId: string; result: AlaScanResult }) {
  const [filter, setFilter] = useState<MutationClass | "all" | "hotspot">("all");
  const [selected, setSelected] = useState<AlaScanRow | null>(null);
  const [centerKey, setCenterKey] = useState(0);
  const [metric, setMetric] = useState<ScanMetric>("eq");
  const [order, setOrder] = useState<ScanOrder>("position");
  const open = useExpanded<string>();
  const url = sourceFileUrl(result.source);
  const coloring = useMemo(() => scanColoring(result), [result]);
  const series = useMemo(() => scanSeries(result, metric, order), [result, metric, order]);
  const metrics = scanMetrics(result);
  const rows = scanRows(result, filter);
  const tableRef = useRevealRow<HTMLDivElement>(selected?.label ?? null);
  const s = result.summary;
  /** Dalla riga, dal grafico o dal 3D: la riga si apre e si porta in vista (riscegliere ricentra senza chiuderla: si
   *  chiude con la freccia o "Chiudi tutte"). */
  const reveal = (r: AlaScanRow, center: boolean) => {
    setSelected(r);
    open.open(r.label);
    if (center) setCenterKey((k) => k + 1);
  };
  const pick3d = (ref: ResidueRef) => {
    const r = scanRowOf(result, ref.chain, ref.resnum);
    if (r) reveal(r, false);
    else setSelected(null);
  };
  const focus = selected ? [{ chain: selected.mutation.chain, resi: resiNumber(selected.mutation.resnum) }] : [];
  const allOpen = rows.length > 0 && rows.every((r) => open.has(r.label));
  return (
    <div className="stack">
      {result.warnings.map((w, i) => <Alert key={i} tone="warn">{w}</Alert>)}
      <div className="grid grid-4">
        <Stat label={T.residuesToAlanine} value={s.residues} note={T.excluded(result.selection.detail, s.skipped)} />
        <Stat label={T.probablyDestabilizing} value={s.counts.destabilizing} note={T.uncertainNeutral(s.counts.uncertain, s.counts.neutral)} tone={s.counts.destabilizing ? "err" : "ok"} />
        <Stat label={T.interfaceHotSpots} value={result.interface ? s.hotspots : "—"} note={result.interface ? T.probableOrPossibleBoganThorn : T.structureWithASingleChain}
          detail={result.hotspots.length ? <ul className="tools-list">{result.hotspots.map((h) => <li key={h.label}><b>{h.label}</b> ({h.level}): {h.text}</li>)}</ul> : undefined} />
        <Stat label={T.energy} value={result.protocol.energy ? "OpenMM" : "—"} note={result.protocol.energy ? T.ePerResidue : T.dopeAndIndicatorsOnly} />
      </div>
      <Alert tone="info">{result.caveat}</Alert>
      <Card icon="activity" title={T.alanineScan} sub={T.fromTheMostDestabilizingSubstitution}
        right={
          <>
            <a className="btn btn-sm" href={api.jobFileUrl(jobId, result.csv, true)} title={T.downloadTheFullTableOf}>
              <Icon name="download" size={13} /> {T.fullTableCsv}
            </a>
            <ReportButton jobId={jobId} />
          </>
        }>
        <div className="stack">
          <ValueBars
            title={T.effectPerScannedResidue}
            subtitle={T.colorOfTheEstimatedClass(series.label, series.unit ? ` (${series.unit})` : "")}
            filename={`alascan_${result.label}_${metric}`}
            series={series}
            data={() => scanData(series.rows)}
            noun={T.mutations2}
            selected={selected?.label ?? null}
            onSelect={(i) => reveal(series.rows[i], true)}
            describe={(i) => {
              const r = series.rows[i];
              return (
                <>
                  <div>ΔDOPE {dopeText(r.dope)}</div>
                  {r.energy?.ddE != null && <div>ΔΔE {energyText(r.energy)}</div>}
                  {r.assessment.reasons[0] && <div className="text-2">{r.assessment.reasons[0]}</div>}
                </>
              );
            }}
            controls={
              <>
                <Segmented label={T.metric} value={metric} onChange={setMetric} options={metrics} />
                <Segmented label={T.order} value={order} onChange={setOrder} options={[{ value: "position", label: T.sequence }, { value: "effect", label: T.effect }]} />
              </>
            }
            legend={<div className="legend">{CLASSES.map((k) => <span key={k}><i style={{ background: CLASS_COLOR[k] }} />{CLASS_LABEL[k]}</span>)}</div>}
          />
          <div className="tools-bar">
            <Segmented label={T.filter} value={filter} onChange={setFilter} options={SCAN_FILTERS} />
            <span className="small text-2">{T.ofSubstitutionsClickARow(rows.length, result.rows.length)}</span>
            {rows.length > 1 && (
              <div className="right">
                <ExpandAll allOpen={allOpen} onExpand={() => open.expandAll(rows.map((r) => r.label))} onCollapse={open.collapseAll} />
              </div>
            )}
          </div>
          <div ref={tableRef} className="table-wrap" style={{ maxHeight: 460, overflowY: "auto" }}>
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 34 }} aria-label={T.details} />
                  <th>{T.mutation}</th><th>{T.effect}</th><th className="num">ΔDOPE</th><th className="num" title={T.equivalentResidues}>eq.</th><th className="num">{T.betweenChains2}</th>
                  <th className="num">ΔΔE kJ/mol</th><th className="num">RSA</th><th>DSSP</th><th>{T.interface}</th><th>{T.mainReason}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const isOpen = open.has(r.label);
                  return (
                    <Fragment key={r.label}>
                      <tr data-row-key={r.label} className={`clickable${selected?.label === r.label ? " selected" : isOpen ? " row-open" : ""}`}
                        aria-selected={selected?.label === r.label} {...rowActivate(() => reveal(r, true))}>
                        <td><ExpandButton open={isOpen} onClick={() => open.toggle(r.label)} label={T.detailsOf(r.label)} /></td>
                        <td className="nowrap mono"><b>{r.label}</b></td>
                        <td><ClassBadge code={r.assessment.code} label={r.assessment.label} /></td>
                        <td className="num">{fmtNum(r.dope.delta, 0)}</td>
                        <td className="num">{fmtNum(r.dope.delta_eq, 2)}</td>
                        <td className="num">{fmtNum(r.dope.interchain_delta, 0)}</td>
                        <td className="num">{fmtNum(r.energy?.ddE ?? null, 0)}</td>
                        <td className="num">{r.site.rsa_wt != null ? `${fmtNum(r.site.rsa_wt * 100, 0)}%` : "—"}</td>
                        <td>{r.site.ss}</td>
                        <td>{r.assessment.binding?.hotspot ? <Badge tone="warn">hot spot {r.assessment.binding.hotspot}</Badge> : r.site.interface ? T.yes : "no"}</td>
                        <td className="small" style={{ minWidth: 240 }}>{r.assessment.reasons[0] ?? "—"}</td>
                      </tr>
                      {isOpen && (
                        <tr className="row-detail">
                          <td colSpan={SCAN_COLUMNS}><ScanRowDetail jobId={jobId} row={r} source={result.source} /></td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {!rows.length && <p className="small text-2">{T.noRowsWithThisFilter}</p>}
        </div>
      </Card>
      {url && coloring ? (
        <Card icon="cube" title={T.structureColoredByEstimatedEffect}
          sub={selected ? `${selected.label}: ${selected.assessment.label} · ΔDOPE ${dopeText(selected.dope)}` : T.clickAScannedResidueIts}>
          <Viewer3D url={url} format={url.endsWith(".cif") ? "cif" : "pdb"} coloring={coloring} highlight={focus} centerKey={centerKey} onPickResidue={pick3d} height={380} />
        </Card>
      ) : null}
      {result.skipped.length > 0 && (
        <p className="small text-2">{T.excluded2(result.skipped.map((x) => `${x.resname} ${x.chain.trim() || "_"}${x.resnum} (${x.reason.split(":")[0]})`).join(", "))}</p>
      )}
      {result.failed.length > 0 && <Alert tone="warn">{T.notComputed(result.failed.map((f) => `${f.label} (${f.error})`).join("; "))}</Alert>}
    </div>
  );
}

// ---------------------------------------------------------------------------------- scheda della pagina Qualità
/** Job seguito dal pannello: avanzamento, poi i risultati. `onStatus` riceve ogni cambio di stato (la cronologia si
 *  rilegge a fine job) e "gone" se il job non c'è più (eliminato altrove: la voce sparisce dalla cronologia). */
function ResultView({ jobId, compact = false, onStatus }: { jobId: string; compact?: boolean; onStatus?: (status: string) => void }) {
  const { job, summary, cancel, error, gone } = useJob<MutateResult | AlaScanResult>(jobId);
  const status = gone ? "gone" : summary?.status ?? "";
  useEffect(() => {
    if (status) onStatus?.(status);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- si avvisa solo il cambio di stato; onStatus può cambiare a ogni disegno del genitore
  }, [status]);
  if (!summary) return error ? <Alert tone="err">{gone ? T.jobNotFound : T.jobNotRead}: {error}</Alert> : <Spinner />;
  if (job?.status !== "completed" || !job.result) return <JobPanel summary={summary} onCancel={cancel} compact={compact} />;
  return job.kind === "alascan" ? <AlaScanResults jobId={jobId} result={job.result as AlaScanResult} /> : <MutationResults jobId={jobId} result={job.result as MutateResult} />;
}

/** Scheda "Mutagenesi" della pagina Qualità: avvio, cronologia della struttura e risultato seguito (conservato dalla
 *  pagina quando si cambia scheda). */
export function MutagenesisPanel({ source, memory, onMemory }: { source: StructureSource; memory?: ToolJobMemory | null; onMemory?: (m: ToolJobMemory) => void }) {
  const sourceKey = encodeSource(source) ?? "";
  const start = useRef(rememberedJob(sourceKey, memory, null));
  const [jobId, setJobId] = useState<string | null>(start.current);
  const [showForm, setShowForm] = useState(!start.current);
  const { data: history, reload } = useAsync<MutationHistoryItem[]>(() => api.mutationHistory(source), [sourceKey, jobId]);
  useEffect(() => {
    onMemory?.({ sourceKey, jobId });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- si avvisa solo il cambio; onMemory può cambiare a ogni disegno del genitore
  }, [sourceKey, jobId]);
  const open = (id: string) => {
    setJobId(id);
    setShowForm(false);
  };
  return (
    <div className="stack">
      <div className="tools-bar small">
        <button type="button" className={`btn btn-sm${showForm ? "" : " btn-primary"}`} aria-expanded={showForm} onClick={() => setShowForm(!showForm)}>
          <Icon name="dna" size={13} /> {showForm ? T.hideTheForm : T.newMutagenesisOrScan}
        </button>
        {history && history.length > 0 && (
          <select className="input input-sm" style={{ width: 340 }} aria-label={T.computationsOnThisStructure} value={jobId ?? ""}
            onChange={(e) => e.target.value && open(e.target.value)}>
            <option value="">{T.computationsOnThisStructure2(history.length)}</option>
            {history.map((h) => <option key={h.id} value={h.id}>{historyOption(h, relTime)}</option>)}
          </select>
        )}
        <button type="button" className="btn btn-sm btn-ghost btn-icon" onClick={reload} title={T.readTheHistoryAgain} aria-label={T.readTheHistoryAgain}><Icon name="refresh" size={13} /></button>
      </div>
      {showForm && <Card><MutationForm source={source} onLaunched={(j) => open(j.id)} /></Card>}
      {jobId ? <ResultView key={jobId} jobId={jobId} compact onStatus={reload} /> : !showForm && (
        <Empty icon="dna" title={T.noMutagenesisOnThisStructure}>
          {T.singleOrMultiplePointMutations}
        </Empty>
      )}
    </div>
  );
}
