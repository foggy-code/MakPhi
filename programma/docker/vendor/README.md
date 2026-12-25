# Licensed packages

Programs under an academic license that the Docker image compiles or installs if it finds the package here. The
complete procedure for the user (licenses, packages, rebuild, `LicenseDB`, check, server) is in the guide:
[Licenses → Installing and activating PROCHECK and ProSA](../../../Guida/6%20-%20Licenses.md#installing-and-activating-procheck-and-prosa).
If a package is missing, the build goes on and MakPhi shows the tool as "not installed".

| File | Program | License |
|---|---|---|
| `procheck/procheck.tar.gz` | PROCHECK 3.5.4 (sources) | free for academic use, upon registration (EBI, R. Laskowski) |
| `prosa/prosa2003.linux.tar.gz` | ProSA II 2003 (Linux x86, 32-bit) | a personal license from <https://prosa.services.came.sbg.ac.at>; the `LicenseDB` file is uploaded from MakPhi (Settings → Licenses), it does not go here |

After adding or removing a package the image has to be rebuilt by hand: this folder does not enter the fingerprint of
the code (`docker/impronta.sh`), so the launcher does not notice it and its "update" action does not rebuild it. From
the MakPhi folder:

```bash
docker compose -f programma/launcher/compose.yml build makphi
# with Podman, in place of <version> the one in programma/launcher/VERSION:
podman build --build-arg MAKPHI_VERSION=<version> -t makphi:<version> -f programma/docker/Dockerfile programma
```

then restart MakPhi with the launcher (**R**, or `./start-makphi.sh server` on a server). Conversely, every rebuild
made without the packages (from the launcher at startup, with "update" or with "prepare") gives an image without
PROCHECK and ProSA. That is why, when you update MakPhi by replacing `programma/` with a new version (a portable copy
or GitHub, which do not hold them), you set the packages aside and put them back here before starting.

These files belong to whoever obtained the license: they are not to be published or distributed to anyone else. They
are excluded from git (`.gitignore`) and from the portable copy (the launcher's "prepare" action). The `procheck/` and
`prosa/` subfolders stay even when empty (`.gitkeep`): the Dockerfile copies them, and without them the build would
stop.
