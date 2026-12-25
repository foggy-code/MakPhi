# USB drive and server

MakPhi guide: [1. Getting started](1%20-%20Getting%20started.md) · [2. Features](2%20-%20Features.md) · [3. QMEAN and UniClust](3%20-%20QMEAN%20and%20UniClust.md) · [4. Data and privacy](4%20-%20Data%20and%20privacy.md) · **5. USB drive and server** · [6. Licenses](6%20-%20Licenses.md)

## Portable copy (USB drive)

From a computer where MakPhi works, prepare the copy with the code, the data and the Docker images (about 1 GB the
MakPhi image and 2.2 GB the QMEAN one, plus your data; `-NoData` / `--no-data` and `-NoQmean` / `--no-qmean` leave out
the data and the QMEAN image):

```bat
powershell -ExecutionPolicy Bypass -File programma\launcher\makphi.ps1 -Action prepare -Destination E:\MakPhi
```

```bash
./start-makphi.sh prepare /Volumes/USBDRIVE/MakPhi
```

The images are saved first. If the MakPhi one no longer matches the code in `programma/` (the code was updated without
rebuilding it), the launcher updates it before saving it, like the `update` action
([Getting started](1%20-%20Getting%20started.md#updating-makphi)); if it cannot, the copy stops before copying the files
("Copy stopped"), because a copy with the old image and the new code must not go out.

So that licensed software and personal credentials are not handed around by mistake, the copy **does not hold**:

- **the PROCHECK and ProSA II packages** (`programma/docker/vendor/`), which the license does not allow to be
  distributed: the folder is left with its README. To rebuild the images with these tools, after an update for
  instance, put the packages back into the folder;
- **keys and passwords**, unless `-WithLicenses` / `--with-licenses` is used: `data/licenses/` (the MODELLER key,
  ProSA's `LicenseDB`, `posta.env` with the mail password) and `data/access_key` (the access key of the server). On
  the destination computer the licenses are entered from Settings → Licenses; after uploading `LicenseDB`, restart
  MakPhi with the launcher (**R**) so that it applies the MAC of the license. `posta.env` has to be created again if
  it is needed ([Email notice](4%20-%20Data%20and%20privacy.md#email-notice)). With the option, for a copy that is
  yours alone, the launcher recalls that the copy holds personal keys and is not to be given to anyone else.

The ProSA license is valid for one computer at a time: if MakPhi runs from the USB drive on several computers, or the
copy holds the licenses, on the other computers the license turns out to be active elsewhere and the launcher asks
whether to move it ([Licenses](6%20-%20Licenses.md#prosa-one-computer-at-a-time)).

The images in the `immagini/` folder hold the installed programs all the same (MODELLER and, if the packages were
there, PROCHECK and ProSA II): the copy is for personal use, or for your group if the licenses allow it, and is not to
be redistributed. If you make the copy again onto a USB drive prepared with an earlier version of MakPhi, the launcher
reports packages and keys that were left behind: delete them before giving it to anyone else.

Format the USB drive as **exFAT**: it is read by Windows, macOS and Linux and has no 4 GB limit like FAT32. On the
destination computer all you need is Docker
([Docker Desktop or an alternative](1%20-%20Getting%20started.md#docker-desktop-license-and-alternatives)) and a
double click on the launcher.

- **Apple Silicon Mac:** the containers run under x86 emulation (MODELLER, ProSA and QMEAN exist for x86 only), so
  they are slower; Docker Desktop's Rosetta emulation is a good idea, and ProSA may not work
  ([Getting started](1%20-%20Getting%20started.md#mac-with-an-apple-processor)).
- **Linux:** the user must be allowed to use Docker (the `docker` group).
- **One MakPhi at a time:** if a MakPhi started from another folder is running on the destination computer (the
  installed one, for instance), the launcher asks whether to stop it
  ([Getting started](1%20-%20Getting%20started.md#one-makphi-at-a-time)).

## Backup of the QMEAN image

The `makphi-qmean` image is built on top of the official QMEAN image, pinned by digest, which MakPhi downloads from the
registry of the Schwede group (SIB and Biozentrum in Basel, `registry.scicore.unibas.ch`). If that registry removed it
or were no longer reachable, MakPhi's image for QMEAN could no longer be built, neither with the launcher nor by hand:
local QMEAN would be left only on the computers that already have it. So keep a copy of it (about 2.2 GB), on a disk
other than the computer's own:

- the `immagini/makphi-qmean-<version>.tar` file of a portable copy (`prepare` without `-NoQmean` / `--no-qmean`);
- or, where local QMEAN works, a file saved by hand from the MakPhi folder (the version is the one in
  `programma/launcher/VERSION`). The `immagini/` folder exists in the portable copies only and `docker save` does not
  create it:

  ```bash
  mkdir -p immagini                                                       # in PowerShell: mkdir -Force immagini
  docker save -o immagini/makphi-qmean-4.2.0.tar makphi-qmean:4.2.0     # with Podman: podman save -o ...
  ```

To load it back, put the file into MakPhi's `immagini/` folder: the launcher loads it by itself at startup, if local
QMEAN is configured and the image is missing, and the `update` action loads it before trying to build it. By hand:
`docker load -i immagini/makphi-qmean-4.2.0.tar` (with Podman `podman load -i …`).

The file holds `makphi-qmean:<version>` and serves that version of MakPhi: with every new version save the new file,
as long as the registry answers. If the registry is gone and the new version has not changed the QMEAN worker (the
`programma/docker/qmean/` folder is the same in the two versions), the earlier image is reused by giving it the new
name: `docker tag makphi-qmean:<old> makphi-qmean:<new>`. Like the other images it holds programs with their own
licenses ([Third-party notices](../THIRD_PARTY_NOTICES.md)): it is for personal use and is not to be redistributed.

## Server

MakPhi runs in the same containers as on a PC. On a server only the configuration changes (`server.env`):

- the port open on the server only, reached from the other computers through an HTTPS reverse proxy or an SSH tunnel;
- access with a key;
- automatic restart;
- the data folder and the databases chosen by the administrator.

### Requirements

- Linux x86-64 with Docker Engine and the Compose plugin (`docker compose version`).
- About 3 GB for the images, plus the space for the data (pdbaa ≈ 0.5 GB, the MMseqs2 database ≈ 0.15 GB, the results).
- Optional:
  - a disk with **UniClust30/UniRef30** of any version (and **QMTL**) for local QMEAN;
  - the PROCHECK and ProSA packages in `programma/docker/vendor/` before building the images.

### Installation

```bash
# 1. copy the MakPhi folder onto the server (git, rsync or the portable copy with its immagini/ folder);
#    from Windows (scp, WinSCP) the execute permissions are lost: chmod puts them back (with git it is not needed)
cd /opt/makphi
chmod +x start-makphi.sh programma/launcher/*.sh

# 2. first run: creates server.env with a random access key and the port open on the server only
./start-makphi.sh server

# 3. edit server.env
#    MAKPHI_BIND=127.0.0.1                     from the server only (the default): from the others with a proxy or a tunnel
#    MAKPHI_DATA_PATH=/srv/makphi/data        the data folder
#    UNICLUST_PATH=/mnt/db                      folder with one or more UniClust30/UniRef30 databases (within 3 levels)
#    QMTL_PATH=/mnt/db/qmtl                     optional (QMEANDisCo)
#    MAKPHI_PORT=8765
#    MAKPHI_ACCESS_KEY=...                     at least 16 characters (the one the launcher creates has 24)
#    MODELLER_KEY=...                           or enter it later from the interface
#    MAKPHI_MAC=aa:bb:cc:dd:ee:ff              for the ProSA license only (3rd field of LicenseDB)

# 4. start (and automatic restart with the system: restart unless-stopped)
./start-makphi.sh server
```

Without the launcher:

```bash
docker compose -f programma/launcher/compose.yml --env-file server.env up -d
COMPOSE_PROFILES=qmean MAKPHI_QMEAN_URL=http://qmean:8080 \
  docker compose -f programma/launcher/compose.yml --env-file server.env up -d   # with local QMEAN
```

**Port already in use.** If the port of `server.env` (`MAKPHI_PORT`, 8765 when it is missing) is already used by
another program, `./start-makphi.sh server` stops before loading or building the images: "Port 8765 (MAKPHI_PORT in
server.env) is already used by another program on 127.0.0.1: close it (to see which one: ss -ltnp) or change
MAKPHI_PORT in server.env and run … server again". The same with Podman, and with a value that is not a number from 1
to 65535. The port of a MakPhi that is already running does not count as in use.

**Waiting for the startup.** After starting the containers, `./start-makphi.sh server` waits until MakPhi answers
(with `MAKPHI_BIND=0.0.0.0` on `127.0.0.1`, otherwise on the address of `MAKPHI_BIND`) and only then writes "MakPhi
(server) started…". If MakPhi stops during startup, because of a wrong value in `server.env` for instance, or does not
answer within 2 minutes, the launcher shows the last 30 lines of the log, where the reason usually is, and stops with
an error (exit code 1): "MakPhi stopped during startup: the reason is in the lines above…" or "MakPhi does not answer
at http://127.0.0.1:8765 after 2 minutes…". With `MAKPHI_RESTART=unless-stopped` Docker keeps restarting the container
in the meantime, and the message says so: fix `server.env` and run `./start-makphi.sh server` again, or stop it with
`./start-makphi.sh stop`. The same holds for `update` when it restarts a MakPhi in server mode. With Podman the
launcher waits up to 2 minutes, but does not notice earlier that the container has stopped and does not show the log:
it says "MakPhi does not answer" and the reason is read with `./start-makphi.sh logs`.

### Access from the other computers

`server.env` is created with `MAKPHI_BIND=127.0.0.1`: MakPhi's port is open on the server only. From the other
computers there are two ways in, without opening ports in the firewall:

- an **HTTPS reverse proxy** on the same server (Caddy, for instance, [below](#https)): a stable address and encrypted
  traffic, suited to a group;
- an **SSH tunnel**, for whoever has an account on the server: `ssh -N -L 8765:127.0.0.1:8765 user@server` from your
  own PC, then `http://localhost:8765`. The launcher recalls the command at the end of the startup.

With `MAKPHI_BIND=0.0.0.0` MakPhi answers the whole network, but that is only to be used on a trusted network:

- MakPhi speaks HTTP, so the access key and the session cookie travel in the clear;
- Docker publishes the port with rules of its own, which come before those of firewalld and ufw: the firewall of the
  server does not protect it.

With a value other than `127.0.0.1` (or `localhost`, `::1`) the launcher reports it at every start, without stopping
("MAKPHI_BIND=0.0.0.0: MakPhi is reachable from the network over HTTP, with the access key and cookies in the
clear…"). A `server.env` created by an earlier version of MakPhi still has `0.0.0.0`: it stays that way, with the
warning, until you change it and restart with `./start-makphi.sh server`. With rootless Podman the port goes through a
process of your own user and the firewall filters it like the others: the warning about the firewall shows up only as
root.

### One MakPhi at a time

As on a PC ([Getting started](1%20-%20Getting%20started.md#one-makphi-at-a-time)), one MakPhi runs at a time on a
server, because the copies use the same containers. `./start-makphi.sh server` from another folder (and `update`, when
it restarts) says where the running MakPhi was started from and asks whether to stop it; with `--no-menu`, or without
a terminal to answer from, it stops with an error and touches nothing. `stop`, instead, stops the running MakPhi,
whatever folder it was started from, and says so; `status`, `logs` and `check` report it. With Podman the containers
remember the folder they were started from (for those created by earlier versions of the launcher the data folder
counts) and, if the other MakPhi has to be stopped, the systemd units of `service` are stopped too, which the startup
regenerates for the new containers.

### A server with Podman (without Docker)

On many Red Hat servers the `docker` command is really **Podman** (the warning "Emulate Docker CLI using podman"),
often old and without `compose`. The launcher notices by itself: `./start-makphi.sh server` (and `stop`, `status`,
`logs`, `check`, `update`) then uses `programma/launcher/makphi-podman.sh`, which starts the same containers with
`podman run`. No administrator permissions are needed. There, starting from the desktop (`./start-makphi.sh` with no
action) does not run and the launcher points at the two ways: on a PC install Docker Desktop or Docker Engine with the
compose plugin ([Getting started](1%20-%20Getting%20started.md)), on a server with Podman only
`./start-makphi.sh server`. `stop`, `status`, `logs` and `check` work without `server.env` too (from a fresh copy
`stop` stops the running MakPhi, whatever folder it was started from); `update` without `server.env` asks that it be
created first with `./start-makphi.sh server`.

```bash
# 1. on your PC: a portable copy without the data; the images already hold PROCHECK and ProSA (they are not on GitHub)
powershell -ExecutionPolicy Bypass -File programma\launcher\makphi.ps1 -Action prepare -Destination D:\MakPhi_server -NoData
scp -r D:/MakPhi_server user@server:~/makphi

# 2. on the server: chmod puts back the execute permissions lost with scp from Windows; then the first run creates
#    server.env (data in ~/makphi/data, the port local only) and the second one starts it
cd ~/makphi && chmod +x start-makphi.sh programma/launcher/*.sh
./start-makphi.sh server
nano server.env
./start-makphi.sh server

# 3. on your PC: an SSH tunnel, then http://localhost:8765
ssh -N -L 8765:127.0.0.1:8765 user@server
```

- **Access:** as with Docker, `server.env` is created with `MAKPHI_BIND=127.0.0.1`: MakPhi can be reached from the
  server only, and from your PC through the tunnel. There is no need to open ports in the firewall, or to set up
  HTTPS.
- **Space of the images:** if Podman stores them with the vfs driver the launcher reports it; moving to
  fuse-overlayfs is a good idea ([below](#podman-image-space-vfs-and-fuse-overlayfs)).
- **Without questions:** with `--no-menu` (`./start-makphi.sh server --no-menu`, or `makphi-podman.sh --no-menu`) the
  launcher asks nothing, for use in scripts for instance.
- **Files:** the files of the data folder stay with your own user.
- **Podman 2.x:** its seccomp filter does not know the more recent system calls and refuses them as "not permitted",
  so the programs of the image do not fall back to the old ones: without `clone3` no thread starts and MakPhi does not
  come up (in the log "OpenBLAS blas_thread_init: pthread_create failed… Operation not permitted"), without
  `faccessat2` the `[ -x file ]` test of the scripts fails (the MMseqs2 index stops with "/usr/bin/mmseqs-plain: No
  such file or directory"). With Podman older than version 3 the launcher copies the system profile
  (`/usr/share/containers/seccomp.json`) into `seccomp-podman.json`, next to `server.env`, and makes the recent calls
  the profile does not name answer "not available": they stay denied, but the programs fall back, and the rest of the
  filter is left as it is. The copy is made again by itself if the system profile or the launcher changes; if the
  system profile is missing, the launcher stops and asks that `containers-common` be installed. With a libseccomp
  older than 2.5 (RHEL 8.3 has 2.4.3) `faccessat2` cannot be fixed from the profile, because the library does not know
  it: for MMseqs2, the only program of MakPhi this affects, the launcher then mounts
  `programma/launcher/mmseqs-dispatch.sh` in place of the image's dispatcher, which does not use that test. The
  complete solution is to update Podman (version 3 or later) and libseccomp: ask the administrator of the server.
- **ProSA:** rootless Podman cannot give the container the MAC of the license, so the analysis goes on without ProSA
  (PROCHECK, DOPE and the other measures are still there) and the launcher does not tie the license to the server.
- **Restart:** the containers come back by themselves if they stop because of an error. Without linger, closing SSH
  usually leaves them running, but that is not guaranteed: check with `./start-makphi.sh status` after reconnecting.
  To keep them running and have them come back with the server, the administrator turns on linger
  (`loginctl enable-linger <user>`); then `programma/launcher/makphi-podman.sh service` installs the systemd units.
  Without linger, after a restart of the server run `./start-makphi.sh server` again.

### Podman: image space (vfs and fuse-overlayfs)

Rootless Podman stores the images with the **overlay** driver if `fuse-overlayfs` is there, otherwise with **vfs**,
which copies every layer whole: the MakPhi images (about 3 GB) then take up several times their space, and loading them
is slow. At startup and with `update` the launcher checks the driver and with vfs reports it, without stopping
("Podman stores the images with the vfs driver…"). To move to overlay:

1. the administrator installs the package (RHEL 8: `sudo dnf install fuse-overlayfs`);
2. stop MakPhi (`./start-makphi.sh stop`) and empty the store made with vfs, which Podman does not convert:
   `podman system reset` deletes **all** the Podman images, containers and volumes of your user, those of other
   programs included. MakPhi's data folder is not touched; the MMseqs2 fast index, the local copy of the UniClust30
   indexes and the `cs219` files converted for the HH-suite 2 databases are lost, and they are made again from
   Settings → Databases (Copy indexes, Convert);
3. write `~/.config/containers/storage.conf`:

   ```toml
   [storage]
   driver = "overlay"

   [storage.options.overlay]
   mount_program = "/usr/bin/fuse-overlayfs"
   ```

4. `podman info --format '{{.Store.GraphDriverName}}'` must say `overlay`; then `./start-makphi.sh server` loads the
   images again from the `immagini/` folder (if it is missing it rebuilds them, and if the PROCHECK and ProSA packages
   are not on the server the new image does not hold them).

### Large pipelines

To model many sequence × template pairs (20,000 sequences × 6 templates, for instance) set the **Compute jobs in
parallel** of Settings → Execution to the physical cores of the server (up to 256) and, on the Pipeline page, **In
parallel** to the same number. With the extended analysis, set **PROCHECK PostScript plots** to "Only the
Ramachandran" or "None": with all the plots, 26,532 sequences × 6 templates take about 630 GB, without them about
150 GB. From 8 jobs in parallel MakPhi runs the Python computations of the quality analysis in helper processes (one
every 4 jobs, 60–100 MB each), so that all the cores stay busy. A pipeline takes up to 100,000 sequences (from a
single file too). The maximum length of a sequence is chosen in **Settings → Execution** (from 100 to 9999 residues,
5000 by default): beyond 9999 the PDB format no longer numbers the residues. To estimate times and space on the server
before starting there is the benchmark `programma/scripts/benchmark_mxn.py` (instructions in the file).

### Local QMEAN and fallback

- **Several versions:** `UNICLUST_PATH` may hold several databases. MakPhi lists them in Settings → Databases, where
  you choose which one to use; if none is chosen, it uses the most recent one that is ready.
- **Formats:** HH-suite 3 is fine (UniRef30 2020–2023, uniclust30 2018_08), without the `_hhm` files too.
- **HH-suite 2 (uniclust30 2016–2017):** it has to be converted once with Settings → Databases → Convert. The `cs219`
  file that is rebuilt ends up in the `makphi_qmean_cache` volume; the disk stays read-only.
- **Archives:** the `.tar.gz` files have to be extracted first, with `tar -xzf`: MakPhi reports them but does not
  extract them.
- **A network disk (NFS, SMB):** HHblits' small reads are slow. MakPhi recognizes the filesystem and offers **Copy
  indexes**, which copies the indexes and cs219 (7.3 GB for UniRef30_2020_06) into the `makphi_qmean_cache` volume.
  With a local disk (`ext4`, `xfs`) it is not needed.
- **Memory:** HHblits has to hold the indexes and the whole cs219 in memory: about 12 GB with UniRef30_2020_06. With
  less it rereads cs219 over and over and would stop halfway: MakPhi first compares the memory of the `qmean`
  container with the memory the chosen database requires and, if there is not enough, the job fails right away with
  the reason (or falls back to SWISS-MODEL, if that is turned on). Normally one local QMEAN computation at a time: the
  others stay in the queue.
- **Several computations at once:** on a server with plenty of memory `QMEAN_PARALLEL` in `server.env` has several
  models evaluated at the same time, each with its own HHblits; the service lowers itself to as many as fit in memory
  and writes that in the log at startup. Measured on a 224-core server with UniRef30_2023_02: one model at a time
  141 s; 16 at once 7.6 s per model, 32 at once 4.4 s, 64 at once 2.6 s. Pipelines with automatic QMEAN gain in
  proportion; a value around half the cores leaves room for the modeling. MakPhi uses all the slots the service
  declares, on top of the 8 reserved for searches and other short work.
- **A QMEAN service that does not answer:** if the service is running but busy or stuck, the computations do not fail
  right away. They wait and try again every 15 seconds, for at most 30 minutes, and the job log says so. If the
  service is restarted while MakPhi is following a computation, the model is sent again. The message "The local QMEAN
  service does not respond" points at a stuck service, not at a missing disk: restart MakPhi from the launcher.
- **Processors:** with enough memory HHblits uses up to 8 processors, divided among the concurrent computations; with
  memory at the limit, one only. `QMEAN_HHBLITS_CPU` in `server.env` fixes the number for each computation, but beyond
  8 it does not go faster (measured: 141 s with 8, 129 with 16, 134 with 32).
- **Profiles reused:** the HHblits profile of every sequence is kept in the `makphi_qmean_cache` volume (up to
  `QMEAN_PROFILE_CACHE_GB`, 10 GB by default on a PC and 100 GB on a server; the least used ones go first). Another
  model of the same sequence, or the same model evaluated again, skips the search on UniRef30 and has the same result
  in a few seconds. If two models of the same sequence start together, the second one waits for the profile of the
  first instead of redoing the search. A profile takes about 0.8 MB: an M × N pipeline needs about 0.8 MB per
  sequence, otherwise the profiles of the best models are deleted before the other pairs reuse them. The profile is
  valid for that version of the database only: when UniRef30 is updated it is computed again.
- **Fallback to SWISS-MODEL:** it has to be turned on explicitly in Settings → General → QMEAN and remote services,
  with the consent to the sending and the email address. If local QMEAN cannot be reached or fails, the model is sent
  to SWISS-MODEL and the result gives the reason. On a shared server consider whether the users' models may leave the
  network before turning it on.

### Access

- With `MAKPHI_AUTH=on` the interface asks for the access key (`MAKPHI_ACCESS_KEY` in `server.env`). If the variable is
  empty, MakPhi generates the key in `access_key` in the data folder and prints it in the log at startup:

  ```bash
  ./start-makphi.sh logs        # the last 200 lines of the log, with Docker or with Podman
  ```

- **Length of the key:** at least 16 characters; the one the launcher writes into `server.env` has 24. With a shorter
  key MakPhi does not start, and the log says why: "ERROR: MAKPHI_ACCESS_KEY is too short: 10 characters, at least 16
  are required…". With Docker the launcher shows those lines of the log and stops with "MakPhi stopped during
  startup…" (**Waiting for the startup** in [Installation](#installation)); with Podman it stops after 2 minutes with
  "MakPhi does not answer", and the reason is read with `./start-makphi.sh logs`. Write a longer key (the one
  `openssl rand -hex 12` prints, for instance), or leave the variable empty so that MakPhi generates one, and run
  `./start-makphi.sh server` again. In the `access_key` file the check is weaker: a key of fewer than 8 characters is
  replaced by a new one of 24, printed in the log, while 8 to 15 characters are accepted without a warning. If you
  write it by hand, use at least 16 characters there too.
- **Session:** signing in creates a signed HttpOnly cookie, valid for 30 days. To close all the open sessions:
  - **Sign out everywhere**, at the bottom of the sidebar next to **Sign out** (it is only there in server mode), asks
    for a confirmation ("Close every session opened with the access key, on all computers and browsers, including
    this one?") and closes every session, yours included, without changing the key or restarting. Every browser will
    have to enter the key again; running computations go on, and scripts with `Authorization: Bearer` work as before.
    It is useful, for instance, when a shared computer has been left signed in;
  - changing the key in `server.env` and running `./start-makphi.sh server` again: that closes the sessions too and
    takes access away from whoever knew the old key, scripts included. It is the way to go if the key has reached
    someone it should not have.

  The closed sessions stay closed after a restart as well: MakPhi remembers it in the `session_epoch` file of the data
  folder. Do not delete it: the closed sessions could become valid again. If the file is damaged MakPhi writes a new
  one and closes every session; if it cannot write it, **Sign out everywhere** answers "Sessions not closed: …" and
  the sessions stay open.
- **ESMFold:** whoever has the key can allow the sending of the sequences (Settings → General), but not choose the
  address of the service: you set it with `MAKPHI_ESMFOLD_URL` in `server.env` (empty = the public ESM Atlas API), so
  that nobody can have the server call addresses on its internal network.
- **MODELLER interpreter:** like the ESMFold address, it is not chosen from the interface: you fix it with
  `MAKPHI_MODELLER_PYTHON` in `server.env`, as a path inside the container (empty = automatic detection, that is the
  Python of the MakPhi image, which already has MODELLER and is usually fine). If there is no Python with MODELLER at
  that path, MakPhi skips it and uses the image's own. In a run without Docker with `MAKPHI_AUTH=on` the environment
  variable of the same name applies. In both cases a different value sent from the Settings is refused.
- **Email notice:** the mail server is set by you alone, with `MAKPHI_SMTP_HOST`, `MAKPHI_SMTP_PORT`,
  `MAKPHI_SMTP_SECURITY` (starttls, ssl or none), `MAKPHI_SMTP_USER`, `MAKPHI_SMTP_PASSWORD`, `MAKPHI_SMTP_FROM` and,
  for the link to the job in the message, `MAKPHI_PUBLIC_URL` in `server.env` (or in the `licenses/posta.env` file of
  the data folder, as on a PC: the variables of `server.env` take precedence). It is not changed from the interface:
  whoever has the access key only chooses whether to receive the notice of a pipeline and at which address, and can
  send the test email: at most one every 30 seconds and 5 an hour for the whole server, while the end-of-pipeline
  notices are at most 10 an hour to the same address and 30 an hour in all
  ([Data and privacy](4%20-%20Data%20and%20privacy.md#email-notice)). Ask the technicians whether the server is allowed
  out to an external SMTP server (ports 587 and 465) or which internal relay to use.
- **Scripts:** they can use the `Authorization: Bearer <key>` header; a wrong key counts as a failed access attempt
  (below).
- **Requests from other sites:** the requests that change data coming from the pages of other sites are refused, and
  MakPhi's pages cannot be opened inside those of other sites.
- **Without an access key** (`MAKPHI_AUTH=off`, not advisable on a server): MakPhi answers `localhost` and
  `127.0.0.1` only, which is fine with the SSH tunnel. To open it with the name or the address of the server, add it
  to `MAKPHI_ALLOWED_HOSTS` in `server.env` (several names separated by commas; `*` = any name). With
  `MAKPHI_AUTH=on` it is not needed.
- **Access attempts:** from one address one key at a time is tried. After a wrong key in the sign-in screen the answer
  arrives after a wait of half a second for every error of the last quarter of an hour, at most 10 seconds; until the
  wait is over, every other attempt from that address, with the right key too, immediately gets "Too many access
  attempts from this address: try again in N s.". A script with a wrong key in the `Authorization` header gets the
  error right away, and the wait applies to the later attempts from the same address. Whoever already has a session
  open is not affected.
- **A shared address:** with the SSH tunnel or behind a reverse proxy (`MAKPHI_BIND=127.0.0.1`) MakPhi sees the same
  address for everybody. Whoever gets the key wrong makes the others wait too, up to 10 seconds for every error, and
  whoever keeps getting it wrong can keep them out until they stop.
  - Behind a reverse proxy that sends the `X-Forwarded-For` header the remedy is `MAKPHI_TRUSTED_PROXIES` in
    `server.env`: MakPhi then tells the clients apart by the address the proxy passes it ([HTTPS](#https)).
  - With the SSH tunnel there is no remedy: the requests arrive without `X-Forwarded-For`, so the brake applies to
    everybody together even with the variable set, and the log says nothing.
- **Secrets and external programs:** MODELLER, PROCHECK, ProSA, BLAST+ and the other programs MakPhi runs receive
  neither the access key, nor the mail configuration (the user and the password included), nor the `MODELLER_KEY` of
  `server.env`, but only the active MODELLER key (`MAKPHI_MODELLER_KEY`). The MODELLER key always shows up masked
  (`MOD••••••A9`) in the Settings, in the check of the installation and in the job logs, even when MODELLER repeats it
  in an error message.
- **Shutdown:** from the interface it is disabled (`MAKPHI_ALLOW_SHUTDOWN=0`). It is stopped with
  `./start-makphi.sh stop`, with Docker or with Podman.

### HTTPS

MakPhi speaks HTTP. For access from the internet put it behind a reverse proxy with a certificate, Caddy for instance.
With `MAKPHI_BIND=127.0.0.1`, the default value of `server.env`, the port can be reached from the proxy only:

```
makphi.example.org {
    reverse_proxy 127.0.0.1:8765
}
```

With HTTPS the session cookie is marked `Secure`. MakPhi recognizes this from the proxy's `X-Forwarded-Proto` header:
Caddy sends it by itself, with nginx add `proxy_set_header X-Forwarded-Proto $scheme;`. With nginx also add
`proxy_set_header X-Forwarded-Host $http_host;`: old browsers, which do not say which page a request starts from, need
it to recognize MakPhi's own.

**Address of the clients behind the proxy.** Behind the proxy MakPhi sees the same address for everybody, so the brake
on the access attempts applies to everybody together ([Access](#access), **A shared address**). To tell the clients
apart:

1. the proxy has to send `X-Forwarded-For`: Caddy does it by itself, with nginx add
   `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;`;
2. open MakPhi from the proxy, enter the key in the sign-in screen and read the log (`./start-makphi.sh logs`). At the
   first entry of the key that comes through the proxy (from the sign-in screen, or as the `Authorization: Bearer` of
   a script) MakPhi writes which address it comes from, with the value to use: "[MakPhi] Requests forwarded by a
   reverse proxy (X-Forwarded-For) come from 172.18.0.1, which is not among the trusted proxies… write
   MAKPHI_TRUSTED_PROXIES=172.18.0.1 in server.env and restart MakPhi.". The other requests do not write it: with a
   session already open the log stays empty, so press **Sign out** first or use a private window;
3. write that value into `server.env` and run `./start-makphi.sh server` again.

With Docker the address is usually the gateway of the container network (`172.18.0.1`, for instance): use the one the
log suggests. The whole network, `172.16.0.0/12`, is fine only with `MAKPHI_BIND=127.0.0.1`, and it is needed if the
container network changes address when it is recreated. With `MAKPHI_BIND=0.0.0.0` Docker keeps the address of the
clients that connect directly: a computer of the local network with an address between 172.16.0.0 and 172.31.255.255,
or another container on the server, would be trusted and could write `X-Forwarded-For` itself at every attempt.
Several values, addresses or CIDR networks, are separated by commas. Empty, MakPhi ignores `X-Forwarded-For` (anyone
could write it). The variable applies only with `MAKPHI_AUTH=on`, and with Podman it is set the same way. A value that
is neither an address nor a network stops the startup: "MAKPHI_TRUSTED_PROXIES contains "…", which is neither an IP
address nor a network…", and with Docker the launcher shows the line of the log (**Waiting for the startup** in
[Installation](#installation)). A limit: with the variable set, the connections of the SSH tunnel and of the programs
on the server come from the same address as the proxy too, and can write `X-Forwarded-For` themselves. Whoever has an
account on the server can therefore show up with a different address every time and avoid the wait after a wrong key.

The live updates of the jobs use Server-Sent Events (`/api/jobs/events`, `/api/jobs/<id>/events`): long connections
the server writes to as it goes. Caddy forwards them with no configuration; nginx honors the `X-Accel-Buffering: no`
header MakPhi sends (`proxy_read_timeout` has to be longer than the 15 s between one heartbeat and the next: the
default of 60 s is fine). If a proxy buffers them all the same, the interface notices (no event within 5 s) and falls
back to periodic updates.

### Data and backup

| Path | Content | Backup |
|---|---|---|
| `MAKPHI_DATA_PATH` | projects (`makphi.db`), job results, templates, licenses, pdbaa, the MMseqs2 database | yes |
| the `makphi_scratch` volume | running computations, emptied at every start | no |
| the `makphi_cache` volume | the MMseqs2 fast index, which can be rebuilt from Settings → Databases | no |
| `UNICLUST_PATH`, `QMTL_PATH` | external databases, mounted read-only | no, they can be downloaded |
| the `makphi_qmean_cache` volume | cs219 files rebuilt for the HH-suite 2 databases | no, they are made again with Convert |

The database of the projects is SQLite in exclusive mode. For a consistent backup copy the data folder with MakPhi
stopped: `./start-makphi.sh stop`, then `./start-makphi.sh server` again.

The program runs as the user that owns the data folder: on Linux the files it creates belong to the user who created
the folder.

### Licenses on the server

- **MODELLER:** `MODELLER_KEY` in `server.env`, or from the interface (saved in `data/licenses/`).
- **ProSA II:** upload `LicenseDB` from the interface and set in `MAKPHI_MAC` the MAC given in the license, then
  restart. The license is valid for one computer at a time
  ([Licenses](6%20-%20Licenses.md#prosa-one-computer-at-a-time)): at the first start with that MAC the launcher ties
  it to the server. If it turns out to be active on another computer (the data folder comes from a PC where you were
  using it, for instance), the container takes the default MAC and the launcher says so at the end of the startup; on
  a server it does not ask, so to move it here (the other computer loses it) run
  `./start-makphi.sh server --move-prosa`.
- **PROCHECK:** no key.

### Updating

1. Replace the `programma/` folder, the launchers and `Guida/`, leaving `data/` and `server.env`. If the old
   `programma/docker/vendor/` holds the PROCHECK and ProSA packages, set them aside first and put them back into the
   new one: the new version (a portable copy, GitHub) does not hold them. If the server does not have them, bring
   along the `immagini/` folder of a fresh portable copy as well, prepared where the packages are: an image rebuilt on
   the server would not hold them.
2. Update the images, with Docker or with Podman:

   ```bash
   ./start-makphi.sh update
   ```

   The launcher compares the code in `programma/` with the fingerprint saved in the MakPhi image. If they do not
   match, it loads `immagini/makphi-<version>.tar`; if that is missing or comes from different code as well, it
   rebuilds the image (internet needed; a few minutes, 10–20 the first time). It updates the QMEAN image too if local
   QMEAN is configured (`UNICLUST_PATH`) or its image or its file are there; if something fails there it reports it,
   and QMEAN is left with the image it had. If MakPhi is running with a different image it restarts it with the file
   it was started from (`server.env`; the running computations are interrupted); otherwise the new images apply from
   the next `./start-makphi.sh server`. If the MakPhi image is not updated, the action ends with an error and MakPhi
   is left as it was. With Podman, if you have installed the systemd units (`service`), the launcher regenerates them
   for the new containers: they apply from the next restart of the server.

If the code was replaced without `update`, `./start-makphi.sh server` notices: it warns that the image does not match
the code and starts with the existing one.

`server.env` no longer holds `MAKPHI_VERSION`: the version of the images is always the one in
`programma/launcher/VERSION`. In a `server.env` from an earlier version the line may stay: the launcher ignores it and
says so ("server.env: MAKPHI_VERSION=4.1.0 is ignored, version … is used"). It counts only with `docker compose` run
by hand: remove it there. Without the launcher the images are rebuilt with
`docker compose -f programma/launcher/compose.yml --env-file server.env build` (with `COMPOSE_PROFILES=qmean` the
QMEAN one too), then it is restarted with the same `up -d` commands as in the [installation](#installation).

**From BioLoom (up to 4.4.0).** After `update` start it with `./start-makphi.sh server` (or `makphi-podman.sh start`):
`server.env` moves from `BIOLOOM_…` to `MAKPHI_…` (the original is left in `server.env.bioloom`, with the same
permissions), `data/bioloom.db` becomes `makphi.db` and the BioLoom containers are removed, with your consent if they
are running (with `--no-menu` the launcher stops: stop them first). With Podman the `container-bioloom*` systemd units
are removed as well: run `service` again to create them with the new names. The `bioloom_cache` and
`bioloom_qmean_cache` volumes (the MMseqs2 index, the UniClust copies, the HHblits profiles) are reused until the
`makphi_*` ones exist. With `docker compose` run by hand, rename the variables in `server.env` yourself.

The data and the settings stay. The images of the earlier version stay on disk until you delete them
(`docker image rm makphi:<version> makphi-qmean:<version>`, with Podman `podman image rm`); those replaced at the same
version are left with no name and are removed with `docker image prune` (`podman image prune`).
