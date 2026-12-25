import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { CoverageCheck, EntityLabels, InterProDomain, Sequence, SequenceAnalysis, UniProtEntry, UniProtHit } from "../api/types";
import { FeatureMap, SSStrip, StackBar, type Track } from "../components/charts";
import { SequenceFileButton } from "../components/FileLoad";
import { Icon } from "../components/Icon";
import { FavoriteStar, LabelEditor, TagChips } from "../components/Labels";
import { Alert, Badge, BarCell, Card, Confirm, CopyButton, DetailGrid, Disclosure, Empty, PageHead, rowActivate, Spinner, Stat, Tabs } from "../components/ui";
import { InfoChips } from "../components/WorkflowParts";
import { sequenceAccession } from "../lib/alphafold";
import { useProject, useToast } from "../lib/context";
import { disorderSummary, featureTracks, lowComplexitySummary, span } from "../lib/disorder";
import { fmtInt, fmtNum, relTime, wrapSequence } from "../lib/format";
import { recordsToFasta } from "../lib/files";
import { useAsync } from "../lib/hooks";
import { itemLabels } from "../lib/tags";
import { compositionParts, compositionRows, numberedSequence, ssLabel, ssParts, uniprotCommentLabel } from "../lib/workflowView";
import { SEQUENCES as T } from "../text/pages/sequences";

// colori dai token del tema (styles/sequences.css e styles.css): ≥ 3:1 sui pannelli anche nel tema chiaro
const FEATURE_GROUPS: { label: string; types: string[]; color: string }[] = [
  { label: T.chainPeptide, types: ["Chain", "Peptide", "Propeptide", "Signal", "Transit peptide"], color: "var(--trk-chain)" },
  { label: T.domainsAndRegions, types: ["Domain", "Region", "Repeat", "Zinc finger", "Motif", "Coiled coil"], color: "var(--trk-region)" },
  { label: T.sites, types: ["Active site", "Binding site", "Site", "Metal binding"], color: "var(--trk-site)" },
  { label: T.helicesExperimental, types: ["Helix"], color: "var(--helix)" },
  { label: T.strands, types: ["Beta strand"], color: "var(--strand)" },
  { label: T.disulfideBridges, types: ["Disulfide bond"], color: "var(--trk-disulfide)" },
  { label: T.modifications, types: ["Modified residue", "Glycosylation", "Lipidation", "Cross-link"], color: "var(--trk-mod)" },
];

/** da quante sequenze l'elenco del progetto mostra il filtro */
const FILTER_FROM = 6;

function parseChains(chains: string): { start: number; end: number } | null {
  const m = chains.match(/=(\d+)-(\d+)/);
  return m ? { start: Number(m[1]), end: Number(m[2]) } : null;
}

export function uniprotTracks(entry: UniProtEntry, domains: InterProDomain[] | null): Track[] {
  const tracks: Track[] = [];
  for (const g of FEATURE_GROUPS) {
    const items = entry.features.filter((f) => g.types.includes(f.type)).map((f) => ({ start: f.start, end: f.end, title: `${f.type}${f.description ? ": " + f.description : ""}${f.ligand ? " (" + f.ligand + ")" : ""}` }));
    if (items.length) tracks.push({ label: g.label, color: g.color, items });
  }
  if (domains?.length) {
    tracks.push({ label: "InterPro", color: "var(--trk-domain)", items: domains.flatMap((d) => d.locations.map((l) => ({ start: l.start, end: l.end, title: `${d.name} (${d.accession}, ${d.type})` }))) });
  }
  const pdb = entry.pdb.map((p) => ({ ...p, range: parseChains(p.chains) })).filter((p) => p.range).slice(0, 12);
  pdb.forEach((p) => tracks.push({ label: `PDB ${p.id}${p.resolution ? ` ${p.resolution} Å` : ""}`, color: "var(--trk-pdb)", items: [{ start: p.range!.start, end: p.range!.end, title: `${p.id} ${p.method} ${p.chains}` }] }));
  return tracks;
}

