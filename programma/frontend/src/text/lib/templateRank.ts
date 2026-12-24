/** Testi rivolti all'utente di src/lib/templateRank.ts. */
export const TEMPLATE_RANK = {
  notCounted: (label: string) => `${label} · not counted`,
  informative: (label: string) => `${label} · informative`,
  n100Weight: (label: string, score: string, weight: string) => `${label} · ${score}/100 (weight ${weight})`,
  scoreNotAvailableSearchFrom: "Score not available: search from an earlier version (run it again).",
  twilightZoneBelowTheRost: " · twilight zone (below the Rost curve)",
  score100Band: (rank_score: string, rankBand: string, note: string) =>
    `Score ${rank_score}/100, ${rankBand} band${note}`,
  overallCoveragePercent: (cov: string) => `Overall coverage ${cov}%`,
  candidate: "candidate",
  candidates: "candidates",
  excludedReasonsInTheLog: (excluded: number, note: string) => `${excluded} ${note} excluded (reasons in the log)`,
};
