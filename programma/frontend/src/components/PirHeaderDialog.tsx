import { useState } from "react";
import { formatHeader, HEADER_KINDS, headerErrors, parseHeader, type PirHeader } from "../lib/pirHeader";
import { Field, Modal } from "./ui";
import { PIR_HEADER_DIALOG as T } from "../text/components/pirHeaderDialog";

const KIND_LABEL: Record<string, string> = {
  sequence: T.sequenceTargetSequenceToModel,
  structureX: T.structureXTemplateFromAnX,
  structureN: T.structureNTemplateFromNmr,
  structureM: T.structureMTemplateFromAModel,
};

/**
 * Modulo per codice e seconda riga di una voce del PIR: i dieci campi separati da «:» uno per uno, con il controllo di
 * ciascuno, invece di contare i due punti a mano.
 */
export function PirHeaderDialog({ code: initialCode, header, onClose, onSave }: {
  code: string;
  header: string;
  onClose: () => void;
  onSave: (code: string, header: string) => void;
}) {
  const [code, setCode] = useState(initialCode);
  const [h, setH] = useState<PirHeader>(() => parseHeader(header));
  const errors = headerErrors(code, h);
  const valid = Object.keys(errors).length === 0;
  const template = h.kind.startsWith("structure");
  const set = (k: keyof PirHeader) => (e: { target: { value: string } }) => setH((x) => ({ ...x, [k]: e.target.value }));
  const input = (k: keyof PirHeader, label: string, hint?: string, placeholder?: string) => (
    <Field label={label} hint={errors[k] ? <span style={{ color: "var(--err)" }}>{errors[k]}</span> : hint}>
      <input className="input" value={h[k]} onChange={set(k)} placeholder={placeholder} aria-invalid={!!errors[k]} />
    </Field>
  );
  return (
    <Modal
      title={T.entryCodeAndSecondLine(initialCode)}
      size="wide"
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>{T.cancel}</button>
          <button type="button" className="btn btn-primary" disabled={!valid} onClick={() => onSave(code.trim(), formatHeader(h))}>{T.apply}</button>
        </>
      }
    >
      <div className="stack">
        <div className="grid grid-2">
          <Field label={T.entryCodeP1} hint={errors.code ? <span style={{ color: "var(--err)" }}>{errors.code}</span> : T.forTheTemplatesMakPhiUses}>
            <input className="input mono" value={code} onChange={(e) => setCode(e.target.value)} aria-invalid={!!errors.code} autoFocus />
          </Field>
          <Field label={T.type} hint={errors.kind}>
            <select className="input" value={h.kind} onChange={set("kind")}>
              {!HEADER_KINDS.includes(h.kind as (typeof HEADER_KINDS)[number]) && <option value={h.kind}>{h.kind || "(empty)"}</option>}
              {HEADER_KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
            </select>
          </Field>
        </div>
        {template && input("file", T.structureFile, T.codeOfTheFileThat)}
        <div className="grid grid-2">
          {input("startRes", T.firstResidue, template ? T.numberInTheFileE : T.usuallyEmptyForTheTarget, "FIRST")}
          {input("startChain", T.firstChain, undefined, "A")}
          {input("endRes", T.lastResidue, template ? T.numberInTheFileLast : undefined, "LAST")}
          {input("endChain", T.lastChain, undefined, "A")}
          {input("name", T.proteinName)}
          {input("source", T.organismOrSource)}
          {input("resolution", T.resolution, T.n100IfUnknown)}
          {input("rFactor", T.rFactor)}
        </div>
        <div className="small text-2 mono" aria-label={T.previewOfTheSecondLine}>{formatHeader(h)}</div>
        {code.trim() !== initialCode && (
          <p className="small" style={{ color: "var(--warn)" }}>
            {T.ifYouChangeTheCode}
          </p>
        )}
      </div>
    </Modal>
  );
}
