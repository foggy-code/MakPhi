/** Testi rivolti all'utente di src/components/ComplexResults.tsx. */
export const COMPLEX_RESULTS = {
  modelTemplateArea: "Model / template area",
  templateContactsReproduced: "Template contacts reproduced",
  of: (reproduced_contacts: number, native_contacts: number) => `${reproduced_contacts} of ${native_contacts}`,
  templateInterfaceResidues: "Template interface residues",
  conservedNotAligned: (template_residues: number, conserved: number, unaligned: number) =>
    `${template_residues} (${conserved} conserved, ${unaligned} not aligned)`,
  notAssessable: "not assessable",
  receptorLigand: "Receptor · ligand",
  theLongerChainIsSuperposed: (receptor: string, ligand: string) =>
    `${receptor} · ${ligand} (the longer chain is superposed, the shorter one is measured)`,
  conserved: (conserved_residuesCount: number) => `Conserved (${conserved_residuesCount})`,
  none: "none",
  lostInTheModel: (lost_residuesCount: number) => `Lost in the model (${lost_residuesCount})`,
  complexChains: (chainsCount: number) => `Complex · ${chainsCount} chains`,
  comparedWithTheTemplate: (template: string | number) => ` compared with the template ${template}`,
  interfacesOf: (selected: string, note: string) => `interfaces of ${selected}${note}`,
  chainsAndInterfacesIn3d: "Chains and interfaces in 3D",
  chainOfTheTemplate: (template_chain: string | number) => ` ← chain ${template_chain} of the template`,
  sameAs: (same_as: string | number) => `, same as ${same_as}`,
  aa: (model_chain: string | number, note: string, cCount: number, note2: string) =>
    `${model_chain}${note} (${cCount} aa${note2})`,
  modelChainsResiduesNumberedFrom: (chains: string) =>
    `Model chains: ${chains}. Residues numbered from 1 in each chain.`,
  symmetryRestraintsOnTheC: (groups: string, weight: string) =>
    `Symmetry restraints on the C-alphas between ${groups} (weight ${weight}).`,
  symmetryRequestedButNotApplied: "Symmetry requested but not applied: no pair of chains with the same sequence.",
  withoutSymmetryRestraints: "Without symmetry restraints.",
  details: "Details",
  chains: "Chains",
  interfaceAreaHalfOfThe: "Interface area = half of the buried area (PISA); that of the template in parentheses",
  areaTemplate: "Area (template), Å²",
  templateInterfaceResiduesWhoseAligned:
    "Template interface residues whose aligned residue is at the interface in the model too",
  conserved2: "Conserved",
  fractionOfTheContactsBetween:
    "Fraction of the contacts between residues of the template (within 5 Å) present in the model",
  backboneRmsdOfTheInterface: "Backbone RMSD of the interface residues after the superposition",
  rmsdOfTheShorterChain: "RMSD of the shorter chain after the superposition of the longer one",
  dockQBasuWallner2016With: "DockQ (Basu & Wallner 2016) with the template as the reference",
  outcome: "Outcome",
  detailsOfTheInterface: "details of the interface",
  absentInTheTemplate: "absent in the template",
  modelInterfacesWithoutATemplate: "Model interfaces without a template to compare.",
  noInterfaceBetweenTheModel: "No interface between the model chains.",
  clickARowToSee:
    "Click a row to see its text and center the interface in 3D (green: conserved from the template, orange: " +
    "only in the model, red: lost); the arrow opens contacts and residues.",
};
