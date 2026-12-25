# QMEAN and UniClust

MakPhi guide: [1. Getting started](1%20-%20Getting%20started.md) · [2. Features](2%20-%20Features.md) · **3. QMEAN and UniClust** · [4. Data and privacy](4%20-%20Data%20and%20privacy.md) · [5. USB drive and server](5%20-%20USB%20drive%20and%20server.md) · [6. Licenses](6%20-%20Licenses.md)

Local QMEAN runs in a container of its own and looks for homologs with HHblits on UniClust30/UniRef30, which lives on
an external disk.

- **Versions:** any of them, several on the same disk included: UniRef30 2020–2023, uniclust30 2018_08, uniclust30
  2016–2017 in HH-suite 2 format (converted once with **Convert** in Settings → Databases), databases without the HMM
  files. MakPhi uses the most recent version that is ready, or the one chosen in Settings → Databases, and reports
  `.tar.gz` archives that were not extracted, incomplete copies and databases in MMseqs2 format, which HHblits cannot
  use.
- **Local copy of the indexes (Windows and macOS):** Docker Desktop brings the disk into the container through a file
  share, fast with large blocks but extremely slow for the small reads with which HHblits scans the indexes (loading
  them alone took 15 minutes). **Copy indexes**, in Settings → Databases, brings onto every computer the indexes and
  cs219 only (7.3 GB for UniRef30_2020_06, about 3 minutes): they end up on the Docker disk, the large files stay on
  the external disk, and the indexes load in a few seconds. If the database on the disk changes, MakPhi goes back to
  reading it from the disk until you update the copy. On Linux the disk is mounted directly and the copy is not needed.
- **Memory:** HHblits has to hold the indexes of the database and the whole cs219 in memory: with UniRef30_2020_06
  about **12 GB assigned to Docker** are needed. With less it rereads cs219 over and over and stops halfway on the
  timeout (with 6 GB, more than 100 GB read without making progress). That is why, before starting, MakPhi compares
  the memory of Docker with the memory the chosen database requires (12 GB for UniRef30_2020_06, for the other
  versions a cautious estimate from the size; Settings → Databases shows both): if there is not enough, the job fails
  right away saying how much memory is needed, or it falls back to SWISS-MODEL, if that is turned on. With memory at
  the limit HHblits uses a single processor, which reads far less from the disk.
  - **Windows:** in the `%UserProfile%\.wslconfig` file put `[wsl2]` and `memory=...GB`, then `wsl --shutdown` (the
    default value is half the RAM).
  - **macOS:** Docker Desktop → Settings → Resources.
- **One computation at a time:** the other local QMEAN computations wait in the queue ("2nd in the queue") without
  holding up the other jobs; a computation that falls back to SWISS-MODEL frees the local service right away. On a
  server with plenty of memory several can run at once (`QMEAN_PARALLEL`,
  [USB drive and server](5%20-%20USB%20drive%20and%20server.md)).
- **Profiles reused:** the HHblits search depends on the sequence alone: its profile is kept, and another model of the
  same protein (or the same one evaluated again) skips the search, with the same result in a few seconds. The log of
  the computation says so.
- **Optional fallback to SWISS-MODEL:** if local QMEAN is not available (the disk is unplugged) or does not succeed,
  the model can be sent to SWISS-MODEL. It is turned on in Settings → General or for the single computation, and it
  requires consent to the sending and your email address. The result always says where it was computed and why.
- **Automatic QMEAN:** in Modeling and in Pipeline the box "Compute QMEAN on the best model at the end" queues a QMEAN
  computation once the work is complete: on the best model or, in a pipeline, on the best one of every sequence (one
  job per model). In the sequences × templates pipeline you can choose **All the sequence × template pairs**: QMEAN on
  every model, the best ones of each sequence first (as many computations as there are pairs). The Settings apply
  (local or SWISS-MODEL, fallback); the checks before starting say whether QMEAN will be able to run. If at the end it
  cannot (the disk is unplugged, the sending is not allowed) nothing is queued and the reason is in the job log. The
  Quality page, the report of the model and the reports inside the pipeline ZIP show a QMEAN that was already computed
  on their own; a model that already has QMEAN does not get a second one, not even when the pipeline is resumed. With
  thousands of sequences and local QMEAN mind the timing: from a few minutes to more than half an hour per model, one
  at a time.
- **Waiting for the QMEAN computations to finish:** the QMEAN computations start only once the modeling or the
  pipeline is complete. As long as there are some queued or running, above the results you see "Automatic QMEAN in
  progress: X of Y computations finished": the ZIP (or the report) downloaded at that moment does not hold the missing
  QMEAN results yet. When they finish, the box says so and the ZIP downloaded from then on holds them. With the email
  notice turned on, the message goes out after the last QMEAN and gives their number per outcome. If MakPhi is
  restarted while the QMEAN computations are queued, they are interrupted and the notice no longer goes out.
- **Backup of the image:** the QMEAN image is built from the official one, downloaded from the SIB registry: if it
  disappeared from there, it could no longer be built. Keep the `makphi-qmean-<version>.tar` file of the portable copy
  ([Backup of the QMEAN image](5%20-%20USB%20drive%20and%20server.md#backup-of-the-qmean-image)).
