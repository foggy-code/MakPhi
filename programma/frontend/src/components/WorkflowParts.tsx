// Parti comuni delle pagine del flusso di lavoro (Sequenze, Libreria template, Ricerca template, procedura guidata,
// Editor PIR): metadati a chip, sezioni dei riquadri e dettaglio di un hit della ricerca (campi, punteggio con le sue
// componenti, allineamento).
import type { ReactNode } from "react";
import type { SearchHit } from "../api/types";
import { fmtEvalue, fmtInt, fmtNum } from "../lib/format";
import { rankBand, rankTone } from "../lib/templateRank";
import { rankContributions, toneColor } from "../lib/workflowView";
import { Icon } from "./Icon";
import { Badge, BarCell, DetailGrid, Disclosure } from "./ui";
import "../styles/sequences.css";
import { WORKFLOW_PARTS as T } from "../text/components/workflowParts";

const present = (v: ReactNode) => v !== null && v !== undefined && v !== "";

/** Metadati in evidenza come chip «etichetta valore»; le voci senza valore non compaiono. */
export function InfoChips({ items }: { items: { label: string; value: ReactNode; title?: string }[] }) {
  const shown = items.filter((it) => present(it.value));
  if (!shown.length) return null;
  return (
    <div className="wf-chips">
      {shown.map((it) => <span key={it.label} className="chip" title={it.title}>{it.label} <b>{it.value}</b></span>)}
    </div>
  );
}

