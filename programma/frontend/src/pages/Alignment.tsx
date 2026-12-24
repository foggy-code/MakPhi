import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { Align2dResult, AlignResult, AlignStats, Sequence, StructureSource, SystemInfo, TemplateRef } from "../api/types";
import { AlignmentView } from "../components/AlignmentView";
import { CachedBadge, RecomputeOption } from "../components/CacheOption";
import { Heatmap } from "../components/charts";
import { SequenceFileButton } from "../components/FileLoad";
import { Icon } from "../components/Icon";
import { JobPanel } from "../components/JobPanel";
import { MetricNotes } from "../components/MetricNotes";
import { SequencePicker, StructurePicker, TemplatePicker } from "../components/Pickers";
import { PirWorkspace, type PirWorkspaceState } from "../components/PirWorkspace";
import { AlignmentEditor } from "../components/AlignmentEditor";
import { StructuralComparison } from "../components/StructuralComparison";
import { Alert, Card, DetailGrid, Disclosure, Empty, Field, PageHead, Segmented, Stat, Tabs } from "../components/ui";
import { FormSection } from "../components/WorkflowParts";
import { compareLink, jobSources } from "../lib/compare";
import { identityTone } from "../lib/compareMetrics";
import { useProject, useToast } from "../lib/context";
import { recordsToFasta } from "../lib/files";
import { downloadText, fmtNum } from "../lib/format";
import { useAsync, useJob } from "../lib/hooks";
import { ALIGNMENT as T } from "../text/pages/alignment";

type Mode = "pairwise" | "multiple" | "structural" | "seq2struct";
const MATRICES = ["BLOSUM62", "BLOSUM45", "BLOSUM80", "PAM250", "PAM30", "GONNET1992"];
const MODE_LABEL: Record<Mode, string> = { pairwise: "Pairwise", multiple: T.multiple, structural: T.structural, seq2struct: T.seqStructure };
/** Una riga di spiegazione per modalità, sotto il selettore. */
const MODE_HINT: Record<Mode, string> = {
  pairwise: T.twoSequencesGlobalOrLocal,
  multiple: T.threeOrMoreSequencesClustal,
  seq2struct: T.targetOnOneOrMore,
  structural: T.superpositionOfTwo3dStructures,
};
const ALGORITHM_LABEL: Record<string, string> = { global: T.globalNeedlemanWunsch, local: T.localSmithWaterman };
/** Scelta automatica e programma integrato per modalità (i programmi esterni prendono il nome dalle informazioni di sistema). */
const BUILTIN_TOOLS: Record<"multiple" | "structural", Record<string, string>> = {
  multiple: { auto: T.automaticBestAvailable, builtin: T.builtInCenterStar },
  structural: { auto: T.automatic, builtin: T.builtInKabschTmScore },
};

/** Parametro del job come testo ("—" se manca); `labels` traduce i valori noti. */
function param(params: Record<string, unknown> | undefined, key: string, labels?: Record<string, string>): string {
  const v = params?.[key];
  if (v === undefined || v === null || v === "") return "—";
  if (typeof v === "number") return fmtNum(v, 1);
  return labels?.[String(v)] ?? String(v);
}

