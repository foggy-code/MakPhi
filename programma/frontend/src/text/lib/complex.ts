/** Testi rivolti all'utente di src/lib/complex.ts. */
export const COMPLEX = {
  complex: "complex",
  chooseTheTemplateOrAssembly: "Choose the template (or assembly) of the complex.",
  chooseAtLeastTwoTemplate: "Choose at least two template chains: for a single chain use the automatic alignment.",
  tooManyChainsMaximum: (rowsCount: number, maxComplexChains: number) =>
    `Too many chains (${rowsCount}, maximum ${maxComplexChains}).`,
  chainTheChainWhoseSequence: (chain: string) =>
    `Chain ${chain}: the chain whose sequence should be repeated is not among the chosen ones.`,
  chainChainHasNoSequence: (chain: string, sameAs: string) =>
    `Chain ${chain}: chain ${sameAs} has no sequence of its own.`,
  theComplexHasResiduesIn: (residues: number, maxComplexResidues: number) =>
    `The complex has ${residues} residues in all (maximum ${maxComplexResidues}: MODELLER's time grows with ` +
    `the residues of the model).`,
  chain: (k: number) => `Chain ${k}`,
  interfaceConservedFromTheTemplate: "Interface conserved from the template",
  interfaceOnlyInTheModel: "Interface only in the model",
  templateInterfaceLost: "Template interface lost",
  interfaceResidueInTheTemplate: "interface residue in the template, not in the model",
  chainsAndInterfacesOfThe: "Chains and interfaces of the complex",
  interface: (model_chains: string) => `Interface ${model_chains}`,
  outsideTheInterface: "outside the interface",
  chain2: (c: string) => `chain ${c}`,
  interfaceAnalysisFailedForThe: (selected: string) =>
    `Interface analysis failed for the best model (${selected}): see the job log.`,
  interfacesNotAnalyzedForThey: (selected: string) =>
    `Interfaces not analyzed for ${selected}: they are in the result for the best model and in the report of ` +
    `the models with the quality analysis.`,
  monomer: "monomer",
  dimer: "dimer",
  trimer: "trimer",
  tetramer: "tetramer",
  pentamer: "pentamer",
  hexamer: "hexamer",
  heptamer: "heptamer",
  octamer: "octamer",
  nonamer: "nonamer",
  decamer: "decamer",
  dodecamer: "dodecamer",
  proteinChains: (proteinChains: number) => `${proteinChains} protein chains`,
  noProteinChains: "no protein chains",
  homo: "homo",
  hetero: "hetero",
  oligomerWithChains: (prefix: string, chains: number) => `${prefix}-oligomer with ${chains} chains`,
  entities: (sortedCount: number) => `${sortedCount} entities`,
  withOperator: (chain: string, source: string, operator: string) => `${chain} = ${source} with operator ${operator}`,
  fromTheAuthor: "from the author",
  fromTheProgram: (note: string) => `from the program${note}`,
  assembly: (id: string) => `Assembly ${id}`,
  chains: (chains: string, note: string) => `chains ${chains}${note}`,
  theTargetSequenceForChain: (chain: string) => `The target sequence for chain ${chain} is missing.`,
};
