/** Testi rivolti all'utente di src/components/ModelScores.tsx. */
export const MODEL_SCORES = {
  byModel: "By model",
  fromTheBest: "From the best",
  modelScores: "Model scores",
  metric: "Metric",
  order: "Order",
  clickAPointToShow: "Click a point to show that model in 3D",
  bestLowestDope: "best (lowest DOPE)",
  otherModels: "other models",
  shownIn3d: (selected: string) => `shown in 3D: ${selected}`,
  lowerIsBetter: "lower is better",
  higherIsBetter: "higher is better",
  ofModels: (label: string, n: number) => `${label} of ${n} models`,
  best: " · best",
  model: (n: number, note: string) => `Model ${n}${note}`,
  failed: "failed",
};