/** Statistiche dell'allineamento di due sequenze, ognuna con la spiegazione e i valori grezzi. */
function AlignmentStats({ stats: s, score, params }: { stats: AlignStats; score?: number; params?: Record<string, unknown> }) {
  const ungapped = s.length - s.gaps;
  return (
    <div className="grid grid-4">
      <Stat label={T.identity} value={`${fmtNum(s.identity)}%`} note={T.identicalResidues(s.identities)} tone={identityTone(s.identity)}
        detail={<MetricNotes metric="identity" values={[
          { label: T.positionsWithoutGaps, value: ungapped },
          { label: T.onTheShorterSequence, value: `${fmtNum(s.identity_over_shorter)}%` },
          { label: T.coverageOfA, value: `${fmtNum(s.coverage_a)}%` },
          { label: T.coverageOfB, value: `${fmtNum(s.coverage_b)}%` },
        ]} />} />
      <Stat label={T.similarity} value={`${fmtNum(s.similarity)}%`} note="BLOSUM62 > 0"
        detail={(
          <>
            <p>{T.positionsWithoutGapsWithA}</p>
            <DetailGrid items={[{ label: T.positionsWithoutGaps, value: ungapped }, { label: T.identity, value: `${fmtNum(s.identity)}%` }]} />
          </>
        )} />
      <Stat label="Gap" value={`${fmtNum(s.gap_percent)}%`} note={T.positions(s.gaps)}
        detail={(
          <>
            <p>{T.columnsWithAGapIn}</p>
            <DetailGrid items={[{ label: T.columns, value: s.length }, { label: T.withAGap, value: s.gaps }]} />
          </>
        )} />
      <Stat label={T.score} value={fmtNum(score, 1)} note={T.length(s.length)}
        detail={(
          <>
            <p>{T.scoreOfTheOptimalAlignment}</p>
            <DetailGrid items={[
              { label: T.algorithm, value: param(params, "algorithm", ALGORITHM_LABEL) },
              { label: T.matrix, value: param(params, "matrix") },
              { label: T.gapOpening, value: param(params, "gap_open") },
              { label: T.gapExtension, value: param(params, "gap_extend") },
            ]} />
          </>
        )} />
    </div>
  );
}

function Results({ jobId, result, params }: { jobId: string; result: AlignResult; params?: Record<string, unknown> }) {
  const { projectId } = useProject();
  const toast = useToast();
  const navigate = useNavigate();
  // allineamento modificato nella griglia: esportazione e salvataggio usano questo
  const [rows, setRows] = useState<string[]>(result.aligned);
  const edited = rows.some((r, i) => r !== result.aligned[i]);
  const exportAs = async (format: "fasta" | "clustal" | "pir") => {
    try {
      const text = await api.convertAlignment(result.ids, rows, format);
      downloadText(`alignment.${format === "clustal" ? "aln" : format}`, text);
    } catch (e) {
      toast.error(e);
    }
  };
  const save = async () => {
    if (!projectId) return;
    try {
      const text = await api.convertAlignment(result.ids, rows, "fasta");
      await api.saveDocument(projectId, { name: `${result.method.split(" ")[0]} ${result.ids.join(" / ").slice(0, 60)}${edited ? " (edited)" : ""}`, kind: "fasta", content: text, meta: { job_id: jobId, edited } });
      toast.push(T.alignmentSavedInTheProject);
    } catch (e) {
      toast.error(e);
    }
  };
  /** Allineamento di sequenze → PIR nell'Editor PIR, dove si indicano i template (seconda riga di ogni voce). */
  const toPir = async () => {
    if (!projectId) return;
    try {
      const text = await api.convertAlignment(result.ids, rows, "pir");
      const d = await api.saveDocument(projectId, { name: T.pirFrom(result.method.split(" ")[0], result.ids.join(" / ").slice(0, 50)), kind: "pir", content: text, meta: { job_id: jobId } });
      toast.push(T.convertedToPirInThe, "info");
      navigate(`/pir?doc=${d.id}`);
    } catch (e) {
      toast.error(e);
    }
  };
  const s = result.stats;
  const sources = result.mode === "structural" ? jobSources(params) : null;
  const columns = result.aligned[0]?.length ?? 0;
  return (
    <div className="stack">
      {(result.cached || sources) && (
        <div className="row">
          {result.cached && <CachedBadge result={result} />}
          {sources && <Link className="btn btn-sm right" to={compareLink(sources[0], sources[1], jobId)}><Icon name="compare" size={14} /> {T.openInComparison}</Link>}
        </div>
      )}
      {result.mode === "structural" ? (
        // metriche, nota, viewer colorato per distanza, grafico e tabella per residuo
        <StructuralComparison jobId={jobId} result={result} />
      ) : s ? (
        <AlignmentStats stats={s} score={result.score} params={params} />
      ) : null}
      {result.note && result.mode !== "structural" && <Alert tone="info">{result.note}</Alert>}
      <Card
        title={T.alignment}
        icon="align"
        sub={T.sequencesColumns(result.method, result.ids.length, columns)}
        collapsible
        right={
          <>
            <span className="small text-2">{T.export}</span>
            <button type="button" className="btn btn-sm" onClick={() => exportAs("fasta")}>FASTA</button>
            <button type="button" className="btn btn-sm" onClick={() => exportAs("clustal")}>Clustal</button>
            <button type="button" className="btn btn-sm" onClick={() => exportAs("pir")}>PIR</button>
            {result.mode !== "structural" && (
              <button type="button" className="btn btn-sm" disabled={!projectId} onClick={toPir} title={T.savesAsPirAndOpens}>{T.convertToPir}</button>
            )}
            <button type="button" className="btn btn-sm btn-primary" onClick={save}><Icon name="save" size={14} /> {T.saveToTheProject}</button>
          </>
        }
      >
        <div className="stack">
          {edited && <Alert tone="info">{T.alignmentEditedByHandStatistics}</Alert>}
          <AlignmentEditor kind={result.mode} ids={result.ids} rows={rows} onRows={setRows} structures={sources ?? []} />
          <Disclosure title={T.readOnlyViewConfidenceConsensus}>
            <AlignmentView ids={result.ids} aligned={rows} conservation={edited ? undefined : result.conservation} downloadable={false} />
          </Disclosure>
          <Disclosure title={T.methodAndParameters} extra={MODE_LABEL[result.mode]}>
            <DetailGrid items={[
              { label: T.method, value: result.method },
              { label: T.sequences, value: result.ids.length },
              { label: T.columns, value: columns },
              ...(result.mode === "pairwise"
                ? [
                  { label: T.algorithm, value: param(params, "algorithm", ALGORITHM_LABEL) },
                  { label: T.matrix, value: param(params, "matrix") },
                  { label: T.gapOpening, value: param(params, "gap_open") },
                  { label: T.gapExtension, value: param(params, "gap_extend") },
                ]
                : [{ label: T.requestedProgram, value: param(params, "tool", BUILTIN_TOOLS[result.mode]) }]),
              ...(result.score != null ? [{ label: T.score, value: fmtNum(result.score, 1) }] : []),
              { label: "Job", value: <span className="mono">{jobId}</span> },
            ]} />
          </Disclosure>
        </div>
      </Card>
      {result.identity_matrix && result.ids.length > 2 && (
        <Card>
          <div className="stack-sm">
            <Heatmap ids={result.identity_matrix.ids} values={result.identity_matrix.values} title={T.pairwiseIdentityMatrix}
              filename={T.identitySequences(result.ids.length)} />
            <p className="small text-2">{T.percentageOfIdenticalResiduesBetween}</p>
          </div>
        </Card>
      )}
    </div>
  );
}

