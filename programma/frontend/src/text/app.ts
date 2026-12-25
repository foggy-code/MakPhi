/** Testi rivolti all'utente di App e del client dell'API. */

/** Testi rivolti all'utente di src/App.tsx. */
export const APP = {
  loadingThePage: "Loading the page",
  loading: "Loading…",
};

/** Testi rivolti all'utente di src/api/client.ts. */
export const CLIENT = {
  makPhiServerUnreachableIsIt: "MakPhi server unreachable. Is it still running?",
  error: (status: number) => `Error ${status}`,
  makphiReproducibleZip: (id: string) => `makphi_reproducible_${id}.zip`,
};
