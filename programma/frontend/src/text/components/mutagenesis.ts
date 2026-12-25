/** Testi rivolti all'utente di src/components/Mutagenesis.tsx. */
export const MUTAGENESIS = {
  mutantFile: (file: string) => `Mutant · ${file}`,
  modellerReplacesTheResidueAnd:
    "MODELLER replaces the residue and optimizes its side chain and those within 5 Å (mutate_model protocol " +
    "of the Sali lab, with 3 models and the best one by DOPE); the wild type goes through the same protocol, " +
    "so the difference measures only the substitution.",
  noSignals: "No signals.",
  none: "none",
  lostInteractions: "Lost interactions",
  newInteractions: "New interactions",
  uniProtVariants: "UniProt variants",
  accessionOfTheProteinE:
    "Accession of the protein (e.g. P0CG48): natural, disease, and mutagenesis variants, numbered on UniProt " +
    "and mapped to the structure with an alignment.",
  accession: "accession",
  loadTheVariants: "Load the variants",
  pointVariantsApplicableToChain: (
    entry_name: string,
    variantsCount: number,
    applicable: number,
    chain: string,
    identity: string,
    coverage: string,
  ) =>
    `${entry_name}: ${variantsCount} point variants, ${applicable} applicable to chain ${chain} (identity ` +
    `${identity}%, coverage ${coverage}%).`,
  variantsToShow: "Variants to show",
  applicable: "Applicable",
  disease: "Disease",
  mutagenesis: "Mutagenesis",
  all: "All",
  searchK48Disease: "search (K48, disease…)",
  searchTheVariants: "Search the variants",
  variant: "variant",
  variants: "variants",
  noVariantsWithTheseFilters: "No variants with these filters.",
  structure: "Structure",
  type: "Type",
  description: "Description",
  actions: "Actions",
  stretch: (segment: number) => `· stretch ${segment}`,
  add: "Add",
  typeOfComputation: "Type of computation",
  mutations: "Mutations",
  alanineScan: "Alanine scan",
  chainOriginalResidueNumberNew:
    "Chain:original residue, number, new residue (A:K48R or A:LYS48ARG); several mutations separated by " +
    "commas form a single variant. Structure numbering.",
  residuesToScan: "Residues to scan",
  residues: "Residues",
  interface: "Interface",
  pocket: "Pocket",
  residuesToChangeToAlanine: "Residues to change to alanine",
  eGA30A: (maxScan: number, maxScanEnergy: number) =>
    `E.g. A:30, A:43, A:45-48 (at most ${maxScan}, ${maxScanEnergy} with the energy). Glycine, proline, and ` +
    `alanine are excluded.`,
  chainOptional: "Chain (optional)",
  interfaceResiduesSasa1Between:
    "Interface residues (ΔSASA > 1 Å² between chains) of this chain; empty = all the chains.",
  readingThePockets: "Reading the pockets…",
  pocketsNotRead: "Pockets not read:",
  tryAgain: "Try again",
  pocketComputationRunningYouCan: "Pocket computation running: you can choose the pocket as soon as it finishes.",
  theLastPocketComputationFailed:
    "The last pocket computation failed: run it again from the Pockets tab of the Quality page.",
  readAgain: "Read again",
  noPocketComputationOnThis:
    "No pocket computation on this structure: start it from the Pockets tab of the Quality page.",
  fpocketPocket: "fpocket pocket",
  theResiduesLiningThePocket: "The residues lining the pocket become alanine.",
  choose: "— choose —",
  pocketDruggabilityResidues: (id: number, druggability: string, residuesCount: number) =>
    `Pocket ${id} · druggability ${druggability} · ${residuesCount} residues`,
  energyWithOpenMMMinimizationOf:
    "Energy with OpenMM (minimization of the wild type, mutant, and reference tripeptides: about one minute " +
    "per mutation)",
  openMMOrPDBFixerAreNot:
    "OpenMM or PDBFixer are not in this installation: the estimate will use DOPE and structural indicators.",
  startTheMutagenesis: "Start the mutagenesis",
  startTheAlanineScan: "Start the alanine scan",
  close: "Close",
  alanineScanStarted: "Alanine scan started",
  mutagenesisStarted: "Mutagenesis started",
  estimatedEffect: "Estimated effect",
  qualitativeEstimateNotAG: "qualitative estimate, not a ΔΔG",
  rankingScore100PerStrong: (score: string) =>
    `Ranking score ${score}: 100 per strong signal, 10 per moderate signal, plus the equivalent residues of ` +
    `ΔDOPE.`,
  localOverResiduesWithin: (note: string, local_residues: number, local_radius: number) =>
    `local ${note} over ${local_residues} residues within ${local_radius} Å`,
  energyWithTheTripeptideReference: "energy with the tripeptide reference",
  backbone: "Backbone",
  wildTypeMutantRmsdOutside: (outside: string) => `wild type–mutant RMSD; ${outside} Å outside the optimized residues`,
  backboneAtomsInAllOutside: (atoms: number, outside_atoms: number) =>
    `${atoms} backbone atoms in all, ${outside_atoms} outside the optimized residues.`,
  reasons: "Reasons",
  sites: "Sites",
  indicatorsOfTheReOptimized:
    "indicators of the re-optimized wild type and of the mutant · click a row for all the values",
  details: "Details",
  mutation: "Mutation",
  context: "Context",
  buriedApolarSurface: "Δ buried apolar surface",
  newClashes: "New clashes",
  detailsOf: (label: string) => `details of ${label}`,
  helixPropensityKcalMol: (note: string, helix_propensity: string) =>
    `helix propensity ${note}${helix_propensity} kcal/mol`,
  reOptimizedWildTypeAnd: "Re-optimized wild type and mutant",
  sameQualityMetricsOnThe: "same quality metrics on the two models",
  qualityOfTheMutant: "Quality of the mutant",
  qualityOfTheWildType: "Quality of the wild type",
  deviationPerResidueWithRespect: "Deviation per residue with respect to the re-optimized wild type",
  compareWithTheWildType: "Compare with the wild type",
  deviationPerResidueWithRespectTo: "Deviation per residue with respect to the starting structure",
  withTheOriginal: "With the original",
  mutantPdb: "Mutant PDB",
  mutantMinimizedWithOpenMMRestraints: "Mutant minimized with OpenMM (restraints on the backbone)",
  refinedOpenMM: "Refined (OpenMM)",
  metric: "Metric",
  wildType: "Wild type",
  mutant: "Mutant",
  difference: "Difference",
  outcome: "Outcome",
  higherIsBetter: "higher is better",
  lowerIsBetter: "lower is better",
  mutatedResiduesAsOrangeSticks: "mutated residues as orange sticks",
  protocolModelsAndSources: "Protocol, models, and sources",
  models: (modelsCount: number) => `${modelsCount} models`,
  variant2: "Variant",
  seed: "Seed",
  localDope: "Local DOPE",
  betweenChains: "Between chains",
  atomsMoved: "Atoms moved",
  chosen: "Chosen",
  wildType2: "wild type",
  mutant2: "mutant",
  chosen2: "chosen",
  feyfantSaliFiser2007Residue: (
    method: string,
    randomize: string,
    radius: string,
    models: number,
    seeds: string,
    selection: string,
  ) =>
    `, ${method} (Feyfant, Sali & Fiser 2007): residue randomized by ${randomize} Å and optimized, then with ` +
    `the side chains within ${radius} Å; ${models} models per variant (seeds ${seeds}), ${selection}.`,
  shenSali2006EquivalentResidue: (wild_type: string, mutant: string, per_residue: string) =>
    `(Shen & Sali 2006): ${wild_type} → ${mutant}; equivalent residue = |DOPE of the wild type| / residues = ` +
    `${per_residue}. Moderate signal from 1 equivalent residue, strong from 2.`,
  eWildTypeMutantReferences: (
    wild_type: string,
    mutant: string,
    reference_wild_type: string,
    reference_mutant: string,
  ) =>
    `; E wild type ${wild_type}, mutant ${mutant}, references ${reference_wild_type} and ${reference_mutant} ` +
    `kJ/mol.`,
  thresholdsAndSourcesOfThe: (core_rsa: string) =>
    `Thresholds and sources of the indicators: helix (Pace & Scholtz 1998; MacArthur & Thornton 1991), ` +
    `strands (Minor & Kim 1994), hydrogen bonds (Myers & Pace 1996), salt bridges (Strop & Mayo 2000), ` +
    `hydrophobic effect (Chothia 1974), disulfides (Betz 1993), buried charges (Isom et al. 2011), BLOSUM62 ` +
    `(Henikoff & Henikoff 1992), RSA (Tien et al. 2013), core below ${core_rsa}% RSA.`,
  destabilizing: "Destabilizing",
  uncertain: "Uncertain",
  neutral: "Neutral",
  signals: "Signals",
  site: "Site",
  dopeAndEnergy: "DOPE and energy",
  residuesToAlanine: "Residues to alanine",
  excluded: (detail: string, skipped: number) => `${detail}; ${skipped} excluded`,
  probablyDestabilizing: "Probably destabilizing",
  uncertainNeutral: (uncertain: number, neutral: number) => `uncertain ${uncertain} · neutral ${neutral}`,
  interfaceHotSpots: "Interface hot spots",
  probableOrPossibleBoganThorn: "probable or possible (Bogan & Thorn 1998)",
  structureWithASingleChain: "structure with a single chain",
  energy: "Energy",
  ePerResidue: "ΔΔE per residue",
  dopeAndIndicatorsOnly: "DOPE and indicators only",
  fromTheMostDestabilizingSubstitution: "from the most destabilizing substitution: class, then signals, then ΔDOPE",
  downloadTheFullTableOf: "Download the full table of the alanine scan (job file, CSV)",
  fullTableCsv: "Full table (CSV)",
  effectPerScannedResidue: "Effect per scanned residue",
  colorOfTheEstimatedClass: (label: string, note: string) =>
    `${label}${note} · color of the estimated class · click a bar for the details`,
  mutations2: "mutations",
  order: "Order",
  sequence: "Sequence",
  effect: "Effect",
  filter: "Filter",
  ofSubstitutionsClickARow: (rowsCount: number, rowsCount2: number) =>
    `${rowsCount} of ${rowsCount2} substitutions · click a row: details and residue in 3D`,
  equivalentResidues: "equivalent residues",
  betweenChains2: "Δ between chains",
  mainReason: "Main reason",
  yes: "yes",
  noRowsWithThisFilter: "No rows with this filter.",
  structureColoredByEstimatedEffect: "Structure colored by estimated effect",
  clickAScannedResidueIts: "click a scanned residue: its row",
  excluded2: (skipped: string) => `Excluded: ${skipped}.`,
  notComputed: (failed: string) => `Not computed: ${failed}.`,
  jobNotFound: "Job not found",
  jobNotRead: "Job not read",
  hideTheForm: "Hide the form",
  newMutagenesisOrScan: "New mutagenesis or scan",
  computationsOnThisStructure: "Computations on this structure",
  computationsOnThisStructure2: (historyCount: number) => `Computations on this structure (${historyCount})…`,
  readTheHistoryAgain: "Read the history again",
  noMutagenesisOnThisStructure: "No mutagenesis on this structure",
  singleOrMultiplePointMutations:
    "Single or multiple point mutations (also from the UniProt variants) and alanine scan, with a " +
    "qualitative estimate of the effect on stability.",
  mutagenesisOf: (label: string) => `Mutagenesis of ${label}`,
};
