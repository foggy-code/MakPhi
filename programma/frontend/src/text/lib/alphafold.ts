/** Testi rivolti all'utente di src/lib/alphafold.ts. */
export const ALPHAFOLD = {
  predictedModelNotAnExperimental: "Predicted model, not an experimental structure",
  veryHigh: "very high",
  confident: "confident",
  low: "low",
  veryLow: "very low",
  pLDDT: (value: string, plddtBandLabel: string) => `pLDDT ${value} (${plddtBandLabel})`,
  predictedModelUsedWithoutPLDDT: "predicted model, used without pLDDT trimming",
  noResiduesWithPLDDT: (threshold: string) => `no residues with pLDDT < ${threshold}`,
  n1Residue: "1 residue",
  residues: (below: number) => `${below} residues`,
  removed: "removed",
  andInIsolatedFragmentsResidues: (fragments: number, min_fragment: number) =>
    ` and ${fragments} in isolated fragments (< ${min_fragment} residues)`,
  withPLDDTOfLeft: (verb: string, n: string, threshold: string, extra: string, kept: number, total: number) =>
    `${verb} ${n} with pLDDT < ${threshold}${extra} (${kept} of ${total} left)`,
  predicted: "predicted",
  modelPredictedBy: (name: string) => `Model predicted by ${name}, not an experimental structure`,
};
