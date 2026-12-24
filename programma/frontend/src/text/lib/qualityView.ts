/** Testi rivolti all'utente di src/lib/qualityView.ts. */
export const QUALITY_VIEW = {
  aFrom85BFrom: "A from 85, B from 70, C from 55, D below",
  percentOutliers8PointsPer: (outlier_pct: string) =>
    `${outlier_pct}% outliers: 8 points per percentage point above 0.5% (at most 40)`,
  stericContacts: "Steric contacts",
  clashscore15AtMost: (clashscore: string) => `clashscore ${clashscore} / 1.5 (at most 30)`,
  zDOPEEnergy: "zDOPE energy",
  zDOPENotComputedNoPenalty: "zDOPE not computed: no penalty",
  zDOPE10PointsPerUnit: (z: string) => `zDOPE ${z}: 10 points per unit above −1 (at most 20)`,
  helix: "α-helix",
  n3Helix: "3₁₀ helix",
  helix2: "π-helix",
  strand: "β-strand",
  isolatedBridge: "isolated β-bridge",
  index2: "Index",
  residue2: "Residue",
  energyWindow10: "Energy (window 10)",
  energyWindow1: "Energy (window 1)",
  aboveZero: "Above zero",
  yes: "yes",
  procheckPostScriptPlotsNotKept:
    "PROCHECK PostScript plots not kept (Settings → Execution): the metrics above come from the summary.",
  theProcheckPostScriptPlotRamachandran: "The PROCHECK PostScript plot (Ramachandran) is among the job files.",
  theProcheckPostScriptPlotsAre: (plots: number) => `The PROCHECK PostScript plots are among the job files (${plots}).`,
  listAnd: (first: string, last: string) => `${first} and ${last}`,
};
