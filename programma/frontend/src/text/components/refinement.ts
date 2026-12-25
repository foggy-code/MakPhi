/** Testi rivolti all'utente di src/components/Refinement.tsx. */
export const REFINEMENT = {
  pDBFixerCompletesTheHeavyAtoms:
    "PDBFixer completes the heavy atoms and adds the hydrogens at pH 7; OpenMM minimizes the energy with the " +
    "AMBER ff14SB force field and the OBC2 implicit solvent, keeping the backbone (N, CA, C, O) close to the " +
    "starting positions with harmonic restraints of 10 kcal/mol/Å². Ligands, ions, and waters are excluded; " +
    "no missing residue is rebuilt.",
  bonds: "Bonds",
  angles: "Angles",
  torsions: "Torsions",
  nonbonded: "Nonbonded",
  solvationObc2: "Solvation (OBC2)",
  total: "Total",
  energyRefinement: "Energy refinement",
  energyRefinementStarted: "Energy refinement started",
  energyRefinementOf: (label: string) => `Energy refinement of ${label}`,
  cancel: "Cancel",
  start: "Start",
  atTheEndMakPhiCompares: (protocolText: string) =>
    `${protocolText} At the end MakPhi compares the quality before and after (Ramachandran, clashscore, ` +
    `DOPE) and the displacement of the backbone.`,
  shortMolecularDynamicsAt300: "Short molecular dynamics at 300 K with the same restraints, then a second minimization",
  durationOfTheDynamicsPs: "Duration of the dynamics (ps)",
  from05ToPs: (mdMaxPs: number) =>
    `From 0.5 to ${mdMaxPs} ps; 2 fs step. On the CPU, 10 ps of a 76-residue protein take about 2 minutes.`,
  keepTheHydrogensInThe: "Keep the hydrogens in the refined PDB",
  before: "Before",
  afterTheMinimization: "After the minimization",
  afterTheDynamics: "After the dynamics",
  final: "Final",
  term: "Term",
  difference: "Difference",
  gradeAfterTheRefinement: "Grade after the refinement",
  before2: (grade: string, grade_score: string) => `before ${grade} (${grade_score})`,
  energyForceField: "Energy (force field)",
  decreasedWithoutTheRestraintTerm: "decreased (without the restraint term)",
  notDecreased: "not decreased",
  beforeAfter: "Before → after",
  restraintsAtTheEnd: "Restraints at the end",
  backboneRmsd: "Backbone RMSD",
  nCaCOAtoms: (atoms: number, max_displacement: string, max_atom: string) =>
    `${atoms} N, CA, C, O atoms; maximum displacement ${max_displacement} Å (${max_atom})`,
  withoutSuperpositionTheRestraintsHold: (rmsd_no_fit: string) =>
    `Without superposition: ${rmsd_no_fit} Å (the restraints hold the backbone still, so the two values are ` +
    `close).`,
  metricsBetterWorseUnchanged: (better: number, worse: number, same: number) =>
    `${better} metrics better, ${worse} worse, ${same} unchanged`,
  beforeAfterComparison: "Before/after comparison",
  beforeCleanCopyGivenTo: "before = clean copy given to OpenMM (same residues, without ligands or hydrogens)",
  qualityOfTheRefinedStructure: "Quality of the refined structure",
  superpositionAndDeviationPerResidue: "Superposition and deviation per residue with respect to the starting structure",
  compareWithTheOriginal: "Compare with the original",
  refinedPdb: "Refined PDB",
  metric: "Metric",
  after: "After",
  outcome: "Outcome",
  higherIsBetter: "higher is better",
  lowerIsBetter: "lower is better",
  notAvailable: "not available",
  energyTermsKJMol: "Energy terms (kJ/mol)",
  minimizationDynamicsMinimization: "minimization, dynamics, minimization",
  minimization: "minimization",
  theyAreMeantForComparing:
    "They are meant for comparing before and after on the same structure, not different structures; the " +
    "restraint term is excluded.",
  refinedStructure: (refined_file: string) => `Refined structure · ${refined_file}`,
  protocolPreparationAndSources: "Protocol, preparation, and sources",
  preparation: "Preparation",
  excluded: (excluded: string) => `; excluded ${excluded}`,
  modifiedResidues: (modified: string) => `; modified residues ${modified}`,
  chainBreaks: (breaks: string) => `; chain breaks ${breaks}`,
  hydrogensOfTheFileRemoved: (hydrogens_removed: string | number) =>
    `; ${hydrogens_removed} hydrogens of the file removed`,
  residues: (residues: number, note: string, note2: string, note3: string, note4: string) =>
    `: ${residues} residues${note}${note2}${note3}${note4}.`,
  replaced: (nonstandard: string) => `; replaced ${nonstandard}`,
  eastmanEtAl2017Heavy: (heavy_atoms: number, terminal_atoms: number, hydrogens: number, ph: string, note: string) =>
    `(Eastman et al. 2017): ${heavy_atoms} heavy atoms and ${terminal_atoms} terminal atoms added, ` +
    `${hydrogens} hydrogens at pH ${ph}${note}.`,
  eastmanEtAl2017Platform: (
    platform: string,
    threads: number,
    forcefield: string,
    solvent: string,
    nonbonded: string,
    atoms: number,
  ) =>
    `(Eastman et al. 2017; platform ${platform}, ${threads} threads): ${forcefield} (Maier et al. 2015), ` +
    `${solvent} (Onufriev, Bashford & Case 2004); nonbonded interactions ${nonbonded}; ${atoms} atoms.`,
  restraints: "Restraints",
  onAtomsKKcalMol: (
    form: string,
    restrained_atoms: number,
    atoms: string,
    k_kcal_mol_A2: string,
    restraint_final: string,
  ) =>
    `: ${form} on ${restrained_atoms} atoms (${atoms}), k = ${k_kcal_mol_A2} kcal·mol⁻¹·Å⁻²; residual energy ` +
    `of the restraints ${restraint_final} kJ/mol.`,
  minimization2: "Minimization",
  langevinDynamicsOfPsAt: (
    ps: string,
    temperature_k: string | number,
    timestep_fs: string | number,
    friction_ps: string | number,
    seed: string | number,
  ) =>
    `; Langevin dynamics of ${ps} ps at ${temperature_k} K (step ${timestep_fs} fs, friction ${friction_ps} ` +
    `ps⁻¹, seed ${seed}) and second minimization`,
  noDynamics: "; no dynamics",
  lBfgsDownToKJ: (tolerance_kj_mol_nm: string, max_iterations: number, note: string) =>
    `L-BFGS down to ${tolerance_kj_mol_nm} kJ·mol⁻¹·nm⁻¹ (at most ${max_iterations} iterations)${note}.`,
  times: (entries: string) => `Times: ${entries}.`,
};
