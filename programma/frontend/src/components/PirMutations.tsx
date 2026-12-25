import { residueText } from "../lib/compareMetrics";
import { blosumTone, type MutationReport, type PirMutation } from "../lib/pirMutations";
import { Alert, Badge, Card, CopyButton } from "./ui";
import { PIR_MUTATIONS as T } from "../text/components/pirMutations";

const TONE: Record<string, { tone: "ok" | "info" | "err"; text: string }> = {
  conservative: { tone: "ok", text: T.conservative },
  neutral: { tone: "info", text: T.neutral },
  radical: { tone: "err", text: T.radical },
};
const signed = (n: number) => (n > 0 ? `+${n}` : String(n).replace("-", "−"));

/**
 * Sostituzioni fatte nell'Editor PIR rispetto alle sequenze originali del documento: notazione K48R con la numerazione
 * della voce, punteggio BLOSUM62, salto alla cella nella griglia e annullamento di una o di tutte.
 */
export function PirMutations({ report, onGo, onRevert, onResetReference }: {
  report: MutationReport;
  onGo: (m: PirMutation) => void;
  onRevert: (list: PirMutation[]) => void;
  /** le sequenze attuali diventano il riferimento (dopo modifiche di lunghezza nel testo PIR) */
  onResetReference: () => void;
}) {
  const { mutations, lengthChanged, duplicated } = report;
  if (!mutations.length && !lengthChanged.length && !duplicated.length) return null;
  const onTemplates = mutations.filter((m) => m.kind.startsWith("structure"));
  const byEntry = new Map<string, PirMutation[]>();
  for (const m of mutations) byEntry.set(m.code, [...(byEntry.get(m.code) ?? []), m]);
  const notation = [...byEntry].map(([code, list]) => `${code}: ${list.map((m) => m.label).join(", ")}`).join("\n");
  return (
    <Card
      title={T.substitutions}
      icon="flask"
      sub={mutations.length ? T.withRespectToTheOriginal(mutations.length) : undefined}
      right={mutations.length > 0 && (
        <>
          <CopyButton text={notation} label={T.copyList} />
          <button type="button" className="btn btn-sm" onClick={() => onRevert(mutations)} title={T.restoreAllTheResiduesTo}>{T.undoAll}</button>
        </>
      )}
    >
      <div className="stack">
        {onTemplates.length > 0 && (
          <Alert tone="warn">
            {T.modellerReadsTheCoordinatesFrom(onTemplates.length === 1 ? T.oneTemplateResidueHasChanged : T.templateResiduesHaveChanged(onTemplates.length))}
          </Alert>
        )}
        {lengthChanged.length > 0 && (
          <Alert tone="info">
            <div className="stack-sm">
              <span>
                {T.theNumberOfResiduesChanged(lengthChanged.join(", "), lengthChanged.length === 1 ? T.thisEntry : T.theseEntries)}
              </span>
              <span><button type="button" className="btn btn-sm" onClick={onResetReference}>{T.currentSequencesAction}</button></span>
            </div>
          </Alert>
        )}
        {duplicated.length > 0 && (
          <Alert tone="info">
            {T.repeatedCodesThoseEntriesAre(duplicated.join(", "))}
          </Alert>
        )}
        {mutations.length > 0 && (
          <div className="table-wrap" style={{ maxHeight: 320, overflowY: "auto" }}>
            <table className="table">
              <thead>
                <tr><th>{T.entry}</th><th>{T.substitution}</th><th>BLOSUM62</th><th className="num">{T.column}</th><th /></tr>
              </thead>
              <tbody>
                {mutations.map((m) => {
                  const tone = TONE[blosumTone(m.blosum)];
                  return (
                    <tr key={`${m.row}-${m.index}`}>
                      <td>
                        <b className="mono">{m.code}</b>{" "}
                        {m.kind.startsWith("structure") ? <Badge tone="warn">template</Badge> : <Badge tone="accent">{T.target}</Badge>}
                      </td>
                      <td>
                        <b className="mono">{m.label}</b>
                        <div className="tiny text-2">{residueText(m.wt)} → {residueText(m.mut)}</div>
                      </td>
                      <td>{m.blosum === null ? "—" : <Badge tone={tone.tone}>{signed(m.blosum)} · {tone.text}</Badge>}</td>
                      <td className="num">{m.column + 1}</td>
                      <td className="num" style={{ whiteSpace: "nowrap" }}>
                        <button type="button" className="btn btn-sm btn-ghost" onClick={() => onGo(m)} title={T.moveTheGridCursorTo}>{T.go}</button>
                        <button type="button" className="btn btn-sm" onClick={() => onRevert([m])} title={T.restoreTheResidueTo(residueText(m.wt))}>{T.undo}</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="small text-2">
          {T.numberingByChainAsIn}
        </p>
      </div>
    </Card>
  );
}
