/** Testi rivolti all'utente di src/components/quality. */

/** Testi rivolti all'utente di src/components/quality/ClashTable.tsx. */
export const CLASH_TABLE = {
  atom: "Atom",
  residue: "Residue",
  buried: "buried",
  exposed: "exposed",
  contactsOfTheResidue: "Contacts of the residue",
  noSevereStericContactOverlap: "No severe steric contact (overlap > 0.4 Å).",
  severeContactsOverHeavyAtoms: (count: number, atoms: number, clashscore: string) =>
    `${count} severe ${count === 1 ? "contact" : "contacts"} over ${atoms} heavy atoms · clashscore ${clashscore}`,
  theWithTheLargestOverlap: (listCount: number) => ` · the ${listCount} with the largest overlap are shown`,
  contacts: "contacts",
  details: "Details",
  atom1: "Atom 1",
  atom2: "Atom 2",
  distance: "Distance (Å)",
  overlap: "Overlap (Å)",
  actions: "Actions",
  clashDetails: "clash details",
  highlightTheTwoResiduesIn: "Highlight the two residues in the 3D view",
  distance2: "Distance",
  overlap2: "Overlap",
  threshold0408: (overlap: string) => `${overlap} Å (threshold 0.4 Å; 0.8 Å between N and O)`,
  sumOfTheVanDer: "Sum of the van der Waals radii",
  sameChain: "Same chain",
  yes: "yes",
  noContactBetweenChains: "no, contact between chains",
  overlapSumOfTheVan:
    "Overlap = sum of the van der Waals radii − distance, over the heavy atoms; atoms 3 bonds apart or fewer " +
    "and waters are excluded, with the tolerance of a hydrogen bond for N/O pairs. Without hydrogens the " +
    "clashscore is comparable with MolProbity only as an order of magnitude.",
};

/** Testi rivolti all'utente di src/components/quality/CompareAnalyses.tsx. */
export const COMPARE_ANALYSES = {
  score: "Score",
  ramachandranPenalty: "Ramachandran penalty",
  clashPenalty: "Clash penalty",
  zDOPEPenalty: "zDOPE penalty",
  severeContacts: "Severe contacts",
  overAtoms: (count: number, atoms: number) => `${count} over ${atoms} atoms`,
  residues: "Residues",
  chain: "chain",
  chains: "chains",
  meanRsa: "Mean RSA",
  buriedResidues: "Buried residues",
  warnings: "Warnings",
  none: "none",
  consensus100MethodsWithoutQmean: (score: string, methods_used: number) =>
    `Consensus ${score}/100 (${methods_used} methods, without QMEAN):`,
  analysisFromBeforeTheConsensus: "Analysis from before the consensus.",
  comparisonOfTheProjectS: "Comparison of the project's analyses",
  lastCompletedAnalyses: (doneCount: number) => `Last ${doneCount} completed analyses`,
  details: "Details",
  structure: "Structure",
  grade: "Grade",
  consensus: "Consensus",
  favPercent: "Fav. %",
  helixPercent: "Helix %",
  actions: "Actions",
  moreMetrics: "more metrics",
  score100: (score: string) => `Score ${score}/100`,
  methodsWithoutQmean: (methods_used: number) => `${methods_used} methods (without QMEAN)`,
  analysisFromBeforeTheConsensus2: "analysis from before the consensus",
  open: "Open",
};

