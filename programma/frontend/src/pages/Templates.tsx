import { Fragment, useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { ChainComposition, ChainSummary, EntityLabels, TemplateAnalysis, TemplateItem } from "../api/types";
import { AssembliesCard } from "../components/AssembliesCard";
import { SSStrip } from "../components/charts";
import { Icon } from "../components/Icon";
import { FavoriteStar, LabelEditor, LabelFilterSelect, TagChips } from "../components/Labels";
import { useTemplateUpload } from "../components/TemplateUpload";
import { Viewer3D } from "../components/Viewer3D";
import { Alert, Badge, Card, Confirm, DetailGrid, Disclosure, DropZone, Empty, ExpandAll, ExpandButton, PageHead, rowActivate, Spinner, Stat, useExpanded } from "../components/ui";
import { FormSection } from "../components/WorkflowParts";
import {
  isAlphaFoldId, isUniProtAccession, normalizeAccession, PLDDT_BAND_LABEL, PLDDT_BAND_TONE, plddtLabel, plddtTone, predictorBadge, predictorTitle, type PlddtBand,
} from "../lib/alphafold";
import { compositionLabel } from "../lib/complex";
import { useToast } from "../lib/context";
import { fmtBytes, fmtDate, fmtInt, fmtNum, relTime } from "../lib/format";
import { useAsync } from "../lib/hooks";
import { CLASS_LABEL, CLASS_TONE, groupClass, groupTitle, isDefault, isTransferable, ligandKey, waterText } from "../lib/ligands";
import { favoritesFirst, filterParams, filterValue, itemLabels, matchesFilter, parseFilterValue, type ItemLabels, type LabelFilter } from "../lib/tags";
import { numberedSequence, residueRanges, resolutionNote, resolutionTone, ssParts, templateMatches } from "../lib/workflowView";
import { TEMPLATES as T } from "../text/pages/templates";

/** colonne delle tabelle con righe espandibili (riga di dettaglio) */
const LIBRARY_COLUMNS = 3;
const CHAIN_COLUMNS = 8;

/** Avviso e dettagli di un modello predetto (AlphaFold): versione, intervallo UniProt, fasce di pLDDT. */
function PredictedNote({ meta }: { meta: TemplateItem }) {
  const af = meta.alphafold;
  const fractions = meta.plddt_fractions;
  return (
    <Alert tone="warn">
      <div className="stack-sm">
        <span>
          <b>{T.predictedModelNotAnExperimental}</b>
          {af ? <> {T.alphaFoldDbUniProt(af.version ? `v${af.version}` : "", af.accession, af.uniprot_start && af.uniprot_end ? T.residues(af.uniprot_start, af.uniprot_end) : "", af.gene ? ` · ${af.gene}` : "")}</>
            : meta.predictor === "esmfold" ? T.uploadedESMFoldPrediction : predictorBadge(meta) === "AlphaFold" ? T.uploadedAlphaFoldFile : T.uploadedFile}
          {" "}· {plddtLabel(meta.plddt_mean)}
        </span>
        {fractions && (
          <span className="row" style={{ gap: 4 }}>
            {(Object.keys(PLDDT_BAND_LABEL) as PlddtBand[]).map((k) => (
              <Badge key={k} tone={PLDDT_BAND_TONE[k]}>
                {PLDDT_BAND_LABEL[k]} {fmtNum((fractions[k] ?? 0) * 100, 0)}%
              </Badge>
            ))}
          </span>
        )}
        <span className="small">
          {T.thePLDDTIsInThe}
          {af && <> <a href={`https://alphafold.ebi.ac.uk/entry/${encodeURIComponent(af.accession)}`} target="_blank" rel="noreferrer">{T.entryOnAlphaFoldDb}</a></>}
        </span>
      </div>
    </Alert>
  );
}

/** Monomero, omo- o etero-oligomero delle catene del file, con le entità (catene della stessa proteina). */
function CompositionSummary({ comp, assemblies }: { comp: ChainComposition; assemblies: boolean }) {
  const origin = comp.source === "file" ? T.entitiesDeclaredInTheFile : T.chainsGroupedBySequenceIdentity;
  return (
    <div className="stack-sm" style={{ marginBottom: 10 }}>
      <div className="row" style={{ flexWrap: "wrap" }}>
        <Badge tone={comp.kind === "hetero" ? "warn" : "accent"}>{compositionLabel(comp.kind, comp.chains)}</Badge>
        {comp.chains > 1 && <span className="mono" title={T.stoichiometryAsInRcsbOne}>{comp.stoichiometry}</span>}
        <span className="small text-2">{origin}</span>
      </div>
      {comp.chains > 1 && (
        <div className="small stack-sm">
          {comp.entities.map((e, i) => (
            <span key={i}>{T.entityChainsResidues(i + 1, e.name ? ` · ${e.name}` : "", e.chains.join(", "), fmtInt(e.length))}</span>
          ))}
        </div>
      )}
      {assemblies && <span className="small text-2">{T.theseAreTheChainsOf}</span>}
    </div>
  );
}

/** Dettaglio di una catena: numerazione, interruzioni, residui mancanti, struttura secondaria e sequenza osservata. */
function ChainDetail({ c, analysis }: { c: ChainSummary; analysis: TemplateAnalysis }) {
  const missing = analysis.header.missing_residues.filter((m) => m.chain === c.chain);
  const seqres = analysis.header.seqres[c.chain];
  const ss = c.ss ? ssParts(c.ss) : null;
  return (
    <div className="stack-sm">
      <DetailGrid items={[
        { label: T.numbering, value: `${c.first}–${c.last}` },
        { label: T.observedResidues, value: fmtInt(c.residues) },
        { label: "SEQRES", value: seqres ? T.residues2(fmtInt(seqres.length)) : "—" },
        { label: T.missingRemark465, value: missing.length ? residueRanges(missing) : T.none },
        { label: T.breaksCN2, value: c.breaks.length ? c.breaks.map((b) => `${b.after}→${b.before}`).join(", ") : T.none },
        { label: T.heteroatomGroups, value: c.ligands },
        ...(ss ? ss.map((p) => ({ label: `${p.label} (DSSP)`, value: `${fmtNum(p.value, 1)}%` })) : []),
      ]} />
      {c.sequence && <pre className="seq-block wf-numbered" aria-label={T.observedSequenceOfChain(c.chain)}>{numberedSequence(c.sequence)}</pre>}
    </div>
  );
}

function TemplateDetail({ id, labels, onDeleted, onAdded, onLabels }: { id: string; labels?: ItemLabels; onDeleted: () => void; onAdded: (id: string) => void; onLabels: (l: EntityLabels) => void }) {
  const navigate = useNavigate();
  const toast = useToast();
  const { data: a, error, loading } = useAsync<TemplateAnalysis>(() => api.template(id), [id]);
  const [confirm, setConfirm] = useState(false);
  const open = useExpanded<string>();
  if (loading && !a) return <Card><p className="small text-2 row" style={{ gap: 8 }}><Spinner /> {T.analyzingTheTemplate}</p></Card>;
  if (error) return <Alert tone="err">{error.message}</Alert>;
  if (!a) return null;
  const groups = [...a.ligands.filter((l) => !l.additive), ...a.ligands.filter((l) => l.additive)];
  const waters = a.waters?.waters ?? [];
  const suggestedWaters = waters.filter((w) => w.suggested);
  const predicted = !!a.meta.predicted;
  const missing = a.header.missing_residues;
  const resolution = a.header.resolution;
  const allOpen = a.chains.length > 0 && a.chains.every((c) => open.has(c.chain));
  const helices = a.header.secondary_structure.filter((s) => s.type === "helix").length;
  const comp = a.composition;
  const entityOf = new Map<string, number>();
  comp?.entities.forEach((e, i) => e.chains.forEach((ch) => entityOf.set(ch, i + 1)));
  return (
    <div className="stack">
      {predicted && <PredictedNote meta={a.meta} />}
      <Card
        title={<>{a.id} {predicted && <Badge tone="warn" title={predictorTitle(a.meta)}>{predictorBadge(a.meta)}</Badge>}</>}
        icon="cube"
        sub={a.header.title}
        right={
          <>
            <button className="btn btn-sm" onClick={() => navigate(`/quality?template=${a.id}`)}><Icon name="shield" size={14} /> {T.quality}</button>
            <button className="btn btn-sm btn-primary" onClick={() => navigate(`/modeling?t=${a.id}:${a.chains[0]?.chain ?? "A"}`)}><Icon name="cube" size={14} /> {T.asTemplateAction}</button>
            {a.chains.length > 1 && <button className="btn btn-sm" title={T.complexModeOneTargetSequence} onClick={() => navigate(`/modeling?cmplx=${encodeURIComponent(a.id)}`)}><Icon name="layers" size={14} /> {T.complex}</button>}
            <a className="btn btn-sm btn-ghost" href={api.templateFileUrl(a.id)} download={`${a.id}.${a.format}`} title={T.downloadTheFile} aria-label={T.download(a.id, a.format)}><Icon name="download" size={14} /></a>
            <button className="btn btn-sm btn-danger" onClick={() => setConfirm(true)} title={T.removeFromTheLibrary} aria-label={T.removeFromTheLibrary2(a.id)}><Icon name="trash" size={14} /></button>
          </>
        }
      >
        <div className="stack">
          <LabelEditor type="template" id={a.id} initial={labels} onChange={onLabels} />
          <div className="grid grid-4">
            <Stat label={T.method} value={<span style={{ fontSize: 14 }}>{a.header.method || a.meta.method || "—"}</span>} note={a.models > 1 ? T.modelsInTheFileFirst(a.models) : undefined} />
            {predicted
              ? <Stat label={T.meanPLDDT} value={fmtNum(a.meta.plddt_mean ?? null, 1)} note={T.confidenceOfThePrediction0} tone={plddtTone(a.meta.plddt_mean)}
                  detail={T.alphaFoldDbBands90Very} />
              : <Stat label={T.resolution} value={resolution ? <>{fmtNum(resolution, 2)}<small> Å</small></> : "—"} tone={resolutionTone(resolution)}
                  detail={<>{T.theSameBandsAsIn(resolutionNote(resolution))}</>} />}
            <Stat label={T.residues3} value={fmtInt(a.stats.residues)} note={T.chainsAtoms(a.stats.chains, fmtInt(a.stats.heavy_atoms))}
              detail={a.chains.map((c) => <span key={c.chain}>{T.chainResidues(c.chain, fmtInt(c.residues), c.first, c.last)}</span>)} />
            <Stat label={T.missingResidues} value={missing.length} note="REMARK 465" tone={missing.length ? "warn" : "ok"}
              detail={missing.length ? <><span>{residueRanges(missing)}</span><span>{T.theyBecomeGapsInThe}</span></> : T.noMissingResiduesDeclaredIn} />
          </div>
          <Disclosure title={T.headerAndFile} extra={`${a.format.toUpperCase()} · ${fmtBytes(a.meta.size)}`}>
            <DetailGrid items={[
              { label: T.title, value: a.header.title || "—" },
              { label: T.method, value: a.header.method || a.meta.method || "—" },
              { label: T.resolution, value: resolution ? `${fmtNum(resolution, 2)} Å` : "—" },
              { label: T.format, value: a.format.toUpperCase() },
              { label: T.size, value: fmtBytes(a.meta.size) },
              { label: T.origin, value: a.meta.source || "—" },
              { label: T.added, value: a.meta.added_at ? `${fmtDate(a.meta.added_at)} (${relTime(a.meta.added_at)})` : "—" },
              { label: T.modelsInTheFile, value: a.models },
              { label: T.chains, value: a.chains.map((c) => c.chain).join(", ") || "—" },
              { label: T.composition, value: comp && comp.kind !== "none" ? `${compositionLabel(comp.kind, comp.chains)}${comp.chains > 1 ? ` (${comp.stoichiometry})` : ""}` : "—" },
              { label: T.heavyAtoms, value: fmtInt(a.stats.heavy_atoms) },
              { label: T.declaredSecondaryStructure, value: a.header.secondary_structure.length ? T.helicesStrands(helices, a.header.secondary_structure.length - helices) : "—" },
              { label: "SEQRES", value: Object.keys(a.header.seqres).length ? Object.entries(a.header.seqres).map(([ch, s]) => `${ch}: ${s.length}`).join(" · ") : "—" },
            ]} />
          </Disclosure>
        </div>
      </Card>
      <Viewer3D url={api.templateFileUrl(a.id)} format={a.format === "cif" ? "cif" : "pdb"} />
      <Card title={T.chains} icon="layers" sub={T.clickARowForNumbering}
        right={a.chains.length > 1 && (
          <ExpandAll noun={T.chains2} allOpen={allOpen} onExpand={() => open.expandAll(a.chains.map((c) => c.chain))} onCollapse={open.collapseAll} />
        )}>
        {comp && comp.kind !== "none" && <CompositionSummary comp={comp} assemblies={!predicted} />}
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 34 }} aria-label={T.details} />
                <th>{T.chain}</th><th title={T.chainsWithTheSameNumber}>{T.entity}</th><th className="num">{T.residues3}</th><th>{T.numbering}</th><th>{T.secondaryStructureDssp}</th><th className="num">{T.missing}</th><th className="num">{T.breaks}</th>
              </tr>
            </thead>
            <tbody>
              {a.chains.map((c) => {
                const isOpen = open.has(c.chain);
                return (
                  <Fragment key={c.chain}>
                    <tr className={`clickable${isOpen ? " row-open" : ""}`} onClick={() => open.toggle(c.chain)}>
                      <td><ExpandButton open={isOpen} onClick={() => open.toggle(c.chain)} label={T.detailsOfChain(c.chain)} /></td>
                      <td><b>{c.chain}</b></td>
                      <td>{entityOf.get(c.chain) ?? "—"}</td>
                      <td className="num">{c.residues}</td>
                      <td className="nowrap">{c.first}–{c.last}</td>
                      <td style={{ minWidth: 220 }}>{c.ss ? <SSStrip ss3={c.ss} /> : "—"}</td>
                      <td className="num">{c.missing ?? 0}</td>
                      <td className="num">{c.breaks.length ? <Badge tone="warn" title={c.breaks.map((b) => `${b.after}→${b.before}`).join(", ")}>{c.breaks.length}</Badge> : 0}</td>
                    </tr>
                    {isOpen && (
                      <tr className="row-detail">
                        <td colSpan={CHAIN_COLUMNS}><ChainDetail c={c} analysis={a} /></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="small text-2" style={{ marginTop: 8 }}>
          {T.theBreaksCNDistance}
        </p>
      </Card>
      {!predicted && <AssembliesCard meta={a.meta} composition={comp} onImported={onAdded} />}
      {groups.length > 0 && (
        <Card title={T.ligandsAndHeteroatoms} icon="flask" sub={T.canBeTransferredToThe}>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>{T.group}</th><th>{T.class}</th><th className="num">{T.atoms}</th><th>{T.inTheModel}</th><th>{T.notes}</th></tr></thead>
              <tbody>
                {groups.map((l) => {
                  const cls = groupClass(l);
                  return (
                    <tr key={ligandKey(a.id, l)}>
                      <td className="mono nowrap"><b>{groupTitle(l)}</b></td>
                      <td><Badge tone={CLASS_TONE[cls]}>{l.label ?? CLASS_LABEL[cls]}</Badge></td>
                      <td className="num">{l.atoms}</td>
                      <td className="small nowrap">{!isTransferable(l) ? T.notTransferable : isDefault(l) ? T.chosenByDefault : T.optional}</td>
                      <td className="small">{[l.description, l.reason].filter(Boolean).join(" · ") || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {waters.length > 0 && (
        <Card title={T.watersBoundToTheStructure} icon="flask" sub={T.theyAreTransferredOnlyIf}>
          <p className="small text-2" style={{ marginTop: 0 }}>
            {T.withHBondsToThe(waters.length, waters.length === 1 ? T.water : T.waters, a.waters?.others ? T.otherSolvationWaters(a.waters.others) : "", suggestedWaters.length ? T.suggested(suggestedWaters.length) : T.noneSuggested)}
          </p>
          {suggestedWaters.length > 0 && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{T.water2}</th><th>{T.why}</th><th>{T.surroundings}</th></tr></thead>
                <tbody>
                  {suggestedWaters.map((w) => (
                    <tr key={ligandKey(a.id, w)}>
                      <td className="mono nowrap"><b>{groupTitle(w)}</b></td>
                      <td className="small">{w.why}</td>
                      <td className="small">{waterText(w)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
      {confirm && (
        <Confirm
          text={T.removeFromTheLibraryThe(a.id)}
          confirmLabel={T.remove}
          onCancel={() => setConfirm(false)}
          onConfirm={() => api.deleteTemplate(a.id).then(() => { setConfirm(false); toast.push(T.removed(a.id)); onDeleted(); }).catch(toast.error)}
        />
      )}
    </div>
  );
}

/** Tutti i metadati di un template della libreria (riga espansa). */
function LibraryRowDetail({ t }: { t: TemplateItem }) {
  const af = t.alphafold;
  const items: { label: string; value: string | number | null | undefined }[] = [
    { label: T.title, value: t.title },
    { label: T.method, value: t.method },
    t.predicted ? { label: T.meanPLDDT, value: plddtLabel(t.plddt_mean) } : { label: T.resolution, value: t.resolution ? `${fmtNum(t.resolution, 2)} Å` : null },
    { label: T.chains, value: t.chains?.join(", ") },
    { label: T.format, value: t.format.toUpperCase() },
    { label: T.size, value: fmtBytes(t.size) },
    { label: T.origin, value: t.source },
    { label: T.added, value: t.added_at ? fmtDate(t.added_at) : null },
    { label: T.predictor, value: t.predicted ? predictorTitle(t) : null },
    { label: "UniProt", value: af ? `${af.accession}${af.uniprot_start && af.uniprot_end ? T.residues4(af.uniprot_start, af.uniprot_end) : ""}` : null },
    { label: T.geneAndOrganism, value: af ? [af.gene, af.organism].filter(Boolean).join(" · ") : null },
    { label: T.alphaFoldDbVersion, value: af?.version ? `v${af.version}` : null },
    { label: T.biologicalAssembly, value: t.assembly ? T.of(t.assembly.assembly_id, t.assembly.source_id, t.assembly.oligomeric_details ? ` · ${t.assembly.oligomeric_details}` : "") : null },
  ];
  return <DetailGrid items={items.filter((it) => it.value !== null && it.value !== undefined && it.value !== "")} />;
}

export default function Templates() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const selected = params.get("id");
  // filtro per etichetta o preferiti nell'URL (?tag=); preferiti in cima all'elenco
  const labelFilter = parseFilterValue(params.get("tag"));
  const labelKey = filterValue(labelFilter);
  const setLabelFilter = (f: LabelFilter) => setParams((p) => {
    const next = new URLSearchParams(p);
    if (filterValue(f)) next.set("tag", filterValue(f));
    else next.delete("tag");
    return next;
  });
  const selectTemplate = (id: string) => setParams((p) => {
    const next = new URLSearchParams(p);
    next.set("id", id);
    return next;
  });
  const { data: rawList, reload, loading, setData } = useAsync<TemplateItem[]>(() => api.templates(filterParams(labelFilter)), [labelKey]);
  const list = rawList ? favoritesFirst(rawList) : rawList;
  const patchLabels = (l: EntityLabels) => {
    if (!rawList) return;
    const next = rawList.map((t) => (t.id === l.entity_id ? { ...t, tags: l.tags, favorite: l.favorite } : t));
    setData(next.filter((t) => t.id === selected || matchesFilter(t, labelFilter)));
  };
  const [pdbId, setPdbId] = useState("");
  const [format, setFormat] = useState("pdb");
  const [fetching, setFetching] = useState(false);
  const [accession, setAccession] = useState("");
  const [query, setQuery] = useState("");
  // cresce a ogni sostituzione di un template: il dettaglio dello stesso id si ridisegna da capo
  const [revision, setRevision] = useState(0);
  const open = useExpanded<string>();
  const accessionOk = isUniProtAccession(accession) || isAlphaFoldId(accession);
  const shown = list?.filter((t) => templateMatches(t, query)) ?? [];
  useEffect(() => {
    if (!selected && list?.length) setParams(labelKey ? { id: list[0].id, tag: labelKey } : { id: list[0].id }, { replace: true });
  }, [list, selected, setParams, labelKey]);

  const fetchPdb = async () => {
    setFetching(true);
    try {
      const t = await api.fetchTemplate(pdbId.trim(), format);
      toast.push(t.cached ? T.wasAlreadyInTheLibrary(t.id) : T.downloaded(t.id, t.format.toUpperCase()));
      setPdbId("");
      reload();
      selectTemplate(t.id);
    } catch (e) {
      toast.error(e);
    } finally {
      setFetching(false);
    }
  };
  const fetchAlphaFold = async () => {
    setFetching(true);
    try {
      const t = await api.fetchAlphaFold(normalizeAccession(accession));
      toast.push(t.cached ? T.wasAlreadyInTheLibrary(t.id) : T.downloadedFromAlphaFoldDb(t.id, plddtLabel(t.plddt_mean)));
      setAccession("");
      reload();
      selectTemplate(t.id);
    } catch (e) {
      toast.error(e);
    } finally {
      setFetching(false);
    }
  };
  // file caricato: con lo stesso id di un template in libreria si chiede se sostituirlo (useTemplateUpload)
  const { upload, busy: uploading, dialog: replaceDialog } = useTemplateUpload((t, replaced) => {
    toast.push(replaced ? T.replaced(t.id) : T.uploaded(t.id));
    reload();
    selectTemplate(t.id);
    if (replaced) setRevision((r) => r + 1); // stesso id: il dettaglio rilegge il file nuovo
  });
  const busy = fetching || uploading;
  return (
    <div className="page">
      <PageHead title={T.templateLibrary} lead={T.experimentalStructuresModelsPredictedBy} />
      <div className="split">
        <div className="stack">
          <Card title={T.addATemplate} icon="download">
            <div className="stack">
              <FormSection title={T.fromRcsbPdb} hint={T.experimentalStructure}>
                <div className="row">
                  <input className="input" style={{ flex: 1, textTransform: "uppercase" }} placeholder={T.pdbCodeEG1ubq} aria-label={T.pdbCode} maxLength={4} value={pdbId} onChange={(e) => setPdbId(e.target.value)} onKeyDown={(e) => e.key === "Enter" && pdbId.length === 4 && fetchPdb()} />
                  <select className="input" style={{ width: 90 }} value={format} onChange={(e) => setFormat(e.target.value)} aria-label={T.fileFormat}>
                    <option value="pdb">PDB</option>
                    <option value="cif">mmCIF</option>
                  </select>
                  <button className="btn btn-primary" disabled={pdbId.trim().length !== 4 || busy} onClick={fetchPdb}>{busy ? <Spinner /> : <Icon name="download" />} {T.download2}</button>
                </div>
              </FormSection>
              <FormSection title={T.fromAlphaFoldDb} hint={T.uniProtAccession}>
                <div className="row">
                  <input className="input" style={{ flex: 1, textTransform: "uppercase" }} placeholder={T.uniProtAccessionEGP69905} aria-label={T.uniProtAccession} maxLength={40} value={accession} onChange={(e) => setAccession(e.target.value)} onKeyDown={(e) => e.key === "Enter" && accessionOk && !busy && fetchAlphaFold()} />
                  <button className="btn" disabled={!accessionOk || busy} onClick={fetchAlphaFold}>{busy ? <Spinner /> : <Icon name="download" />} {T.download2}</button>
                </div>
                <span className="small text-2">
                  {T.predictedModelNotAnExperimentalStructure}
                  {accession.trim() && !accessionOk && <span style={{ color: "var(--err)" }}> {T.invalidAccessionUniProtKBFormatOr}</span>}
                </span>
              </FormSection>
              <FormSection title={T.fromAFile}>
                <DropZone accept=".pdb,.ent,.cif,.mmcif" onFile={upload} label={<>{T.dragAFile} <b>.pdb</b> {T.or} <b>.cif</b> {T.orClickMax50Mb}</>} />
              </FormSection>
            </div>
          </Card>
          <Card title={T.templatesInTheLibrary} icon="library" sub={list ? (query ? T.of2(shown.length, list.length) : String(list.length)) : ""}
            right={
              <>
                <input className="input input-sm wf-filter" style={{ width: 150 }} placeholder={T.search} aria-label={T.searchTheLibrary} value={query} onChange={(e) => setQuery(e.target.value)} />
                <LabelFilterSelect type="template" value={labelFilter} onChange={setLabelFilter} width={150} />
              </>
            }>
            {loading && !list ? <div className="empty"><Spinner label={T.loadingTheLibrary} /></div> : !list?.length ? (
              labelFilter.kind !== "all"
                ? <Empty icon="tag" title={T.noTemplatesWithThisFilter} />
                : <Empty icon="library" title={T.libraryEmpty}>{T.downloadATemplateFromRcsb}</Empty>
            ) : !shown.length ? (
              <Empty icon="search" title={T.noTemplateMatchesTheSearch}>{T.searchByCodeTitleMethod}</Empty>
            ) : (
              <div className="table-wrap" style={{ maxHeight: 560, overflowY: "auto" }}>
                <table className="table">
                  <thead>
                    <tr><th style={{ width: 34 }} aria-label={T.details} /><th>Template</th><th className="num">{T.quality}</th></tr>
                  </thead>
                  <tbody>
                    {shown.map((t) => {
                      const isOpen = open.has(t.id);
                      return (
                        <Fragment key={t.id}>
                          <tr className={`clickable ${t.id === selected ? "selected" : ""}${isOpen ? " row-open" : ""}`} aria-current={t.id === selected || undefined} {...rowActivate(() => selectTemplate(t.id))}>
                            <td><ExpandButton open={isOpen} onClick={() => open.toggle(t.id)} label={T.detailsOf(t.id)} /></td>
                            <td>
                              <FavoriteStar type="template" id={t.id} value={!!t.favorite} onChange={patchLabels} size={13} />{" "}
                              <b>{t.id}</b> <span className="tiny text-2">{t.format.toUpperCase()}</span>
                              {t.predicted && <> <Badge tone="warn" title={predictorTitle(t)}>{predictorBadge(t)}</Badge></>}
                              {t.assembly && <> <Badge tone="info" title={T.biologicalAssemblyOf(t.assembly.assembly_id, t.assembly.source_id)}>{T.assembly}</Badge></>}
                              <div className="tiny text-2 ellipsis" style={{ maxWidth: 230 }} title={t.title || t.source}>{t.title || t.source}</div>
                              <TagChips tags={t.tags} max={4} onPick={(tag) => setLabelFilter({ kind: "tag", tag })} />
                            </td>
                            <td className="num small nowrap">
                              {t.predicted
                                ? <span title={T.meanPLDDTConfidenceOfThe}><Badge tone={plddtTone(t.plddt_mean)}>pLDDT {fmtNum(t.plddt_mean ?? null, 1)}</Badge></span>
                                : t.resolution ? <Badge tone={resolutionTone(t.resolution)} title={resolutionNote(t.resolution)}>{fmtNum(t.resolution, 2)} Å</Badge> : "—"}
                              <div className="tiny text-2">{fmtBytes(t.size)} · {relTime(t.added_at)}</div>
                            </td>
                          </tr>
                          {isOpen && (
                            <tr className="row-detail">
                              <td colSpan={LIBRARY_COLUMNS}><LibraryRowDetail t={t} /></td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
        <div>
          {selected ? (
            <TemplateDetail key={`${selected}:${revision}`} id={selected} labels={itemLabels(list?.find((t) => t.id === selected))}
              onDeleted={() => { setParams(labelKey ? { tag: labelKey } : {}); reload(); }} onAdded={(id) => { reload(); setParams({ id }); }} onLabels={patchLabels} />
          ) : (
            <Card>
              <Empty icon="library" title={T.selectATemplate}>{T.chainsMissingResiduesLigandsAssemblies}</Empty>
            </Card>
          )}
        </div>
      </div>
      {replaceDialog}
    </div>
  );
}
