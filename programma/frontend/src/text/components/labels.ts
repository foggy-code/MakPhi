/** Testi rivolti all'utente di src/components/Labels.tsx. */
export const LABELS = {
  project: "project",
  job: "job",
  sequence: "sequence",
  template: "template",
  removeTheFromFavorites: (typeName: string) => `Remove the ${typeName} from favorites`,
  addTheToFavorites: (typeName: string) => `Add the ${typeName} to favorites`,
  removeFromFavorites: "Remove from favorites",
  addToFavorites: "Add to favorites",
  filterBy: (t: string) => `Filter by #${t}`,
  removeTheTag: (t: string) => `Remove the tag ${t}`,
  tagLimitReached: "Tag limit reached",
  addTag: "Add tag",
  newTag: "New tag",
  tagThatWillBeSaved: "Tag that will be saved",
  filterByTag: "Filter by tag",
};