/** Testi rivolti all'utente di src/components/quality/ConsensusPanel.tsx. */
export const CONSENSUS_PANEL = {
  consensusBetweenTheMethods: "Consensus between the methods",
  scalesAndWeightsDeclaredIn: "scales and weights declared in domain/consensus.py",
  band: (band: string) => `band: ${band}`,
  consensusScore: "Consensus score",
  ofMethodsGood70Poor: (methods_used: number, methods_total: number) =>
    `${methods_used} of ${methods_total} methods · good ≥ 70, poor < 40`,
  weightedMeanNormalizedWeightWeights: (score: string) =>
    `Weighted mean: Σ (normalized × weight) / Σ weights = ${score}.`,
  points: (normalized: string, weight: string, methodContribution: string) =>
    `${normalized} × ${weight} → ${methodContribution} points`,
  eachMethodIsBroughtTo:
    "Each method is brought to 0–100 with a piecewise linear scale built on the thresholds of the literature " +
    "(70 = reliability threshold, 40 = problem threshold); the consensus is the weighted mean of the " +
    "available methods only. The A–D grade remains the MakPhi one.",
  methods: (methodsCount: number) => `Methods (${methodsCount})`,
  methods2: "methods",
  details: "Details",
  method: "Method",
  value: "Value",
  normalized: "Normalized",
  weight: "Weight",
  contribution: "Contribution",
  band2: "Band",
  detailsOf: (label: string) => `details of ${label}`,
  pointsGivenToTheConsensus: "Points given to the consensus: normalized × weight / sum of the weights",
  measure: "Measure",
  rawValue: "Raw value",
  scaleRawScore: "Scale (raw → score)",
  linearBetweenThePoints: (scaleText: string) => `${scaleText}, linear between the points`,
  outOfPercent: (weight: string, weights: string, note: string) => `${weight} out of ${weights} (${note}%)`,
  contributionToTheConsensus: "Contribution to the consensus",
  pointsOutOf: (methodContribution: string, score: string) => `${methodContribution} points out of ${score}`,
  source: "Source",
  methodsNotAvailable: "Methods not available",
  scalesAndSources: "Scales and sources",
  linearBetweenThePoints2: (scaleText: string) => `: ${scaleText} (linear between the points).`,
  signalsPerResidue: "Signals per residue",
  methods3: (signalsCount: number) => `${signalsCount} methods`,
  residueFlagged: "residue flagged",
  residuesFlagged: "residues flagged",
  disagreements: "Disagreements",
  theAvailableMethodsAgreeNone:
    "The available methods agree: none is in the good band while another is in the poor band.",
  moreThanOneMethodIs: "More than one method is needed to compare them.",
  problemRegions: (regionsCount: number) => `Problem regions (${regionsCount})`,
  noStretchOfAtLeast: "No stretch of at least 3 residues flagged by at least 2 methods.",
  stretch: "Stretch",
  residues: "Residues",
  methods4: "Methods",
  notes: "Notes",
  actions: "Actions",
  chain: (chain: string) => `chain ${chain}`,
  atLeastHalfOfThe: "At least half of the residues in a predicted disordered region",
  predictedDisorder: "predicted disorder",
  residuesWhereTheModelAlso: "Residues where the model also diverges from a confident prediction",
  divergesFromThePrediction: (predictor_overlap: number) => `diverges from the prediction (${predictor_overlap})`,
  showIn3d: "Show in 3D",
  flagged: (count: number) => `(${count} flagged)`,
};

/** Testi rivolti all'utente di src/components/quality/ProsaProfile.tsx. */
export const PROSA_PROFILE = {
  residuesInAll: (label: string, label2: string, profileCount: number) =>
    `residues ${label}–${label2} (${profileCount} in all)`,
  proSAEnergyProfileWindow10: "ProSA energy profile (window 10)",
  meanEnergyOver10Residues:
    "Mean energy over 10 residues: stretches above zero are potentially problematic (Wiederstein & Sippl " +
    "2007).",
  energyWindow10: "Energy (window 10)",
  aboveZero: "Above zero",
  potentiallyProblematicArea: "Potentially problematic area",
  selectedResidue: "Selected residue",
  stretchesAboveZero: (stretchesCount: number) => `Stretches above zero (${stretchesCount}):`,
  enlargeTheStretchInThe: "Enlarge the stretch in the chart",
  proSAEnergyProfileValuesAbove: (ptsCount: number, aboveCount: number) =>
    `ProSA energy profile: ${ptsCount} values, ${aboveCount} above zero in the visible range`,
  residue: (index: number) => `Residue ${index}`,
  window10: (energy_w10: string) => `Window 10: ${energy_w10}`,
  window1Index: (energy: string, index: number) => `Window 1: ${energy} · index ${index}`,
  aboveZeroPotentiallyProblematicStretch: "Above zero: potentially problematic stretch",
  proSAEnergyWindow10: "ProSA energy (window 10)",
};

/** Testi rivolti all'utente di src/components/quality/RamaTab.tsx. */
export const RAMA_TAB = {
  selectInThePlot: (phi: string, psi: string, classLabel: string) =>
    `φ ${phi}°, ψ ${psi}° · ${classLabel} · select in the plot`,
  noResiduesWithAnglesThat: "No residues with φ/ψ angles that can be evaluated.",
  favored: "Favored",
  ofResidues: (favored: number, total: number) => `${favored} of ${total} residues`,
  allowed: "Allowed",
  residues: (allowed: number) => `${allowed} residues`,
  outliers: "Outliers",
  residuesPenaltyAbove05: (outlier: number) => `${outlier} residues · penalty above 0.5%`,
  cisNonProline: "Cis non-proline",
  rareCisPeptideBonds: "rare cis peptide bonds",
  outliers2: (outliersCount: number) => `Outliers (${outliersCount})`,
  noResiduesInDisallowedRegions: "No residues in disallowed regions.",
  residuesInAllowedRegions: "Residues in allowed regions",
  regionsClassesAndColors: "Regions, classes, and colors",
  simplifiedRegionsForAFormal: "simplified regions: for a formal validation use MolProbity",
  simplifiedRegionsCalibratedOnThe:
    "Simplified regions calibrated on the MolProbity favored areas (Lovell et al. 2003), distinguished for " +
    "glycine, proline, and the general case (pre-proline is evaluated with the regions of the general case). " +
    "For a formal validation use MolProbity.",
  standardProcheckColorsFavoredRegions:
    "Standard PROCHECK colors: favored regions in red, allowed in yellow, disallowed in white; glycines are " +
    "triangles, outliers have a red label. The \"All\" view shows all the residues on the regions of the " +
    "general case.",
  foundCisNonProlinePeptide: (cis_non_proline: number) =>
    `Found ${cis_non_proline} cis non-proline peptide bonds: rare in proteins, they must be checked.`,
};

