# Licenses

MakPhi guide: [1. Getting started](1%20-%20Getting%20started.md) · [2. Features](2%20-%20Features.md) · [3. QMEAN and UniClust](3%20-%20QMEAN%20and%20UniClust.md) · [4. Data and privacy](4%20-%20Data%20and%20privacy.md) · [5. USB drive and server](5%20-%20USB%20drive%20and%20server.md) · **6. Licenses**

## MakPhi

MakPhi is free software under the **MIT** license (© 2026 Francesco Fogagnolo, the text is in [LICENSE](../LICENSE)):
the code in `programma/`, the launchers and this guide may be used, copied, modified and redistributed, as long as the
copyright and license notice stays.

The MIT license does not cover the third-party programs MakPhi uses. The Docker images (`makphi`, `makphi-qmean`) and
the web interface hold components with licenses of their own, listed with version and license in
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md), which also says where to find the source of the GPL and LGPL
software of the images (on request, for three years). MODELLER, PROCHECK and ProSA II, on the other hand, have
personal academic licenses: the images that hold them, those in the `immagini/` folder of the portable copy included,
are not to be given to anyone else. Whoever receives MakPhi builds the images and obtains the licenses on their own
account.

## MODELLER, ProSA II and PROCHECK

- **MODELLER:** it is entered from Settings → Licenses and tried with MODELLER before being saved. On a server
  `MODELLER_KEY` in `server.env` can be used as well. It always shows up masked (`MOD••••••A9`), in the check of the
  installation and in the job logs too.
