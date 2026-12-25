/** Testi rivolti all'utente di src/components/AssembliesCard.tsx. */
export const ASSEMBLIES_CARD = {
  definedByTheAuthor: "defined by the author",
  definedByTheProgram: (note: string) => `defined by the program${note}`,
  originNotDeclared: "origin not declared",
  notProtein: " (not protein)",
  notProtein2: "· not protein",
  generatedChains: "Generated chains",
  chains: (chainsCount: number) => `${chainsCount} chains`,
  assembly: (id: string) => `Assembly ${id}`,
  fromTheEntitiesOfThe: "From the entities of the original chains (Chains card); stoichiometry as in RCSB",
  identityOperatorOnlyTheChains: "Identity operator only: the chains are those of the file",
  asInTheFile: "as in the file",
  createTheTemplateWithThe: "Create the template with the coordinates of the assembly (symmetry operators applied)",
  importAsTemplate: "Import as template",
  chains2: "Chains",
  protein: (chain_count: number, protein_chains: number) => `${chain_count} (${protein_chains} protein)`,
  chainsInTheFile: "Chains in the file",
  atoms: "Atoms",
  generators: "Generators",
  biologicalAssembly: "Biological assembly",
  assemblyOf: (assembly_id: string, source_id: string) => `assembly ${assembly_id} of ${source_id}`,
  modelTheComplex: "Model the complex",
  biologicalAssemblies: "Biological assemblies",
  wasAlreadyInTheLibrary: (id: string) => `${id} was already in the library`,
  assemblyImportedAs: (assemblyId: string, id: string) => `Assembly ${assemblyId} imported as ${id}`,
  pdbxStructAssemblyOfThe: "pdbx_struct_assembly of the mmCIF",
  remark350OfThePdb: "REMARK 350 of the PDB file",
  theAsymmetricUnitOfThe:
    "The asymmetric unit of the crystal is not always the biological assembly: to model a homo-oligomer " +
    "import the assembly and use it in the Complex mode of Modeling. The copied chains receive new names " +
    "(A–Z, a–z, 0–9), with the origin indicated.",
};