/** Testi rivolti all'utente di src/components/quality/ReportSummary.tsx. */
export const REPORT_SUMMARY = {
  recognizedAsInTheTemplate:
    "Recognized as in the template library: AlphaFold DB header (TITLE \"ALPHAFOLD … PREDICTION\" without " +
    "EXPDTA, ",
  orModelCIFWithoutExptlMethod:
    "or ModelCIF without _exptl.method) or ESMFold header (TITLE \"ESMFOLD … PREDICTION\" without EXPDTA), or " +
    "name AF-<accession>-F<n> without ",
  anotherDeclaredMethodAndValues: "another declared method, and values between 0 and 100",
  residues: "residues",
  chain: "chain",
  chains: "chains",
  heavyAtoms: "heavy atoms",
  meanPLDDT: "mean pLDDT",
  ofMethods: (methods_used: number, methods_total: number) => `${methods_used} of ${methods_total} methods`,
  consensus100: (score: string, note: string) => `consensus ${score}/100${note}`,
  eSMFoldPrediction: "ESMFold prediction",
  alphaFoldModel: "AlphaFold model",
  theBFactorColumnContains: (note: string) => `${note}: the B-factor column contains the pLDDT`,
  howTheGradeIsComputed: "How the grade is computed",
  n100Grade: (score: string, grade: string) => `${score}/100 · grade ${grade}`,
  item: "Item",
  rule: "Rule",
  points: "Points",
  startingScore: "Starting score",
  penalty: (label: string) => `${label} penalty`,
  score: "Score",
  grade: (grade: string, gradeRule: string) => `grade ${grade}: ${gradeRule}`,
  ramachandranFavored: "Ramachandran favored",
  outliersPercentAllowed: (outlier: number, outlier_pct: string, allowed: number) =>
    `${outlier} outliers (${outlier_pct}%) · ${allowed} allowed`,
  residuesWithAnglesInThe:
    "Residues with φ/ψ angles in the favored, allowed, or disallowed (outlier) regions, by residue class.",
  favored: "Favored",
  allowed: "Allowed",
  outliers: "Outliers",
  cisNonProline: "Cis non-proline",
  residuesEvaluated: "Residues evaluated",
  penaltyInTheGrade: "Penalty in the grade",
  thresholdsNoPenaltyUpTo:
    "Thresholds: no penalty up to 0.5% outliers, problematic above 2%; MolProbity goal for high-resolution " +
    "structures: favored above 98%.",
  severeContactsHeavyAtoms: (count: number) => `${count} severe ${count === 1 ? "contact" : "contacts"} (heavy atoms)`,
  severeContactsVanDerWaals:
    "Severe contacts (van der Waals overlap above 0.4 Å) per 1000 heavy atoms, without hydrogens: comparable " +
    "with MolProbity only as an order of magnitude.",
  severeContacts: "Severe contacts",
  heavyAtoms2: "Heavy atoms",
  computation: "Computation",
  clashscore15: (clashes: string) => `${clashes} (clashscore / 1.5)`,
  thresholdsUpTo5Good: "Thresholds: up to 5 good, above 20 problematic.",
  similarToNativeStructures: "similar to native structures",
  toBeChecked: "to be checked",
  zDOPE: (zscore: string, note: string) => `zDOPE ${zscore} (${note})`,
  requiresModeller: "requires MODELLER",
  discreteOptimizedProteinEnergyShen:
    "Discrete Optimized Protein Energy (Shen & Sali 2006): statistical energy of all the atoms. The score " +
    "depends on the length; the zDOPE normalizes it.",
  dopeScore: "DOPE score",
  profile: "Profile",
  residues2: (profileCount: number) => `${profileCount} residues`,
  n10PointsPerUnitAbove: (dope: string) => `${dope} (10 points per unit above −1)`,
  thresholdsZDOPEBelow1Similar: "Thresholds: zDOPE below −1 similar to native structures, above 0 probably poor.",
  surface: "Surface",
  percentMeanRsa: "% mean RSA",
  percentBuriedResidues: (buried_pct: string) => `${buried_pct}% buried residues`,
  relativeSolventAccessibilityRsaAccessible:
    "Relative solvent accessibility (RSA): accessible surface of the residue divided by the maximum for its " +
    "type. Buried: RSA below 0.2.",
  meanRsa: "Mean RSA",
  buriedResidues: "Buried residues",
  of: (buried: number, measured: number) => `${buried} of ${measured}`,
  buriedPercent: "Buried (%)",
  method: "Method",
  informativeNotPartOfThe: "Informative: not part of the grade.",
  ramachandranAccordingToProcheck: "Ramachandran according to PROCHECK",
  residuesInTheCoreAllowed:
    "Residues in the core, allowed, generous, and disallowed regions (%) · a good structure has more than " +
    "90% in the core ones",
  generous: "Generous",
  disallowed: "Disallowed",
  overallGFactor: "Overall G-factor",
  n05Normal1Unusual: "> −0.5 normal; < −1 unusual",
  logOddsOfTheStereochemical:
    "Log-odds of the stereochemical parameters with respect to high-resolution structures: low values " +
    "indicate unusual geometry.",
  dihedralsCovalent: "Dihedrals / covalent",
  gFactorByType: "G-factor by type",
  badContacts: "Bad contacts",
  bondAnglesWithinLimitsPercent: (mc_bond_angles_ok: string) => `bond angles within limits: ${mc_bond_angles_ok}%`,
  otherProcheckParameters: "Other PROCHECK parameters",
  residues3: "Residues",
  bondLengthsWithinLimits: "Bond lengths within limits",
  bondAnglesWithinLimits: "Bond angles within limits",
  planarGroupsWithinLimits: "Planar groups within limits",
  maximumDeviationMaxDeviation: "Maximum deviation (Max.deviation)",
  procheckTextSummary: "PROCHECK text summary",
  foldingEnergySippl: "folding energy (Sippl)",
  positiveValuesIndicateProblems: "positive values indicate problems",
  toBeComparedWithExperimental:
    "To be compared with experimental structures of the same length: for short chains the native range is " +
    "less negative. Consensus bands: −6 or less good, above −2 poor.",
  zPairs: "Z pairs",
  pairPotential: "pair potential",
  zSurface: "Z surface",
  surfacePotential: "surface potential",
  secondaryStructure: "Secondary structure",
  compositionOfTheSecondaryStructure: "Composition of the secondary structure",
  percentageOfTheResidues8: "percentage of the residues, 8 DSSP states grouped into 3",
  helix: "Helix",
  strand: "β-strand",
  detailsOfTheDsspStates: "Details of the DSSP states",
  states: (rowsCount: number) => `${rowsCount} states`,
  state: "State",
  description: "Description",
};

