/** Testi rivolti all'utente di src/lib/preflight.ts. */
export const PREFLIGHT = {
  error: "error",
  warning: "warning",
  note: "note",
  thereIsAWarningStart: "There is a warning: start anyway?",
  thereAreWarningsStartAnyway: (warningsCount: number) => `There are ${warningsCount} warnings: start anyway?`,
  days: (s: number) => `${s} days`,
  aboutFromTo: (seconds: string, low: string, high: string) => `about ${seconds} (from ${low} to ${high})`,
  errors: "errors",
  warnings: "warnings",
  noProblems: "no problems",
  notes: "notes",
};
