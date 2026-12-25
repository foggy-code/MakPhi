// Opzione di modellazione per i template AlphaFold: ritaglio dei residui a basso pLDDT (Modellazione e Pipeline).
import { clampThreshold, PLDDT_DEFAULT } from "../lib/alphafold";
import { PLDDT_OPTION as T } from "../text/components/common";

export function PlddtOption({ enabled, threshold, onEnabled, onThreshold }: {
  enabled: boolean;
  threshold: number;
  onEnabled: (v: boolean) => void;
  onThreshold: (v: number) => void;
}) {
  return (
    <div className="stack-sm card flat" style={{ padding: "10px 12px" }}>
      <label className="check">
        <input type="checkbox" checked={enabled} onChange={(e) => onEnabled(e.target.checked)} />
        {T.removeFromTheAlphaFoldTemplates}
        <input
          className="input input-sm"
          type="number"
          min={0}
          max={100}
          step={5}
          style={{ width: 72 }}
          aria-label={T.pLDDTThreshold}
          disabled={!enabled}
          value={threshold}
          onChange={(e) => onThreshold(clampThreshold(Number(e.target.value)))}
        />
      </label>
      <span className="small text-2">
        {T.lowConfidenceRegionsOftenDisordered(PLDDT_DEFAULT)}
      </span>
    </div>
  );
}