/** Testi rivolti all'utente di src/components/quality/ResidueTable.tsx. */
export const RESIDUE_TABLE = {
  onlyProblemResidues: (problems: number) => `Only problem residues (${problems})`,
  all: (residuesCount: number) => `All (${residuesCount})`,
  searchForAResidueE: "Search for a residue (e.g. A45, GLY)",
  searchForAResidue: "Search for a residue",
  residueFound: "residue found",
  residuesFound: "residues found",
  problemResiduesRamachandranOutliersInvolved:
    "Problem residues: Ramachandran outliers, involved in clashes, or flagged by at least 2 methods of the " +
    "consensus.",
  noResidueMatches: (query: string) => `No residue matches "${query}".`,
  noRamachandranOutlierResidueInvolved:
    "No Ramachandran outlier, residue involved in clashes, or residue flagged by at least 2 methods of the " +
    "consensus.",
  noRamachandranOutlierOrResidue: "No Ramachandran outlier or residue involved in clashes.",
  residue: "Residue",
  clashes: "Clashes",
  consensus: "Consensus",
  stericContacts: "Steric contacts",
  severeContact: "severe contact",
  severeContacts: "severe contacts",
  none: "none",
  buried: "buried",
  exposed: "exposed",
  dopeMovingAverage: "DOPE (moving average)",
  localQmean: "Local QMEAN",
  below06: " · below 0.6",
  proSAWindow10: "ProSA (window 10)",
  aboveZero: " · above zero",
  flaggedBy: (flags: string) => `flagged by ${flags}`,
  noFlags: "no flags",
  predictedDisorder: "Predicted disorder",
  yes: "yes",
  detailsOf: (resname: string, chain: string, resnum: string) => `Details of ${resname} ${chain}${resnum}`,
  problem: "problem",
  noProblems: "no problems",
  highlightAndCenterTheResidue: "Highlight and center the residue in the 3D view",
  showIn3d: "Show in 3D",
  showInTheTable: "Show in the table",
  closeTheDetailsOfThe: "Close the details of the residue",
  listedClashes: "Listed clashes:",
  overlap: (own: string, partner: string, distance: string, overlap: string) =>
    `${own} – ${partner} ${distance} Å (overlap ${overlap} Å)`,
};
