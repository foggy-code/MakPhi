import { useEffect, useMemo, useState } from "react";
import { api } from "../api/client";
import type { Align2dResult, AssemblyList, Sequence, TemplateAnalysis, TemplateItem } from "../api/types";
import {
  assemblyChainLabel, assemblyImportable, assemblyLabel, complexRequest, complexTemplateRefs, MAX_COMPLEX_CHAINS, MAX_COMPLEX_RESIDUES, resolvedSequence,
  rowsForChains, splitPirChains, SYMMETRY_WEIGHT, type ChainSource, type ComplexRow, type ComplexState,
} from "../lib/complex";
import { useProject, useToast } from "../lib/context";
import { plural } from "../lib/format";
import { useAsync, useJob } from "../lib/hooks";
import { parsePir } from "../lib/pir";
import { AlignmentView } from "./AlignmentView";
import { Icon } from "./Icon";
import { JobPanel } from "./JobPanel";
import { Alert, Badge, Field, Segmented, Spinner } from "./ui";
import { COMPLEX_INPUT as T } from "../text/components/complexInput";

/** Anteprima dell'allineamento per catena (job align2d con il complesso), in modalità Confidenza. */
function ComplexPreview({ jobId }: { jobId: string }) {
  const { job, summary, log, cancel } = useJob<Align2dResult>(jobId, { withLog: true });
  const result = job?.status === "completed" ? job.result : null;
  const chains = useMemo(() => {
    if (!result) return null;
    const labels = (result.chains ?? []).map((c) => T.chainOfTheTemplateResidues(c.template_chain, c.name, c.same_as ? T.sameAsChain(c.same_as) : "", c.length));
    return splitPirChains(parsePir(result.pir), labels);
  }, [result]);
  if (!result) return <JobPanel summary={summary} log={log} onCancel={cancel} compact />;
  return (
    <div className="stack-sm">
      {result.report.warnings.map((w, i) => <Alert key={i} tone="warn">{w}</Alert>)}
      {!chains ? <Alert tone="warn">{T.theAlignmentDoesNotHave}</Alert> : chains.map((c) => (
        <div key={c.label} className="stack-sm">
          <b className="small">{c.label}</b>
          <AlignmentView ids={c.ids} aligned={c.aligned} reference={c.reference} initialMode="confidence" />
        </div>
      ))}
    </div>
  );
}

