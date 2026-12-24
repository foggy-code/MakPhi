/** Testi rivolti all'utente di src/components/StructureTools.tsx. */
export const STRUCTURE_TOOLS = {
  pocketSearch: "Pocket search",
  electrostaticComputation: "Electrostatic computation",
  liningResidues: (residuesCount: number) => `Lining residues (${residuesCount})`,
  highlightTheResidueIn3d: "Highlight the residue in 3D",
  pocketsByDruggabilityClickA: (pocketsCount: number) =>
    `${pocketsCount} pockets by druggability · click a row: the pocket in 3D and all its descriptors`,
  details: "Details",
  pocket: "Pocket",
  schmidtkeBarril2010ProbablyDruggable: (druggable: number) =>
    `Schmidtke & Barril 2010: ≥ ${druggable} probably druggable`,
  fpocketScoreOrderOfThe: "fpocket score (order of the pockets in the program)",
  score: "Score",
  spheres: "α spheres",
  fpocketHydrophobicityScore: "fpocket hydrophobicity score",
  hydroph: "Hydroph.",
  residues: "Residues",
  highlightThePocketIn3d: "Highlight the pocket in 3D",
  descriptorsOfPocket: (id: number) => `descriptors of pocket ${id}`,
  pocket2: (id: number) => `Pocket ${id}`,
  druggable: "druggable",
  pockets: "Pockets",
  pocketsOfAtLeast15: (program: string, residues: number, chains: number) =>
    `${program}; pockets of at least 15 alpha spheres on the protein only (${residues} residues, ${chains} ` +
    `chains).`,
  probablyDruggable: "Probably druggable",
  bestDruggability: "Best druggability",
  pocketResidues: (id: number, residues: number) => `pocket ${id} · ${residues} residues`,
  volumeOfTheBest: "Volume of the best",
  monteCarloEstimateByFpocket: "Monte Carlo estimate by fpocket",
  fpocketFoundNoPocketsWith: "fpocket found no pockets with at least 15 alpha spheres.",
  showAllThePockets: "Show all the pockets",
  pocketResiduesAsOrangeSticks: (id: string | number, druggabilityLabel: string) =>
    `Pocket ${id}: ${druggabilityLabel}, residues as orange sticks.`,
  theFirstPocketsColoredBy: (count: number) => `The first ${count} pockets colored by druggability.`,
  smallSpheresCentersOfThe: (note: string) =>
    `${note} Small spheres: centers of the alpha spheres; white sphere: center of the pocket. Click a ` +
    `residue: its pocket.`,
  structureNotAvailableForThe: "Structure not available for the 3D view.",
  pocketDescriptors: "Pocket descriptors",
  perPocketInTheOrder: (label: string, note: string) =>
    `${label}${note} per pocket, in the order of the table; colors as in 3D · click a bar for the pocket`,
  pockets2: "pockets",
  metric: "Metric",
  fpocketPdbProteinAndAlpha: "fpocket PDB: protein and alpha spheres (STP residues)",
  pdbWithTheSpheres: "PDB with the spheres",
  descriptorsInfoTxt: "Descriptors (info.txt)",
  methodAndSources: "Method and sources",
  leGuillouxSchmidtkeTuffRy:
    "(Le Guilloux, Schmidtke & Tufféry, BMC Bioinformatics 10:168, 2009): alpha spheres (empty, tangent to 4 " +
    "atoms) with a radius of 3.4–6.2 Å grouped into pockets of at least 15 spheres; default parameters. " +
    "Volume estimated with Monte Carlo (small differences between runs).",
  n01SchmidtkeBarrilJ:
    "0–1 (Schmidtke & Barril, J. Med. Chem. 53:5858, 2010): logistic regression on the pocket descriptors; ≥ " +
    "0.5 probably able to bind a small drug-like molecule. It is a statistical indicator, not a prediction " +
    "of affinity.",
  theComputationUsesACopy:
    "The computation uses a copy of the structure with the protein only: ligands, ions, and waters are " +
    "excluded, so the sites they occupy appear as empty pockets.",
  recomputeThePockets: "Recompute the pockets",
  findThePocketsFpocket: "Find the pockets (fpocket)",
  computed: (finished_at: string) => `Computed ${finished_at}.`,
  pocketsNotComputedYet: "Pockets not computed yet",
  fpocketSearchesForTheCavities:
    "fpocket searches for the cavities of the surface, ranks them by druggability, and lists the residues " +
    "that line them.",
  none: "None.",
  netChargeAtPH: (ph: string) => `Net charge at pH ${ph}`,
  chargedResiduesCharge05: (positive: number, negative: number) =>
    `Charged residues (|charge| ≥ 0.5 in the PQR, termini included in the first and last residue): ` +
    `${positive} positive and ${negative} negative.`,
  surfacePotential: "Surface potential",
  meanExposedResidues: (mean: string, residues: number) => `mean ${mean} · ${residues} exposed residues`,
  mapFromToKTE: (min: string, max: string, points: string, mv: string) =>
    `Map: from ${min} to ${max} kT/e over ${points} points; 1 kT/e = ${mv} mV.`,
  markedResidues: "Marked residues",
  potentialKTE: (threshold: string) => `|potential| > ${threshold} kT/e`,
  apbsGrid: "APBS grid",
  spacingMbEstimated: (spacing: string, memory_mb: string) => `spacing ${spacing} Å · ${memory_mb} MB estimated`,
  coarseGrid: "Coarse grid",
  fineGrid: "Fine grid",
  center: "Center",
  memory: "Memory",
  gridCoarsenedToStayWithin: " · grid coarsened to stay within the limit",
  ofMb: (memory_mb: string, ceiling_mb: string, note: string) => `${memory_mb} of ${ceiling_mb} MB${note}`,
  noHighlight: "No highlight",
  redNegativeBluePositiveSaturated:
    "Red negative, blue positive, saturated at ±5 kT/e; gray: buried residues. Click a residue to highlight " +
    "it.",
  potentialPerResidue: "Potential per residue",
  residues2: "residues",
  charge: (charge: string) => `Charge ${charge}`,
  exposedAtomsPoints: (exposed_atoms: number, points: number) => `${exposed_atoms} exposed atoms · ${points} points`,
  negative: "Negative",
  positive: "Positive",
  withinKTENotMarked: (threshold: string) => `Within ±${threshold} kT/e (not marked)`,
  buriedNoValue: "Buried (no value)",
  potentialOf: (resname: string, chain: string, resnum: string) => `Potential of ${resname} ${chain}${resnum}`,
  markedNegative: "marked negative",
  markedPositive: "marked positive",
  highlightAndCenterTheResidue: "Highlight and center the residue in the 3D view",
  showIn3d: "Show in 3D",
  mostPositive: "Most positive",
  mostNegative: "Most negative",
  amongTheMostChargedResidues: (extremeMinPoints: number) =>
    `Among the most charged residues only those with at least ${extremeMinPoints} surface points: the value ` +
    `of an almost buried residue is not very stable (it remains in 3D, in the strip, and in the chart ` +
    `anyway).`,
  chargedResidues: "Charged residues",
  residues3: (chargedCount: number) => `${chargedCount} residues`,
  residue: "Residue",
  charge2: "Charge",
  potentialKTE2: "Potential (kT/e)",
  exposedAtoms: "Exposed atoms",
  openDXMapOfThePotential: "OpenDX map of the potential (kT/e): PyMOL, Chimera, VMD",
  potentialMapDx: "Potential map (.dx)",
  chargesAndRadiiFromPdb2pqr: "Charges and radii from PDB2PQR",
  apbsInputToRepeatThe: "APBS input to repeat the computation",
  apbsInput: "APBS input",
  parametersAndSources: "Parameters and sources",
  jurrusEtAlProteinSci: "(Jurrus et al., Protein Sci. 27:112, 2018) with the force field",
  sitkoffSharpHonig1994Parameterized: " (Sitkoff, Sharp & Honig 1994: parameterized for Poisson-Boltzmann)",
  amberFf99FromPdb2pqr: " (AMBER ff99 from PDB2PQR)",
  protonationAtPHWith: (note: string, ph: string) => `${note}; protonation at pH ${ph} with`,
  olssonEtAl2011Residue:
    "(Olsson et al. 2011). Residue charge: sum of the atomic charges, chain termini included in the first " +
    "and last residue.",
  bakerEtAlPnas98: (
    pdie: string,
    sdie: string,
    ionic_strength: string,
    ion_radius: string,
    temperature: string,
    srad: string,
  ) =>
    `(Baker et al., PNAS 98:10037, 2001): linearized Poisson-Boltzmann, mg-auto with grids sized as in ` +
    `psize.py; dielectric ${pdie} (protein) and ${sdie} (solvent), ionic strength ${ionic_strength} mM (±1 ` +
    `ions of radius ${ion_radius} Å), ${temperature} K, smooth molecular surface with a ${srad} Å probe.`,
  interpolationOfTheMapOn: (probe: string, points_per_atom: number, mv: string) =>
    `: interpolation of the map on the points of the solvent-accessible surface (${probe} Å probe, ` +
    `${points_per_atom} points per atom, Shrake & Rupley 1973), averaged per atom and then over the exposed ` +
    `atoms of the residue. 1 kT/e = ${mv} mV at 298.15 K.`,
  times: (entries: string) => `Times: ${entries}.`,
  pHBetween0And14: "pH between 0 and 14",
  forceField: "Force field",
  parseForPoissonBoltzmann: "PARSE (for Poisson-Boltzmann)",
  recompute: "Recompute",
  computeThePotentialApbs: "Compute the potential (APBS)",
  computedPH: (finished_at: string, forcefield: string, ph: string) =>
    `Computed ${finished_at} (${forcefield}, pH ${ph}).`,
  electrostaticPotentialNotComputedYet: "Electrostatic potential not computed yet",
  pdb2pqrAssignsChargesAndRadii:
    "PDB2PQR assigns charges and radii at pH 7 (PROPKA), APBS solves the Poisson-Boltzmann equation; the " +
    "potential on the surface colors the residues.",
  electrostatics: "Electrostatics",
  computationNotFound: (message: string) => `Computation not found: ${message}`,
  jobIsNotOfThis: (jobId: string) => `Job ${jobId} is not of this type.`,
  residueCount: (count: number, list: string) => `${count} residues: ${list}`,
  meanOverTheExposedAtoms: (forcefield: string, ph: string) =>
    `Mean over the exposed atoms (kT/e, ${forcefield}, pH ${ph}) · click a bar for the residue`,
};
