/** Testi rivolti all'utente di src/components/charts. */

/** Testi rivolti all'utente di src/components/charts/ConsensusTracks.tsx. */
export const CONSENSUS_TRACKS = {
  perResidueConsensusNotAvailable: "Per-residue consensus not available for this structure.",
  residue: "residue",
  residue2: "Residue",
  methods: "methods",
  methods2: "Methods",
  predictedDisorder: "Predicted disorder",
  divergesFromThePrediction: "Diverges from the prediction",
  lDDTPrediction: "lDDT (prediction)",
  problemRegionSolid: "Problem region (solid)",
  regionInPredictedDisorderExpected: "Region in predicted disorder (expected, dashed)",
  flagsPerResidue: "Flags per residue",
  methodsFlaggingEachResidueHow: "Methods flagging each residue, how many they are, and problem regions",
  flagsPerResidueResidues: (n: number) => `Flags per residue: ${n} residues`,
  inARegionOfPredicted: "in a region of predicted disorder: expected to be unreliable",
  clickToSelectTheRegion: "click to select the region",
  noFlags: "no flags",
  predictedDisorderExpectedToBe: "predicted disorder: expected to be unreliable (not part of the consensus)",
  lDDTWithRespectToThe: (lddt: string, note: string) => `lDDT with respect to the prediction ${lddt}${note}`,
  disorderInfo: "disorder (info)",
  predictionInfo: "prediction (info)",
  regions: "regions",
};

/** Testi rivolti all'utente di src/components/charts/FeatureMap.tsx. */
export const FEATURE_MAP = {
  regionMap: "Region map",
  track2: "Track",
  start2: "Start",
  end2: "End",
  length2: "Length",
  description2: "Description",
  positionsInAll: (value: number, length: number, length2: number) =>
    `positions ${value}–${length} (${length2} in all)`,
  residues: (start: number, end: number, end2: number) => `${start}–${end} · ${end2} residues`,
  clickToEnlargeTheStretch: "click to enlarge the stretch",
  mapOfTheRegions: (tracks: number, positions: number) => `Map of the regions: ${tracks} tracks over ${positions} positions`,
};

/** Testi rivolti all'utente di src/components/charts/Heatmap.tsx. */
export const HEATMAP = {
  pairwiseSequenceIdentity: "Pairwise sequence identity",
  identity: "identity",
  identity2: "Identity",
  sequenceIdentityBetweenSequences: (n: number) => `Sequence identity between ${n} sequences`,
  percentIdentity: (values: string) => `${values}% identity`,
};

/** Testi rivolti all'utente di src/components/charts/Ramachandran.tsx. */
export const RAMACHANDRAN = {
  region: (regionLabel: string) => `Region: ${regionLabel}`,
  class: (classLabel: string) => `Class: ${classLabel}`,
  degrees: "φ (degrees)",
  degrees2: "ψ (degrees)",
  chartZoom: "Chart zoom",
  zoomOut: "Zoom out",
  wholePlane: "Whole plane",
  zoomIn: "Zoom in",
  showTheWholePlane: "Show the whole plane",
  all: "All",
  favoredRegions: "Favored regions",
  allowedRegions: "Allowed regions",
  disallowedOutliers: "Disallowed (outliers)",
  residue: "Residue",
  glycine: "Glycine",
  outlierLabeled: "Outlier (labeled)",
  selectedResidue: "Selected residue",
  searchResults: "Search results",
  regionsOfTheGeneralCase: "Regions of the general case; glycines and prolines classified with their own",
  explore: "Explore",
  residuesToShow: "Residues to show",
  searchForAResidueE: "Search for a residue (e.g. A45, GLY)",
  searchForAResidue: "Search for a residue",
  noResiduesFound: "No residues found",
  residueFound: "residue found",
  residuesFound: "residues found",
  regions: "Regions",
  favored: "Favored",
  allowed: "Allowed",
  outliers: "Outliers",
  class2: "Class",
  region2: "Region",
  centerOnTheResidue: "Center on the residue",
  notInThisView: "Not in this view.",
  clickAPointOnThe: "Click a point on the chart or a row in the Data tab for the details.",
  outliers2: (outliersCount: number) => `Outliers (${outliersCount})`,
  selectAndCenter: "Select and center",
  noOutliersInThisView: "No outliers in this view.",
  ramachandranPlot: (subtitle: string) => `Ramachandran plot: ${subtitle}`,
  ramachandranPlot2: "Ramachandran plot",
  dragToEnlargeAnArea:
    "Drag to enlarge an area (horizontally or vertically: a single axis) · wheel to zoom around the mouse " +
    "(Ctrl+wheel on the page) · click a point to select the residue",
  viewOfThePlot: "View of the plot",
};

/** Testi rivolti all'utente di src/components/charts/ScaleLegend.tsx. */
export const SCALE_LEGEND = {
  noValue: "no value",
};

/** Testi rivolti all'utente di src/components/charts/StackBar.tsx. */
export const STACK_BAR = {
  category2: "Category",
  percentage2: "Percentage",
};

/** Testi rivolti all'utente di src/components/charts/common.tsx. */
export const COMMON = {
  dragOnTheChartTo:
    "Drag on the chart to enlarge a stretch · Ctrl + wheel to zoom (in the expanded view the wheel alone is " +
    "enough)",
};

/** Testi rivolti all'utente di src/components/charts/residue.tsx. */
export const RESIDUE = {
  secondaryStructureHelixPinkStrand: "Secondary structure: helix (pink), β-strand (yellow), coil (gray)",
  dopeEnergyPerResidue: "DOPE energy per residue",
  movingAverageComputedByModeller:
    "Moving average computed by MODELLER (window 15): higher (less negative) values indicate potentially " +
    "badly modeled regions.",
  meanBFactorPerResidue: "Mean B-factor per residue",
  inModellerModelsTheB: "In MODELLER models the B-factor has no experimental meaning.",
  relativeSolventAccessibility: "Relative solvent accessibility",
  rsa02BuriedResidue: "RSA < 0.2 = buried residue.",
  pLDDTPerResiduePredictedModel: "pLDDT per residue (predicted model)",
  confidenceOfThePredictorAlphaFold:
    "Confidence of the predictor (AlphaFold, ESMFold) in the B-factor column: > 90 very high, 70–90 high, " +
    "50–70 low, < 50 very low.",
  notComputedEnableComputeThe:
    "not computed. Enable \"Compute the DOPE profile (MODELLER)\" and run the analysis again.",
  dataNotAvailableForThis: "data not available for this structure.",
  residue: "residue",
  residue2: "Residue",
  chain2: "Chain",
  number2: "Number",
  name2: "Name",
  secondaryStructure: "Secondary structure",
  residues: (title: string, n: number) => `${title}: ${n} residues`,
};

/** Testi rivolti all'utente di src/components/charts/linearHelpers.ts. */
export const LINEAR_HELPERS = {
  residues: (count: number) => `${count} residues`,
  residuesOfTotal: (from: string, to: string, count: number) => `residues ${from}–${to} (${count} in total)`,
};
