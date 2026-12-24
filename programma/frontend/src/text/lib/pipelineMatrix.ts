/** Testi rivolti all'utente di src/lib/pipelineMatrix.ts. */
export const PIPELINE_MATRIX = {
  normalizedDopeLowerIsBetter:
    "normalized DOPE: lower is better, below −1 similar to a native structure; it is the criterion for the " +
    "best model of the sequence",
  dopeEnergyLowerIsBetter:
    "DOPE energy: lower is better; colors relative to the sequence (comparable only among its templates)",
  foldReliabilityReliableAbove0: "fold reliability: reliable above 0.7",
  modellerObjectiveFunctionLowerIs: "MODELLER objective function: lower is better; colors relative to the sequence",
  identityPercent: "Identity %",
  identityOfTheTemplateTo: "identity of the template to the sequence in the alignment: twilight zone below 25–30%",
  coveragePercent: "Coverage %",
  residuesOfTheSequenceCovered: "residues of the sequence covered by the template",
  grade: "Grade",
  makPhiScoreRamachandranClashesZDOPE: "MakPhi score (Ramachandran, clashes, zDOPE): higher is better",
  failed: "failed",
  cancelled: "cancelled",
  pending: "pending",
  running: "running",
};
