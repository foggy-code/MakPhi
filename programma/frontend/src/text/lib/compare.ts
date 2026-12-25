/** Testi rivolti all'utente di src/lib/compare.ts. */
export const COMPARE = {
  best: " (best)",
  withOfA: (aa_a: string, resnum_a: string) => `with ${aa_a}${resnum_a} of A`,
  withOfB: (aa_b: string, resnum_b: string) => `with ${aa_b}${resnum_b} of B`,
  cDistanceAfterSuperpositionB: "Cα distance after superposition (B)",
  lDDTPerResidueBReference: "lDDT per residue (B, reference A)",
  aReference: "A (reference)",
  bWithoutAPair: "B without a pair",
  chain: (chain_a: string | number) => ` (chain ${chain_a})`,
  upTo: (from: string, to: string, note: string, max: string) => `${from}–${to}${note}: up to ${max}`,
  sameFold05: "same fold (> 0.5)",
  likeTwoRandomStructures0: "like two random structures (< 0.17)",
  weakSimilarity0170: "weak similarity (0.17–0.5)",
};
