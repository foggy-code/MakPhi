/** Testi rivolti all'utente di src/components/PirAnnotations.tsx. */
export const PIR_ANNOTATIONS = {
  annotationOnTheResiduesOf: (span: string) => `Annotation on the residues ${span} of the target`,
  cancel: "Cancel",
  add: "Add",
  name: "Name",
  eGActiveSiteDisulfide: "E.g. active site, disulfide bridge C26–C84, P-loop motif.",
  color: "Color",
  colorOfTheAnnotation: "Color of the annotation",
  annotations: "Annotations",
  targetResidues: "Target residues",
  residuesNoLongerInThe: "residues no longer in the target",
  go: "Go",
  deleteTheAnnotation: (label: string) => `Delete the annotation ${label}`,
  delete: "Delete",
  theAnnotationsFollowTheTarget:
    "The annotations follow the target residues when you move the gaps and are saved with the document.",
  columnRange: (from: number, to: number) => `${from}–${to} (positions)`,
};
