/** Testi rivolti all'utente di src/components/GlobalSearch.tsx. */
export const GLOBAL_SEARCH = {
  globalSearch: "Global search",
  searchProjectsSequencesDocumentsJobs: "Search projects, sequences, documents, jobs, templates…",
  search: "Search",
  searching: "Searching",
  ignoredTagsLettersDigitsAnd: (invalid: string) =>
    `Ignored: ${invalid} (tags: letters, digits, and - _ . : +; types: projects, sequences, documents, jobs, ` +
    `templates, tags)`,
  noFavoritesUseTheStar: "No favorites: use the star next to projects, sequences, jobs, and templates.",
  noResults: "No results.",
  favorite: (label: string) => `Favorite ${label}`,
  moreResultsRefineTheSearch: "· more results: refine the search",
  project: (project_name: string) => `project ${project_name}`,
  choose: "choose",
  enter: "Enter",
  open: "open",
  filterByTag: "filter by tag",
  onlyOneType: "only one type",
  searchIndex: "Search index",
  fts5Index: "FTS5 index",
  likeSearch: "LIKE search",
  tagExample: "#tag",
  typeExample: "type:job",
};
