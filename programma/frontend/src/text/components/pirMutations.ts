/** Testi rivolti all'utente di src/components/PirMutations.tsx. */
export const PIR_MUTATIONS = {
  conservative: "conservative",
  neutral: "neutral",
  radical: "radical",
  substitutions: "Substitutions",
  withRespectToTheOriginal: (mutationsCount: number) => `${mutationsCount} with respect to the original sequences`,
  copyList: "Copy list",
  restoreAllTheResiduesTo: "Restore all the residues to the original ones",
  undoAll: "Undo all",
  oneTemplateResidueHasChanged: "One template residue has changed",
  templateResiduesHaveChanged: (onTemplatesCount: number) => `${onTemplatesCount} template residues have changed`,
  modellerReadsTheCoordinatesFrom: (note: string) =>
    `${note}: MODELLER reads the coordinates from the structure file and stops if the residue in the ` +
    `alignment does not match. This is only right for correcting a PIR that already did not match.`,
  thisEntry: "this entry",
  theseEntries: "these entries",
  theNumberOfResiduesChanged: (lengthChanged: string, note: string) =>
    `${lengthChanged}: the number of residues changed in the PIR text, so the substitutions (counted by ` +
    `position) can no longer be listed for ${note}.`,
  currentSequencesAction: "Use the current sequences as the reference",
  repeatedCodesThoseEntriesAre: (duplicated: string) =>
    `Repeated codes (${duplicated}): those entries are not compared with the original, because it would not ` +
    `be known which one to refer to. Give each entry a different code.`,
  entry: "Entry",
  substitution: "Substitution",
  column: "Column",
  target: "target",
  moveTheGridCursorTo: "Move the grid cursor to this residue",
  go: "Go",
  restoreTheResidueTo: (residueText: string) => `Restore the residue to ${residueText}`,
  undo: "Undo",
  numberingByChainAsIn:
    "Numbering by chain, as in the MakPhi models: the first chain starts from the first residue given in the " +
    "second PIR line (1 if missing), the following ones (after \"/\") from 1. With several chains the " +
    "substitution carries the chain name (B:K2R): the first and the last come from the second PIR line, " +
    "those in between are assumed in alphabetical order. For the templates, if the numbering of the " +
    "structure file has jumps, the later numbers are only sequential.",
};
