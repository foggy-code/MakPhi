/** Testi rivolti all'utente di src/lib/disorder.ts. */
export const DISORDER = {
  disorderFoldIndex: "Disorder (FoldIndex)",
  noRegionOfAtLeast: (min_region: number) => `no region of at least ${min_region} residues`,
  predictedDisorderedRegionResiduesMean: (span: string, rCount: number, mean_score: string) =>
    `Predicted disordered region ${span} (${rCount} residues, mean FoldIndex ${mean_score})`,
  lowComplexitySeg: "Low complexity (SEG)",
  none: "none",
  lowComplexity: (span: string, composition: string) => `Low complexity ${span}: ${composition}`,
  domainsInterPro: "Domains (InterPro)",
  noAnnotatedDomains: "no annotated domains",
  secStructureGor: "Sec. structure (GOR)",
  coilOnly: "coil only",
  helix: "helix",
  strand: "β-strand",
  predicted: (note: string, span: string) => `Predicted ${note} ${span}`,
  noLongDisorderedRegionAt: (min_region: number) =>
    `No long disordered region (at least ${min_region} residues with FoldIndex < 0).`,
  predictedDisorderedRegion: "Predicted disordered region",
  predictedDisorderedRegions: (n: string | number) => `${n} predicted disordered regions`,
  percentOfTheResidues: (note: string, regions: string, fraction: string) =>
    `${note}: ${regions} (${fraction}% of the residues).`,
  noLowComplexityRegion: "No low-complexity region.",
  lowComplexity2: (regions: string) => `Low complexity: ${regions}.`,
  uncoveredDisorder: "uncovered disorder",
  uncoveredDomain: "uncovered domain",
  partlyCoveredDomain: "partly covered domain",
  coveredDisorder: "covered disorder",
  noneAnnotated: "none annotated",
  domainsFrom: (source: string | null, accession: string | null, note: string) =>
    `Domains from ${source} (${accession}): ${note}.`,
  methodFromTheSequenceAlone: (summary: string, method: string) => `${summary} Method: ${method}, from the sequence alone (indicative).`,
};
