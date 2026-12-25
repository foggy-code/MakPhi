# Third-party notices

MakPhi is © 2026 Francesco Fogagnolo and has the MIT license ([LICENSE](LICENSE)): the code in `programma/` (backend,
web interface, launchers, scripts, Dockerfile and the QMEAN worker in `programma/docker/qmean/`), the guide and the
launchers in the main folder.

MakPhi also distributes third-party software: in the Docker images `makphi` and `makphi-qmean` (built by the launcher or
saved in `immagini/` in the portable copy) and in the web interface. Each component stays under its own license, which is
only summarized here: the text of the component prevails. Licenses are given with their
[SPDX](https://spdx.org/licenses/) identifiers; `LicenseRef-…` marks a license without an SPDX identifier.

The versions of the Python packages, of the compiled programs and of the interface are pinned (Dockerfile,
`requirements*.lock`, `package-lock.json`); those of the Ubuntu packages are not: they are the versions found on 10
October 2026 in an image built with the same Dockerfile (only version and fingerprint change), and the Ubuntu revision may
change at every rebuild. This is how to get the exact list of an image (from the MakPhi folder; on Git Bash for Windows
put `MSYS_NO_PATHCONV=1` before the `docker` commands; `tr` removes the line break and the CR that `VERSION` has in a
folder that comes from Windows):

```bash
V=$(tr -d '[:space:]' < programma/launcher/VERSION)
docker run --rm --platform linux/amd64 --entrypoint dpkg-query "makphi:$V" -W -f='${Package} ${Version} ${source:Package} ${source:Version}\n'
docker run --rm --platform linux/amd64 --entrypoint /opt/venv/bin/pip "makphi:$V" list
docker run --rm --platform linux/amd64 --entrypoint rpm "makphi-qmean:$V" -qa --qf '%{NAME} %{VERSION}-%{RELEASE} %{LICENSE} %{SOURCERPM}\n'
```

1. [Software that is not open source](#1-software-that-is-not-open-source)
2. [makphi image](#2-makphi-image)
3. [makphi-qmean image](#3-makphi-qmean-image)
4. [Web interface](#4-web-interface)
5. [GPL and LGPL software: corresponding source](#5-gpl-and-lgpl-software-corresponding-source)
6. [License texts](#6-license-texts)

## 1. Software that is not open source

Programs with academic or proprietary licenses: MakPhi uses them, but cannot license them to others.

| Program | Where | License | Main conditions |
|---|---|---|---|
| MODELLER 10.8 | `makphi`, always (package of the authors downloaded at build time) | `LicenseRef-MODELLER-Academic` | free for non-profit academic institutions, only for non-commercial internal research, with a personal key; distributing or transferring the program without the written permission of the licensor is forbidden. <https://salilab.org/modeller/> |
| PROCHECK 3.5.4 | `makphi`, only if `programma/docker/vendor/procheck/procheck.tar.gz` was there at build time | `LicenseRef-PROCHECK` | free for academic use (R. Laskowski, EBI); today it is on GitHub without a declared license: conditions to be checked with the author. <https://github.com/RomanLas/PROCHECK> |
| ProSA II 2003 | `makphi`, only if `programma/docker/vendor/prosa/prosa2003.linux.tar.gz` was there | `LicenseRef-ProSA` | teaching and basic research, non-commercial; one key (`LicenseDB`) for each computer; changing the license or the configuration of the computer to get around it is forbidden. The package also contains Python 2.2, Tcl/Tk 8.4 and BLT 2.4 supplied by the authors. <https://www.came.sbg.ac.at/prosa_license.html> |
| PSIPRED 3.5 | `makphi-qmean` (official QMEAN image) | `LicenseRef-PSIPRED` | © 2000 D.T. Jones, all rights reserved; free use for research, with citation; not in paid services without permission (terms of the PSIPRED license: to be checked for 3.5). <http://bioinf.cs.ucl.ac.uk/psipred/> |
| SSpro/ACCpro 4 | `makphi-qmean` (official QMEAN image) | `LicenseRef-SCRATCH` | free for non-commercial academic research; other uses by agreement with the authors (UC Irvine). <https://download.igb.uci.edu> |

- **Packages and keys.** The PROCHECK and ProSA packages (`programma/docker/vendor/`) and the keys (`data/licenses/`:
  MODELLER key, ProSA `LicenseDB`) belong to whoever obtained the license: they must not be published or given to others.
  They are excluded from git and from the portable copy, which contains the keys only with `--with-licenses` /
  `-WithLicenses`.
- **Images.** The images, including the files in `immagini/` of the portable copy, contain MODELLER and, if built with the
  packages, PROCHECK and ProSA already installed (not the keys). They are for people entitled to these licenses and must
  not be given to others without the permission of the rights holders: whoever wants MakPhi obtains programs and keys on
  their own.
- **ProSA, one computer at a time.** The launcher assigns the MAC of the license to the container only on the computer it
  is tied to (`data/licenses/prosa/computer`); another computer needs a key for that computer, or the license has to be
  moved (and the first computer loses it).

## 2. makphi image

Base: **Ubuntu 24.04 LTS** (official image `ubuntu:24.04`, 24.04.5 of 2026-09-17, pinned by digest:
`ubuntu@sha256:534baea6a22c03a63003dbc8dbe78fe34bc0d7e595d9a9dc9834884ff530eb55`) with the Python 3.12 of Ubuntu. The
license of each Ubuntu package is in the image in `/usr/share/doc/<package>/copyright` (full texts in
`/usr/share/common-licenses/`).

### 2.1 Ubuntu packages installed by the Dockerfile

| Package | Version found | Main license | Site |
|---|---|---|---|
| `python3` | 3.12.3-0ubuntu2.1 | `PSF-2.0` | <https://www.python.org> |
| `python3-venv` | 3.12.3-0ubuntu2.1 | `PSF-2.0`; carries the wheels of pip 24.0 and setuptools 68.1.2 (`MIT`) | <https://www.python.org> |
| `ca-certificates` | 20260601~24.04.1 | `MPL-2.0` (Mozilla certificates) and `GPL-2.0-or-later` (scripts) | <https://launchpad.net/ubuntu/+source/ca-certificates> |
| `wget` | 1.21.4-1ubuntu4.5 | `GPL-3.0-or-later` (with an exception for OpenSSL) | <https://www.gnu.org/software/wget/> |
| `csh` | 20230828-1 | `BSD-3-Clause` | <https://www.openbsd.org> |
| `dssp` (mkdssp) | 4.2.2-2 | `BSD-2-Clause` | <https://github.com/PDB-REDO/dssp> |
| `ncbi-blast+` | 2.12.0+ds-4build2 | `NCBI-PD` (parts under permissive licenses) | <https://blast.ncbi.nlm.nih.gov> |
| `clustalo` | 1.2.4-8build1 | `GPL-2.0-or-later` | <http://www.clustal.org/omega/> |
| `mafft` | 7.505-1 | `BSD-3-Clause` (without the non-free extensions) | <https://mafft.cbrc.jp/alignment/software/> |
| `muscle` | 1:5.1.0-1 | `GPL-3.0-only` | <https://github.com/rcedgar/muscle> |
| `mmseqs2` | 15-6f452+ds-2 | `GPL-3.0-only` (this version; the most recent ones are `MIT`) | <https://github.com/soedinglab/MMseqs2> |
| `tm-align` | 20190822+dfsg-2build1 | `LicenseRef-TM-align` (permissive: use, modification and distribution with the notices of the authors) | <https://zhanggroup.org/TM-align/> |
| `libc6:i386` | 2.39-0ubuntu8.9 | `LGPL-2.1-or-later` | <https://www.gnu.org/software/libc/> |
| `libstdc++6:i386`, `libgcc-s1:i386`, `libgfortran5` | 14.2.0-4ubuntu2~24.04.1 | `GPL-3.0-or-later WITH GCC-exception-3.1` | <https://gcc.gnu.org> |
| `zlib1g:i386` | 1:1.3.dfsg-3.1ubuntu2.2 | `Zlib` | <https://zlib.net> |
| `libglib2.0-0` (in Ubuntu 24.04 `libglib2.0-0t64`) | 2.80.0-6ubuntu3.9 | `LGPL-2.1-or-later` | <https://gitlab.gnome.org/GNOME/glib> |
| `util-linux` | 2.39.3-9ubuntu6.6 | `GPL-2.0-or-later` (LGPL and BSD libraries) | <https://github.com/util-linux/util-linux> |

The 32-bit libraries are for ProSA II; the same libraries in 64 bits are there anyway, as dependencies.

### 2.2 Downloaded or compiled programs

| Program | Version | License | Site |
|---|---|---|---|
| US-align (compiled from source) | 20260527 | `LicenseRef-USalign` (permissive, same text as TM-align) | <https://github.com/pylelab/USalign> |
| fpocket (compiled from the release) | 4.2.3 | `MIT`; includes Qhull (`Qhull`) and the molfile plugin of VMD (`NCSA`, to be checked) | <https://github.com/Discngine/fpocket> |
| APBS (official binary, verified with SHA-256) | 3.4.1 | `BSD-3-Clause`; the binary includes FETK (`LGPL-2.1-or-later`) and Geoflow, PB-AM, TABI-PB (licenses to be checked) | <https://github.com/Electrostatics/apbs> |
| MODELLER (.deb package of the authors) | 10.8 | see [§1](#1-software-that-is-not-open-source) | <https://salilab.org/modeller/> |
| PROCHECK, ProSA II (only with the packages in `vendor/`) | 3.5.4, 2003 | see [§1](#1-software-that-is-not-open-source) | |

### 2.3 Python packages

In the venv `/opt/venv`, with the license texts in `/opt/venv/lib/python3.12/site-packages/*.dist-info/`.

`programma/backend/requirements.lock`:

| Package | Version | License | Site |
|---|---|---|---|
| annotated-doc | 0.0.5 | `MIT` | <https://github.com/fastapi/annotated-doc> |
| annotated-types | 0.8.0 | `MIT` | <https://github.com/annotated-types/annotated-types> |
| anyio | 4.15.1 | `MIT` | <https://github.com/agronholm/anyio> |
| biopython | 1.88 | `LicenseRef-Biopython-License-Agreement` (parts also `BSD-3-Clause`) | <https://biopython.org> |
| certifi | 2026.7.22 | `MPL-2.0` | <https://github.com/certifi/python-certifi> |
| click | 8.5.0 | `BSD-3-Clause` | <https://click.palletsprojects.com> |
| fastapi | 0.141.1 | `MIT` | <https://github.com/fastapi/fastapi> |
| h11 | 0.16.0 | `MIT` | <https://github.com/python-hyper/h11> |
| httpcore | 1.0.9 | `BSD-3-Clause` | <https://github.com/encode/httpcore> |
| httpx | 0.28.1 | `BSD-3-Clause` | <https://github.com/encode/httpx> |
| idna | 3.20 | `BSD-3-Clause` | <https://github.com/kjd/idna> |
| numpy | 2.5.3 | `BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0`, plus the libraries of the wheel (below) | <https://numpy.org> |
| psutil | 7.2.2 | `BSD-3-Clause` | <https://github.com/giampaolo/psutil> |
| pydantic | 2.13.5 | `MIT` | <https://github.com/pydantic/pydantic> |
| pydantic_core | 2.46.5 | `MIT` | <https://github.com/pydantic/pydantic> |
| python-multipart | 0.0.32 | `Apache-2.0` | <https://github.com/Kludex/python-multipart> |
| starlette | 1.7.0 | `BSD-3-Clause` | <https://github.com/Kludex/starlette> |
| typing-inspection | 0.4.4 | `MIT` | <https://github.com/pydantic/typing-inspection> |
| typing_extensions | 4.16.0 | `PSF-2.0` | <https://github.com/python/typing_extensions> |
| uvicorn | 0.53.0 | `BSD-3-Clause` | <https://uvicorn.dev> |

`programma/backend/requirements-tools.lock` and the pip of the venv:

| Package | Version | License | Site |
|---|---|---|---|
| charset-normalizer | 3.5.2 | `MIT` | <https://github.com/jawah/charset_normalizer> |
| mmcif-pdbx | 2.1.0 | `CC0-1.0` | <https://github.com/Electrostatics/mmcif_pdbx> |
| openmm | 8.6.1 | `MIT AND LGPL-3.0-or-later` (below) | <https://openmm.org> |
| pdb2pqr | 3.8.0 | `BSD-3-Clause` | <https://github.com/Electrostatics/pdb2pqr> |
| pdbfixer | 1.12.0 | `MIT` | <https://github.com/openmm/pdbfixer> |
| propka | 3.5.1 | `LGPL-2.1-only` | <https://github.com/jensengroup/propka> |
| requests | 2.34.2 | `Apache-2.0` | <https://requests.readthedocs.io> |
| urllib3 | 2.8.0 | `MIT` | <https://github.com/urllib3/urllib3> |
| pip (from `python3 -m venv`) | 24.0 | `MIT` (below) | <https://pip.pypa.io> |

- The **numpy** wheel includes OpenBLAS (`BSD-3-Clause`), LAPACK (`BSD-3-Clause-Open-MPI`), libgfortran
  (`GPL-3.0-or-later WITH GCC-exception-3.1`) and libquadmath (`LGPL-2.1-or-later`): details in
  `numpy-2.5.3.dist-info/licenses/LICENSE.txt`.
- **OpenMM**: API and the Reference and CPU platforms `MIT`; the plugins of the OpenCL platform, present in the wheel but
  not used by MakPhi, `LGPL-3.0-or-later`. Licenses taken from the headers of the sources: the metadata of the wheel says
  "Python Software Foundation License", which does not match them.
- **pip** is the one of Ubuntu (`python3-pip-whl`) and bundles libraries with `MIT`, `Apache-2.0`, BSD, `MPL-2.0` and
  `LGPL-2.1-or-later` (chardet) licenses.

### 2.4 Other Ubuntu packages: dependencies and base system

Another 80 source packages, grouped by main license (exceptions and parts under other licenses in
`/usr/share/doc/*/copyright`):

- **GPL** (version 2 or 3, often "or later"): apt, base-files, base-passwd, bash, coreutils, debianutils,
  diffutils, dpkg, e2fsprogs (libraries also LGPL and MIT), findutils, gdbm, gnupg2 (`gpgv`), grep, gzip, hostname, mawk,
  netbase, procps (`libproc2`: `LGPL-2.1-or-later`), readline, sed, sensible-utils, sysvinit, tar, ubuntu-keyring,
  unminimize.
- **LGPL** (libraries): acl, argtable2, attr, audit, gnutls28, libassuan, libcap-ng, libgcrypt20, libgpg-error,
  libgzstream, libseccomp, libsemanage, libsepol, libtasn1-6, libxcrypt, npth, systemd (`libsystemd0`, `libudev1`);
  gmp, libidn2, libunistring and nettle under a choice of `LGPL-3.0-or-later` and `GPL-2.0-or-later`.
- **Choice of a permissive license or the GPL**: libcap2 and libzstd (`BSD-3-Clause` or `GPL-2.0-only`), mbedtls
  (`Apache-2.0` or `GPL-2.0-or-later`), pam (`BSD-3-Clause` or GPL), perl (`GPL-1.0-or-later` or `Artistic-1.0-Perl`).
- **Permissive**: bzip2 (`bzip2-1.0.6`), cdebconf and debconf (`BSD-2-Clause`), dash (`BSD-3-Clause`, parts
  `GPL-2.0-or-later`), expat (`MIT`), init-system-helpers (`BSD-3-Clause`), libbsd and libmd (BSD and ISC), libcifpp
  (`BSD-2-Clause`), libffi (`MIT`), libpsl (`MIT`), lmdb (`OLDAP-2.8`), lz4 (`BSD-2-Clause`, programs
  `GPL-2.0-or-later`), ncurses (`X11`), openssl (`Apache-2.0`), p11-kit (`BSD-3-Clause`), pcre2 (`BSD-3-Clause`),
  python-pip (pip 24.0 wheel, `MIT`), python3.12 (`PSF-2.0`), setuptools (68.1.2 wheel, `MIT`), shadow
  (`BSD-3-Clause`, parts `GPL-2.0-or-later`), xxhash (`BSD-2-Clause`).
- **Public domain**: libselinux, media-types, ncbi-tools6 (`ncbi-data`), sqlite3, tzdata, xz-utils (`liblzma`).
- **Sleepycat**: db5.3 (Berkeley DB), which asks to state how to obtain the source
  ([§5](#5-gpl-and-lgpl-software-corresponding-source)).

### 2.5 MakPhi code and data in the image

- `/app/backend`, `/app/frontend/dist`, `/entrypoint.sh`: MakPhi (`MIT`); the compiled interface contains the libraries
  of [§4](#4-web-interface).
- `/app/backend/makphi/assets/1UBQ.pdb`: PDB structure 1UBQ (ubiquitin; Vijay-Kumar, Bugg and Cook, 1987) for the check
  of the tools, data of the wwPDB archive (`CC0-1.0`).

### 2.6 Used only for building (not distributed)

- Stage `tools-build` (Ubuntu 24.04): g++, gcc, gfortran, make, ca-certificates, wget, unzip, to compile US-align,
  fpocket and PROCHECK. The final image keeps the compiled programs and the GCC runtime libraries of §2.1.
- Stage `frontend` (`node:22-slim` pinned by digest,
  `node@sha256:c3de60bf2f9dd0ac6370e6117950ff62d6e339527e7472301c9c78a017978392`, with Node.js 22.23.3 and npm) with the
  development dependencies typescript 6.0.3 (`Apache-2.0`), vite 8.4.4, @vitejs/plugin-react 6.3.1, vitest 5.1.2,
  @types/react 19.3.4 and @types/react-dom 19.3.0 (`MIT`). Only the compiled interface stays in the image, where Vite may add
  small helper functions (`MIT`).
- Stage `impronta` (computes the fingerprint of the sources) and the test image `makphi-test` of
  `programma/scripts/test.sh` (adds pytest, pytest-timeout, pytest-cov and ruff).

## 3. makphi-qmean image

Base: official QMEAN image of the Schwede group (SIB and Biozentrum, University of Basel),
`registry.scicore.unibas.ch/schwede/qmean@sha256:640916f8714d79601ce5883f72e725d3bcf1856e930c8cb7ce7d972efe08c7b8`, on
**CentOS Linux 7.9.2009**. MakPhi only adds its own scripts to it, in `/qmean/makphi/` (`MIT`). Versions from the
variables and labels of the image:

| Component | Version | License | Site |
|---|---|---|---|
| QMEAN | 4.3.0 | `Apache-2.0` | <https://git.scicore.unibas.ch/schwede/QMEAN> |
| OpenStructure (with lddt, molck, chemdict_tool) | 2.3.0 | `LGPL-3.0-or-later` | <https://openstructure.org> |
| Compound library `/qmtl/compounds.chemlib` | from the Chemical Component Dictionary of the wwPDB | `CC0-1.0` | <https://www.wwpdb.org/data/ccd> |
| HH-suite (hhblits, hhsearch, ffindex…) | 3.3.0 | `GPL-3.0-or-later` | <https://github.com/soedinglab/hh-suite> |
| BLAST legacy (blastall, blastpgp, makemat…) | 2.2.26 | `NCBI-PD` | <https://ftp.ncbi.nlm.nih.gov/blast/executables/legacy.NOTSUPPORTED/> |
| PSIPRED | 3.5 | `LicenseRef-PSIPRED` ([§1](#1-software-that-is-not-open-source)) | <http://bioinf.cs.ucl.ac.uk/psipred/> |
| SSpro/ACCpro | 4 (4.01 according to the readme, 4.03 according to the image) | `LicenseRef-SCRATCH` ([§1](#1-software-that-is-not-open-source)) | <https://download.igb.uci.edu> |
| Boost | 1.68.0 | `BSL-1.0` | <https://www.boost.org> |
| Eigen (headers) | 3.3.1 | `MPL-2.0` | <https://eigen.tuxfamily.org> |
| CMake | 3.17.3 | `BSD-3-Clause` (bundles curl, libuv, libarchive, liblzma, rhash, zstd) | <https://cmake.org> |
| Python (CentOS package) | 3.6.8 | `PSF-2.0` | <https://www.python.org> |
| numpy, scipy | 1.17.4, 1.4.0 | `BSD-3-Clause`; the wheels include OpenBLAS 0.3.7 (`BSD-3-Clause`) and libgfortran (`GPL-3.0-or-later WITH GCC-exception-3.1`) | <https://numpy.org>, <https://scipy.org> |
| matplotlib | 3.1.2 | `LicenseRef-Matplotlib` (based on the PSF license) | <https://matplotlib.org> |
| cycler, kiwisolver | 0.11.0, 1.3.1 | `BSD-3-Clause` | <https://github.com/matplotlib/cycler>, <https://github.com/nucleic/kiwi> |
| pyparsing, six | 3.0.6, 1.16.0 | `MIT` | <https://github.com/pyparsing/pyparsing>, <https://github.com/benjaminp/six> |
| python-dateutil | 2.8.2 | `Apache-2.0 AND BSD-3-Clause` | <https://github.com/dateutil/dateutil> |
| pip, setuptools | 21.3.1, 39.2.0 | `MIT` | <https://pip.pypa.io> |

System: 189 RPM packages of CentOS 7 (among them glibc, also in 32 bits, compat-libstdc++-33, bash, coreutils, Perl 5.16,
Python 2.7.5 for yum, FFTW 3.3.3, libpng, libtiff, SQLite) with GPL, LGPL, MIT, BSD, MPL and other licenses: `rpm` reports
them for each package (third command at the top); texts in `/usr/share/licenses/` and `/usr/share/doc/`.

## 4. Web interface

Production dependencies of `programma/frontend/package.json` and the ones they require, at the versions of
`package-lock.json`, compiled into `/app/frontend/dist`:

| Package | Version | License | Copyright | Site |
|---|---|---|---|---|
| react, react-dom | 19.3.1 | `MIT` | Meta Platforms, Inc. and affiliates | <https://react.dev> |
| scheduler (from react-dom) | 0.28.0 | `MIT` | Meta Platforms, Inc. and affiliates | <https://react.dev> |
| react-router-dom, react-router | 7.18.8 | `MIT` | React Training LLC 2015-2019, Remix Software Inc. 2020-2021 | <https://reactrouter.com> |
| cookie (from react-router) | 1.1.1 | `MIT` | 2012-2014 Roman Shtylman, 2015 Douglas Christopher Wilson | <https://github.com/jshttp/cookie> |
| set-cookie-parser (from react-router) | 2.7.3 | `MIT` | 2015 Nathan Friedly | <https://github.com/nfriedly/set-cookie-parser> |
| 3dmol | 2.5.5 | `BSD-3-Clause` | 2014 University of Pittsburgh and contributors; incorporates code from GLmol (`MIT` or `LGPL-3.0`, here `MIT`), Three.js and jQuery (`MIT`) and the FXAA shader by Simon Rodriguez (`MIT`) | <https://3dmol.org> |
| iobuffer (from 3dmol) | 5.4.0 | `MIT` | 2015 Michaël Zasso | <https://github.com/image-js/iobuffer> |
| netcdfjs (from 3dmol) | 3.0.0 | `MIT` | 2016 cheminfo | <https://github.com/cheminfo/netcdfjs> |
| pako (from 3dmol) | 2.2.0 | `MIT AND Zlib` | 2014-2017 Vitaly Puzrin and Andrei Tuputcyn | <https://github.com/nodeca/pako> |
| upng-js (from 3dmol) | 2.1.0 | `MIT` | 2017 Photopea | <https://github.com/photopea/UPNG.js> |
| pako (from upng-js) | 1.0.11 | `MIT AND Zlib` | 2014-2017 Vitaly Puzrin and Andrei Tuputcyn | <https://github.com/nodeca/pako> |
| html-to-image | 1.11.13 | `MIT` | 2017-2025 W.Y. | <https://github.com/bubkoo/html-to-image> |
| @fontsource-variable/inter (Inter font, .woff2 files) | 5.3.2 | `OFL-1.1` | 2016 The Inter Project Authors | <https://github.com/rsms/inter>, <https://fontsource.org/fonts/inter> |

The `favicon.svg` icon and the styles are MakPhi's.

## 5. GPL and LGPL software: corresponding source

The images contain software under the GPL or the LGPL (and Berkeley DB, whose Sleepycat license asks for the same
information), in particular:

- `makphi`: many Ubuntu packages (§2.1 and §2.4, among them bash, coreutils, glibc, the GCC runtime libraries, Clustal
  Omega, MUSCLE, MMseqs2, wget, util-linux); PROPKA; the OpenCL plugins of OpenMM; FETK in the APBS binary; libgfortran
  and libquadmath in the numpy wheel; chardet in pip.
- `makphi-qmean`: OpenStructure, HH-suite, many CentOS 7 packages, libgfortran in the numpy and scipy wheels.

**Where the source is**, at the versions contained in the image:

- Ubuntu packages: `apt-get source <package>=<version>` (with the `deb-src` sources enabled) or Launchpad, which keeps
  all the published versions: `https://launchpad.net/ubuntu/+source/<package>/<version>`. Names and versions of the source
  packages with the first command at the top.
- CentOS 7 packages: archive <https://vault.centos.org/7.9.2009/> (`os/Source/SPackages/` and
  `updates/Source/SPackages/`); the source package of each one with the third command at the top.
- Programs and libraries of MakPhi, at the versions pinned in the Dockerfile and in the lock files: US-align `20260527`
  (commit `177cc8a2bbd3e2a6e9c5faaaa4ff5dfa1e6048f7`) and fpocket `4.2.3` (commit
  `4bb0d8447f62fee77e2c3c29f54b5fcaf5e2c066`), downloaded by the commit of the tag and verified with SHA-256, APBS
  `v3.4.1` with its submodules (among them FETK), OpenMM `8.6.1` (<https://github.com/openmm/openmm>), PROPKA `v3.5.1`
  (<https://github.com/jensengroup/propka>), pip 24.0 (Ubuntu source package `python-pip`), libgfortran and libquadmath
  from GCC (<https://gcc.gnu.org/git/>, as stated in the `LICENSE.txt` of the numpy wheel). The build instructions are in
  `programma/docker/Dockerfile`.
- QMEAN: OpenStructure `2.3.0` (<https://git.scicore.unibas.ch/schwede/openstructure>), HH-suite `v3.3.0`
  (<https://github.com/soedinglab/hh-suite>) and QMEAN `4.3.0`, with the recipe of the image in the `docker/` folder of
  the QMEAN repository.

**Written offer.** The Docker images of MakPhi pass from one person to another only as files in `immagini/` of a portable
copy; whoever builds them receives the packages directly from the archives given above. Whoever gives others a copy with
the images, starting with Francesco Fogagnolo for the copies distributed by the author, offers anyone who requests it, for at least
three years from the last time they distribute that version, the complete corresponding source code, in machine-readable
form, of the GPL or LGPL software it contains: free of charge from a server, or on a durable physical medium at no more
than the reasonable cost of the medium and of shipping. The request therefore goes to whoever gave you the copy, stating
the MakPhi version and the identifier of the image (`docker image inspect --format '{{.Id}}' makphi:<version>`).

## 6. License texts

- Ubuntu packages: `/usr/share/doc/<package>/copyright` and `/usr/share/common-licenses/` in the `makphi` image; CentOS
  packages: `/usr/share/licenses/` and `/usr/share/doc/` in `makphi-qmean`.
- Python packages: `*.dist-info/` folders next to each package.
- Web interface: the `MIT` libraries have the same text as [LICENSE](LICENSE), with the copyright holders given in
  [§4](#4-web-interface). The compiled interface does not contain the license texts: below are those of 3Dmol.js (with
  GLmol, Three.js and jQuery) and of the Inter font, copied from the packages.

<details>
<summary>3Dmol.js 2.5.5 (<code>node_modules/3dmol/LICENSE</code>)</summary>

```text
3Dmol.js incorporates code from GLmol, Three.js, and jQuery and
is licensed under a BSD-3-Clause license.

* 3Dmol.js
	Copyright (c) 2014, University of Pittsburgh and contributors
	All rights reserved.

	Redistribution and use in source and binary forms, with or without
	modification, are permitted provided that the following conditions are met:

	1. Redistributions of source code must retain the above copyright
	notice, this list of conditions and the following disclaimer.

	2. Redistributions in binary form must reproduce the above copyright
	notice, this list of conditions and the following disclaimer in the
	documentation and/or other materials provided with the distribution.

	3. Neither the name of the copyright holder nor the names of its
	contributors may be used to endorse or promote products derived from
	this software without specific prior written permission.

	THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
	"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
	LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A
	PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
	HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
	SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED
	TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE, DATA, OR
	PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF
	LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING
	NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF THIS
	SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

* GLmol
 GLmol - Molecular Viewer on WebGL/Javascript (0.47)
  (C) Copyright 2011-2012, biochem_fan
      License: dual license of MIT or LGPL3

  Contributors:
    Robert Hanson for parseXYZ, deferred instantiation



* Three.js
     https://github.com/mrdoob/three.js

     Copyright (c) 2010-2012 three.js Authors. All rights reserved.

     Permission is hereby granted, free of charge, to any person obtaining a copy
     of this software and associated documentation files (the "Software"), to deal
     in the Software without restriction, including without limitation the rights
     to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
     copies of the Software, and to permit persons to whom the Software is
     furnished to do so, subject to the following conditions:

     The above copyright notice and this permission notice shall be included in
     all copies or substantial portions of the Software.

     THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
     IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
     FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
     AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
     LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
     OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
     THE SOFTWARE.

* jQuery
     http://jquery.org/

     Copyright (c) 2011 John Resig

     Permission is hereby granted, free of charge, to any person obtaining
     a copy of this software and associated documentation files (the
     "Software"), to deal in the Software without restriction, including
     without limitation the rights to use, copy, modify, merge, publish,
     distribute, sublicense, and/or sell copies of the Software, and to
     permit persons to whom the Software is furnished to do so, subject to
     the following conditions:

     The above copyright notice and this permission notice shall be
     included in all copies or substantial portions of the Software.

     THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
     EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
     MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND
     NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
     LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION
     OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION
     WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

```

</details>

<details>
<summary>Font Inter, @fontsource-variable/inter 5.3.2 (<code>node_modules/@fontsource-variable/inter/LICENSE</code>)</summary>

```text
Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter) Inter-Italic[opsz,wght].ttf: Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter)

This Font Software is licensed under the SIL Open Font License, Version 1.1.
This license is copied below, and is also available with a FAQ at:
http://scripts.sil.org/OFL


-----------------------------------------------------------
SIL OPEN FONT LICENSE Version 1.1 - 26 February 2007
-----------------------------------------------------------

PREAMBLE
The goals of the Open Font License (OFL) are to stimulate worldwide
development of collaborative font projects, to support the font creation
efforts of academic and linguistic communities, and to provide a free and
open framework in which fonts may be shared and improved in partnership
with others.

The OFL allows the licensed fonts to be used, studied, modified and
redistributed freely as long as they are not sold by themselves. The
fonts, including any derivative works, can be bundled, embedded,
redistributed and/or sold with any software provided that any reserved
names are not used by derivative works. The fonts and derivatives,
however, cannot be released under any other type of license. The
requirement for fonts to remain under this license does not apply
to any document created using the fonts or their derivatives.

DEFINITIONS
"Font Software" refers to the set of files released by the Copyright
Holder(s) under this license and clearly marked as such. This may
include source files, build scripts and documentation.

"Reserved Font Name" refers to any names specified as such after the
copyright statement(s).

"Original Version" refers to the collection of Font Software components as
distributed by the Copyright Holder(s).

"Modified Version" refers to any derivative made by adding to, deleting,
or substituting -- in part or in whole -- any of the components of the
Original Version, by changing formats or by porting the Font Software to a
new environment.

"Author" refers to any designer, engineer, programmer, technical
writer or other person who contributed to the Font Software.

PERMISSION & CONDITIONS
Permission is hereby granted, free of charge, to any person obtaining
a copy of the Font Software, to use, study, copy, merge, embed, modify,
redistribute, and sell modified and unmodified copies of the Font
Software, subject to the following conditions:

1) Neither the Font Software nor any of its individual components,
in Original or Modified Versions, may be sold by itself.

2) Original or Modified Versions of the Font Software may be bundled,
redistributed and/or sold with any software, provided that each copy
contains the above copyright notice and this license. These can be
included either as stand-alone text files, human-readable headers or
in the appropriate machine-readable metadata fields within text or
binary files as long as those fields can be easily viewed by the user.

3) No Modified Version of the Font Software may use the Reserved Font
Name(s) unless explicit written permission is granted by the corresponding
Copyright Holder. This restriction only applies to the primary font name as
presented to the users.

4) The name(s) of the Copyright Holder(s) or the Author(s) of the Font
Software shall not be used to promote, endorse or advertise any
Modified Version, except to acknowledge the contribution(s) of the
Copyright Holder(s) and the Author(s) or with their explicit written
permission.

5) The Font Software, modified or unmodified, in part or in whole,
must be distributed entirely under this license, and must not be
distributed under any other license. The requirement for fonts to
remain under this license does not apply to any document created
using the Font Software.

TERMINATION
This license becomes null and void if any of the above conditions are
not met.

DISCLAIMER
THE FONT SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND,
EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO ANY WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT
OF COPYRIGHT, PATENT, TRADEMARK, OR OTHER RIGHT. IN NO EVENT SHALL THE
COPYRIGHT HOLDER BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY,
INCLUDING ANY GENERAL, SPECIAL, INDIRECT, INCIDENTAL, OR CONSEQUENTIAL
DAMAGES, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING
FROM, OUT OF THE USE OR INABILITY TO USE THE FONT SOFTWARE OR FROM
OTHER DEALINGS IN THE FONT SOFTWARE.
```

</details>