- **ProSA II:** the `LicenseDB` file is uploaded from Settings → Licenses; the launcher gives the container the MAC
  given in the license, on one computer at a time ([below](#prosa-one-computer-at-a-time)).
- **PROCHECK:** an academic license, with no key.

PROCHECK and ProSA also have to be added to the image: the complete procedure is in
[Installing and activating PROCHECK and ProSA](#installing-and-activating-procheck-and-prosa).

The keys stay in `data/licenses/` and never enter the Docker images. The PROCHECK and ProSA packages
(`programma/docker/vendor/`) and the keys are yours: do not hand them to anyone else. The portable copy holds neither
the packages nor, unless `-WithLicenses` / `--with-licenses` is used, the keys; its images, however, have the programs
already installed ([USB drive and server](5%20-%20USB%20drive%20and%20server.md#portable-copy-usb-drive)).

## Installing and activating PROCHECK and ProSA

PROCHECK and ProSA II are needed by the **extended** quality analysis (PROCHECK's Ramachandran, ProSA's profile and
z-score). MakPhi works without them too: the analysis goes on with DOPE, mkdssp, clashes and the other measures, and
says so. The licenses do not allow them to be distributed, so neither GitHub nor the portable copy holds them:
everyone obtains them for themselves and adds them to their own image. The steps are the same on Windows, macOS and
Linux; for a server see step 7.

1. **Obtain the licenses.**
   - **PROCHECK:** a free academic license, upon registration with the EBI (R. Laskowski; the page of the program:
     <https://www.ebi.ac.uk/thornton-srv/software/PROCHECK/>). You receive the source package, `procheck.tar.gz`;
     there is no key.
   - **ProSA II 2003:** a personal license from <https://prosa.services.came.sbg.ac.at>, tied to the MAC address of one
     computer. In the request give the MAC of the network card of the computer you will use MakPhi on (on Windows
     `getmac /v` in the Command Prompt, on macOS `ifconfig en0`, on Linux `ip link`: six pairs of digits such as
     `80:b6:55:12:34:56`). You receive the program, `prosa2003.linux.tar.gz`, and the `LicenseDB` file by email.
2. **Put the packages into the MakPhi folder**, without renaming them and without unpacking them:

   | File | Folder |
   |---|---|
   | `procheck.tar.gz` (it has to hold the `procheck/` folder with the sources) | `programma/docker/vendor/procheck/` |
   | `prosa2003.linux.tar.gz` | `programma/docker/vendor/prosa/` |

   The `LicenseDB` file does **not** go here: it is uploaded from the interface (step 4).
3. **Rebuild the image.** The launcher does not notice new packages (the `vendor/` folder is outside the fingerprint
   of the code), so the rebuild has to be started by hand. From the MakPhi folder, in a terminal (on Windows in
   PowerShell too), with Docker Desktop running:

   ```bash
   docker compose -f programma/launcher/compose.yml build makphi
   ```

   The first time it takes a few minutes: PROCHECK is compiled from the sources. If the PROCHECK package does not
   compile, the build stops with the error; a package that is not there, on the other hand, is skipped without errors.
4. **Upload the ProSA license.** Restart MakPhi with the launcher (**R** in its window), open Settings →
   **Licenses** and drag the `LicenseDB` file into the **ProSA II 2003** card.
5. **Restart once more with the launcher (R).** It is at startup that the launcher reads the MAC from `LicenseDB` and
   gives it to the container, and ties the license to this computer ([below](#prosa-one-computer-at-a-time)).
6. **Check.**
   - Settings → Licenses: the **PROCHECK** card says "PROCHECK is installed"; the **ProSA II 2003** card shows the
     program, the expiry and "MAC of the container … matches". If the MAC turns out to be "different", close MakPhi
     and open it again with the launcher (step 5); if "ProSA is not included in this image" shows up, the package was
     not in its place when you rebuilt (steps 2 and 3).
   - Settings → **Tools** → **Check of the installation**: it tries every tool, PROCHECK and ProSA included, on
     ubiquitin 1UBQ in less than a minute.
   - The **ProSA** line of the launcher window says whether the license is active on this computer.
7. **On a server with Podman.** PROCHECK works as on a PC. ProSA does **not**: rootless Podman cannot give the
   container the MAC of the license, and the analysis goes on without ProSA. On a server, moreover, the image is not
   built: it is built on a PC with the packages in their place and copied onto the server as an archive
   ([A server with Podman](5%20-%20USB%20drive%20and%20server.md#a-server-with-podman-without-docker),
   [Licenses on the server](5%20-%20USB%20drive%20and%20server.md#licenses-on-the-server)).
8. **When you update MakPhi.** When `programma/` is replaced with a new version (from GitHub or from a portable
   copy), the `vendor/` folder arrives empty: set the two packages aside and put them back before starting, otherwise
   rebuilding the image will give an image without PROCHECK and ProSA. The licenses in `data/licenses/`, on the other
   hand, stay.

The packages and `LicenseDB` are yours: do not publish them and do not give them to anyone else. Git ignores them, and
the portable copy holds neither the packages nor, unless `-WithLicenses` / `--with-licenses` is used, the keys; the
**images** built with the packages, on the other hand, hold them already installed, and they too are not to be given
to anyone else.

## ProSA, one computer at a time

The ProSA II license is valid for a single computer and forbids changing its configuration to get around that, while
MakPhi's data folder can move from one computer to another (a USB drive, a portable copy with `-WithLicenses` /
`--with-licenses`). That is why the launcher applies the MAC of `LicenseDB` only on the computer the license is tied
to:

- **The first time:** the first computer that applies the MAC ties the license to itself in the
  `data/licenses/prosa/computer` file (one line per license: the MAC and 16 digits identifying the computer, derived
  with a SHA-256 from the system identifier, which is not saved). If the identifier of the computer cannot be
  obtained, the MAC is applied without a check.
- **On another computer** the MAC of the license is not applied: the container gets the MAC it would have without a
  license and the analysis goes on without ProSA (PROCHECK, DOPE and the other measures are still there). The
  launcher explains it: "ProSA: the license is active on another computer (it is valid for one computer at a time).
  To use it here ask for a key for this computer, or move it here (the other computer loses it)".
- **Moving the license:** answer **y** to the question "Move the ProSA license to this computer? [y/N]", which the
  launcher asks at every start (with **R** too; Enter = no). Without the launcher window (`-NoMenu` / `--no-menu`) and
  on a server it is moved with `-MoveProsa` on Windows and `--move-prosa` on macOS, Linux and servers
  (`./start-makphi.sh server --move-prosa`). From then on the license is valid here, and the other computer finds it
  active elsewhere at its next start.
- **One license per computer:** alternatively, ask the authors of ProSA for a key for the new computer and upload it
  from Settings → Licenses.

The **ProSA** line of the launcher window says which case applies: license activated on this computer, license of this
computer, license moved to this computer, license active on another computer (MAC not applied), no license. On a
server the check applies when `MAKPHI_MAC` in `server.env` is the MAC of the license
([USB drive and server](5%20-%20USB%20drive%20and%20server.md#licenses-on-the-server)).

## Open-source tools of the image

Added for pockets, electrostatics and refinement (versions pinned in `programma/docker/Dockerfile` and
`programma/backend/requirements-tools.lock`; about 140 MB together):

| Tool | Version | License | Installation |
|---|---|---|---|
| fpocket | 4.2.3 | MIT | compiled from the official release (it is not among the Ubuntu 24.04 packages) |
| APBS | 3.4.1 | BSD 3-clause; the binary holds FETK (LGPL 2.1 or later) | the official binary, verified with SHA-256 (the Ubuntu package would bring about 340 MB of dependencies) |
| PDB2PQR | 3.8.0 | BSD 3-clause | pip |
| PROPKA | 3.5.1 | LGPL 2.1 | pip (used by PDB2PQR) |
| OpenMM | 8.6.1 | MIT (the libraries, the Reference and CPU platforms) and LGPL 3.0 or later (the plugins of the OpenCL platform, present in the image but not used) | pip |
| PDBFixer | 1.12.0 | MIT | pip |

The other tools of the image (MODELLER 10.8, mkdssp, BLAST+, MMseqs2, Clustal Omega, MAFFT, MUSCLE, TM-align,
US-align) are listed in [Architettura → Vista d'insieme](../programma/docs/ARCHITETTURA.md#vista-dinsieme) and, with
versions and licenses, in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md). An image built before these tools keeps
working: pockets, electrostatics and refinement say that the tool is missing.
