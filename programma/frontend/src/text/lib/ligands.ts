/** Testi rivolti all'utente di src/lib/ligands.ts. */
export const LIGANDS = {
  metal: "metal",
  knownCofactor: "known cofactor",
  additive: "additive",
  otherLigand: "other ligand",
  modifiedResidue: "modified residue",
  water: "water",
  coordinates: (metals: string) => `coordinates ${metals}`,
  andMore: (partnersCount: number) => ` and ${partnersCount} more`,
  with: (groups: string) => `with ${groups}`,
  waterChosen: "water chosen",
  watersChosen: "waters chosen",
  noLigandCofactorOrMetal: (watersText: string) => `No ligand, cofactor, or metal in the chosen chains${watersText}.`,
  group: "group",
  groups: "groups",
  additivesAndBufferIonsExcluded: " (additives and buffer ions excluded by default)",
  ofChosen: (chosen: number, usableCount: number, note: string, note2: string, watersText: string) =>
    `${chosen} of ${usableCount} ${note} chosen${note2}${watersText}.`,
  donor: "donor",
  donors: "donors",
  expected: (expected: string) => ` (expected ${expected})`,
};
