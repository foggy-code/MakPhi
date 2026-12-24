/** Testi rivolti all'utente di src/components/CoverageAlerts.tsx. */
export const COVERAGE_ALERTS = {
  covered: "covered",
  partly: "partly",
  uncovered: "uncovered",
  checkOfDisorderAndDomains: (error: string) => `Check of disorder and domains failed: ${error}`,
  checkingDisorderAndDomainsOf: "Checking disorder and domains of the target…",
  suggestion: "Suggestion.",
  notAssessed: (label: string) => `${label}: not assessed (`,
  domainsNotChecked: "Domains not checked.",
  detailsOfTheCheck: "Details of the check",
  coveragePercent: (coverage: string) => `coverage ${coverage}%`,
  targetResiduesWithATemplate: (covered: string) => `Target residues with a template residue facing them: ${covered}.`,
  domain: "Domain",
  residues: "Residues",
  covered2: "Covered",
  status: "Status",
};