/** Sezione di un riquadro: titolo piccolo, nota facoltativa e contenuto, separata dalla precedente. */
export function FormSection({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="wf-section">
      <div className="wf-section-head">
        <h4>{title}</h4>
        {hint && <span className="hint">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

// ---------------------------------------------------------------------------------- hit della ricerca
/** Tratto della query allineato dall'hit, colorato per copertura. */
export function HitCoverageBar({ hit, qlen }: { hit: SearchHit; qlen: number }) {
  const n = Math.max(1, qlen);
  const left = ((hit.query_start - 1) / n) * 100;
  const width = ((hit.query_end - hit.query_start + 1) / n) * 100;
  return (
    <div className="wf-coverage" title={T.residuesOfTheQuery(hit.query_start, hit.query_end)}>
      <div style={{ left: `${left}%`, width: `${width}%`, background: hit.coverage >= 80 ? "var(--ok)" : hit.coverage >= 50 ? "var(--accent)" : "var(--warn)" }} />
    </div>
  );
}

/** Allineamento locale query–template a righe di 80 colonne: «|» identici, «·» sostituzioni, spazio nei gap. */
export function HitAlignment({ hit }: { hit: SearchHit }) {
  if (!hit.query_aligned) return <p className="small text-2">{T.alignmentNotAvailableForThis}</p>;
  const mid = hit.query_aligned
    .split("")
    .map((c, i) => (c === hit.subject_aligned[i] ? "|" : c !== "-" && hit.subject_aligned[i] !== "-" ? "·" : " "))
    .join("");
  const name = hit.template_id.padEnd(9, " ").slice(0, 9);
  const rows = [];
  for (let i = 0; i < hit.query_aligned.length; i += 80) {
    rows.push(
      <div key={i} style={{ marginBottom: 8 }}>
        <div>Query    {hit.query_aligned.slice(i, i + 80)}</div>
        <div className="text-2">         {mid.slice(i, i + 80)}</div>
        <div>{name}{hit.subject_aligned.slice(i, i + 80)}</div>
      </div>,
    );
  }
  return (
    <div className="stack-sm">
      <pre className="seq-block" style={{ whiteSpace: "pre", wordBreak: "normal", maxHeight: 240 }}>{rows}</pre>
      <span className="tiny text-2">{T.identicalResiduesSubstitutionsSpaceGap(hit.query_start, hit.query_end, hit.subject_start, hit.subject_end)}</span>
    </div>
  );
}

/** Tutti i campi noti di un hit: struttura, statistiche dell'allineamento, modello predetto, collegamento esterno. */
export function HitFields({ hit, queryLength }: { hit: SearchHit; queryLength: number }) {
  const link = hit.predicted
    ? hit.uniprot_accession ? { href: `https://alphafold.ebi.ac.uk/entry/${encodeURIComponent(hit.uniprot_accession)}`, label: "AlphaFold DB" } : null
    : { href: `https://www.rcsb.org/structure/${encodeURIComponent(hit.pdb_id)}`, label: "RCSB PDB" };
  const items: { label: string; value: ReactNode }[] = [
    { label: T.structure, value: T.chain(hit.pdb_id, hit.chain) },
    { label: T.title, value: hit.title || hit.description },
    { label: T.organism, value: hit.organism },
    { label: T.method, value: hit.method },
    hit.predicted
      ? { label: T.meanPLDDT, value: hit.plddt !== null && hit.plddt !== undefined ? fmtNum(hit.plddt, 1) : null }
      : { label: T.resolution, value: hit.resolution ? `${fmtNum(hit.resolution, 2)} Å` : null },
    { label: "R-free", value: hit.rfree !== null && hit.rfree !== undefined ? fmtNum(hit.rfree, 3) : null },
    { label: T.release, value: hit.released },
    { label: T.oligomericState, value: hit.oligomeric_state ? `${hit.oligomeric_state}${hit.oligomeric_count ? T.chains(hit.oligomeric_count) : ""}` : null },
    { label: T.ligands, value: hit.ligands ? (hit.ligands.length ? hit.ligands.join(", ") : T.none) : null },
    { label: T.identity, value: `${fmtNum(hit.identity, 1)}%` },
    { label: T.positives, value: hit.positives !== null && hit.positives !== undefined ? `${fmtNum(hit.positives, 1)}%` : null },
    { label: T.queryCoverage, value: T.percentResiduesOf(fmtNum(hit.coverage, 1), hit.query_start, hit.query_end, queryLength) },
    { label: T.templateStretch, value: T.of(hit.subject_start, hit.subject_end, hit.subject_length) },
    { label: T.alignedLength, value: T.columns(fmtInt(hit.align_length)) },
    { label: "E-value", value: fmtEvalue(hit.evalue) },
    { label: "Bit score", value: fmtNum(hit.bitscore, 1) },
    { label: T.uniProtAccession, value: hit.uniprot_accession ? `${hit.uniprot_accession}${hit.uniprot_start && hit.uniprot_end ? T.residues(hit.uniprot_start, hit.uniprot_end) : ""}` : null },
    { label: T.modelVersion, value: hit.model_version ? `v${hit.model_version}` : null },
    { label: T.origin, value: hit.source },
  ];
  return (
    <div className="stack-sm">
      <h4>{T.templateData}</h4>
      <DetailGrid items={items.filter((it) => present(it.value))} />
      {link && (
        <a className="small" href={link.href} target="_blank" rel="noreferrer">
          {T.entryOn(link.label)} <Icon name="external" size={12} />
        </a>
      )}
    </div>
  );
}

/** Punteggio del template e sue componenti: punteggio, peso, punti nella media pesata, motivazione. */
export function RankBreakdown({ hit }: { hit: SearchHit }) {
  if (hit.rank_score === undefined) {
    return <p className="small text-2">{T.scoreNotAvailableSearchFrom}</p>;
  }
  return (
    <div className="stack-sm">
      <div className="row" style={{ gap: 8 }}>
        <h4>{T.score100(fmtNum(hit.rank_score, 1))}</h4>
        <Badge tone={rankTone(hit.rank_score)}>{T.band(hit.rank_band ?? rankBand(hit.rank_score))}</Badge>
        {hit.rank_twilight && <Badge tone="warn" title={T.identityBelowTheRost1999}>{T.twilightZone}</Badge>}
      </div>
      <div className="table-wrap">
        <table className="table wf-rank">
          <thead>
            <tr><th>{T.component}</th><th>{T.score}</th><th className="num">{T.weight}</th><th className="num">{T.points}</th></tr>
          </thead>
          <tbody>
            {rankContributions(hit.rank_reasons).map((r) => (
              <tr key={r.key}>
                <td><b>{r.label}</b><div className="tiny text-2">{r.text}</div></td>
                <td>
                  {r.score === null
                    ? <span className="small text-2">{r.weight > 0 ? T.notCounted : T.informative}</span>
                    : <BarCell value={r.score} tone={toneColor(rankTone(r.score))} label={fmtNum(r.score, 0)} />}
                </td>
                <td className="num">{fmtNum(r.weight, 0)}</td>
                <td className="num">{r.points === null ? "—" : fmtNum(r.points, 1)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr><td colSpan={3}>{T.weightedMeanOfTheCounted}</td><td className="num">{fmtNum(hit.rank_score, 1)}</td></tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

/** Dettaglio completo di un hit (riga espansa): campi e punteggio affiancati, allineamento, poi gli avvisi passati. */
export function HitPanel({ hit, queryLength, children }: { hit: SearchHit; queryLength: number; children?: ReactNode }) {
  return (
    <div className="stack">
      <div className="wf-hit">
        <HitFields hit={hit} queryLength={queryLength} />
        <RankBreakdown hit={hit} />
      </div>
      <Disclosure title={T.queryTemplateAlignment} extra={T.columnsIdentityPercent(fmtInt(hit.align_length), fmtNum(hit.identity, 1))} defaultOpen>
        <HitAlignment hit={hit} />
      </Disclosure>
      {children}
    </div>
  );
}
