import { describe, expect, it } from "vitest";

import { LAYOUT } from "./layout";

// I testi rivolti all'utente stanno qui e non dentro i componenti: MakPhi ha una lingua sola (inglese), e tenerli
// raccolti è la condizione per poterne aggiungere una seconda senza ripercorrere tutti i componenti.
describe("testi del Layout", () => {
  it("non contiene stringhe vuote", () => {
    for (const [chiave, valore] of Object.entries(LAYOUT)) {
      if (typeof valore === "string") expect(valore, chiave).not.toBe("");
    }
  });

  it("espone le voci usate dal Layout", () => {
    expect(LAYOUT.pagesNav).toBe("Pages");
    expect(LAYOUT.overview).toBe("Overview");
    expect(LAYOUT.sectionWorkflow).toBe("Workflow");
  });

  it("compone la riga di stato con i numeri che riceve", () => {
    expect(LAYOUT.parallelJobs(4, 2)).toBe("4 jobs in parallel · 2 active");
    expect(LAYOUT.parallelJobs(4, 0)).toBe("4 jobs in parallel · none active");
  });

  it("accorda il singolare dei job attivi", () => {
    expect(LAYOUT.activeJobs(1)).toBe("1 active job");
    expect(LAYOUT.activeJobs(3)).toBe("3 active jobs");
  });
});
