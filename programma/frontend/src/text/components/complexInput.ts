/** Testi rivolti all'utente di src/components/ComplexInput.tsx. */
export const COMPLEX_INPUT = {
  sameAsChain: (same_as: string | number) => ` (same as chain ${same_as})`,
  chainOfTheTemplateResidues: (template_chain: string, name: string, note: string, cCount: number) =>
    `Chain ${template_chain} of the template ← ${name}${note} · ${cCount} residues`,
  theAlignmentDoesNotHave: "The alignment does not have the same number of chains in all the entries.",
  fromTheProject: "From the project",
  paste: "Paste",
  sameAs: "Same as…",
  chain: (chain: string) => `Chain ${chain}`,
  aaInTheTemplate: (residues: number) => `(${residues} aa in the template)`,
  sequenceOfChain: (chain: string) => `Sequence of chain ${chain}`,
  projectSequence: "— project sequence —",
  noSequencesInTheProject: "No sequences in the project",
  targetSequenceForThisChain: "Target sequence for this chain (text or FASTA)",
  sameSequenceAsChain: "— same sequence as chain —",
  chain2: (chain: string, note: string) => `chain ${chain}${note}`,
  residues: (length: number) => `${length} residues`,
  noSequence: "no sequence",
  sameAsChainHomoOligomer: (sameAs: string) => ` · same as chain ${sameAs} (homo-oligomer)`,
  wasAlreadyInTheLibrary: (id: string) => `${id} was already in the library`,
  assemblyImportedAsTemplate: (id: string) => `Assembly imported as template ${id}`,
  templateOfTheComplex: "Template of the complex",
  aStructureWithSeveralChains: "A structure with several chains, or a biological assembly imported from its structure.",
  templateFromTheLibrary: "— template from the library —",
  libraryEmptyDownloadATemplate: "Library empty: download a template",
  chain3: "chain",
  chains: "chains",
  assemblyOf: (assembly_id: string, source_id: string) => ` · assembly ${assembly_id} of ${source_id}`,
  pdbCodeEG4hhb: "PDB code (e.g. 4HHB)",
  pdbCode: "PDB code",
  downloadFromRcsb: "Download from RCSB",
  assemblyOf2: (assembly_id: string, source_id: string, chains: string) =>
    `Assembly ${assembly_id} of ${source_id}: ${chains}.`,
  biologicalAssembliesOf: (templateId: string) => `Biological assemblies of ${templateId}`,
  importAndUse: "Import and use",
  sameAsTheChainsOf: "same as the chains of the file: use the template directly",
  aSingleProteinChain: "a single protein chain",
  nameOfTheComplex: "Name of the complex",
  targetSequenceForEachTemplate: "Target sequence for each template chain",
  chainsResiduesMaximumChainsAnd: (
    chains: number,
    residues: number,
    maxComplexChains: number,
    maxComplexResidues: number,
  ) =>
    `${chains} chains, ${residues} residues (maximum ${maxComplexChains} chains and ${maxComplexResidues} ` +
    `residues: MODELLER's time grows with the residues of the model). The model chains will have the names ` +
    `of the template, with the residues numbered from 1.`,
  chooseTheTemplate: "Choose the template",
  modellerSymmetryRestraintsOnThe:
    "MODELLER symmetry restraints on the C-alphas: each identical chain is restrained to the first of its " +
    "group",
  symmetryRestraintsBetweenChainsWith: "Symmetry restraints between chains with the same sequence",
  noPairOfIdenticalChains: "(no pair of identical chains)",
  weight: "Weight",
  weightOfTheSymmetryRestraints: "Weight of the symmetry restraints",
  default1AsInThe:
    "default 1, as in the MODELLER manual: the chains remain identical to each other, and their arrangement " +
    "comes from the template.",
  previewOfTheAlignmentBy: "Preview of the alignment by chain",
  modellerAlignsEachTargetChain: "MODELLER aligns each target chain on its template chain (align2d).",
};
