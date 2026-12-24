# Features

MakPhi guide: [1. Getting started](1%20-%20Getting%20started.md) · **2. Features** · [3. QMEAN and UniClust](3%20-%20QMEAN%20and%20UniClust.md) · [4. Data and privacy](4%20-%20Data%20and%20privacy.md) · [5. USB drive and server](5%20-%20USB%20drive%20and%20server.md) · [6. Licenses](6%20-%20Licenses.md)

What every page of MakPhi does. To get started, read [A typical path](1%20-%20Getting%20started.md#a-typical-path) first.

## Sequences and files

Every field that takes data takes a file as well:

| Data | Accepted formats | Where |
|---|---|---|
| Sequences | FASTA, GenBank (with the CDS translations), EMBL, UniProt, PIR, Clustal, Stockholm, MSF, PDB/mmCIF (one sequence per chain), plain text; compressed `.gz` included, in UTF-8, UTF-16 or Windows-1252; up to 200 MB (1 GB uncompressed) and 100,000 sequences | Sequences, Template search, Alignments, Modeling, Pipeline |
| Alignments | PIR, or aligned FASTA, Clustal, Stockholm (converted to PIR) | PIR editor and Modeling |
| Structures | `.pdb`, `.ent`, `.cif`, `.mmcif`, up to 50 MB | Quality, Comparison, Structural alignments, loops and refinement, Template library |
| Modeling restraints | text, one line per restraint: `helix 10:A 20:A`, `strand 30:A 35:A`, `distance CA:10:A CA:50:A 8.0 0.5`; exportable in the same format | Modeling |
| MODELLER key | a file with the key, the registration email or `config.py` | Settings → Licenses |
| ProSA license | the `LicenseDB` file | Settings → Licenses |

**Disorder, low complexity and domains.** The Sequences page shows, before any modeling, where the model will be
unreliable: **disordered** regions predicted from the sequence alone (FoldIndex, at least 30 residues), **low
complexity** stretches (SEG), InterPro **domains** (only for sequences with a UniProt accession) and the predicted
secondary structure (GOR). The same regions come back in the warnings of Template search and Modeling (a long
disordered region or a domain outside the template coverage, with a hint such as "model by domains"), in the consensus
of the Quality page (as regions "expected to be unreliable", without lowering the score) and in the report. FoldIndex
is a simple, well documented method, far less accurate than modern predictors such as IUPred2A or the deep-learning
ones: read it as an indication.

## Templates

- **Search engines:** **RCSB** (the default), **NCBI BLAST**, **AlphaFold DB** (online); **BLAST+** and **MMseqs2** on
  the local pdbaa database, which is downloaded and indexed from Settings → Databases. **Download/Update from NCBI**,
  **Prepare MMseqs2** and **Build fast index** run one at a time, even when more than one user starts them: whoever
  comes later waits in the queue ("Queued: another job is updating pdbaa or the MMseqs2 database"), and each database is
  replaced only once the operation is finished.
- **Score 0–100** for every template (the **Score** column, sorted by score): weighted mean of identity (compared with
  Rost's twilight zone, which depends on the aligned length), target coverage, E-value, resolution (or pLDDT for
  predicted models), R-free, method, alignment gaps and date. Bands: good ≥ 70, intermediate 40–70, poor < 40; a
  template in the twilight zone never reaches the good band. A click on the row shows the reasoning behind every
  component.
- **Recommended templates:** the best one plus, if needed, up to two **complementary** templates that cover at least 10
  residues of the target left uncovered or improve the local identity, without nearly identical duplicates; every
  choice and exclusion is explained. If two templates from different structures share fewer than 10 residues of the
  target, the relative position of their regions is not restrained: the reasoning and the results say so ("Relative
  orientation not restrained").
- **AlphaFold DB models:** for proteins without a homologous experimental structure. **Template library → From
  AlphaFold DB (UniProt)** downloads the model of an accession (it stays in the library as `AF-P69905-F1`); the
  **AlphaFold DB** search engine uses the accession (prefilled for sequences imported from UniProt) or, without one,
  looks for the most similar proteins with NCBI BLAST on Swiss-Prot (1–5 minutes). A predicted model is always marked
  as such, with its mean pLDDT. In modeling, residues with a pLDDT below the threshold (70 by default) and the
  fragments left isolated (fewer than 5 residues) are removed from the template and MODELLER builds them without a
  template; the number of residues removed is in the log and in the results. A file counts as a predicted model (pLDDT
  in the B-factor column) only with the header of AlphaFold DB or ESMFold or with the name `AF-<accession>-F<n>`, never
  from the values alone.
- **Template library:** downloads from RCSB and AlphaFold DB, file upload, chains, missing residues, classified
  ligands, secondary structure and 3D. For PDB structures it lists the **biological assemblies** declared in the file:
  **Import as template** creates `<ID>_ASM<n>` with the chains of the assembly (symmetry operators applied).
- **Homo- or hetero-oligomer:** the **Chains** card says whether the chains of the file form a monomer, a
  homo-oligomer or a hetero-oligomer, with the stoichiometry as in RCSB (A2 = two copies of the same protein, A2B2 =
  two proteins, two copies each) and the **Entity** column (same number = same protein). The entities come from the
  file (PDB COMPND, mmCIF `_entity_poly`); if the file does not declare them, the chains are grouped by sequence
  (SEQRES when present, identity ≥ 95%, so that missing residues or one mutation do not split two copies). These are
  the chains of the file, that is the asymmetric unit of the crystal: every biological assembly has its own badge (for
  instance "homo-dimer · A2" for a dimer generated by symmetry from a single chain).
- **Replacing a template:** an uploaded file takes its id from the name (`1UBQ.pdb` → 1UBQ). If the library already
  holds a template with that id, MakPhi does not replace it on its own: it asks for a confirmation, saying how many
  jobs use it. **Replace** puts the new file in its place, in another format too (.pdb or .cif), and analyzes it again:
  later computations will use the new file. **Cancel** leaves the library as it is. If the new file is not a readable
  structure, the old template is left untouched. This holds for the Template library page and for **From file** in the
  template picker (Modeling, Alignments, Pipeline, PIR editor); downloads from RCSB and AlphaFold DB never replace a
  template that is already there.
- **Templates not in the library:** in the template picker (Modeling, Alignments, Pipeline, PIR editor) a PDB code, or
  an `AF-…` id from the AlphaFold DB results, that the library does not have is downloaded by itself from RCSB or
  AlphaFold DB if it stays selected for about 0.6 seconds after the library has answered that it does not have it: a
  code removed right away downloads nothing.
- **Searches already run:** a search with the same data and parameters is not run again (the note **from the cache
  (date)**). The cache has a maximum size, beyond which the least recently used entries are deleted (see
  [Data and privacy](4%20-%20Data%20and%20privacy.md#where-the-data-is)).

## Alignments

The **Alignments** page: pairwise, multiple (Clustal Omega, MAFFT, MUSCLE or the built-in engine) and structural
(US-align, TM-align or the built-in engine, with **Open in Comparison**); export to FASTA, Clustal and PIR and saving
into the project. The **PIR editor** manages the PIR documents of the project, generates them with MODELLER and
validates them as you type. In Alignments, Modeling and the PIR editor the **Confidence** mode colors the columns by
local identity with respect to the target and marks the twilight zone (below 25%) and the residues not covered by the
template.

## Modeling

- **Input:** **Automatic alignment** (target and templates), **From a PIR document** or **Complex** (below).
- **Refinement:**

  | Level | What it does | Time relative to Fast (measured) |
  |---|---|---|
  | Very fast | minimal optimization without dynamics: several models would be identical, one is enough | about a quarter |
  | Fast (the default) | MODELLER's own defaults | 1 |
  | Standard | longer refinement dynamics | about 1.4 times |
  | Accurate | repeated optimization and slow dynamics, for the final model | about 4 times |

- **Options:** number of models, random seed, secondary-structure and distance restraints, loop refinement
  (DOPE-loop), quality analysis on the best model or **On all models**. After modeling, **Refine a loop** rebuilds a
  stretch of a model; the **Loop refinement and energy refinement** box does it for any structure.
- **Models in parallel:** with 2 or more models MODELLER builds them in several processes at once, one per model, up to
  the free cores (**Compute jobs in parallel** in the Settings, shared with the other computations and with the
  pipeline items). On a many-core server a 16-model job takes as long as a one-model job (measured: 344 s serially,
  28 s in parallel); on a laptop the gain is small. With the same seed the models are the same with any number of
  processes, but different from those of the serial builds of earlier versions: rerunning a package uses the mode of
  the original job. The result says how many processes it used.
- **Several templates:** MODELLER aligns the templates with each other; if that leaves a template shifted with respect
  to the target, MakPhi uses the alignment of each template on the target and writes it in the log. When it cannot
  (templates with several chains or with ligands) it reports this among the warnings of the result and of the report:
  the alignment can be corrected in the PIR editor.
- **Ligands, cofactors and metals:** **Transfer ligands, cofactors, metals and waters from the templates** lists the
  groups of the chosen chains with their class (metal, known cofactor such as heme, FAD, NAD, ATP, SAM, PLP, CoA…,
  additive, other ligand). Crystallization additives (SO₄, glycerol, PEG, buffers…) and Na⁺/K⁺ ions from the buffer
  are unselected by default, with the reason. With several templates the same group in the same site (the heme of two
  globins) becomes a single group of the model, restrained by all of them. After modeling MakPhi checks every group
  (residues within 4 Å, clashes below 2.2 Å, metal coordination with the expected distances and geometry, template site
  preserved) with the verdict **good**, **to be checked** or **problematic**; the A–D grade does not change.
- **Catalytic and structural waters:** under the ligands of each template, **Waters** lists the waters bound to the
  structure (hydrogen bonds within 3.5 Å to the protein or to a ligand, or a coordinated metal); the solvation ones are
  only counted. No water is selected by default. The **suggested** ones are those that coordinate a metal (the water
  on the zinc of a carbonic anhydrase, the one on the iron of a heme) or bridge the protein and a ligand or cofactor;
  **Select the suggested ones** ticks them all, the others (the **structural** ones too, bound to 3 or more residues)
  open below. MODELLER copies every selected water at the position it has in the template relative to the nearby
  residues, without optimizing the hydrogen-bond network; the check says whether the water still has its H bonds and
  its metal in the model. In the alignment of the result the waters are "." columns like the ligands; the file
  MODELLER reads (`alignment_modeller.ali`, among the job files) has them as "w". The detail of a template in the
  library shows the suggested waters. To try it out: in the Overview, **Bovine carbonic anhydrase II** (template 3KS3,
  zinc and catalytic water) or **Human myoglobin** (template 1A6K, heme with the water on the iron) add the sequence,
  download the template and open Modeling with the ligand box turned on.
- **Complexes and homo-oligomers** (the **Complex** mode, also from the **Complex** button of the library or from
  **Model the complex** of an assembly): for every chain of the template one target sequence, from the project, pasted
  or **same as chain …**. The chains of the model take the names of the template, with residues numbered from 1; with
  identical chains you can add **symmetry restraints** (they make the chains identical; the arrangement comes from the
  template). **Preview of the alignment per chain** shows the alignment of every chain in Confidence mode. From 2 to 12
  chains and at most 3000 residues in all. For every model MakPhi compares the interfaces with those of the template
  (conserved residues, buried area, **DockQ**, verdict high, medium, acceptable or not reproduced): it says how well
  the model reproduces the interface of the template, not whether the interface is the real one of the target.
- **Checks before starting** (Modeling, Pipeline, guided procedure, mutagenesis, predictions and reruns): while you
  choose, MakPhi checks, without starting anything, the MODELLER license, the templates (present, downloadable,
  chains), identity below the twilight zone and coverage, disordered regions and uncovered domains, a pLDDT trim that
  leaves few residues, PROCHECK and ProSA for the extended analysis, the estimated time and the risk of a timeout, free
  space, many searches on NCBI (its guidelines ask that more than 50 be run in the evening or at the weekend).
  - **Errors** (red): the start button stays disabled, with the reason;
  - **warnings** (yellow): starting asks for a confirmation ("Start anyway");
  - **information**: in small print, with no consequences (estimated time, data sent to remote services).

  The times are estimated from measurements on a laptop with 4 logical CPUs and grow with the residues and the models:
  on another computer they may vary by a factor of 2.
- **Results:** table of the models with DOPE, zDOPE, GA341 and grade, 3D, PyMOL file, ZIP archive, **Compare…** (with a
  template that was used, or with another model of the job), **Report**, **Refine** and **Mutagenesis** for every model.

## Quality

- **Metrics:** Ramachandran, clashscore, secondary structure (DSSP), accessible surface, DOPE profile, **PROCHECK**,
  **ProSA II** and, on request or automatically at the end of modeling and pipelines, **QMEAN**
  ([local or SWISS-MODEL](3%20-%20QMEAN%20and%20UniClust.md)). Any structure can be analyzed by uploading its file;
  from Modeling the analysis runs on the best model or on all of them.
- **Grade A–D** from Ramachandran outliers, clashscore and zDOPE.
- **Consensus among the methods:** the MakPhi grade, z-DOPE, GA341, QMEAN, ProSA and PROCHECK, when available, are
  brought onto a declared 0–100 scale and combined into one score with a good / intermediate / poor band. The box
  explains the methods that disagree and lists the **problematic regions** (stretches reported by at least two
  methods), which are clickable. The A–D grade does not change.
- **Per-residue quality in the 3D view:** in the **3D** and **Per-residue profiles** tabs the **Color by** menu colors
  the structure by secondary structure, Ramachandran, clash, per-residue DOPE, RSA, B-factor, **pLDDT** of predicted
  models (the official AlphaFold DB scale), local QMEAN computed on the page and per-residue consensus, with the
  legend. A click on a plot or a table highlights the residue and centers it in the 3D view; a click in the 3D view
  selects it in the table and in the plots.
- **Ligands and metals:** the section of the same name holds the check of every heteroatom group (see
  [Modeling](#modeling)); a click on a group shows it in the 3D view with the coordinating residues.
- **Compare with …** the template of the model or another structure, on the [Comparison](#structural-comparison) page.
- **Compare with a prediction (ESMFold)** (also under the model chosen in Modeling): a plausibility check against an
  independent prediction of the same sequence, from **ESMFold** (the public ESM Atlas service, up to 400 residues) or,
  with the UniProt accession, from **AlphaFold DB**.
  - **Sequence:** the one of the model's chain (modified residues included) or the one pasted in the dialog. If the
    chain is missing residues, MakPhi sends the complete sequence of the file (SEQRES) when it is there; otherwise it
    warns and does not count the residues near the junctions as divergences: paste the complete sequence for a clean
    comparison.
  - **Verdict with reasons:** TM-score (from 0.5 the same fold), per-residue lDDT and the regions where the model
    diverges from the prediction, crossed with the confidence of the prediction (pLDDT) and with the problematic
    regions of the consensus, for instance "they diverge in 40-52, where the prediction is confident: check the
    alignment" or "they diverge in 70-76, where the prediction is uncertain too". Below, the per-residue comparison.
  - Once the comparison has run, the agreement with the prediction enters the consensus with a low weight (0.25) and
    the report has its own section; without a comparison nothing changes. The prediction opens in Quality with its own
    pLDDT.

  A prediction is not an experimental structure: with a close experimental template the homology model is usually more
  reliable.

## Structural analysis

On the Quality page, on the structure that is shown (stable links `/quality?ajob=`, `?pjob=`, `?ejob=`):

- **Interactions:** hydrogen bonds, salt bridges, disulfide bridges and aromatic interactions (parallel or T-shaped
  π-stacking, cation-π), filterable by chain ("only between different chains" included) and by residue (`27`, `K27`,
  `LYS27`, `A:27`); a click on a row highlights the two residues in the 3D view, a click in the 3D view filters the
  tables. Waters and ligands are excluded.
  - **Interfaces** (structures with several chains): interface residues (buried surface > 1 Å²), area, composition,
    interactions between the chains and an indicator of biological plausibility based on the area, with its limits
    stated (it is no replacement for PISA or EPPIC).
  - **Conservation:** from a multiple alignment (an Alignments job of the project, or sequences or a
    FASTA/Clustal/Stockholm file; unaligned sequences are aligned first) the conservation of every column (0–1,
    Shannon entropy with the gap penalty) colors the 3D view with the ConSurf palette. The row of the structure is
    given by its FASTA name (`sp|P0CG47|UBB_HUMAN`) or by the one MakPhi shows (`sp_P0CG47_UBB_HUMAN`).
- **Pockets** (fpocket): surface cavities sorted by druggability (0–1; from 0.5 the pocket is probably suited to bind
  a small drug-like molecule), with score, volume, alpha spheres and the residues that line it, colored in the 3D
  view. Ligands and waters are excluded from the computation, so their sites show up as empty pockets.
- **Electrostatics** (PDB2PQR and APBS): PARSE or AMBER charges and radii with PROPKA protonation (pH 7, which can be
  changed), the Poisson-Boltzmann equation with 150 mM salt, dielectrics 2 and 78.54, 25 °C. The potential on the
  surface colors the residues from red (negative) to blue (positive) up to ±5 kT/e; net charge, the most charged
  residues and the `.dx` map to open in PyMOL, Chimera or VMD.

The HTML report of the model summarizes interfaces and disulfide bridges, if the analysis of the same structure found
any.

## Energy refinement and mutagenesis

- **Energy refinement** (**Refine** in the table of the models, or for any structure in the loop box): PDBFixer
  completes the atoms and adds the hydrogens, OpenMM minimizes the energy with AMBER ff14SB and implicit solvent while
  holding the backbone with restraints; a short dynamics run at 300 K is optional. The result compares before and after
  (grade, Ramachandran, clashscore, DOPE, energy, backbone displacement) and leads to the Quality of the refined model
  and to the Comparison with the original. Ligands and ions are not refined (the refined model holds the protein
  only). On 1UBQ the minimization takes from 15 s to about a minute.
- **In silico mutagenesis** (the **Mutagenesis** tab of Quality, **Mutagenesis** in the table of the models, or for any
  structure in the loop box):
  - **Mutations** in the numbering of the structure: `A:K48R`, `A:LYS48ARG` as well; several mutations separated by
    commas (at most 10) form one variant. The original residue must match the one in the structure, otherwise MakPhi
    says so before starting. MODELLER replaces the residue and re-optimizes its side chain and those within 5 Å; the
    wild type goes through the same protocol, so the comparison measures the substitution alone.
  - **UniProt variants:** with the accession, the natural, disease-associated and experimental-mutagenesis variants,
    brought onto the numbering of the structure with an alignment (even when the numberings do not match or the protein
    has repeated copies); "Add" brings them into the field.
  - **Alanine scan:** the residues given (`A:30, A:43, A:45-48`), those of the interface between chains or those of a
    pocket found by fpocket become alanine one at a time (at most 50, 20 with the energy; glycine, proline and alanine
    excluded, with the reason). A table starting from the most destabilizing substitution, a 3D view colored by effect,
    interface hot spots, CSV.
  - **Estimated effect:** *probably destabilizing*, *uncertain* or *probably neutral*, with the reasons (DOPE
    difference, proline or glycine in a helix or a strand, hydrogen bonds, salt bridges and disulfides lost, buried
    hydrophobic surface lost, residue in the core, steric contacts, interface residues). The energy difference with
    OpenMM is optional (about a minute more). **It is not a ΔΔG**, nor a calibrated prediction like FoldX or Rosetta
    (which MakPhi does not use: their licenses are not redistributable): it points at the likely direction of the
    effect, to be verified.
  - The result compares wild type and mutant (Quality of both, the Comparison page) and has its own HTML report.

Every computation is a job with a stable link (`/modeling?job=<id>`).

## Structural comparison

The **Comparison** page superposes structure B onto structure A, the reference (the template or an experimental
structure, for instance), with US-align/TM-align or with the built-in engine.

- **Metrics:** TM-score normalized on A and on B, RMSD, RMSD of the pairs within 5 Å, **GDT-TS** and **GDT-HA**
  (percentage of the Cα of A within 1–8 Å and 0.5–4 Å) and **lDDT** on the Cα, which uses no superposition.
- **Per residue:** in the 3D view structure B is colored by the distance from the corresponding residue (from 0 to 5 Å
  and beyond) or by lDDT, A stays gray (light gray in the dark theme, dark slate gray in the light theme); the plot
  shows distance and lDDT along the sequence and the table lists every pair. A click on the plot, the table or a
  deviating stretch highlights the pair in the 3D view, a click in the 3D view selects it.
- **Where it opens from:** Modeling (**Compare…** of every model), Quality (**Compare with …**), Alignments (**Open in
  Comparison**), refinement, mutagenesis and the comparison with a prediction. The two structures arrive already
  chosen and the link stays stable.

## Report

The **Report** button (the table of the models in Modeling, the Quality page, the rows of the pipeline and its
"View" dialog, the results of refinement and mutagenesis) downloads a self-contained HTML file, to open in any browser
even without MakPhi and to print to PDF (Print → Save as PDF):

- a header with job, project, dates and versions (MakPhi, MODELLER, the validation tools that were used);
- target, templates (source, identity and coverage; warning and pLDDT trim for predicted models), the PIR alignment in
  blocks, MODELLER parameters and the table of the models with the best one highlighted;
- for the model: the grade with its penalties, the consensus among the methods (disagreements and problematic
  regions), Ramachandran plots and per-residue profiles (DOPE; local QMEAN if it was computed on the Quality page;
  predicted disorder), secondary structure, the main steric contacts, ligands and metals, the interfaces of the
  complex, structural analysis, the comparison with a prediction (where they are there), warnings, a legend of the
  metrics and the references;
- the **current 3D view**, if the viewer is open on that model (in Quality: the 3D tab; in Pipeline: "View").

For a quality analysis of an arbitrary structure the report is shorter (no templates, alignment or parameters);
refinement, mutagenesis and the alanine scan have their own sections. The ZIP archive of a pipeline holds one report
per completed sequence (the `report/` folder, without the 3D view).

## Pipeline, jobs and the compute queue

- **Batch pipeline:** from a multi-FASTA (or **Use the sequences of the project**) to validated models: for every
  sequence a template search, modeling and quality, with templates from an automatic search, **Several complementary
  templates** (from 2 to 5, 3 by default, chosen with the rule of the recommended ones) or fixed ones. A twilight-zone
  filter, a table of results, CSV and ZIP; progress, log and table update live with an estimate of the time left
  ("about 3 min left"). Up to 100,000 sequences per pipeline, from a single file too with **Upload file** (a FASTA that
  large is not shown in the text field: the page gives the number of sequences and the size, with **Clear**). In the
  sequences × templates pipeline, beyond 1000 sequences the per-sequence filter gives way to a search by name and the
  matrix is paged 50 sequences at a time; **In parallel** goes up to the **Compute jobs in parallel** of the Settings
  (at most 256). The output of the programs (MODELLER, PROCHECK…) of every item is in the `programs.log` file of its
  folder, among the job files; the job log holds the steps MakPhi took.
- **Preparing the ZIP:** **Prepare model ZIP** builds the archive in the background, and the button shows its progress.
  You can close the browser: the work goes on, and the ZIP shows up on the Jobs page as well. When it is ready,
  **Download ZIP** gives the size of the archive. A second click while the ZIP is being prepared does not start
  another one. A pipeline of 139,296 pairs takes about 40 minutes and about 14 GB.
- **ZIP archive:** in the sequences × templates pipeline the files live in `template/<template>/<sequence>/` (model,
  report and quality report of every pair), with `metrics.csv` (one row per pair) and `best.csv` (one per sequence);
  in the other pipelines in `models/`, `quality/` and `report/`, with `summary.csv`. All the CSV files hold QMEAN as
  well: QMEAN4 (Z-score and score), QMEAN6, local mean and Z-scores of the components (interactions, C-beta, packing,
  torsions, agreement with secondary structure and accessibility), method and service. The columns are filled in for
  the models evaluated with QMEAN (automatic or from the Quality page) and empty for the others; a QMEAN computed on a
  model that was then rebuilt by a resume is not reported.
- **Email notice:** with **Notify me by email at the end** (the Pipeline page, under the quality analysis) a message
  arrives when the pipeline finishes, completed, failed or canceled: title, outcome, duration and the number of items
  per state, with no results and no sequences. With automatic QMEAN, a completed pipeline sends the message once the
  QMEAN computations are finished too, with their number per outcome: the ZIP and the reports are already complete.
  The default address is the contact email of the Settings. A mail server is needed, and it is not set from the
  interface: whoever runs MakPhi configures it in the `licenses/posta.env` file of the data folder
  ([Data and privacy](4%20-%20Data%20and%20privacy.md#email-notice)) or, on a server, in `server.env`.
  Settings → General → **Email notices** shows its state (never the password) and has **Send a test email** (at
  most one every 30 seconds and 5 an hour); a resumed pipeline notifies again at its own end. The outcome of the
  sending is in the job log, even when a limit stops it ([Data and privacy](4%20-%20Data%20and%20privacy.md#email-notice)).
- **Resuming:** a pipeline that was canceled, failed or interrupted by a restart resumes without redoing the sequences
  that are already modeled (**Resume**, or **Retry the failed ones only**); a completed one with failed sequences shows
  **Retry the failed ones**.
- **Jobs:** every computation is a job, with its log and files on the **Jobs** page, updated live, and a stable link.
  When a pipeline is run again with the same sequences and other modeling options, the searches that were already run
  come from the [computation cache](4%20-%20Data%20and%20privacy.md#where-the-data-is). A finished job is deleted from
  its own detail (the trash icon), with all of its files.
- **Clean up jobs…** (the **Jobs** page, or **Delete jobs…** in Settings → Space and temporary files): deletes in bulk
  the finished jobs that are no longer needed. You choose the scope (the project that is active when you open the
  dialog, or all the projects), the states (failed and canceled are already chosen; the completed ones only by ticking
  **I understand**, because their results may be needed by other jobs), the age (by default: older than 7 days) and the
  type. Jobs with a star or with labels and pipelines that can still be resumed are kept, unless you ask otherwise with
  the checkboxes of the dialog. A preview says how many jobs and how much space will go and which are the oldest ones;
  after the confirmation the cleanup goes on in blocks of a few seconds, with progress and **Stop**, and it does not
  delete the jobs that finished after the preview. Queued or running jobs are never touched; the summary also says how
  many jobs were skipped (in use, resumed or changed in the meantime, for instance with a star added).
- **Deleting a project:** in the **Projects** dialog (at the top), the trash icon of the row. The confirmation shows
  what will be gone for good (sequences, documents, jobs with their files and the space they take, those with a star or
  with labels included) and, if the project is not empty, asks you to type its name. With queued or running jobs it
  cannot be done: they have to be canceled first (**Go to the jobs**). The jobs are deleted in blocks, with progress
  and **Stop**: if you stop, the project, its sequences and its documents stay (the jobs already deleted do not).
  Deleting the last project makes MakPhi create an empty one, "New project", because there always has to be at least
  one.
- **Files in use:** if a file of a job is open in another program (antivirus, File Explorer), the job is not deleted and
  MakPhi asks you to close it; what is left of a job that was already deleted is removed by **Clean up temporary
  files**.
- **Priority:** searches, alignments, quality and structural analyses, pockets, electrostatics, QMEAN, mutagenesis and
  predictions start before modeling, loops, refinements, alanine scans and reruns, and those before pipelines and
  database updates; among equals, in order of creation. A job that has been waiting for a long time rises in priority,
  so none stays in the queue forever. Queued jobs show their position ("2nd in the queue") on the Jobs page and in the
  job box.
- **Shared CPU:** the compute programs of all the jobs together (MODELLER, PROCHECK, ProSA, BLAST+, MMseqs2, aligners,
  OpenMM…) do not exceed the **Compute jobs in parallel** of the Settings (by default: cores − 1; it takes effect right
  away, with no restart). Whoever waits shows "Waiting for a free CPU"; the wait does not count toward the timeout and
  canceling interrupts it. The Overview shows the compute slots in use.
- **Checking the installation:** Settings → Tools (or **V** in the launcher window).

## Reproducibility

- **Reproducibility package** (the job detail on the Jobs page and the job box on the result pages): a ZIP with the
  manifest (versions of MakPhi, of the image, of MODELLER and of the other tools that were used, the complete
  parameters, random seeds, the settings that matter, the inputs downloaded from remote services with their date, the
  SHA-256 checksum of every file), the inputs (sequences, templates and prepared copies, the PIR alignment, the
  structures that were analyzed), the results, the MODELLER scripts that were run and a README. It never holds the
  MODELLER key, the ProSA codes, your email address, the access key of the server or paths from your computer. For
  modeling, loops, alignments, quality, structural analysis, refinement, pockets, electrostatics, mutagenesis and the
  alanine scan; for template search, QMEAN and the comparison with a prediction as well, which however depend on remote
  services and cannot be rerun (the prediction that was received is in the package, with its date).
- **Rerun from a package** (the button on the Jobs page, `/rerun`): MakPhi checks the manifest and the checksums, shows
  the preview (the versions in the package and here, the parameters, the remote inputs) with the checks before
  starting, repeats the computation with the same parameters and the inputs of the package (no downloads, the cache
  ignored) and compares the results: **identical**, **equivalent** (within the numerical tolerances), **compatible**
  (within the stated scientific tolerances: the noise of OpenMM over several threads in refinement and in the energy of
  a mutagenesis) or **different**, with the RMSD of the coordinates and the differences of the metrics. Different
  versions of MakPhi or of the tools are warnings, not errors. The report (`RERUN_REPORT.txt`) stays in the job.
- **From the command line:** `python programma/makphi.py rerun <package.zip> --data <folder>`, or inside the container
  `docker compose -p makphi exec makphi python3 -m makphi rerun /data/<package.zip> --data /scratch/rerun`.
  With the server running the data folder is in use: another folder is needed. Exit code 0 if identical, equivalent or
  compatible, 1 if different, 2 if the package is not valid or the computation fails.

## Search, labels and interface

- **Global search:** the **Search…** field at the top (or **Ctrl K**, **⌘K** on a Mac, or `/`) finds projects,
  sequences (by UniProt accession too), documents, jobs (by type as well: "modeling"), templates (id, title, organism)
  and labels. Every word counts as the beginning of a word ("p6990" finds "sp|P69905|HBA_HUMAN"), case and accents do
  not matter. Arrows to choose, Enter to open (in another project too), Esc to close. `#label` searches only among the
  items carrying that label, `type:job` (or `type:template`, `type:sequences`…) only one type; with an empty field it
  shows the favorites.
- **Labels and star:** projects, jobs, sequences and templates have the favorites star and up to 20 labels (lowercase,
  at most 32 characters; "To Review" becomes "to-review"). They are added in the detail of the item (for the active
  project, in the Overview); in the lists of jobs and templates and in the **Projects** dialog you can filter by label
  or by favorites.
- **Theme:** Dark, Light or **System** (it follows the operating system), at the bottom of the sidebar. The background
  of the 3D viewer follows the theme too, without reloading the structure, and with it the PNG of the view and the
  image in the report. In the light theme the 3D view uses darker colors where the ones meant for a dark background
  would disappear:
  - the context residues, gray in the colorings by consensus, clash, interface, pockets and alanine scan;
  - structure A, the reference of the Comparison, in dark slate gray;
  - the centers of the pockets, dark spheres instead of white ones;
  - "1 method" of the consensus, in olive yellow in the 3D view, in the legends, in the per-residue strip and in the
    consensus plot.

  Still in the light theme, ribbons, sticks and spheres have a thin dark outline, which shows up in the PNG and in the
  image of the report as well, and the swatches and the legend bar of the 3D view have a border. The continuous scales
  (the white at the center of the blue-white-red scale, the yellow of viridis) and the other light colors, such as the
  orange of "2 methods" or the yellow of β strands, are the usual ones, because darkening them would change how they
  read: the outline is what sets them off from the background. If a view is still hard to read, the dark theme has the
  colors that were designed for the 3D view, with no outline.
- **Keys:** `?` (or **Keys** in the sidebar) lists the shortcuts: `g` and then a letter for the main pages (`g s`
  Sequences, `g j` Jobs, `g q` Quality…). While you type in a field only Ctrl K and Esc are active.
- **Keyboard without a mouse:** Tab also reaches the rows of the tables that are chosen with a click (jobs, models, PIR
  documents, sequences and UniProt results, templates of the library…) and the boxes a file can be dropped into; Enter
  or Space activate them like a click (in a box they open the file picker). The notifications have a **×** button (for
  screen readers "Close the notification"), reachable with Tab.
- **Notifications:** they close by themselves after 4 seconds, 8 for the error ones, but not while the mouse is over
  them or they have the focus (on the **×** button, for instance): when they lose it they close after the time that was
  left, at least 2 seconds. A click on the notification or on the **×** closes it right away.
- **Copy to the clipboard:** the copy buttons (the job log, **Copy FASTA**, **Copy the list** of the mutations, **Copy
  the details** of an error) work even where the browser gives no direct access to the clipboard, for instance on a
  server reached over HTTP without HTTPS. If the browser does not allow it at all, the button shows "Not copied" and a
  warning says "Copy to the clipboard failed: the browser does not allow it on this page. Select the text and copy it
  with Ctrl+C."
- **Hidden tab:** the counter of active jobs and the resources of the Overview (CPU, memory, jobs) do not update while
  the browser tab is hidden, and update right away when you come back.
- **Narrow screens:** the sidebar opens from the menu button (☰) at the top left.
- **Interface errors:** if a page cannot be drawn, the error message shows up, with **Reload the page**, **Try again**
  and **Copy the details** (to attach to a report), instead of a blank page; the running computations go on on the
  server. After a MakPhi update, a tab left open with the old interface reloads by itself, at most once a minute; if
  the browser blocks site data it does not, and the button is still there. An internal server error shows a code
  instead of the details, which are in the log ([Internal errors](4%20-%20Data%20and%20privacy.md#internal-errors)); in
  server mode an expired session goes back to the access-key screen, from the 3D viewer too.
