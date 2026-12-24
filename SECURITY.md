# Security

## Supported versions

Security fixes come in the latest version of MakPhi only, as a new version (the `vX.Y.Z` tag and a section in the
[CHANGELOG](CHANGELOG.md)). Whoever uses an earlier version, BioLoom included, updates to the latest one: data,
volumes and configuration stay valid ([Getting started](Guida/1%20-%20Getting%20started.md)).

| Version | Security fixes |
|---|---|
| 6.x (the latest) | yes |
| 5.x and earlier (BioLoom up to 4.4.0) | no |

## Reporting a vulnerability

Do not open a public issue and do not describe the problem in a pull request. Use GitHub's private reporting: the
**Security** tab of the repository → **Report a vulnerability**. Only the maintainer sees it, and the fix is prepared
privately before it is made public.

In the report give:

- the version of MakPhi and the fingerprint of the code of the image
  (`docker run --rm --entrypoint cat makphi:<version> /app/IMPRONTA`);
- the mode: local (the launcher on a PC) or server (`MAKPHI_AUTH=on`, a reverse proxy, Podman);
- the steps to reproduce the problem and what it allows (reading data, running commands, stopping MakPhi…).

Do not put your keys (MODELLER, ProSA's `LicenseDB`, the access key, the SMTP password) or confidential research data
into the report: if they are needed to reproduce the problem, use test values.

MakPhi is maintained by one person: the answer comes as soon as possible, with no guaranteed times. Whoever reports is
credited in the CHANGELOG together with the fix, if they wish.

## What is in scope

- MakPhi's code: the backend, the web interface, the launchers, the scripts, the Dockerfiles and the QMEAN worker
  (`programma/`), and the default configuration that follows from them.
- Examples: access to the API without a key with `MAKPHI_AUTH=on`, requests from other sites (CSRF, DNS rebinding,
  clickjacking), paths that leave the data folder, license keys or secrets that show up in answers, logs or reports,
  uploaded files that make commands run.

Out of scope, but to be reported to their own authors: the third-party programs in the images (MODELLER, PROCHECK,
ProSA, QMEAN, BLAST+, HH-suite… listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)) and the external services
(SWISS-MODEL, RCSB PDB, UniProt, ESMFold). The configurations the documentation marks as not secure are not
vulnerabilities of MakPhi, `MAKPHI_BIND=0.0.0.0` without `MAKPHI_AUTH=on` for instance, and neither are images
received from someone else rather than built from the repository.

## How MakPhi is protected

The security model (the port on `127.0.0.1` only, an access key on a server, checks against requests from other sites,
containers without root, masked license keys, limits on the uploads) is described in
[Architecture → Security and privacy](programma/docs/ARCHITETTURA.md#sicurezza-e-privacy) (in Italian); the data MakPhi
sends to the external services is in [Guide → Data and privacy](Guida/4%20-%20Data%20and%20privacy.md).