/**
 * Risultato dell'allineatore di MODELLER (bersaglio su uno o più template): il PIR si modifica subito nel banco di lavoro
 * dell'Editor PIR; da qui si salva come documento del progetto, si apre nell'Editor PIR o si passa alla modellazione.
 */
function SequenceStructureResult({ jobId, result }: { jobId: string; result: Align2dResult }) {
  const { projectId } = useProject();
  const toast = useToast();
  const navigate = useNavigate();
  const templates: TemplateRef[] = result.templates.map((t) => ({ id: t.id, chains: t.chains }));
  const [ws, setWs] = useState<PirWorkspaceState>({ content: result.pir, meta: { templates }, dirty: true, valid: false });
  const [savedKey, setSavedKey] = useState(0);
  const [docId, setDocId] = useState<string | null>(null);
  const [name, setName] = useState(T.modellerAlignmentJob(templates.map((t) => t.id).join(", "), jobId.slice(0, 6)));
  useEffect(() => {
    for (const w of result.warnings ?? []) toast.push(w, "warn");
    // eslint-disable-next-line react-hooks/exhaustive-deps -- avvisi una volta per job
  }, [jobId]);
  /** Salva (o aggiorna) il documento PIR del progetto; restituisce il suo id. */
  const save = async (): Promise<string | null> => {
    if (!projectId) {
      toast.push(T.chooseAProjectToSave, "warn");
      return null;
    }
    try {
      const d = await api.saveDocument(projectId, { name: name || T.pirAlignment, kind: "pir", content: ws.content, meta: { ...ws.meta, job_id: jobId } }, docId ?? undefined);
      setDocId(d.id);
      setSavedKey((k) => k + 1);
      toast.push(T.alignmentSavedInTheProject);
      return d.id;
    } catch (e) {
      toast.error(e);
      return null;
    }
  };
  const saved = async () => (ws.dirty || !docId ? await save() : docId);
  return (
    <PirWorkspace
      source={{ key: jobId, text: result.pir, meta: { templates }, dirty: true }}
      savedKey={savedKey}
      onState={setWs}
      title={<input className="input" style={{ minWidth: 260, fontWeight: 600 }} aria-label={T.documentName} value={name} onChange={(e) => setName(e.target.value)} />}
      right={
        <>
          <button className="btn btn-sm" disabled={!ws.content} onClick={() => downloadText(`${name || "alignment"}.ali`, ws.content)}><Icon name="download" size={14} /> .ali</button>
          <button className="btn btn-sm" disabled={!projectId} onClick={() => save()}><Icon name="save" size={14} /> {T.save}</button>
          <button className="btn btn-sm" disabled={!projectId} onClick={async () => { const id = await saved(); if (id) navigate(`/pir?doc=${id}`); }}
            title={T.savesAndOpensTheAlignment}>{T.pirEditor}</button>
          <button className="btn btn-sm btn-primary" disabled={!ws.valid || !projectId} onClick={async () => { const id = await saved(); if (id) navigate(`/modeling?doc=${id}`); }}>
            <Icon name="cube" size={14} /> {T.model}
          </button>
        </>
      }
    />
  );
}

