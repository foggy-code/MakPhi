import { Fragment } from "react";
import type { ConsensusMethod, ConsensusRegion, ConsensusResult, QualityReport, ResidueRow } from "../../api/types";
import { fmtNum, plural } from "../../lib/format";
import { consensusPredictorNote } from "../../lib/predict";
import { BAND_TONE, methodContribution, scaleText, totalWeight } from "../../lib/qualityView";
import { SIGNAL_LABEL, type ResidueRef } from "../../lib/residueColoring";
import { ConsensusTracks } from "../charts";
import { Icon } from "../Icon";
import { Alert, Badge, BarCell, Card, DetailGrid, Disclosure, ExpandAll, ExpandButton, Stat, useExpanded } from "../ui";
import { CONSENSUS_PANEL as T } from "../../text/components/quality";

function fmtRaw(m: ConsensusMethod): string {
  if (m.key === "grade") return `${fmtNum(m.raw, 1)}/100`;
  if (m.key === "procheck") return `${fmtNum(m.raw, 1)}%`;
  return fmtNum(m.raw, 2);
}

const COLUMNS = 7;

/** Consenso tra i metodi: punteggio, metodi con scala e fonte, discordanze, regioni e segnalazioni per residuo. */
export function ConsensusPanel({ report, consensus, error, selected, onSelect, onRegion }: {
  report: QualityReport;
  consensus: ConsensusResult | null;
  error: string | null;
  selected: ResidueRef | null;
  onSelect: (r: ResidueRow) => void;
  onRegion: (region: ConsensusRegion) => void;
}) {
  const open = useExpanded<string>();
  if (!consensus) {
    return error ? <Card title={T.consensusBetweenTheMethods} icon="layers"><Alert tone="warn">{error}</Alert></Card> : null;
  }
  const c = consensus;
  const weights = totalWeight(c);
  const predictor = consensusPredictorNote(c);
  const allOpen = c.methods.length > 0 && c.methods.every((m) => open.has(m.key));
  return (
    <Card title={T.consensusBetweenTheMethods} icon="layers" sub={T.scalesAndWeightsDeclaredIn}
      right={c.band && <Badge tone={BAND_TONE[c.band]}>{T.band(c.band)}</Badge>}>
      <div className="stack">
        {error && <Alert tone="warn">{error}</Alert>}
        <div className="quality-consensus-top">
          <Stat
            label={T.consensusScore}
            value={<>{fmtNum(c.score, 0)}<small>/100</small></>}
            tone={c.band ? BAND_TONE[c.band] : undefined}
            verdict={c.band ? T.band(c.band) : undefined}
            note={T.ofMethodsGood70Poor(c.methods_used, c.methods_total)}
            detail={(
              <>
                <span>{T.weightedMeanNormalizedWeightWeights(fmtNum(c.score, 1))}</span>
                <DetailGrid items={c.methods.map((m) => ({ label: m.label, value: T.points(fmtNum(m.normalized, 0), fmtNum(m.weight, 2), fmtNum(methodContribution(c, m), 1)) }))} />
              </>
            )}
          />
          <p className="small text-2">
            {T.eachMethodIsBroughtTo}
          </p>
        </div>
        <div className="stack-sm">
          <div className="row">
            <h4>{T.methods(c.methods.length)}</h4>
            {c.methods.length > 0 && (
              <ExpandAll noun={T.methods2} className="right" allOpen={allOpen} onExpand={() => open.expandAll(c.methods.map((m) => m.key))} onCollapse={open.collapseAll} />
            )}
          </div>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 34 }} aria-label={T.details} />
                  <th>{T.method}</th><th className="num">{T.value}</th><th>{T.normalized}</th><th className="num">{T.weight}</th><th className="num">{T.contribution}</th><th>{T.band2}</th>
                </tr>
              </thead>
              <tbody>
                {c.methods.map((m) => {
                  const isOpen = open.has(m.key);
                  return (
                    <Fragment key={m.key}>
                      <tr className={`clickable${isOpen ? " row-open" : ""}`} onClick={() => open.toggle(m.key)}>
                        <td><ExpandButton open={isOpen} onClick={() => open.toggle(m.key)} label={T.detailsOf(m.label)} /></td>
                        <td><b>{m.label}</b><div className="tiny text-2">{m.measures}</div></td>
                        <td className="num nowrap">{fmtRaw(m)}</td>
                        <td><BarCell value={m.normalized} label={fmtNum(m.normalized, 0)} /></td>
                        <td className="num">{fmtNum(m.weight, 2)}</td>
                        <td className="num" title={T.pointsGivenToTheConsensus}>{fmtNum(methodContribution(c, m), 1)}</td>
                        <td><Badge tone={BAND_TONE[m.band]}>{m.band}</Badge></td>
                      </tr>
                      {isOpen && (
                        <tr className="row-detail">
                          <td colSpan={COLUMNS}>
                            <DetailGrid items={[
                              { label: T.measure, value: m.measures },
                              { label: T.rawValue, value: fmtRaw(m) },
                              { label: T.scaleRawScore, value: T.linearBetweenThePoints(scaleText(m)) },
                              { label: T.weight, value: T.outOfPercent(fmtNum(m.weight, 2), fmtNum(weights, 2), fmtNum(weights ? (100 * m.weight) / weights : 0, 0)) },
                              { label: T.contributionToTheConsensus, value: T.pointsOutOf(fmtNum(methodContribution(c, m), 1), fmtNum(c.score, 1)) },
                              { label: T.source, value: m.source },
                            ]} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
          {c.missing.length > 0 && (
            <Disclosure title={T.methodsNotAvailable} extra={c.missing.map((m) => m.label).join(", ")}>
              <ul className="quality-list">
                {c.missing.map((m) => <li key={m.key}><b>{m.label}</b>: {m.reason}.</li>)}
              </ul>
            </Disclosure>
          )}
          <Disclosure title={T.scalesAndSources}>
            <ul className="quality-list">
              {c.methods.map((m) => (
                <li key={m.key}><b>{m.label}</b>{T.linearBetweenThePoints2(scaleText(m))} <span className="text-2">{m.source}.</span></li>
              ))}
            </ul>
          </Disclosure>
          {c.per_residue.signals.length > 0 && (
            <Disclosure title={T.signalsPerResidue} extra={T.methods3(c.per_residue.signals.length)}>
              <ul className="quality-list">
                {c.per_residue.signals.map((s) => (
                  <li key={s.key}><b>{s.label}</b>: {s.rule} <span className="text-2">({plural(s.flagged, T.residueFlagged, T.residuesFlagged)})</span></li>
                ))}
              </ul>
            </Disclosure>
          )}
        </div>
        <div className="stack-sm">
          <h4>{T.disagreements}</h4>
          {c.discordances.length > 0 ? c.discordances.map((d, k) => <Alert key={k} tone="warn">{d.text}</Alert>) : c.methods_used > 1 ? (
            <Alert tone="ok">{T.theAvailableMethodsAgreeNone}</Alert>
          ) : <p className="small text-2">{T.moreThanOneMethodIs}</p>}
        </div>
        <div className="stack-sm">
          <h4>{T.problemRegions(c.regions.length)}</h4>
          {c.regions.length ? <RegionTable regions={c.regions} onRegion={onRegion} /> : (
            <p className="small text-2">{T.noStretchOfAtLeast}</p>
          )}
          {/* disordine predetto dalla sequenza (F5.5): spiega le regioni, non entra nel punteggio */}
          {!!c.disorder?.regions.length && <Alert tone="info">{c.disorder.text}</Alert>}
          {/* accordo con una predizione esterna (F9.3), solo con il confronto eseguito */}
          {predictor && <Alert tone={predictor.tone}>{predictor.text}</Alert>}
          <ConsensusTracks residues={report.residues} consensus={c} selected={selected} onSelect={onSelect} onRegion={onRegion} />
        </div>
        {c.warnings.map((w, k) => <p key={k} className="small text-2">{w}</p>)}
      </div>
    </Card>
  );
}

/** Regioni segnalate da più metodi: tratto, residui, metodi e note; il clic le evidenzia nel 3D. */
function RegionTable({ regions, onRegion }: { regions: ConsensusRegion[]; onRegion: (r: ConsensusRegion) => void }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr><th>{T.stretch}</th><th className="num">{T.residues}</th><th>{T.methods4}</th><th>{T.notes}</th><th aria-label={T.actions} /></tr></thead>
        <tbody>
          {regions.map((r) => (
            <tr key={`${r.chain}${r.start}`} className="clickable" title={r.text} onClick={() => onRegion(r)}>
              <td className="nowrap"><b>{r.start === r.end ? r.start : `${r.start}–${r.end}`}</b> <span className="text-2">{T.chain(r.chain)}</span></td>
              <td className="num nowrap">{r.length} <span className="text-2">{T.flagged(r.flagged)}</span></td>
              <td><span className="row" style={{ gap: 4 }}>{r.methods.map((k) => <Badge key={k} tone="warn">{SIGNAL_LABEL[k] ?? k}</Badge>)}</span></td>
              <td className="small">
                {r.expected && <Badge tone="info" title={T.atLeastHalfOfThe}>{T.predictedDisorder}</Badge>}
                {!!r.predictor_overlap && <Badge tone="err" title={T.residuesWhereTheModelAlso}>{T.divergesFromThePrediction(r.predictor_overlap)}</Badge>}
                {!r.expected && !r.predictor_overlap && "—"}
              </td>
              <td>
                <button type="button" className="btn btn-sm btn-ghost" onClick={(e) => { e.stopPropagation(); onRegion(r); }}>
                  <Icon name="cube" size={13} /> {T.showIn3d}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
