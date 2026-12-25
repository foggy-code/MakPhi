/** Testi rivolti all'utente di src/components/StructuralAnalysis.tsx. */
export const STRUCTURAL_ANALYSIS = {
  noInteractionsWithTheseFilters: "No interactions with these filters.",
  donor: "Donor",
  acceptor: "Acceptor",
  cation: "Cation",
  anion: "Anion",
  residue1CationOrRing: "Residue 1 (cation or ring)",
  ring: "Ring",
  cysteine: "Cysteine",
  distance: "Distance (Å)",
  type: "Type",
  geometry: "Geometry",
  highlightTheTwoResiduesIn: "Highlight the two residues in 3D and show the geometry",
  betweenChains: "between chains",
  chains: (chains: string, chains2: string) => `Chains ${chains} – ${chains2}`,
  plausibility: (level: string) => `plausibility: ${level}`,
  highlightTheInterface: "Highlight the interface",
  interfaceArea: "Interface area",
  totalBuriedArea2: (buried: string) => `total buried area ${buried} Å² (÷ 2)`,
  belowLowPlausibilityUpTo: (low: string, high: string) =>
    `Below ${low} Å² low plausibility, up to ${high} Å² uncertain, above that compatible with a biological ` +
    `interface.`,
  residues: "Residues",
  interactionsBetweenTheChains: "Interactions between the chains",
  hBondsSaltBridgesDisulfides: (hbonds: number, salt_bridges: number, disulfides: number, pi_stacking: number) =>
    `${hbonds} H-bonds, ${salt_bridges} salt bridges, ${disulfides} disulfides, ${pi_stacking} aromatic`,
  apolarArea: "Apolar area",
  residuesApolarPolarCharged: (apolar: string | number, polar: string | number, charged: string | number) =>
    `residues: ${apolar} apolar, ${polar} polar, ${charged} charged`,
  compositionOfTheInterfaceResidues: (entries: string) => `Composition of the interface residues: ${entries}.`,
  chain: (c: string) => `Chain ${c}:`,
  sasaApolar: (delta: string, apolar_delta: string) => `ΔSASA ${delta} Å² (apolar ${apolar_delta} Å²)`,
  buriedSurfacePerResidueSasa: "Buried surface per residue (ΔSASA)",
  residues2: (itemsCount: number) => `${itemsCount} residues`,
  sasaOfTheInterfaceResidues: (name: string) => `ΔSASA of the interface residues · chains ${name}`,
  accessibleSurfaceLostInThe: "Accessible surface lost in the complex, per residue; colors as in 3D (interface)",
  residues3: "residues",
  hydrogenBonds: "Hydrogen bonds",
  fromTheFile: "from the file",
  placed: "placed",
  backboneMixedSideChainsHydrogens: (
    hbonds_backbone: number,
    hbonds_mixed: number,
    hbonds_sidechain: number,
    note: string,
  ) =>
    `${hbonds_backbone} backbone, ${hbonds_mixed} mixed, ${hbonds_sidechain} side chains · hydrogens ${note}`,
  betweenDifferentChains: (hbonds: number) => `${hbonds} between different chains.`,
  saltBridges: "Salt bridges",
  nO40Barlow: "N–O ≤ 4.0 Å (Barlow & Thornton 1983)",
  betweenDifferentChains2: (salt_bridges: number) => `${salt_bridges} between different chains.`,
  disulfideBridges: "Disulfide bridges",
  sgSg200: "SG–SG 2.0 ± 0.2 Å",
  betweenDifferentChains3: (disulfides: number) => `${disulfides} between different chains.`,
  aromatic: "Aromatic",
  stackingCation: (pi_stacking: number, cation_pi: number) => `${pi_stacking} π-stacking, ${cation_pi} cation–π`,
  betweenDifferentChains4: (aromatic: number) => `${aromatic} between different chains.`,
  colorBy: "Color by",
  noHighlight: "No highlight",
  clickAnInteractionTheTwo:
    "Click an interaction: the two residues as orange sticks · click in 3D: filters the tables by that " +
    "residue.",
  structureNotAvailableForThe: "Structure not available for the 3D view.",
  typeOfInteraction: "Type of interaction",
  filterByChain: "Filter by chain",
  residue27K27Lys27A: "Residue: 27, K27, LYS27, A:27",
  filterByResidue: "Filter by residue",
  allResidues: "All residues",
  of: (rowsCount: number, allCount: number) => `${rowsCount} of ${allCount}`,
  detailsOfTheInteraction: "Details of the interaction",
  highlightAndCenterTheTwo: "Highlight and center the two residues in the 3D view",
  showIn3d: "Show in 3D",
  interfacesBetweenChains: "Interfaces between chains",
  residuesWithSasa: (method: string, min_delta: string) => `${method} · residues with ΔSASA > ${min_delta} Å²`,
  noPairOfChainsIs: "No pair of chains is in contact: no interface.",
  conservation: "Conservation",
  sequencesColumns: (sequences: number, columns: number, source: string) =>
    `${sequences} sequences, ${columns} columns · ${source}.`,
  chain2: "Chain",
  row: ": row",
  identityPercentCoveragePercentOf: (
    identity: string,
    coverage: string,
    scored: number,
    residues: number,
    mean: string,
  ) =>
    `(identity ${identity}%, coverage ${coverage}%) · ${scored} of ${residues} residues with a score, mean ` +
    `${mean}`,
  withoutConservationTheMostSimilar: (best_row: string, identity: string, coverage: string) =>
    `without conservation: the most similar row (${best_row}) has identity ${identity}% and coverage ` +
    `${coverage}%.`,
  conservationPerResidue: "Conservation per residue",
  score011Conserved: "Score 0–1 (1 = conserved) · click a bar: the residue in 3D and in the tables",
  notAlignedToTheRow: "not aligned to the row",
  inTheRow: (row_aa: string | number) => ` (${row_aa} in the row)`,
  column: (column: number, note: string) => `column ${column}${note}`,
  conservationScore: "Conservation score",
  noScoreGapOrNot: "No score (gap or not aligned)",
  score011Normalized: (gap_cutoff: number) =>
    `Score 0–1 = (1 − normalized Shannon entropy) × (1 − gap fraction), with Henikoff sequence weights; ` +
    `columns with more than ${gap_cutoff}% gaps have no score (Capra & Singh 2007). In 3D the colors of the ` +
    `ConSurf palette on an absolute scale.`,
  criteriaAndSources: "Criteria and sources",
  dA35And:
    ": D…A ≤ 3.5 Å and D…A–AA ≥ 90°; with the hydrogen H…A ≤ 2.5 Å and D–H…A ≥ 120° (Baker & Hubbard 1984; " +
    "angles as in HBPLUS, McDonald & Thornton 1994). Hydrogens from the file if present, otherwise placed " +
    "where the geometry is fixed (backbone N–H as in DSSP, NH of the rings, NH₂ of the amides and of Arg); " +
    "for OH and NH₃⁺, which rotate, AA–D…A ≥ 90°.",
  aChargedOOfAsp:
    ": a charged O of Asp/Glu within 4.0 Å of an N of Lys/Arg/His (Barlow & Thornton 1983); histidine is " +
    "charged only if protonated.",
  stackingWithCentroids55:
    ": π-stacking with centroids ≤ 5.5 Å, offset ≤ 2.0 Å, parallel (≤ 30°) or T-shaped (≥ 60°); cation–π " +
    "with NZ of Lys or CZ of Arg ≤ 6.0 Å from the centroid (McGaughey et al. 1998; Gallivan & Dougherty " +
    "1999; PLIP parameters, Salentin et al. 2015).",
  sgSg2002: ": SG–SG 2.0 ± 0.2 Å; χ3 usually close to ±90° (Richardson 1981).",
  interfaces: "Interfaces",
  sasa1BetweenTheIsolated:
    ": ΔSASA > 1 Å² between the isolated chain and the pair of chains (Shrake & Rupley, 1.4 Å probe); area = " +
    "buried area / 2 as in PISA. Plausibility from the area alone: < 400 Å² low (crystal contacts, Janin et " +
    "al. 2008), 400–600 uncertain, ≥ 600 compatible (Lo Conte et al. 1999).",
  onlyAminoAcidsAreConsidered: "Only amino acids are considered: waters, ligands, and ions are excluded.",
  conservationFrom: "Conservation from",
  none: "None",
  fromAnAlignmentOfThe: "From an alignment of the project",
  fromSequencesOrAFile: "From sequences or a file",
  alignmentOfTheProject: "Alignment of the project",
  chooseAnAlignment: "— choose an alignment —",
  noCompletedAlignmentInThe:
    "No completed alignment in the project: compute it in the Alignments page (multiple mode) or paste the " +
    "sequences.",
  multipleAlignment: "Multiple alignment",
  n1ubqMqifvktltgHomologMqifvktltgFasta:
    ">1UBQ\nMQIFVKTLTG...\n>homolog\nMQIFVKTLTG...\n(FASTA, Clustal, Stockholm… alignment; sequences of " +
    "different lengths are aligned)",
  loadAnAlignmentFromA: "Load an alignment from a file",
  rowOfTheStructureSequence: "Row of the structure sequence",
  rowOfTheStructureSequenceOptional:
    "Row of the structure sequence (optional: otherwise the one most similar to each chain)",
  recomputeTheAnalysis: "Recompute the analysis",
  analyzeInteractions: "Analyze interactions",
  withConservation: ", with conservation",
  analysisComputed: (finished_at: string, note: string) => `Analysis computed ${finished_at}${note}.`,
  structuralAnalysisNotComputedYet: "Structural analysis not computed yet",
  hydrogenBondsSaltBridgesDisulfide:
    "Hydrogen bonds, salt bridges, disulfide bridges, aromatic interactions, interfaces between chains, and, " +
    "with a multiple alignment, the conservation mapped onto the structure.",
  structuralAnalysis: (note: string) => `Structural analysis${note}`,
  analysisNotFound: (message: string) => `Analysis not found: ${message}`,
  jobIsNotAStructural: (jobId: string) => `Job ${jobId} is not a structural analysis.`,
};