export default function Alignment() {
  const { projectId } = useProject();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const jobId = params.get("job");
  const [mode, setMode] = useState<Mode>("pairwise");
  const [a, setA] = useState({ name: "", sequence: "" });
  const [b, setB] = useState({ name: "", sequence: "" });
  const [algorithm, setAlgorithm] = useState<"global" | "local">("global");
  const [matrix, setMatrix] = useState("BLOSUM62");
  const [gapOpen, setGapOpen] = useState(10);
  const [gapExtend, setGapExtend] = useState(0.5);
  const [msaText, setMsaText] = useState("");
  const [msaTool, setMsaTool] = useState("auto");
  const [s1, setS1] = useState<StructureSource | null>(null);
  const [s2, setS2] = useState<StructureSource | null>(null);
  const [chain1, setChain1] = useState("");
  const [chain2, setChain2] = useState("");
  const [structTool, setStructTool] = useState("auto");
  const [recompute, setRecompute] = useState(false);
  // sequenza → struttura: bersaglio e template della libreria
  const [target, setTarget] = useState({ name: "", sequence: "" });
  const [templates, setTemplates] = useState<TemplateRef[]>([]);
  const { data: info } = useAsync<SystemInfo>(() => api.systemInfo(), []);
  const { data: projectSeqs } = useAsync<Sequence[]>(() => (projectId ? api.sequences(projectId) : Promise.resolve([])), [projectId]);
  const { job, summary, log, cancel } = useJob<AlignResult | Align2dResult>(jobId, { withLog: true });

  useEffect(() => {
    if (job?.kind === "align2d") setMode("seq2struct");
    else if (job?.params?.mode) setMode(job.params.mode as Mode);
  }, [job?.kind, job?.params?.mode]);

  const submit = async () => {
    try {
      if (mode === "seq2struct") {
        const j = await api.align2d({ project_id: projectId ?? undefined, target: { name: target.name || "target", sequence: target.sequence }, templates });
        setParams({ job: j.id });
        return;
      }
      let body: Record<string, unknown>;
      if (mode === "pairwise") {
        body = { mode, records: [{ name: a.name || "A", sequence: a.sequence }, { name: b.name || "B", sequence: b.sequence }], algorithm, matrix, gap_open: gapOpen, gap_extend: gapExtend };
      } else if (mode === "multiple") {
        const records = msaText
          .split(/^>/m)
          .filter((x) => x.trim())
          .map((block) => {
            const [head, ...rest] = block.split(/\r?\n/);
            return { name: head.trim().split(/\s+/)[0], sequence: rest.join("") };
          });
        body = { mode, records, tool: msaTool };
      } else {
        body = { mode, structures: [{ ...s1, chain: chain1 || undefined }, { ...s2, chain: chain2 || undefined }], tool: structTool };
      }
      // il pairwise è istantaneo e non passa dalla cache
      if (mode !== "pairwise") body.use_cache = !recompute;
      const j = await api.align({ ...body, project_id: projectId ?? undefined });
      setParams({ job: j.id });
    } catch (e) {
      toast.error(e);
    }
  };

  const toolAvailable = (key: string) => info?.tools[key]?.available;
  const toolName = (m: "multiple" | "structural", key: string) => BUILTIN_TOOLS[m][key] ?? info?.tools[key]?.label ?? key;
  // riepilogo della sezione chiusa: il programma e, se attivo, il ricalcolo senza cache (vale per ogni calcolo
  // successivo, anche dopo il cambio di modalità, quando la sezione della nuova modalità parte chiusa)
  const methodExtra = (m: "multiple" | "structural", key: string) => [toolName(m, key), recompute && T.recomputationWithoutCache].filter(Boolean).join(" · ");
  const canSubmit =
    mode === "pairwise" ? !!(a.sequence.trim() && b.sequence.trim())
      : mode === "multiple" ? (msaText.match(/^>/gm)?.length ?? 0) >= 2
        : mode === "seq2struct" ? !!(target.sequence.trim() && templates.length)
          : !!(s1 && s2);

  return (
    <div className="page">
      <PageHead title={T.alignments} lead={T.alignmentsOfSequencesPairwiseOr} />
      {/* con un risultato la pagina va a tutta larghezza: il modulo si richiude in una barra e il job si riduce */}
      <div className={jobId ? "stack" : "split"}>
        <Card key={jobId ? "with-result" : "new"} title={T.newAlignment} icon="align" collapsible defaultOpen={!jobId}
          sub={jobId ? T.openToChangeTheParameters(MODE_LABEL[mode]) : undefined}>
          <Tabs value={mode} onChange={setMode} tabs={(["pairwise", "multiple", "seq2struct", "structural"] as const).map((m) => ({ value: m, label: MODE_LABEL[m] }))} />
          <p className="small text-2" style={{ margin: "6px 0 10px" }}>{MODE_HINT[mode]}</p>
          <div className="stack">
            {mode === "pairwise" && (
              <>
                <SequencePicker label={T.sequenceA} value={a} onChange={setA} />
                <SequencePicker label={T.sequenceB} value={b} onChange={setB} />
                <Field label={T.algorithm}>
                  <Segmented label={T.algorithm} value={algorithm} onChange={setAlgorithm} options={[{ value: "global", label: T.globalNw }, { value: "local", label: T.localSw }]} />
                </Field>
                <Disclosure title={T.matrixAndGapPenalties} extra={`${matrix} · ${fmtNum(gapOpen, 1)} / ${fmtNum(gapExtend, 1)}`}>
                  <div className="grid grid-3">
                    <Field label={T.matrix}>
                      <select className="input" value={matrix} onChange={(e) => setMatrix(e.target.value)}>
                        {MATRICES.map((m) => <option key={m}>{m}</option>)}
                      </select>
                    </Field>
                    <Field label={T.gapOpening}><input className="input" type="number" step={0.5} value={gapOpen} onChange={(e) => setGapOpen(Number(e.target.value))} /></Field>
                    <Field label={T.gapExtension}><input className="input" type="number" step={0.1} value={gapExtend} onChange={(e) => setGapExtend(Number(e.target.value))} /></Field>
                  </div>
                </Disclosure>
              </>
            )}
            {mode === "multiple" && (
              <>
                <Field label={T.sequencesMultiFasta} hint={T.atLeastTwoRecordsWith}>
                  <textarea className="input" rows={10} value={msaText} onChange={(e) => setMsaText(e.target.value)} placeholder={">seq1\nMKT...\n>seq2\nMKS..."} />
                </Field>
                <div className="row">
                  {!!projectSeqs?.length && (
                    <button type="button" className="btn btn-sm" onClick={() => setMsaText(projectSeqs.map((s) => `>${s.name}\n${s.sequence}`).join("\n"))}>
                      <Icon name="dna" size={14} /> {T.allProjectSequencesAction(projectSeqs.length)}
                    </button>
                  )}
                  <SequenceFileButton
                    onLoaded={(parsed) => {
                      setMsaText(recordsToFasta(parsed.records));
                      if (parsed.aligned) toast.push(T.theFileWasAlreadyAligned, "info");
                    }}
                  >
                    {T.loadFromAFile}
                  </SequenceFileButton>
                </div>
                <Disclosure title={T.methodAndOptions} extra={methodExtra("multiple", msaTool)}>
                  <div className="stack-sm">
                    <Field label={T.program}>
                      <select className="input" value={msaTool} onChange={(e) => setMsaTool(e.target.value)}>
                        <option value="auto">{BUILTIN_TOOLS.multiple.auto}</option>
                        <option value="builtin">{BUILTIN_TOOLS.multiple.builtin}</option>
                        {["clustalo", "mafft", "muscle"].map((t) => (
                          <option key={t} value={t} disabled={!toolAvailable(t)}>{info?.tools[t]?.label ?? t}{toolAvailable(t) ? "" : T.notInstalled}</option>
                        ))}
                      </select>
                    </Field>
                    <RecomputeOption checked={recompute} onChange={setRecompute} />
                  </div>
                </Disclosure>
              </>
            )}
            {mode === "seq2struct" && (
              <>
                <SequencePicker label={T.targetSequence} value={target} onChange={setTarget} />
                <FormSection title={T.templatesStructures} hint={templates.length ? T.chosen(templates.length) : undefined}>
                  <TemplatePicker value={templates} onChange={setTemplates} ligands={false} />
                  <p className="small text-2">
                    {T.modellerAlignerAlign2dWithOne}
                  </p>
                </FormSection>
              </>
            )}
            {mode === "structural" && (
              <>
                <div className="cmp-slot">
                  <StructurePicker label={T.referenceStructure} value={s1} onChange={setS1} />
                  <Field label={T.referenceChain} hint={T.emptyFirstChain}><input className="input" maxLength={2} value={chain1} onChange={(e) => setChain1(e.target.value.trim())} /></Field>
                </div>
                <div className="cmp-slot">
                  <StructurePicker label={T.structureToSuperpose} value={s2} onChange={setS2} />
                  <Field label={T.chainToSuperpose} hint={T.emptyFirstChain}><input className="input" maxLength={2} value={chain2} onChange={(e) => setChain2(e.target.value.trim())} /></Field>
                </div>
                <Disclosure title={T.methodAndOptions} extra={methodExtra("structural", structTool)}>
                  <div className="stack-sm">
                    <Field label={T.program}>
                      <select className="input" value={structTool} onChange={(e) => setStructTool(e.target.value)}>
                        <option value="auto">{BUILTIN_TOOLS.structural.auto}</option>
                        <option value="builtin">{BUILTIN_TOOLS.structural.builtin}</option>
                        {["usalign", "tmalign"].map((t) => (
                          <option key={t} value={t} disabled={!toolAvailable(t)}>{info?.tools[t]?.label ?? t}{toolAvailable(t) ? "" : T.notInstalled}</option>
                        ))}
                      </select>
                    </Field>
                    <RecomputeOption checked={recompute} onChange={setRecompute} />
                  </div>
                </Disclosure>
              </>
            )}
            <button type="button" className="btn btn-primary" disabled={!canSubmit} onClick={submit}><Icon name="play" size={14} /> {T.align}</button>
          </div>
        </Card>
        <div className="stack">
          {jobId ? <JobPanel summary={summary} log={log} onCancel={cancel} compact={summary?.status === "completed"} /> : <Card><Empty icon="align" title={T.setUpAndStartAn}>{T.pairwiseAndMultipleAlignSequences}</Empty></Card>}
          {job?.status === "completed" && job.result && (job.kind === "align2d"
            ? <SequenceStructureResult key={job.id} jobId={job.id} result={job.result as Align2dResult} />
            : <Results key={job.id} jobId={job.id} result={job.result as AlignResult} params={job.params} />)}
        </div>
      </div>
    </div>
  );
}
