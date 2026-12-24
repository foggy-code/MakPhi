# Data and privacy

MakPhi guide: [1. Getting started](1%20-%20Getting%20started.md) · [2. Features](2%20-%20Features.md) · [3. QMEAN and UniClust](3%20-%20QMEAN%20and%20UniClust.md) · **4. Data and privacy** · [5. USB drive and server](5%20-%20USB%20drive%20and%20server.md) · [6. Licenses](6%20-%20Licenses.md)

## Where the data is

| What | Where | Does it travel with the USB drive? |
|---|---|---|
| Projects, job results, template library, settings, pdbaa and the MMseqs2 database | `data/`, in the MakPhi folder | yes |
| License keys (MODELLER, ProSA), the computer the ProSA license is active on (`licenses/prosa/computer`, [one computer at a time](6%20-%20Licenses.md#prosa-one-computer-at-a-time)), `posta.env` with the mail password, the access key of the server | `data/licenses/`, `data/access_key` | yes if MakPhi runs from the USB drive; the [portable copy](5%20-%20USB%20drive%20and%20server.md#portable-copy-usb-drive) holds them only with `-WithLicenses` / `--with-licenses` |
| Answers from remote services and the computation cache | `data/cache/` | yes |
| Running computations and temporary files | the Docker volume `scratch`, fast and emptied at every start | no |
| MMseqs2 fast index (≈ 1.5 GB) | the Docker volume `cache` of each computer | no, it is rebuilt from Settings → Databases |
| UniClust30/UniRef30 and QMTL | external disk, mounted read-only | it stays on the disk |
| Local copy of the indexes and cs219 of UniClust30; cs219 rebuilt for HH-suite 2 databases | the Docker volume `qmean_cache` of each computer | no |

- **Results:** at the end of a computation only the results are saved into `data/`; MODELLER's intermediate files stay
  outside, unless the setting that keeps them is on (Settings → Space and temporary files). Do not unplug the USB
  drive while MakPhi is running.
- **Uploaded files:** sequences and alignments loaded from a file are only read, never saved; the structures to be
  analyzed end up in `data/uploads/` (automatic cleanup, below) and the templates in the library. Limits: 200 MB for
  sequences and alignments (at most 100,000 sequences), 50 MB for a structure or a template, 256 MB for a
  reproducibility package. A larger file is refused ("File too large: 50 MB at most.") and does not enter the data
  folder; a request over 257 MB is interrupted as soon as it arrives, and the browser may report it as a connection
  error.
- **PROCHECK plots:** the extended analysis saves PROCHECK's PostScript plots (about 3.7 MB for a 420-residue model,
  nearly all the space of the results). In Settings → Execution, **PROCHECK PostScript plots** chooses whether to keep
  them all, only the overall Ramachandran one (about 0.1 MB) or none; PROCHECK's metrics stay the same, because they
  come from the summary. This applies to the analyses run after the change.
- **Automatic cleanup** (at startup, every 24 hours and with **Clean up temporary files** in Settings → Space and
  temporary files, which also shows the space in use): uploaded files older than the number of days that is set (30 by
  default), cache entries older than 30 days, entries of the computation cache that were least recently used if the
  cache exceeds its maximum size (below), leftover temporary files, what is left of jobs you have already deleted
  (files that were in use). Job results, the template library, databases and licenses are never touched.
- **Deleting by hand:** job results are deleted only by hand and with a confirmation: one job from its own detail,
  many at once with **Clean up jobs…**, a whole project from the **Projects** dialog
  ([above](2%20-%20Features.md#pipeline-jobs-and-the-compute-queue)). It cannot be undone: what you delete is not
  recovered. The space that is freed is the space of the job files; the database file does not shrink.
- **Computation cache:** template searches and multiple and structural alignments already computed with the same data
  and parameters are not run again, and the result says **from the cache (date)**. Searches on RCSB, NCBI and
  AlphaFold DB are valid for 7 days (the PDB is updated every week); the others until the local database, the program
  or the content of the structures changes. In Template search, Alignments and Pipeline **Recompute the searches
  ignoring the cache** runs the computation again; the cache is turned off in Settings → Space and temporary files.
- **Maximum size of the computation cache (MB)** (Settings → Space and temporary files, next to the cache; from 100 to
  102400, 2048 by default): beyond the limit MakPhi deletes the least recently used entries (those written or reused
  longest ago) until the cache drops to 90% of the limit. It does so at startup and with the automatic cleanup, after a
  computation that adds an entry (the job log says so: "Computation cache over the limit of the Settings: 12 least
  recently used entries deleted (210 MB).") and right away when you lower the limit. The deletions cost nothing but
  the recomputation, the next time it is needed. A value outside the range written by hand into `settings.json` goes
  back to the default without touching the other settings.
- **Keys and passwords:** the MODELLER key always shows up masked (`MOD••••••A9`): in the Settings, in the check of the
  installation and in the job logs, even when MODELLER repeats it in an error message. The programs MakPhi runs
  (MODELLER, PROCHECK, BLAST+…) receive neither the mail password nor the access key of the server.
- **Updates** ([how MakPhi is updated](1%20-%20Getting%20started.md#updating-makphi), without touching `data/`): when a
  new version of MakPhi updates the structure of the database (`data/makphi.db`), it does so by itself at startup
  after saving a copy into `data/backups/` (one per update; it can be deleted once everything works: MakPhi does not do
  it by itself, and Settings → Space and temporary files shows how much they take). If the update does not succeed,
  the database is left as it was and MakPhi says so at startup.

## Email notice

The notice at the end of a pipeline uses a mail server (SMTP) that is configured from a file only, never from the
interface: whoever uses MakPhi only chooses whether to receive the notice and at which address.

1. Copy `programma/launcher/posta.env.example` into the data folder as `licenses/posta.env` (for instance
   `D:\BIOLum_v4\data\licenses\posta.env`).
2. Fill in the lines: `MAKPHI_SMTP_HOST` (server), `MAKPHI_SMTP_PORT` and `MAKPHI_SMTP_SECURITY` (587 with
   `starttls`, 465 with `ssl`), `MAKPHI_SMTP_USER` and `MAKPHI_SMTP_PASSWORD` (the mail account), `MAKPHI_SMTP_FROM`
   (sender) and, if MakPhi can be reached from other computers, `MAKPHI_PUBLIC_URL` for the link to the job.
3. In Settings → General → **Email notices** press **Read again**, then **Send a test email**. No restart is needed.

**Limits.** At most one test email every 30 seconds and 5 an hour for the whole of MakPhi, with several users too:
beyond that, **Send a test email** answers "A test email has just been sent: try again in 25 s." or "Limit of 5 test
emails an hour reached: try again in 40 min.". The end-of-pipeline notices are at most 10 an hour to the same address
and 30 an hour in all: beyond that, the notice does not go out and the job log says so ("Notice email to … not sent:
limit of 10 notices an hour to the same address reached."). Failed sendings count too. That way nobody can use the mail
server to fire off messages.

An account dedicated to the notices is a good idea, for instance a Gmail address created on purpose with an "app
password" (Google Account → Security: two-step verification, then App passwords), or the mail server of the
university. The file lives with the license keys: it does not end up in reproducibility packages, in Git or in the
portable copy (unless `-WithLicenses` / `--with-licenses` is used), and the password is never shown by the interface.
On a server the same variables in `server.env` take precedence over the file.

## What leaves the computer

Local searches (BLAST+, MMseqs2), local QMEAN, quality analyses, structural analyses, refinement and mutagenesis use
no network. The interface loads nothing from the internet. Only these requests leave the computer, and only when you
start the computation that is named:

| Service | What it receives | When |
|---|---|---|
| RCSB PDB, search (`search.rcsb.org`) | the target **sequence** | a template search with the RCSB engine (the default), from the pipeline and the guided procedure as well |
| RCSB PDB, files and metadata (`files.rcsb.org`, `data.rcsb.org`) | PDB codes | the download of a template; method, resolution and title of the PDB hits of every engine |
| NCBI BLAST (`blast.ncbi.nlm.nih.gov`) | the **sequence** and, if you have set it, your **email address** (NCBI's guidelines ask for it) | the NCBI BLAST engine; the AlphaFold DB engine without an accession (BLAST on Swiss-Prot) |
| UniProt (`rest.uniprot.org`) | the accession, or the text that was searched | import from UniProt, annotations and domains of the Sequences page, variants for mutagenesis |
| InterPro (EBI) | the UniProt accession | domains of the sequences with an accession (the Sequences page, coverage warnings, the checks before starting) |
| AlphaFold DB (EBI) | the UniProt accession | models in the library, the AlphaFold DB engine, comparison with AlphaFold DB |
| SWISS-MODEL (QMEAN) | the **coordinates** of the model and your **email address** | QMEAN on SWISS-MODEL, chosen or as a fallback: only with consent to the sending |
| ESMFold (ESM Atlas `api.esmatlas.com`, or the address that is set) | the **sequence** of one chain, never the coordinates | comparison with an ESMFold prediction: only with consent, asked by the button the first time and revocable in Settings → General |
| NCBI FTP | nothing (a download only) | the update of pdbaa from Settings → Databases |
| The mail server that is configured (SMTP, the `licenses/posta.env` or `server.env` file) | one message for the address that was given: title of the pipeline, outcome, times, duration, number of items per state, the reason for a failure and a link to the job; **never** results, sequences, sequence names or files | the end of a pipeline started with "Notify me by email at the end"; a test email |

The answers of UniProt, InterPro and AlphaFold DB stay in `data/cache` for 7 days, the RCSB metadata and the ESMFold
predictions for 30. On a server the ESMFold address is chosen by the administrator
([USB drive and server](5%20-%20USB%20drive%20and%20server.md#server)).

RCSB, the default engine, receives the sequence: on the Template search and Pipeline pages, under the choice of the
engine, a warning recalls this when the chosen engine is RCSB or NCBI. For confidential sequences use local BLAST+ or
MMseqs2 (Settings → Databases), and make it the default in Settings → General if you like: the sequence does not leave
the computer.

## Signing the reproducibility packages

Every package holds the SHA-256 fingerprint of its manifest: a package modified by accident or on purpose is refused.
Whoever modifies it on purpose, though, can recompute the fingerprint. To recognize the packages produced by your own
group, put a secret key (any text of at least 16 characters) into the file `data/licenses/firma-manifest.key`, the same
one on every computer of the group. From then on the exported packages are signed, and when a package is opened MakPhi
says whether the signature is valid, whether it belongs to another key or whether it is missing. A package modified
after it was signed is refused. The key never enters the packages; like the other licenses it stays out of Git and out
of the portable copy.

## Internal errors

An unexpected error of the server (a defect of MakPhi, not wrong data) shows up in the interface as "Internal error
(code 3f9a0c1b): the details are in the MakPhi log.". The message holds no paths, parameters or pieces of files, which
stay in the log on the computer (or the server) that runs MakPhi: there you find the line "[MakPhi] Internal error
(code 3f9a0c1b) on POST /api/…:" followed by the traceback. Right after the error, open the log with
`./start-makphi.sh logs`, which shows the last 200 lines (Windows:
`powershell -ExecutionPolicy Bypass -File programma\launcher\makphi.ps1 -Action logs`), and look for the code. The
**L** key of the launcher window is not enough: it shows the last 60 lines only, and after the line with the code come
the traceback and a second copy of it without the code, printed by the web server (more than 100 lines in all). If the
log has moved on in the meantime, look for the code of your message in the whole log:

```bash
docker logs makphi-makphi-1 2>&1 | grep -A 150 3f9a0c1b       # Linux and macOS
podman logs makphi 2>&1 | grep -A 150 3f9a0c1b                 # a server with Podman
```

In PowerShell: `docker logs makphi-makphi-1 2>&1 | Select-String 3f9a0c1b -Context 0,150`. For a bug report attach
that stretch of the log, after reading it through: it may hold paths and file names from your computer.
