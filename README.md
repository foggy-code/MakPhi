# MakPhi

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.23729820.svg)](https://doi.org/10.5281/zenodo.23729820)

A suite for **homology protein modeling**: from the target sequence to the validated 3D model, with MODELLER as the
building engine.

The whole program runs **inside Docker**: it works the same on Windows, macOS and Linux, from a USB drive, from any
folder or from a server. All the computer needs is Docker.

## Starting

1. Install **Docker Desktop** (Windows, macOS) or **Docker Engine** with the compose plugin (Linux):
   <https://www.docker.com/products/docker-desktop/>. Docker Desktop is free for personal use, for education and in
   small companies; for public bodies and other organizations, and for the alternatives, see
   [Getting started → Docker Desktop](Guida/1%20-%20Getting%20started.md#docker-desktop-license-and-alternatives).
2. Double-click the launcher:

   | System | Start | Stop |
   |---|---|---|
   | Windows | `Start MakPhi.bat` | `Stop MakPhi.bat` |
   | macOS | `Start MakPhi.command` | `Stop MakPhi.command` |
   | Linux | `./start-makphi.sh` | `./start-makphi.sh stop` |

3. The browser opens at `http://127.0.0.1:8765` (if the port is busy, another one up to 8800:
   [Port already in use](Guida/1%20-%20Getting%20started.md#port-already-in-use)). On the first run enter the MODELLER
   license key in **Settings → Licenses**: it is free for academic use (<https://salilab.org/modeller/>).
4. Optional, for the extended quality analysis: **PROCHECK** and **ProSA II** are not included (their licenses do not
   allow it). They are obtained separately and added to the image:
   [Licenses → Installing and activating PROCHECK and ProSA](Guida/6%20-%20Licenses.md#installing-and-activating-procheck-and-prosa).

On macOS, if a double click on a launcher downloaded from the internet is blocked, see
[Getting started → macOS](Guida/1%20-%20Getting%20started.md#macos-double-click-blocked).

## The MakPhi folder

```
MakPhi/
├── Start MakPhi.bat / .command, start-makphi.sh    start
├── Stop MakPhi.bat / .command                       stop
├── READ ME.txt                                       the instructions in brief
├── LICENSE, THIRD_PARTY_NOTICES.md                   MakPhi's license (MIT) and third-party components
├── SECURITY.md                                       how to report a vulnerability
├── Guida/                                            the manual
├── data/                                             your data: projects, results, licenses, databases
├── immagini/                                         Docker images of the portable copy (when it is there)
└── programma/                                        the code: no need to open it to use MakPhi
```

`data/` and `immagini/` show up on the first run or with the portable copy.

## Guide

| | |
|---|---|
| [1. Getting started](Guida/1%20-%20Getting%20started.md) | installation, the launcher, a typical path from the sequence to the report, updating |
| [2. Features](Guida/2%20-%20Features.md) | sequences, templates, alignments, modeling, quality, analyses, mutagenesis, comparison, report, pipeline, reproducibility |
| [3. QMEAN and UniClust](Guida/3%20-%20QMEAN%20and%20UniClust.md) | local QMEAN with UniClust30/UniRef30, memory, the SWISS-MODEL fallback |
| [4. Data and privacy](Guida/4%20-%20Data%20and%20privacy.md) | where the data is, cleanup, cache, what leaves the computer |
| [5. USB drive and server](Guida/5%20-%20USB%20drive%20and%20server.md) | the portable copy, installing and updating on a server, access, HTTPS, backup |
| [6. Licenses](Guida/6%20-%20Licenses.md) | MakPhi's MIT license, MODELLER, installing and activating PROCHECK and ProSA II (one computer at a time), open-source tools |

## Development and tests

The code is in `programma/`: `backend/` (Python, FastAPI), `frontend/` (React, TypeScript), `docker/` (the images),
`launcher/` (the launchers and `compose.yml`), `scripts/`, `docs/`. The commands below are run from the main folder.

```bash
# everything: ruff, pytest in the MakPhi image (the real MODELLER), eslint, typecheck and vitest of the frontend
programma/scripts/test.sh
# the backend only, with arguments for pytest
programma/scripts/test.sh backend -k pipeline -x
# the backend without Docker, from programma/backend/: a virtual environment with MakPhi and the development
# dependencies (pytest, pytest-timeout, ruff); the tests of MODELLER and of the external tools are skipped
python -m venv .venv && . .venv/bin/activate       # Windows (PowerShell): .venv\Scripts\Activate.ps1
pip install -e ".[dev]"
python -m pytest
ruff check --config pyproject.toml . ../docker/qmean
# the frontend without Docker (from programma/frontend/): eslint, type checking, tests
npm run lint && npm run typecheck && npx vitest run
# the images
docker compose -f programma/launcher/compose.yml build
# version: prints the one in programma/launcher/VERSION and checks that the copies match (with bash in front: the
# execute bit is lost if the script enters the repository from Windows)
bash programma/scripts/versione.sh
# fingerprint of the code, the same one the build saves in /app/IMPRONTA
sh programma/docker/impronta.sh programma
```

- `programma/scripts/test.sh` builds `makphi-test:<image>` on top of the local `makphi:<version>` image (with pytest,
  pytest-timeout and ruff; it rebuilds it when the base image or `docker/test/Dockerfile` changes) and mounts
  `programma/`. The version comes from `programma/launcher/VERSION`: if the file is missing the script stops, unless
  `MAKPHI_BASE_IMAGE` is set. The MODELLER key comes from `MODELLER_KEY` or from `data/licenses/modeller.key`; from a
  worktree, give the data folder with `MAKPHI_DATA_PATH`. `test.sh frontend` runs eslint, typecheck and vitest without
  Docker and without `VERSION`; `test.sh lint` (ruff) runs in the container like the backend.
- **Virtual environment of the backend:** `pip install -e ".[dev]"` installs MakPhi in editable mode with the minimum
  bounds of `pyproject.toml`; for the same versions as the image and the CI, install `pip install -r
  requirements.lock` first. `.venv/` and `makphi.egg-info/` are ignored by git and do not enter the fingerprint of the
  code, so they do not make the launcher offer a new image.
- **Per-test limit:** with pytest-timeout 2.4.0 (the dev dependencies of `pyproject.toml`, the test image, the CI) a
  stuck test fails after 1800 s with "Failed: Timeout (>1800.0s) from pytest-timeout" and its stack, instead of leaving
  the suite hanging. Without the plugin pytest only gives the warning "Unknown config option: timeout" and the limit
  does not apply.
- **ESLint:** `npm run lint` (the configuration is in `programma/frontend/eslint.config.js`): the recommended rules of
  JavaScript and of typescript-eslint and the two rules of the React hooks. `react-hooks/exhaustive-deps` is an error:
  a deliberate exception is declared with the reason after "--"
  (`// eslint-disable-next-line react-hooks/exhaustive-deps -- <reason>`), and an exception comment that is no longer
  needed is an error too.
- **Interface tests:** vitest runs in the node environment (functions and static markup of the components); the files
  that need effects, clicks and the keyboard declare `// @vitest-environment jsdom` at the top and use
  @testing-library/react, with the fake server answers and the tab visibility of `src/test/dom.ts`. jsdom 30.1.1 needs
  Node 22 from 22.22.2, Node 24 from 24.15 or Node 26 or later (the image has 22.23.3).
- **CI** (`.github/workflows/ci.yml`): `backend` (single version, fingerprint, ruff and pytest in pure Python),
  `frontend` (eslint, typecheck, vitest, build), `avviatori` (shellcheck, PSScriptAnalyzer and the execute bit of the
  `.sh` and `.command` scripts: if it is missing, `git update-index --chmod=+x <file>`), `docker` (the complete image
  with the tests inside it, then the real launcher and the portable copy started from the file in `immagini/`). The
  `qmean` job, which builds the QMEAN image and tries the worker, is started by hand only: Actions → CI → Run
  workflow, with the "qmean" option. The Actions are pinned by the full SHA of the commit, with the tag in a comment: a
  tag that was moved does not change the code that runs.
- **Dependabot** (`.github/dependabot.yml`): every Monday it offers a few grouped PRs for the Actions, for npm
  (`programma/frontend`) and for pip (the minimum bounds of `programma/backend`), with 7 days of waiting for versions
  that have just come out (14 for the npm majors) and none for the security updates. `requirements.lock`, the digests
  of the base images and the SHA-256 of the files downloaded in the Dockerfile are still updated by hand.
- **Base images and downloaded files:** `programma/docker/Dockerfile` pins the base images by digest and verifies
  MODELLER, APBS, US-align and fpocket with SHA-256 (the last two downloaded by commit): if a file changes, the build
  stops with "…: FAILED". To update them follow the procedure in the comments at the top of the Dockerfile, then
  update the versions in `THIRD_PARTY_NOTICES.md`.
- To try an image with new tools without touching the launcher's own:
  `docker build -f programma/docker/Dockerfile -t makphi:dev programma` and then
  `MAKPHI_BASE_IMAGE=makphi:dev programma/scripts/test.sh`. In the images without one of the tools (fpocket, APBS,
  OpenMM…) its tests are skipped with the reason.
- **No network in the tests:** the `_no_real_network` fixture of `tests/conftest.py`, active in every test without the
  `network` marker, makes every connection to a host other than this computer fail right away (httpx with the real
  transport, name resolution, sockets, and therefore smtplib too), with a message that says what to do; the test fails
  even if the code has turned the error into "service unreachable". In the tests `httpx.MockTransport`, servers on
  127.0.0.1 or fake clients are used. The tests against the real services carry `@pytest.mark.network`, are excluded by
  default and are run with `pytest -m network`.
- **On Windows too:** the backend suite passes with the Python of Windows, besides in the image and in the CI on Linux:
  the tests that depend on POSIX permissions, symbolic links, line endings or file names NTFS does not allow adapt to
  the system or are skipped with the reason
  ([Architecture → Tests](programma/docs/ARCHITETTURA.md#test)).
- Profiling the timings with the real MODELLER (outside the suite):
  `programma/scripts/test.sh backend tests/perf_timing.py -s`; measurements and conditions in
  [Architecture → Performance](programma/docs/ARCHITETTURA.md#prestazioni).
- `python programma/makphi.py` starts the server without Docker, useful for development only (the data in `data/`).
- **Releasing a new version:** the version lives in `programma/launcher/VERSION` only, read by the launchers and by
  `test.sh`. `bash programma/scripts/versione.sh X.Y.Z` changes it and aligns the literal copies for whoever does not
  go through it (`pyproject.toml`, `makphi/__init__.py`, `package.json` and `package-lock.json`, the `ARG` of the two
  Dockerfiles, the defaults of `compose.yml`); without an argument it checks that they match (exit 1 with the
  differences), like `tests/test_version.py` and the CI. Then `./start-makphi.sh update` (Windows:
  `makphi.ps1 -Action update`) builds `makphi:X.Y.Z` and, if local QMEAN is in use, `makphi-qmean:X.Y.Z`; `prepare`
  makes the portable copy.
- **Fingerprint of the code:** `programma/docker/impronta.sh` sums up in one SHA-256 the sources that enter the image
  (`backend/`, `frontend/` and `docker/`, without the tests, `docker/vendor/`, `docker/qmean/`, hidden and generated
  files; CRs do not count). The build saves it in `/app/IMPRONTA` and the launcher compares it at startup: after a
  change to those files it offers to rebuild the image (with `--no-menu` / `-NoMenu` it only warns). The definition is
  in
  [Architecture → Version, fingerprint and updating](programma/docs/ARCHITETTURA.md#versione-impronta-e-aggiornamento-delle-immagini).

## Technical documentation

- [Architecture](programma/docs/ARCHITETTURA.md): containers, data flow, jobs, engines, API, interface, security and
  tests (in Italian, for whoever develops MakPhi).
- [Security](SECURITY.md): supported versions and how to report a vulnerability privately.
- [Implementation plan](programma/docs/PIANO_IMPLEMENTAZIONE.md): the phases of the v4 evolution, their state and
  the possible follow-ups (in Italian).

## How to cite MakPhi

MakPhi is archived on Zenodo. To cite it in general use the concept DOI
[10.5281/zenodo.23729820](https://doi.org/10.5281/zenodo.23729820), which always leads to the latest version; in an
article cite the version you used instead, with the DOI Zenodo gives it (6.0.0:
[10.5281/zenodo.25635973](https://doi.org/10.5281/zenodo.25635973); 5.0.1:
[10.5281/zenodo.23729821](https://doi.org/10.5281/zenodo.23729821)). On GitHub **Cite this repository** gives the
citation ready in APA and BibTeX, from [CITATION.cff](CITATION.cff).

## License

MakPhi is free software under the MIT license, © 2026 Francesco Fogagnolo: the text is in [LICENSE](LICENSE). The
third-party programs in the Docker images and in the web interface have their own licenses, listed with their versions
in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md), together with where to find the source of the GPL and LGPL
software. MODELLER, PROCHECK and ProSA II have personal academic licenses: the images that hold them are not to be
distributed ([Guide → Licenses](Guida/6%20-%20Licenses.md)).