function ChainRow({ row, rows, seqs, onChange }: { row: ComplexRow; rows: ComplexRow[]; seqs: Sequence[]; onChange: (patch: Partial<ComplexRow>) => void }) {
  // "stessa di": solo catene scelte con una sequenza propria
  const refs = rows.filter((r) => r.chain !== row.chain && r.included && r.source !== "same");
  const options: { value: ChainSource; label: string }[] = [
    { value: "project", label: T.fromTheProject }, { value: "paste", label: T.paste },
    ...(refs.length || row.source === "same" ? [{ value: "same" as ChainSource, label: T.sameAs }] : []),
  ];
  const length = resolvedSequence(row, rows).length;
  return (
    <div className="card flat" style={{ padding: "8px 10px" }}>
      <div className="row">
        <label className="check">
          <input type="checkbox" checked={row.included} onChange={(e) => onChange({ included: e.target.checked })} />
          <b>{T.chain(row.chain)}</b>{row.residues ? <span className="text-2"> {T.aaInTheTemplate(row.residues)}</span> : null}
        </label>
        {row.included && <div className="right"><Segmented label={T.sequenceOfChain(row.chain)} value={row.source} options={options} onChange={(s) => onChange({ source: s, sameAs: s === "same" ? row.sameAs || refs[0]?.chain || "" : row.sameAs })} /></div>}
      </div>
      {row.included && (
        <div className="stack-sm" style={{ marginTop: 6 }}>
          {row.source === "project" ? (
            <select className="input" value={row.sequenceId ?? ""} onChange={(e) => {
              const s = seqs.find((x) => x.id === e.target.value);
              onChange(s ? { sequenceId: s.id, sequence: s.sequence, name: s.name } : { sequenceId: "", sequence: "", name: "" });
            }}>
              <option value="">{seqs.length ? T.projectSequence : T.noSequencesInTheProject}</option>
              {seqs.map((s) => <option key={s.id} value={s.id}>{s.name} · {s.length} aa</option>)}
            </select>
          ) : row.source === "paste" ? (
            <textarea className="input" rows={2} placeholder={T.targetSequenceForThisChain} value={row.sequence}
              onChange={(e) => onChange({ sequence: e.target.value, sequenceId: "" })} />
          ) : (
            <select className="input" value={row.sameAs} onChange={(e) => onChange({ sameAs: e.target.value })}>
              <option value="">{T.sameSequenceAsChain}</option>
              {refs.map((r) => <option key={r.chain} value={r.chain}>{T.chain2(r.chain, r.name ? ` (${r.name})` : "")}</option>)}
            </select>
          )}
          <span className="small text-2">{length ? T.residues(length) : T.noSequence}{row.source === "same" && row.sameAs ? T.sameAsChainHomoOligomer(row.sameAs) : ""}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Modalità Complesso della Modellazione (F5.3): template (o assemblaggio biologico importato) e, per ogni sua catena,
 * la sequenza del bersaglio — dal progetto, incollata o «stessa della catena …» — con le restrizioni di simmetria per le
 * catene uguali e l'anteprima dell'allineamento per catena.
 */
export function ComplexInput({ value, onChange }: { value: ComplexState; onChange: (v: ComplexState) => void }) {
  const { projectId } = useProject();
  const toast = useToast();
  const { data: library, reload: reloadLibrary } = useAsync<TemplateItem[]>(() => api.templates(), []);
  const { data: analysis, loading, error } = useAsync<TemplateAnalysis | null>(() => (value.templateId ? api.template(value.templateId) : Promise.resolve(null)), [value.templateId]);
  const { data: assemblies } = useAsync<AssemblyList | null>(() => (value.templateId ? api.templateAssemblies(value.templateId).catch(() => null) : Promise.resolve(null)), [value.templateId]);
  const { data: seqs } = useAsync<Sequence[]>(() => (projectId ? api.sequences(projectId) : Promise.resolve([])), [projectId]);
  const [pdbId, setPdbId] = useState("");
  const [busy, setBusy] = useState("");
  const [previewJob, setPreviewJob] = useState<string | null>(null);

  // righe per le catene del template letto (quelle già compilate restano)
  useEffect(() => {
    if (!analysis || analysis.id !== value.templateId) return;
    const rows = rowsForChains(analysis.chains, value.rows);
    if (rows.length !== value.rows.length || rows.some((r, i) => r.chain !== value.rows[i]?.chain || r.residues !== value.rows[i]?.residues)) onChange({ ...value, rows });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- solo all'arrivo dell'analisi, non a ogni modifica delle righe
  }, [analysis]);
  useEffect(() => setPreviewJob(null), [value.templateId]);

  const check = complexRequest(value);
  const setRow = (i: number, patch: Partial<ComplexRow>) => onChange({ ...value, rows: value.rows.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
  const choose = (templateId: string) => onChange({ ...value, templateId, rows: [] });

  const fetchPdb = async () => {
    setBusy("fetch");
    try {
      const t = await api.fetchTemplate(pdbId.trim());
      reloadLibrary();
      setPdbId("");
      choose(t.id);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy("");
    }
  };
  const importAssembly = async (assemblyId: string) => {
    setBusy(assemblyId);
    try {
      const t = await api.importAssembly(value.templateId, assemblyId);
      toast.push(t.cached ? T.wasAlreadyInTheLibrary(t.id) : T.assemblyImportedAsTemplate(t.id));
      reloadLibrary();
      choose(t.id);
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy("");
    }
  };
  const preview = async () => {
    if (!check.request) return;
    try {
      const j = await api.align2d({ project_id: projectId ?? undefined, templates: complexTemplateRefs(value), complex: check.request });
      setPreviewJob(j.id);
    } catch (e) {
      toast.error(e);
    }
  };

  const chosen = library?.find((t) => t.id === value.templateId);
  const importable = assemblies?.assemblies.filter(assemblyImportable) ?? [];
  const others = assemblies?.assemblies.filter((a) => !assemblyImportable(a)) ?? [];
  return (
    <div className="stack">
      <Field label={T.templateOfTheComplex} hint={T.aStructureWithSeveralChains}>
        <div className="stack-sm">
          <select className="input" value={value.templateId} onChange={(e) => choose(e.target.value)}>
            <option value="">{library?.length ? T.templateFromTheLibrary : T.libraryEmptyDownloadATemplate}</option>
            {library?.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} · {plural(t.chains.length, T.chain3, T.chains)}{t.assembly ? T.assemblyOf(t.assembly.assembly_id, t.assembly.source_id) : t.title ? ` · ${t.title.slice(0, 50)}` : ""}
              </option>
            ))}
          </select>
          <div className="row">
            <input className="input" style={{ width: 170, textTransform: "uppercase" }} placeholder={T.pdbCodeEG4hhb} aria-label={T.pdbCode} maxLength={4} value={pdbId} onChange={(e) => setPdbId(e.target.value)} />
            <button type="button" className="btn btn-sm" disabled={pdbId.trim().length !== 4 || !!busy} onClick={fetchPdb}>{busy === "fetch" ? <Spinner /> : <Icon name="download" size={13} />} {T.downloadFromRcsb}</button>
          </div>
        </div>
      </Field>
      {value.templateId && loading && !analysis && <Spinner />}
      {error && <Alert tone="err">{error.message}</Alert>}
      {chosen?.assembly && (
        <span className="small text-2">{T.assemblyOf2(chosen.assembly.assembly_id, chosen.assembly.source_id, chosen.assembly.chains.map((c) => assemblyChainLabel(c)).join(", "))}</span>
      )}
      {(importable.length > 0 || others.length > 0) && (
        <div className="stack-sm">
          <span className="small text-2" style={{ fontWeight: 550 }}>{T.biologicalAssembliesOf(value.templateId)}</span>
          {importable.map((a) => (
            <div key={a.id} className="row small">
              <span className="text-2" style={{ flex: 1 }}>{assemblyLabel(a)}</span>
              <button type="button" className="btn btn-sm" disabled={!!busy} onClick={() => importAssembly(a.id)}>{busy === a.id ? <Spinner /> : <Icon name="layers" size={13} />} {T.importAndUse}</button>
            </div>
          ))}
          {others.map((a) => (
            <div key={a.id} className="small text-2">
              {assemblyLabel(a)} · {!a.buildable ? a.note : a.identity_only ? T.sameAsTheChainsOf : T.aSingleProteinChain}
            </div>
          ))}
        </div>
      )}
      {assemblies?.note && !importable.length && value.templateId && <span className="small text-2">{assemblies.note}</span>}
      <Field label={T.nameOfTheComplex}><input className="input" value={value.name} onChange={(e) => onChange({ ...value, name: e.target.value })} /></Field>
      {value.rows.length > 0 && (
        <div className="stack-sm">
          <span className="small text-2" style={{ fontWeight: 550 }}>{T.targetSequenceForEachTemplate}</span>
          {value.rows.map((r, i) => <ChainRow key={r.chain} row={r} rows={value.rows} seqs={seqs ?? []} onChange={(patch) => setRow(i, patch)} />)}
          <span className="small text-2">
            {T.chainsResiduesMaximumChainsAnd(check.chains, check.residues, MAX_COMPLEX_CHAINS, MAX_COMPLEX_RESIDUES)}
          </span>
          {check.errors.filter((e) => !e.startsWith(T.chooseTheTemplate)).map((e) => <span key={e} className="small" style={{ color: "var(--warn)" }}>{e}</span>)}
        </div>
      )}
      {value.rows.length > 0 && (
        <div className="stack-sm">
          <label className="check" title={T.modellerSymmetryRestraintsOnThe}>
            <input type="checkbox" checked={value.symmetry} disabled={!check.symmetric.length} onChange={(e) => onChange({ ...value, symmetry: e.target.checked })} />
            {T.symmetryRestraintsBetweenChainsWith}
            {check.symmetric.length > 0 ? <Badge tone="info">{check.symmetric.map((g) => g.join(" = ")).join(" · ")}</Badge> : <span className="text-2"> {T.noPairOfIdenticalChains}</span>}
          </label>
          {value.symmetry && check.symmetric.length > 0 && (
            <div className="row small">
              <span className="text-2">{T.weight}</span>
              <input className="input" style={{ width: 90 }} type="number" min={0.1} max={10} step={0.1} aria-label={T.weightOfTheSymmetryRestraints} value={value.weight} onChange={(e) => onChange({ ...value, weight: Number(e.target.value) || SYMMETRY_WEIGHT })} />
              <span className="small text-2">{T.default1AsInThe}</span>
            </div>
          )}
        </div>
      )}
      <div className="row">
        <button type="button" className="btn btn-sm" disabled={!check.request} onClick={preview}><Icon name="align" size={13} /> {T.previewOfTheAlignmentBy}</button>
        <span className="small text-2">{T.modellerAlignsEachTargetChain}</span>
      </div>
      {previewJob && <ComplexPreview key={previewJob} jobId={previewJob} />}
    </div>
  );
}
