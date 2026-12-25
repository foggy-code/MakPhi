import { useState } from "react";
import { ANNOTATION_COLORS, type PirAnnotation } from "../lib/pirAnnotations";
import { Card, Field, Modal } from "./ui";
import { PIR_ANNOTATIONS as T } from "../text/components/pirAnnotations";

/** "35–37" con i numeri della griglia (`labelOf`: numero del residuo n-esimo del bersaglio, da 1). */
const span = (from: number, to: number, labelOf: (n: number) => string) => (from === to ? labelOf(from) : `${labelOf(from)}–${labelOf(to)}`);

/** Nome e colore di una nuova annotazione sui residui `from`–`to` del bersaglio. */
export function AnnotationDialog({ from, to, labelOf, onClose, onSave }: {
  from: number;
  to: number;
  labelOf: (n: number) => string;
  onClose: () => void;
  onSave: (label: string, color: string) => void;
}) {
  const [label, setLabel] = useState("");
  const [color, setColor] = useState(ANNOTATION_COLORS[0].value);
  const ok = label.trim().length > 0 && label.trim().length <= 80;
  return (
    <Modal
      title={T.annotationOnTheResiduesOf(span(from, to, labelOf))}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>{T.cancel}</button>
          <button type="button" className="btn btn-primary" disabled={!ok} onClick={() => onSave(label.trim(), color)}>{T.add}</button>
        </>
      }
    >
      <div className="stack">
        <Field label={T.name} hint={T.eGActiveSiteDisulfide}>
          <input className="input" value={label} maxLength={80} onChange={(e) => setLabel(e.target.value)} autoFocus
            onKeyDown={(e) => { if (e.key === "Enter" && ok) onSave(label.trim(), color); }} />
        </Field>
        <Field label={T.color}>
          <div className="row" style={{ gap: 6 }} role="radiogroup" aria-label={T.colorOfTheAnnotation}>
            {ANNOTATION_COLORS.map((c) => (
              <button key={c.value} type="button" role="radio" aria-checked={c.value === color} className={`btn btn-sm${c.value === color ? " btn-primary" : ""}`}
                onClick={() => setColor(c.value)}>
                <i className="pirg-swatch" style={{ background: c.value }} /> {c.label}
              </button>
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

/** Elenco delle annotazioni del documento, con il salto alla colonna e l'eliminazione. */
export function AnnotationsCard({ annotations, missing, labelOf, onGo, onDelete }: {
  annotations: PirAnnotation[];
  labelOf: (n: number) => string;
  /** annotazioni i cui residui non ci sono più nel bersaglio */
  missing: Set<string>;
  onGo: (a: PirAnnotation) => void;
  onDelete: (a: PirAnnotation) => void;
}) {
  if (!annotations.length) return null;
  return (
    <Card title={T.annotations} icon="tag" sub={String(annotations.length)}>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>{T.name}</th><th className="num">{T.targetResidues}</th><th /></tr></thead>
          <tbody>
            {annotations.map((a) => (
              <tr key={a.id}>
                <td><i className="pirg-swatch" style={{ background: a.color }} /> {a.label}</td>
                <td className="num">
                  {missing.has(a.id) ? T.columnRange(a.from, a.to) : span(a.from, a.to, labelOf)}
                  {missing.has(a.id) && <div className="tiny" style={{ color: "var(--warn)" }}>{T.residuesNoLongerInThe}</div>}
                </td>
                <td className="num" style={{ whiteSpace: "nowrap" }}>
                  <button type="button" className="btn btn-sm btn-ghost" disabled={missing.has(a.id)} onClick={() => onGo(a)}>{T.go}</button>
                  <button type="button" className="btn btn-sm" onClick={() => onDelete(a)} aria-label={T.deleteTheAnnotation(a.label)}>{T.delete}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small text-2" style={{ marginTop: 8 }}>{T.theAnnotationsFollowTheTarget}</p>
    </Card>
  );
}
