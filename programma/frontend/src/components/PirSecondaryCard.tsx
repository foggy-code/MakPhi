import type { PirSecondaryEntry } from "../api/types";
import { conflictText, toSS3, type GapConflict } from "../lib/pirSecondary";
import { fmtNum } from "../lib/format";
import { Alert, Badge, Card, Spinner } from "./ui";
import { PIR_SECONDARY_CARD as T } from "../text/components/pirSecondaryCard";

const MATCHED: Record<string, string> = {
  code: T.matchedToTheTemplateOf,
  position: T.matchedToTheTemplateOfThe,
  code_guess: T.foundInTheLibraryFrom,
};

/** Percentuali di elica e filamento sui residui con uno stato noto. */
function composition(ss: string): string {
  const states = ss.split("").map(toSS3).filter((s) => s !== "?");
  if (!states.length) return T.noAssignedResidue;
  const pct = (k: string) => fmtNum((100 * states.filter((s) => s === k).length) / states.length, 0);
  return T.percentHelixPercentStrand(pct("H"), pct("E"));
}

/**
 * Struttura secondaria delle voci del PIR: fonte per voce (DSSP del template, predizione GOR del bersaglio), lettere
 * che non corrispondono al file della struttura, gap che spezzano un'elica o un filamento con il salto alla colonna.
 */
export function PirSecondaryCard({ entries, conflicts, codes, enabled, loading, error, onToggle, onGoColumn, onGoResidue }: {
  entries: (PirSecondaryEntry | null)[];
  conflicts: GapConflict[];
  /** codici delle voci, nell'ordine delle righe */
  codes: string[];
  enabled: boolean;
  loading: boolean;
  error: string | null;
  onToggle: (on: boolean) => void;
  onGoColumn: (row: number, column: number) => void;
  /** riga e residuo (da 1) della voce */
  onGoResidue: (row: number, index: number) => void;
}) {
  const toggle = (
    <label className="check">
      <input type="checkbox" checked={enabled} onChange={(e) => onToggle(e.target.checked)} />
      {T.showInTheGrid}
    </label>
  );
  return (
    <Card title={T.secondaryStructure} icon="layers" sub={enabled && conflicts.length ? T.areasToCheck(conflicts.length) : undefined} right={toggle}>
      {!enabled ? (
        <p className="small text-2">{T.enableItToSeeUnder}</p>
      ) : (
        <div className="stack">
          <div className="legend">
            <span><i style={{ background: "var(--helix)" }} />{T.helix}</span>
            <span><i style={{ background: "var(--strand)" }} />{T.strand}</span>
            <span><i style={{ background: "var(--coil)", height: 2 }} />coil</span>
            <span><i style={{ background: "var(--err-soft)", outline: "2px solid var(--err)" }} />{T.gapInsideAnElement}</span>
            <span className="text-2">{T.templateDsspOnTheStructure}</span>
          </div>
          {loading && <Spinner label={T.computingTheSecondaryStructure} />}
          {error && <Alert tone="warn">{T.secondaryStructureNotAvailable(error)}</Alert>}
          {entries.some(Boolean) && (
            <div className="table-wrap">
              <table className="table">
                <thead><tr><th>{T.entry}</th><th>{T.source}</th><th>{T.composition}</th><th>{T.notes}</th></tr></thead>
                <tbody>
                  {entries.map((e, row) => e && (
                    <tr key={`${row}-${e.code}`}>
                      <td><b className="mono">{codes[row] ?? e.code}</b></td>
                      <td>
                        {e.source === "dssp" ? <Badge tone="ok">DSSP</Badge> : e.source === "gor" ? <Badge tone="info">{T.predicted}</Badge> : <Badge>{T.notAvailable}</Badge>}
                        {e.template && <div className="tiny text-2">{e.template.id}{e.template.chains.length ? T.chains(e.template.chains.join(", ")) : ""}</div>}
                      </td>
                      <td>{e.ss ? composition(e.ss) : "—"}</td>
                      <td className="small">
                        <div className="stack-sm">
                          {e.message && <span>{e.message}</span>}
                          {e.matched_by && e.matched_by !== "code" && <span className="text-2">{MATCHED[e.matched_by]}</span>}
                          {e.problems.map((p) => <span key={p} style={{ color: "var(--warn)" }}>{p}</span>)}
                          {e.mismatch_count > 0 && (
                            <span style={{ color: "var(--err)" }}>
                              {T.theStructureFileModellerWill(e.mismatch_count === 1 ? T.n1LetterDoesNotMatch : T.lettersDoNotMatch(e.mismatch_count))}
                              {e.mismatches.slice(0, 5).map((m) => (
                                <button key={m.index} type="button" className="btn btn-sm btn-ghost" onClick={() => onGoResidue(row, m.index)}
                                  title={T.moveTheCursorToResidue(m.index)}>
                                  {m.letter}{m.index} (file: {m.residue})
                                </button>
                              ))}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {conflicts.length > 0 ? (
            <div className="stack-sm">
              <b className="small">{T.gapsThatBreakAHelix}</b>
              <div className="table-wrap" style={{ maxHeight: 260, overflowY: "auto" }}>
                <table className="table">
                  <thead><tr><th>Template</th><th>{T.area}</th><th className="num">{T.columns}</th><th /></tr></thead>
                  <tbody>
                    {conflicts.map((c) => (
                      <tr key={`${c.row}-${c.from}`}>
                        <td><b className="mono">{codes[c.row]}</b></td>
                        <td>{conflictText(c)}</td>
                        <td className="num">{c.from === c.to ? c.from + 1 : `${c.from + 1}–${c.to + 1}`}</td>
                        <td className="num"><button type="button" className="btn btn-sm btn-ghost" onClick={() => onGoColumn(c.row, c.from)}>{T.go}</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="small text-2">
                {T.thereModellerHasToLengthen}
              </p>
            </div>
          ) : (
            !loading && entries.some((e) => e?.source === "dssp") && <p className="small text-2">{T.noGapInsideAHelix}</p>
          )}
        </div>
      )}
    </Card>
  );
}
