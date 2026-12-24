# Getting started

MakPhi guide: **1. Getting started** · [2. Features](2%20-%20Features.md) · [3. QMEAN and UniClust](3%20-%20QMEAN%20and%20UniClust.md) · [4. Data and privacy](4%20-%20Data%20and%20privacy.md) · [5. USB drive and server](5%20-%20USB%20drive%20and%20server.md) · [6. Licenses](6%20-%20Licenses.md)

## Starting MakPhi

1. Install **Docker Desktop** (Windows, macOS; [license and alternatives](#docker-desktop-license-and-alternatives)) or
   **Docker Engine** with the compose plugin (Linux): <https://www.docker.com/products/docker-desktop/>,
   <https://docs.docker.com/engine/install/>.
2. Double-click the launcher:

   | System | Start | Stop |
   |---|---|---|
   | Windows | `Start MakPhi.bat` | `Stop MakPhi.bat` |
   | macOS | `Start MakPhi.command` | `Stop MakPhi.command` |
   | Linux | `./start-makphi.sh` | `./start-makphi.sh stop` |

3. The browser opens at `http://127.0.0.1:8765` (if the port is busy, another one up to 8800: [Port already in
   use](#port-already-in-use)). The first
   time, enter your MODELLER license key in **Settings → Licenses**: it is free for academic use
   (<https://salilab.org/modeller/>).

The launcher does the rest by itself:

- starts Docker Desktop if it is off (Windows and macOS);
- loads the images from the `immagini/` folder (no internet needed) or builds them the first time;
- finds the disk holding **UniClust30/UniRef30** for local QMEAN, in any version, even when the drive letter or the
  mount point changes;
- gives the container the MAC address the **ProSA** license requires, on the computer the license is tied to
  ([one computer at a time](6%20-%20Licenses.md#prosa-one-computer-at-a-time));
- picks a free port ([Port already in use](#port-already-in-use));
- notices when the Docker image no longer matches the code in `programma/` and offers to update it
  ([below](#updating-makphi)).

From its window: **A** reopens the browser, **V** checks the tools, **L** shows the logs, **R** restarts and searches
the disks again (after plugging in the UniClust30 one), **U** points to the UniClust30 folder by hand, **S** stops
MakPhi, **C** closes the window and leaves MakPhi running.

### Docker Desktop: license and alternatives

Docker Desktop is free for personal use, for education and in small companies (fewer than 250 employees and less than
10 million dollars in annual revenue). In public bodies, even small ones, and in other organizations, if the use is not
educational, check the license (<https://www.docker.com/pricing/>): a paid subscription may be required. On Linux,
Docker Engine with the compose plugin is free.

Any program that provides the `docker` and `docker compose` commands works as well: Rancher Desktop, Podman Desktop
with Docker compatibility and, on macOS, Colima. They have not been tested with MakPhi. If Docker is missing, on
Windows and macOS the launcher reminds you of the license and of these alternatives before stopping; on Linux it points
to Docker Engine with the compose plugin.

### Port already in use

MakPhi uses the port of the last run (8765 the first time). If another program is using it, the launcher tries the next
ones up to 8800 and then starts over from 8765; the port of a MakPhi that is already running counts as free. If they are
all busy it stops before starting ("No free port for MakPhi: ports 8765 to 8800 are all used by other programs…") and
gives the command that shows which programs are using them:

| System | Command |
|---|---|
| Windows | `netstat -ano \| findstr LISTENING` (the number at the end is the process, in Task Manager → Details) |
| macOS | `lsof -nP -iTCP -sTCP:LISTEN` |
| Linux | `ss -ltnp` |

Close one of those programs, or choose the port yourself with the `MAKPHI_PORT` variable, from the MakPhi folder:

| Where | Command |
|---|---|
| Command Prompt (Windows) | `set MAKPHI_PORT=9000`, then `"Start MakPhi.bat"` |
| PowerShell (Windows) | `$env:MAKPHI_PORT = 9000`, then `& ".\Start MakPhi.bat"` |
| Terminal (macOS, Linux) | `MAKPHI_PORT=9000 ./start-makphi.sh` |

With `MAKPHI_PORT` the port is fixed: if it is busy the launcher stops ("Port 9000 (MAKPHI_PORT) is already used by
another program…"), and a value that is not a number from 1 to 65535 is not accepted. The chosen port becomes the port
of the last run: next time, even without the variable, MakPhi starts there again if it is free. `update` always
restarts MakPhi on the port of the last run. On a server the port is the one in `server.env`
([USB drive and server](5%20-%20USB%20drive%20and%20server.md#installation)).

### macOS: double click blocked

Files downloaded from the internet (GitHub zip archives, mail attachments) stay in quarantine and macOS does not open
`Start MakPhi.command`. The first time, right-click the file → **Open** and confirm (from macOS 15: System Settings →
Privacy & Security → **Open Anyway**), or remove the quarantine from the whole folder in Terminal. If the double click
says permissions are missing instead, make the launchers executable:

```bash
cd /path/to/MakPhi             # type "cd " and drag the folder into Terminal
xattr -dr com.apple.quarantine .
chmod +x "Start MakPhi.command" "Stop MakPhi.command" start-makphi.sh programma/launcher/makphi.sh   # permissions
```

### Mac with an Apple processor

MODELLER, ProSA and QMEAN exist for x86 processors only: on Macs with an Apple processor (M1, M2…) the containers run
under emulation and the computations are slower. The launcher points this out at the end of startup ("ARM Mac: amd64
containers under emulation…"). In Docker Desktop turn on **Settings → General → Use Rosetta for x86_64/amd64 emulation
on Apple Silicon**, the faster emulation. ProSA II is a 32-bit x86 program and has not been tested on these Macs: it
may not work, and in that case the quality analysis goes on without ProSA, with a warning.

### One MakPhi at a time

Every copy of MakPhi on a computer (the installed one and the one on the USB drive, for instance) uses the same Docker
containers, so one runs at a time. If you start a copy while the MakPhi of another folder is running, the launcher says
so ("MakPhi is already running from another folder: …") and asks "Stop it and continue? [y/N]":

- with **y** it stops the other one (its running computations are interrupted, its data stays in its folder) and starts
  this copy;
- with Enter or **n** it touches nothing and stops ("Startup canceled: the MakPhi of … is still running"); with
  `-NoMenu` / `--no-menu` it stops without asking.

The same goes for the `update` action, when it has to restart MakPhi. **Stop MakPhi** instead stops the running MakPhi
whatever folder it started from, even when that copy is gone (USB drive removed), and says which one it was; the
`status`, `logs` and `check` actions report it.

## A typical path

| Step | Where | What happens |
|---|---|---|
| 1. Sequence | **Sequences** | you paste, upload from a file or import from UniProt the sequence; you see properties, predicted secondary structure and the map of disorder, low complexity and domains |
| 2. Templates | **Template search**, **Template library** | MakPhi looks for homologous structures, gives each a score with its reasons and suggests the recommended templates; **Use the suggested ones for modeling** takes you to the next step |
| 3. Alignment | **Modeling** or **PIR editor** | MODELLER aligns the target to the templates; in the PIR editor the alignment can be corrected by hand |
| 4. Model | **Modeling** | the checks before starting report the problems; MODELLER builds the models and picks the best one (lowest DOPE) |
| 5. Quality | **Quality** | grade A–D, consensus among the methods, per-residue problems colored on the 3D view, comparison with the template or with a prediction |
| 6. Report | **Report** button | a self-contained HTML file with the whole path, to archive or print to PDF |

**Guided new model** (sidebar and Overview) walks the same path in six steps, with explained defaults: sequence (pasted,
from the project, from a file or from UniProt) → templates (recommended engine and recommended templates already
selected) → alignment (opens in the PIR editor, or uses a PIR document of the project) → options (5 models, Fast
refinement, extended analysis if PROCHECK or ProSA are there, ligands if the templates have any, pLDDT trimming for
AlphaFold templates) → start, with live progress → results (best model, grade, consensus, with **Quality**, **Compare
with the template** and **Report**). The step and the jobs are in the page address: you can reload, go back with the
browser, resume later or from another computer with the same link.

For many sequences at once there is the **Batch pipeline** ([below](2%20-%20Features.md#pipeline-jobs-and-the-compute-queue)).

## Updating MakPhi

1. Stop MakPhi and replace, in its folder, `programma/`, the launchers, `Guida/`, `README.md`, `READ ME.txt`,
   `LICENSE` and `THIRD_PARTY_NOTICES.md`
   with the ones of the new version (and `immagini/` too, if the new version has it). `data/` stays as it is: projects,
   results and licenses are untouched, and if the new version changes the database structure it updates it by itself
   after saving a copy ([Data and privacy](4%20-%20Data%20and%20privacy.md#where-the-data-is)). If you have the PROCHECK
   and ProSA packages in `programma/docker/vendor/`, set them aside and put them back into the new `programma/` before
   starting: the new version does not contain them, and an image rebuilt without them would lack the two tools
   ([licensed packages](../programma/docker/vendor/README.md)).
2. Start as usual. With a new version number the launcher loads or builds the images as on the first run.
   If the version is the same but the code has changed (a fix, for instance), it notices by comparing the code in
   `programma/` with the fingerprint stored in the image and asks "Update it now? [Y/n]": with Enter it loads the image
   from the `immagini/` folder, if it matches the code, and otherwise rebuilds it (internet needed; a few minutes,
   10–20 the first time). With **n** MakPhi starts with the image that was already there. If the PROCHECK or ProSA
   packages are missing for the rebuild, the launcher says so first and the question becomes "[y/N]": with Enter it
   does not rebuild, so you do not lose the two tools by mistake.

You can also update without starting MakPhi; if it is running it is restarted with the new images and the running
computations are interrupted:

```bat
powershell -ExecutionPolicy Bypass -File programma\launcher\makphi.ps1 -Azione update
```

```bash
./start-makphi.sh update
```

The action updates the QMEAN image too, if local QMEAN is in use. A rebuild includes PROCHECK and ProSA only if their
packages are in `programma/docker/vendor/`, which the portable copy does not contain: in that case use the `immagini/`
folder of the new portable copy. The replaced images stay on disk: delete them from Docker Desktop (Images), or with
`docker image rm makphi:<old version>` and, for the ones left without a name, `docker image prune`.

### From BioLoom to MakPhi

Up to version 4.4.0 MakPhi was called **BioLoom**. To update a BioLoom folder follow the steps above: the new launchers
are `Start MakPhi` and `Stop MakPhi`, so delete `Avvia BioLoom` and `Arresta BioLoom` (and redo the desktop shortcuts,
if you had them). On the first run MakPhi takes everything over by itself:

- **data**: `data/bioloom.db` becomes `data/makphi.db`; projects, results and licenses stay where they are;
- **configuration**: the `BIOLOOM_…` lines of `.env.locale` become `MAKPHI_…` (the original stays in
  `.env.locale.bioloom`); a `BIOLOOM_…` variable set by hand still counts;
- **containers**: BioLoom's are removed before starting; if BioLoom is running the launcher asks before stopping it, as
  for [another copy](#one-makphi-at-a-time);
- **Docker volumes**: the MMseqs2 index and the UniClust copies (`bioloom_cache`, `bioloom_qmean_cache`) are reused
  without rebuilding them;
- **browser**: theme, active project and panels stay as you had them; the session with the access key stays open.

The BioLoom images (`bioloom:<version>`, `bioloom-qmean:<version>`) stay on disk: delete them with `docker image rm`.
Reproducibility packages created with BioLoom open and rerun as before.
