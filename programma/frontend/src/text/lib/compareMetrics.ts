/** Testi rivolti all'utente di src/lib/compareMetrics.ts. */
export const COMPARE_METRICS = {
  n01Above05: "0–1: above 0.5 same fold, below 0.17 random",
  shapeSimilarityFrom0To:
    "Shape similarity from 0 to 1 after the superposition that maximizes it: close pairs weigh more and it " +
    "depends little on length, so it can also be compared between different proteins. Normalized on the " +
    "length of A (reference) or B.",
  sameFold: "same fold",
  weakSimilarity: "weak similarity",
  likeTwoRandomStructures: "like two random structures",
  zhangSkolnick200405: "Zhang & Skolnick 2004; 0.5 threshold: Xu & Zhang 2010",
  overTheAlignedCUp: "Å over the aligned Cα: up to 2 Å very similar structures",
  rootMeanSquareDeviationBetween:
    "Root-mean-square deviation between the Cα of the aligned pairs after their superposition, in Å. It " +
    "grows with the number of pairs, and one distant stretch is enough to raise it: read it together with " +
    "the TM-score and the RMSD within 5 Å (only the close pairs, the common core).",
  verySimilarStructures: "very similar structures",
  sameFoldLocalDifferences: "same fold, local differences",
  extendedDifferencesOrShiftedDomains: "extended differences or shifted domains",
  kabsch1976SuperpositionTmAlign: "Kabsch 1976 (superposition); TM-align and US-align report the same RMSD",
  percentOfTheCOf: "% of the Cα of A within the thresholds: correct fold from 50",
  percentageOfTheCOf:
    "Percentage of the Cα of A within a threshold of the corresponding Cα of B, searching for the best " +
    "superposition for each threshold. GDT-TS averages the thresholds 1, 2, 4, and 8 Å; GDT-HA (high " +
    "accuracy) 0.5, 1, 2, and 4 Å and is stricter.",
  highAccuracy: "high accuracy",
  correctFoldLocalDifferences: "correct fold, local differences",
  partialSimilarity: "partial similarity",
  differentStructures: "different structures",
  zemla2003LgaUsedIn: "Zemla 2003 (LGA); used in the CASP assessments",
  n01WithoutSuperpositionGood: "0–1, without superposition: good agreement from 0.7",
  fractionOfTheDistancesBetween:
    "Fraction of the distances between Cα of A within 15 Å that B preserves within 0.5, 1, 2, and 4 Å " +
    "(average of the four). It uses no superposition: it measures local agreement and is not very sensitive " +
    "to domain movements. Also per residue.",
  veryHighAgreement: "very high agreement",
  goodAgreement: "good agreement",
  lowAgreement: "low agreement",
  theResidueOrRegionDiverges: "the residue or region diverges",
  marianiEtAl2013Same: "Mariani et al. 2013; same bands as the AlphaFold pLDDT",
  sequenceIdentity: "Sequence identity",
  reliableModelingFrom30Percent: (twilightIdentity: number) =>
    `reliable modeling from 30%, twilight zone below ${twilightIdentity}%`,
  identicalResiduesOverTheAligned:
    "Identical residues over the aligned positions without gaps. For homology modeling it is the first clue " +
    "to the expected accuracy of the model.",
  generallyAccurateModels: "generally accurate models",
  reliableModelingCheckLoopsAnd: "reliable modeling, check loops and insertions",
  borderlineCheckTheAlignment: "borderline: check the alignment",
  twilightZoneHomologyUncertainFrom: "twilight zone: homology uncertain from the sequence alone",
  rost1999TwilightZoneIndicative: "Rost 1999 (twilight zone); indicative thresholds",
  coincident1: "coincident (< 1 Å)",
  close12: "close (1–2 Å)",
  shifted2: (distanceMax: number) => `shifted (2–${distanceMax} Å)`,
  far: (distanceMax: number) => `far (≥ ${distanceMax} Å)`,
  diverges: "diverges",
  identical: "identical",
  conservativeSubstitutionBoth: (one: string) => `conservative substitution (both: ${one})`,
  sameNumbering: "same numbering",
  pairs: (n: number) => `${n} pairs`,
  of: (count: string | number, n: string | number) => `${count} of ${n}`,
  aPairs: (from: string, to: string, count: string | number) => `A: ${from}–${to} · ${count} pairs`,
  substitution: (from: string, to: string) => `substitution: ${from} → ${to}`,
};
