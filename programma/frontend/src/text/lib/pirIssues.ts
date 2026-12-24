/** Testi rivolti all'utente di src/lib/pirIssues.ts. */
export const PIR_ISSUES = {
  chainSeparatorNotInThe: "Chain separator \"/\" not in the same column in all the entries",
  columnMadeOnlyOfGaps: "Column made only of gaps: it can be removed",
  targetResiduesWithNoTemplate: (to: number) =>
    `Target residues with no template facing them (${to}): MODELLER builds them without a template`,
  inThePirInThe: (letter: string, residue: string) =>
    `${letter} in the PIR, ${residue} in the file: MODELLER will stop`,
  n1Error: "1 error",
  errors: (err: number) => `${err} errors`,
  n1Warning: "1 warning",
  warnings: (warn: number) => `${warn} warnings`,
  n1Note: "1 note",
  notes: (info: number) => `${info} notes`,
};