/** Regioni del bersaglio in tabella: disordine, bassa complessità e domini, con i valori di ciascuna. */
function RegionTable({ check }: { check: CoverageCheck }) {
  const dis = check.disorder;
  if (!dis) return null;
  const domains = check.domains_info?.available ? check.domains : [];
  const rows = [
    ...dis.regions.map((r) => ({ kind: T.disorder, start: r.start, end: r.end, length: r.length, detail: T.meanFoldIndexResiduesBelow0(fmtNum(r.mean_score, 2), r.disordered) })),
    ...dis.low_complexity.regions.map((r) => ({ kind: T.lowComplexity, start: r.start, end: r.end, length: r.length, detail: T.mostFrequentLetters(r.composition) })),
    ...domains.map((d) => ({ kind: T.domain, start: d.start, end: d.end, length: d.end - d.start + 1, detail: `${d.name} (${d.accession}, ${d.type})` })),
  ].sort((a, b) => a.start - b.start);
  if (!rows.length) return <p>{T.noLongDisorderedRegionLow}</p>;
  return (
    <div className="table-wrap" style={{ maxHeight: 300, overflowY: "auto" }}>
      <table className="table">
        <thead><tr><th>{T.type}</th><th>{T.residues}</th><th className="num">{T.length}</th><th>{T.details}</th></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td className="nowrap">{r.kind}</td>
              <td className="nowrap">{span(r.start, r.end)}</td>
              <td className="num">{r.length}</td>
              <td className="small">{r.detail}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Proprietà fisico-chimiche (ProtParam di Biopython): quattro valori con spiegazione e soglie, il resto a scomparsa. */
function Properties({ p }: { p: NonNullable<SequenceAnalysis["properties"]> }) {
  const unstable = p.instability_index > 40;
  return (
    <div className="stack-sm">
      <div className="grid grid-4">
        <Stat label={T.mass} value={<>{fmtNum(p.molecular_weight / 1000, 2)}<small> kDa</small></>} note={`${fmtInt(Math.round(p.molecular_weight))} Da`}
          detail={T.averageMassFromTheComposition} />
        <Stat label={T.isoelectricPoint} value={fmtNum(p.isoelectric_point, 2)} note={T.theoreticalPI}
          detail={T.pHAtWhichTheNet} />
        <Stat label="GRAVY" value={fmtNum(p.gravy, 3)} note={p.gravy > 0 ? T.hydrophobic : T.hydrophilic}
          detail={T.meanKyteAndDoolittleHydropathy} />
        <Stat label={T.instabilityIndex} value={fmtNum(p.instability_index, 1)} note={unstable ? T.unstableInVitro40 : T.stable40} tone={unstable ? "warn" : "ok"}
          detail={T.guruprasadEtAl1990From} />
      </div>
      <Disclosure title={T.otherPhysicochemicalProperties} extra="ProtParam (Biopython)">
        <DetailGrid items={[
          { label: T.aromaticity, value: `${fmtNum(p.aromaticity * 100, 1)}% (F, W, Y; Lobry 1994)` },
          { label: T.extinctionCoefficientAt280Nm, value: T.reducedCysteines(fmtInt(p.extinction_coefficient)) },
          { label: T.n01PercentAbsorbance1, value: p.molecular_weight ? fmtNum(p.extinction_coefficient / p.molecular_weight, 3) : "—" },
          { label: T.residuesWithAPropensityFor, value: `${fmtNum(p.propensity.helix * 100, 1)}% (V, I, Y, F, W, L)` },
          { label: T.forTurns, value: `${fmtNum(p.propensity.turn * 100, 1)}% (N, P, G, S)` },
          { label: T.forStrand, value: `${fmtNum(p.propensity.sheet * 100, 1)}% (E, M, A, L)` },
        ]} />
      </Disclosure>
    </div>
  );
}

function SequenceDetail({ seq, onLabels }: { seq: Sequence; onLabels: (l: EntityLabels) => void }) {
  const navigate = useNavigate();
  const { data: analysis, error } = useAsync<SequenceAnalysis>(() => api.analyzeSequence(seq.sequence), [seq.id]);
  const accession = (seq.meta?.accession as string) || "";
  const { data: entry } = useAsync<UniProtEntry | null>(() => (accession ? api.uniprot(accession) : Promise.resolve(null)), [accession]);
  const { data: domains } = useAsync<InterProDomain[] | null>(() => (accession ? api.uniprotDomains(accession).catch(() => []) : Promise.resolve(null)), [accession]);
  // disordine, bassa complessità e domini riportati sulla sequenza (F5.5); domini solo con l'accessione UniProt
  const protein = analysis?.kind === "protein";
  const { data: features, error: featuresError } = useAsync<CoverageCheck | null>(
    () => (protein ? api.coverage({ sequence: seq.sequence, accession: sequenceAccession(seq) || null }) : Promise.resolve(null)), [seq.id, protein]);
  const p = analysis?.properties;
  const pred = analysis?.secondary_prediction;
  const dis = features?.disorder;
  const composition = useMemo(() => (p ? compositionRows(p.composition, seq.length) : []), [p, seq.length]);
  const meta = seq.meta ?? {};
  const reviewed = meta.reviewed === true ? T.swissProtReviewed : meta.reviewed === false ? T.trEMBLUnreviewed : null;
  return (
    <div className="stack">
      <Card
        title={seq.name}
        icon="dna"
        sub={T.residues2(fmtInt(seq.length), seq.source, accession ? ` · ${accession}` : "")}
        right={
          <>
            <CopyButton text={`>${seq.name}\n${wrapSequence(seq.sequence)}\n`} label={T.copyFasta} />
            <button className="btn btn-sm btn-primary" onClick={() => navigate(`/search?seq=${seq.id}`)}>
              <Icon name="search" size={14} /> {T.searchTemplates}
            </button>
            <button className="btn btn-sm" onClick={() => navigate(`/modeling?seq=${seq.id}`)}>
              <Icon name="cube" size={14} /> {T.model}
            </button>
          </>
        }
      >
        <div className="stack-sm">
          <LabelEditor key={seq.id} type="sequence" id={seq.id} initial={itemLabels(seq)} onChange={onLabels} />
          <InfoChips items={[
            { label: T.length, value: `${fmtInt(seq.length)} aa` },
            { label: T.type, value: analysis ? (protein ? T.protein : analysis.kind) : null },
            { label: T.protein2, value: typeof meta.protein === "string" ? meta.protein : null },
            { label: T.organism, value: typeof meta.organism === "string" ? meta.organism : null },
            { label: "UniProtKB", value: reviewed },
            { label: T.added, value: relTime(seq.created_at), title: seq.created_at },
          ]} />
          <pre className="seq-block wf-numbered" aria-label={T.sequenceOf(seq.name)}>{numberedSequence(seq.sequence)}</pre>
        </div>
      </Card>
      {error && <Alert tone="err">{error.message}</Alert>}
      {!analysis && !error && <p className="small text-2 row" style={{ gap: 8 }}><Spinner /> {T.analyzingTheSequence}</p>}
      {p && <Properties p={p} />}
      {featuresError && <Alert tone="warn">{T.disorderAndDomainsNotAvailable(featuresError.message)}</Alert>}
      {dis && features && (
        <Card title={T.disorderLowComplexityAndDomains} icon="activity"
          sub={`${dis.method} · ${dis.low_complexity.method} · ${features.domains_info?.available ? T.domains(features.domains_info.source) : T.domainsNotKnown}`}>
          <div className="stack">
            <FeatureMap
              length={dis.length}
              tracks={featureTracks({ disorder: dis, domains: features.domains_info?.available ? features.domains : null, gor: pred?.segments })}
              title={T.disorderAndDomains}
              titleHidden
              subtitle={T.residues3(seq.name, dis.length)}
              filename={`${seq.name}_disorder_domains`}
            />
            <p className="small text-2">{disorderSummary(dis)} {lowComplexitySummary(dis)}</p>
            <p className="small text-2">
              {T.longDisorderedRegionsAndDomains(features.domains_info?.note ? ` ${features.domains_info.note}` : "")}
            </p>
            <Disclosure title={T.predictedRegions} extra={T.disorderedLowComplexity(dis.regions.length, dis.low_complexity.regions.length)}>
              <RegionTable check={features} />
            </Disclosure>
            <Disclosure title={T.methodsAndLimits}>
              <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>
                <li>{T.foldIndexWindowOfResiduesBelow(dis.scale.formula, dis.params.window, dis.params.min_region, dis.params.max_gap)}</li>
                <li>{T.segWindowK1AndK2(dis.low_complexity.params.window, fmtNum(dis.low_complexity.params.k1, 1), fmtNum(dis.low_complexity.params.k2, 1))}</li>
                {dis.limits.map((l) => <li key={l}>{l}</li>)}
              </ul>
            </Disclosure>
          </div>
        </Card>
      )}
      {pred && (
        <Card title={T.predictedSecondaryStructure} icon="layers" sub={pred.method} collapsible storageKey="sequences.ss">
          <div className="stack">
            <div className="stack-sm">
              <span className="small text-2">{T.alongTheSequence}</span>
              <SSStrip ss3={pred.prediction} />
            </div>
            <StackBar parts={ssParts(pred.prediction)} title={T.compositionOfThePredictedSecondary} titleHidden subtitle={T.percentOfTheResidues(seq.name)}
              filename={`${seq.name}_predicted_secondary_structure`} />
            {pred.segments.length > 0 && (
              <Disclosure title={T.predictedSegments} extra={pred.segments.length}>
                <div className="table-wrap" style={{ maxHeight: 280, overflowY: "auto" }}>
                  <table className="table">
                    <thead><tr><th>{T.type}</th><th>{T.residues}</th><th className="num">{T.length}</th></tr></thead>
                    <tbody>
                      {pred.segments.map((s) => (
                        <tr key={`${s.type}${s.start}`}>
                          <td>{ssLabel(s.type === "helix" ? "H" : "E")}</td>
                          <td>{span(s.start, s.end)}</td>
                          <td className="num">{s.end - s.start + 1}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Disclosure>
            )}
            <p className="small text-2">{T.heuristicPredictionFromTheSequence}</p>
          </div>
        </Card>
      )}
      {entry && <UniProtCard entry={entry} domains={domains ?? null} />}
      {p && (
        <Card title={T.aminoAcidComposition} icon="grid" collapsible storageKey="sequences.composition">
          <div className="stack">
            <StackBar parts={compositionParts(p.composition, seq.length)} title={T.compositionInAminoAcids} titleHidden subtitle={T.classesOfResiduesPercentOf(seq.name)}
              filename={`${seq.name}_composition`} />
            <Disclosure title={T.compositionPerResidue} extra={T.n20StandardAminoAcids}>
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>{T.residue}</th><th>{T.class}</th><th className="num">{T.count}</th><th>{T.frequency}</th></tr></thead>
                  <tbody>
                    {composition.map((r) => (
                      <tr key={r.letter}>
                        <td className="nowrap"><b className="mono">{r.letter}</b> {r.name}</td>
                        <td className="small">{r.group}</td>
                        <td className="num">{r.count}</td>
                        <td><BarCell value={r.pct} max={Math.max(1, composition[0]?.pct ?? 1)} tone="var(--accent)" label={`${fmtNum(r.pct, 1)}%`} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Disclosure>
          </div>
        </Card>
      )}
    </div>
  );
}

/** Voce UniProtKB: dati principali, mappa delle feature, funzione e, a scomparsa, commenti, strutture, parole chiave e GO. */
function UniProtCard({ entry, domains }: { entry: UniProtEntry; domains: InterProDomain[] | null }) {
  const comments = Object.entries(entry.comments).filter(([type]) => type !== "FUNCTION");
  return (
    <Card title={T.uniProtAnnotations} icon="library" sub={`${entry.protein_name} · ${entry.organism}`} collapsible storageKey="sequences.uniprot"
      right={<a className="btn btn-sm btn-ghost" href={`https://www.uniprot.org/uniprotkb/${entry.accession}`} target="_blank" rel="noreferrer">UniProt <Icon name="external" size={13} /></a>}>
      <div className="stack">
        <DetailGrid items={[
          { label: T.accession, value: <>{entry.accession} {entry.reviewed ? <Badge tone="ok" title={T.swissProtReviewed}>SP</Badge> : <Badge title={T.trEMBLUnreviewed}>TrEMBL</Badge>}</> },
          { label: T.entryName, value: entry.entry_name || "—" },
          { label: T.genes, value: entry.genes.join(", ") || "—" },
          { label: T.organism, value: `${entry.organism}${entry.taxonomy_id ? ` (taxon ${entry.taxonomy_id})` : ""}` },
          { label: T.existence, value: entry.existence || "—" },
          { label: T.length, value: `${fmtInt(entry.length)} aa${entry.mass ? ` · ${fmtNum(entry.mass / 1000, 2)} kDa` : ""}` },
        ]} />
        <FeatureMap length={entry.length} tracks={uniprotTracks(entry, domains)} title={T.uniProtFeatures} subtitle={T.residues4(entry.accession, fmtInt(entry.length))}
          filename={`${entry.accession}_uniprot_features`} />
        {entry.comments.FUNCTION && <p className="small text-2"><b>{T.function}</b> {entry.comments.FUNCTION.join(" ")}</p>}
        {comments.length > 0 && (
          <Disclosure title={T.otherAnnotations} extra={comments.map(([type]) => uniprotCommentLabel(type)).join(" · ")}>
            <div className="stack-sm">
              {comments.map(([type, texts]) => (
                <div key={type}>
                  <h4>{uniprotCommentLabel(type)}</h4>
                  {texts.map((t, i) => <p key={i} style={{ marginTop: 3 }}>{t}</p>)}
                </div>
              ))}
            </div>
          </Disclosure>
        )}
        {entry.pdb.length > 0 && (
          <Disclosure title={T.experimentalStructures} extra={T.inThePdbByResolution(entry.pdb.length)} defaultOpen={entry.pdb.length <= 10}>
            <div className="table-wrap" style={{ maxHeight: 300, overflowY: "auto" }}>
              <table className="table">
                <thead><tr><th>PDB</th><th>{T.method}</th><th className="num">{T.resolution}</th><th>{T.chains}</th></tr></thead>
                <tbody>
                  {entry.pdb.map((r) => (
                    <tr key={r.id}>
                      <td className="nowrap">
                        <a href={`https://www.rcsb.org/structure/${encodeURIComponent(r.id)}`} target="_blank" rel="noreferrer"><b>{r.id}</b> <Icon name="external" size={11} /></a>
                      </td>
                      <td className="small">{r.method || "—"}</td>
                      <td className="num">{r.resolution ? `${fmtNum(r.resolution, 2)} Å` : "—"}</td>
                      <td className="small mono">{r.chains || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Disclosure>
        )}
        {entry.keywords.length > 0 && (
          <Disclosure title={T.keywords} extra={entry.keywords.length}>
            <div className="row" style={{ gap: 6 }}>{entry.keywords.map((k) => <span key={k} className="chip">{k}</span>)}</div>
          </Disclosure>
        )}
        {entry.go.length > 0 && (
          <Disclosure title="Gene Ontology" extra={entry.go.length}>
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 2 }}>
              {entry.go.map((g) => <li key={g.id}><span className="mono">{g.id}</span> {g.term}</li>)}
            </ul>
          </Disclosure>
        )}
      </div>
    </Card>
  );
}

function UniProtImport({ onAdded }: { onAdded: () => void }) {
  const { projectId } = useProject();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<UniProtHit[] | null>(null);
  const [entry, setEntry] = useState<UniProtEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const search = async () => {
    setBusy(true);
    setEntry(null);
    try {
      const looksLikeAcc = /^[A-Z0-9]{6,10}$/i.test(q.trim());
      if (looksLikeAcc) {
        setEntry(await api.uniprot(q.trim().toUpperCase()));
        setHits(null);
      } else setHits(await api.uniprotSearch(q));
    } catch (e) {
      toast.error(e);
    } finally {
      setBusy(false);
    }
  };
  const add = async () => {
    if (!entry || !projectId) return;
    try {
      await api.addSequence(projectId, entry.entry_name || entry.accession, entry.sequence, "uniprot", { accession: entry.accession, reviewed: entry.reviewed, protein: entry.protein_name, organism: entry.organism });
      toast.push(T.addedToTheProject(entry.accession));
      onAdded();
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <div className="stack">
      <div className="row">
        <input className="input" style={{ flex: 1 }} placeholder={T.accessionP02144OrNameGene} aria-label={T.searchUniProtKB} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && q.trim() && search()} />
        <button className="btn btn-primary" disabled={!q.trim() || busy} onClick={search}>{busy ? <Spinner /> : <Icon name="search" />} {T.search}</button>
      </div>
      {hits && (
        <div className="table-wrap" style={{ maxHeight: 280, overflowY: "auto" }}>
          <table className="table">
            <thead><tr><th>Accession</th><th>{T.protein2}</th><th>{T.organism}</th><th className="num">aa</th></tr></thead>
            <tbody>
              {hits.map((h) => (
                <tr key={h.accession} className={`clickable${entry?.accession === h.accession ? " selected" : ""}`} aria-current={entry?.accession === h.accession || undefined}
                  {...rowActivate(() => api.uniprot(h.accession).then(setEntry).catch(toast.error))}>
                  <td className="nowrap">{h.accession} {h.reviewed && <Badge tone="ok" title={T.swissProtReviewed}>SP</Badge>}</td>
                  <td>{h.protein_name}<div className="tiny text-2">{h.genes.join(", ")}</div></td>
                  <td className="small">{h.organism}</td>
                  <td className="num">{h.length}</td>
                </tr>
              ))}
              {!hits.length && <tr><td colSpan={4} className="text-2">{T.noResults}</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {entry && (
        <div className="card flat stack-sm">
          <div className="row">
            <b>{entry.protein_name}</b>
            <Badge tone={entry.reviewed ? "ok" : undefined}>{entry.accession}</Badge>
            <button className="btn btn-primary btn-sm right" disabled={!projectId} onClick={add}><Icon name="plus" size={14} /> {T.addToTheProject}</button>
          </div>
          <InfoChips items={[
            { label: T.organism, value: entry.organism },
            { label: T.length, value: `${fmtInt(entry.length)} aa` },
            { label: T.pdbStructures, value: entry.pdb.length },
            { label: T.genes, value: entry.genes.join(", ") },
          ]} />
          {entry.comments.FUNCTION && <p className="small text-2">{entry.comments.FUNCTION[0].slice(0, 400)}{entry.comments.FUNCTION[0].length > 400 ? "…" : ""}</p>}
        </div>
      )}
    </div>
  );
}

export default function Sequences() {
  const { projectId, reload: reloadProjects } = useProject();
  const toast = useToast();
  const { data: seqs, reload, loading, setData } = useAsync<Sequence[]>(() => (projectId ? api.sequences(projectId) : Promise.resolve([])), [projectId]);
  // `?id=` (ricerca globale, link) sceglie la sequenza appena l'elenco del suo progetto è caricato
  const [params, setParams] = useSearchParams();
  const wanted = params.get("id");
  const [selected, setSelected] = useState<string | null>(wanted);
  const [tab, setTab] = useState<"fasta" | "uniprot">("fasta");
  const [fasta, setFasta] = useState("");
  const [filter, setFilter] = useState("");
  const [toDelete, setToDelete] = useState<Sequence | null>(null);
  useEffect(() => {
    if (!seqs) return;
    if (wanted) {
      if (seqs.some((s) => s.id === wanted)) {
        setSelected(wanted);
        setParams({}, { replace: true });
        return;
      }
      if (loading) return; // l'elenco del progetto giusto sta ancora arrivando
      setParams({}, { replace: true }); // sequenza non trovata (eliminata, link vecchio)
    }
    if (seqs.length && !seqs.some((s) => s.id === selected)) setSelected(seqs[seqs.length - 1].id);
  }, [seqs, selected, wanted, loading, setParams]);
  const patchLabels = (l: EntityLabels) => setData((seqs ?? []).map((s) => (s.id === l.entity_id ? { ...s, tags: l.tags, favorite: l.favorite } : s)));
  const current = seqs?.find((s) => s.id === selected) ?? null;
  // il filtro vale solo finché il suo campo è visibile (sotto la soglia non si potrebbe più cancellare)
  const filterable = !!seqs && seqs.length >= FILTER_FROM;
  const q = filterable ? filter.trim().toLowerCase() : "";
  const shown = seqs?.filter((s) => !q || `${s.name} ${s.source} ${(s.tags ?? []).join(" ")} ${String(s.meta?.accession ?? "")}`.toLowerCase().includes(q)) ?? [];
  const afterChange = () => {
    reload();
    reloadProjects();
  };
  const importFasta = async () => {
    if (!projectId) return;
    try {
      const text = fasta.trim().startsWith(">") ? fasta : `>seq${(seqs?.length ?? 0) + 1}\n${fasta}`;
      const added = await api.importFasta(projectId, text);
      toast.push(T.text(added.length, added.length === 1 ? T.sequenceAdded : T.sequencesAdded));
      setFasta("");
      afterChange();
      setSelected(added[added.length - 1].id);
    } catch (e) {
      toast.error(e);
    }
  };
  return (
    <div className="page">
      <PageHead title={T.sequences} lead={T.theTargetSequencesOfThe} />
      <div className="split">
        <div className="stack">
          <Card title={T.add} icon="plus">
            <Tabs value={tab} onChange={setTab} tabs={[{ value: "fasta", label: T.fastaText }, { value: "uniprot", label: "UniProt" }]} />
            {tab === "fasta" ? (
              <div className="stack-sm">
                <textarea className="input" rows={7} value={fasta} onChange={(e) => setFasta(e.target.value)} aria-label={T.sequencesInFastaOrText}
                  placeholder={T.nameDescriptionMktayiakqrqisfvkshfsrqSeveralRecords} />
                <div className="row">
                  <button className="btn btn-primary" disabled={!fasta.trim()} onClick={importFasta}><Icon name="plus" /> {T.import}</button>
                  <SequenceFileButton onLoaded={(parsed) => setFasta(recordsToFasta(parsed.records))}>{T.loadFromAFile}</SequenceFileButton>
                </div>
                <span className="small text-2">{T.fastaGenBankUniProtPirClustal}</span>
              </div>
            ) : (
              <UniProtImport onAdded={afterChange} />
            )}
          </Card>
          <Card title={T.projectSequences} icon="dna" sub={seqs ? `${seqs.length}` : ""}
            right={filterable ? <input className="input input-sm wf-filter" placeholder={T.filterNameTag} aria-label={T.filterTheSequences} value={filter} onChange={(e) => setFilter(e.target.value)} /> : undefined}>
            {loading && !seqs ? <div className="empty"><Spinner label={T.loadingTheSequences} /></div> : !seqs?.length ? (
              <Empty icon="dna" title={T.noSequences}>{T.importASequenceOrUse}</Empty>
            ) : !shown.length ? (
              <Empty icon="search" title={T.noSequenceMatchesTheFilter} />
            ) : (
              <div className="table-wrap" style={{ maxHeight: 520, overflowY: "auto" }}>
                <table className="table">
                  <tbody>
                    {shown.map((s) => (
                      <tr key={s.id} className={`clickable ${s.id === selected ? "selected" : ""}`} aria-current={s.id === selected || undefined} {...rowActivate(() => setSelected(s.id))}>
                        <td style={{ width: 30 }}><FavoriteStar type="sequence" id={s.id} value={!!s.favorite} onChange={patchLabels} size={13} /></td>
                        <td><b>{s.name}</b> <TagChips tags={s.tags} max={3} /><div className="tiny text-2">{s.source} · {relTime(s.created_at)}</div></td>
                        <td className="num nowrap">{fmtInt(s.length)} aa</td>
                        <td style={{ width: 36 }}>
                          <button className="btn btn-ghost btn-icon" onClick={(e) => { e.stopPropagation(); setToDelete(s); }} aria-label={T.delete(s.name)} title={T.delete2}>
                            <Icon name="trash" size={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
        <div>
          {current ? <SequenceDetail seq={current} onLabels={patchLabels} /> : (
            <Card>
              <Empty icon="dna" title={T.selectOrImportASequence}>{T.propertiesDisorderPredictedSecondaryStructure}</Empty>
            </Card>
          )}
        </div>
      </div>
      {toDelete && projectId && (
        <Confirm
          text={T.deleteTheSequenceTheJobs(toDelete.name)}
          confirmLabel={T.delete2}
          onCancel={() => setToDelete(null)}
          onConfirm={() => api.deleteSequence(projectId, toDelete.id).then(() => { setToDelete(null); afterChange(); }).catch(toast.error)}
        />
      )}
    </div>
  );
}
