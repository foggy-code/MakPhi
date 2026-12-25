import { describe, expect, it } from "vitest";
import { cachedLabel, fmtCpuSlots, fmtEta, fmtNum, fmtQueuePosition, queueLabel, searchCacheHitsLabel } from "./format";

describe("fmtNum", () => {
  it("virgola decimale e arrotondamento come i testi del server (metà lontano da zero)", () => {
    expect(fmtNum(96.06, 1)).toBe("96.1");
    expect(fmtNum(-22.5, 0)).toBe("-23"); // ΔDOPE della scansione di alanina: «−23» anche nel motivo
    expect(fmtNum(0.125, 2)).toBe("0.13");
    expect(fmtNum(1.005, 2)).toBe("1.01");
    expect(fmtNum(null)).toBe("—");
  });
  it("nessun segno per un valore che arrotonda a zero", () => {
    expect(fmtNum(-0.4, 0)).toBe("0");
    expect(fmtNum(-0.04, 1)).toBe("0.0");
    expect(fmtNum(-0, 2)).toBe("0.00");
    expect(fmtNum(-0.06, 1)).toBe("-0.1");
  });
});

describe("fmtCpuSlots", () => {
  it("slot in uso e processi in attesa", () => {
    expect(fmtCpuSlots({ total: 7, used: 2, waiting: 0 })).toBe("2 of 7 compute slots in use");
    expect(fmtCpuSlots({ total: 2, used: 2, waiting: 1 })).toBe("2 of 2 compute slots in use, 1 process waiting");
    expect(fmtCpuSlots({ total: 2, used: 2, waiting: 3 })).toBe("2 of 2 compute slots in use, 3 processes waiting");
  });
  it("capacità ridotta mentre i processi girano: mai oltre il totale", () => {
    expect(fmtCpuSlots({ total: 2, used: 4, waiting: 0 })).toBe("2 of 2 compute slots in use");
  });
  it("nessuna nota con un server che non riporta il budget", () => {
    expect(fmtCpuSlots(undefined)).toBeNull();
    expect(fmtCpuSlots(null)).toBeNull();
    expect(fmtCpuSlots({ total: 0, used: 0, waiting: 0 })).toBeNull();
  });
});

describe("fmtQueuePosition", () => {
  it("posizione in coda dal server, da 1", () => {
    expect(fmtQueuePosition(1)).toBe("#1 in the queue");
    expect(fmtQueuePosition(2)).toBe("#2 in the queue");
    expect(fmtQueuePosition(12)).toBe("#12 in the queue");
  });
  it("nessuna nota senza una posizione valida", () => {
    expect(fmtQueuePosition(null)).toBeNull();
    expect(fmtQueuePosition(undefined)).toBeNull();
    expect(fmtQueuePosition(0)).toBeNull();
    expect(fmtQueuePosition(-1)).toBeNull();
    expect(fmtQueuePosition(1.5)).toBeNull();
    expect(fmtQueuePosition(Number.NaN)).toBeNull();
  });
  it("solo per i job ancora in coda", () => {
    expect(queueLabel({ status: "queued", queue_position: 3 })).toBe("#3 in the queue");
    expect(queueLabel({ status: "queued", queue_position: null })).toBeNull(); // ripresa in preparazione
    expect(queueLabel({ status: "queued" })).toBeNull(); // server precedente, senza il campo
    expect(queueLabel({ status: "running", queue_position: 1 })).toBeNull(); // appena partito: riepilogo vecchio
    expect(queueLabel(null)).toBeNull();
  });
});

describe("fmtEta", () => {
  it("nessuna nota senza stima", () => {
    expect(fmtEta(null)).toBeNull();
    expect(fmtEta(undefined)).toBeNull();
    expect(fmtEta(Number.NaN)).toBeNull();
    expect(fmtEta(-5)).toBeNull();
  });
  it("sotto il minuto, a minuti e oltre l'ora", () => {
    expect(fmtEta(0)).toBe("less than a minute left");
    expect(fmtEta(55)).toBe("less than a minute left");
    expect(fmtEta(60)).toBe("about 1 min left");
    expect(fmtEta(90)).toBe("about 2 min left");
    expect(fmtEta(180)).toBe("about 3 min left");
    expect(fmtEta(3540)).toBe("about 59 min left");
    expect(fmtEta(3600)).toBe("about 1 h left");
    expect(fmtEta(4800)).toBe("about 1 h 20 min left");
    expect(fmtEta(3 * 3600 + 100)).toBe("about 3 h left"); // passi di 5 minuti oltre l'ora
  });
  it("una stima di quasi un'ora non diventa '60 min'", () => {
    expect(fmtEta(3580)).toBe("about 1 h left");
  });
});

describe("searchCacheHitsLabel", () => {
  it("nessuna nota senza ricerche riusate", () => {
    expect(searchCacheHitsLabel(0)).toBeNull();
    expect(searchCacheHitsLabel(undefined)).toBeNull();
    expect(searchCacheHitsLabel(null)).toBeNull();
  });
  it("singolare e plurale", () => {
    expect(searchCacheHitsLabel(1)).toBe("1 template search from the cache");
    expect(searchCacheHitsLabel(2)).toBe("2 template searches from the cache");
  });
});

describe("cachedLabel", () => {
  it("nessuna nota per i risultati calcolati ora o dei job precedenti alla cache", () => {
    expect(cachedLabel(null)).toBeNull();
    expect(cachedLabel(undefined)).toBeNull();
    expect(cachedLabel({})).toBeNull();
    expect(cachedLabel({ cached: false, cached_at: "2026-09-30T12:00:00+00:00" })).toBeNull();
  });
  it("indica la data del calcolo riusato", () => {
    const label = cachedLabel({ cached: true, cached_at: "2026-09-28T12:30:00+00:00" });
    expect(label).toMatch(/^from the cache \(.+\)$/);
    expect(label).toContain("28");
  });
  it("senza data valida resta una nota generica", () => {
    expect(cachedLabel({ cached: true })).toBe("from the cache");
    expect(cachedLabel({ cached: true, cached_at: "non una data" })).toBe("from the cache");
  });
});
