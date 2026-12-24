#!/usr/bin/env bash
# Avviatore di MakPhi per macOS e Linux (e Git Bash su Windows): avvia i container Docker, trova il
# disco con UniClust30, applica le licenze e apre il browser.
#
#   makphi.sh                   avvio con menu        makphi.sh stop        arresto
#   makphi.sh status | logs | check                   makphi.sh prepare <cartella>   copia portatile
#   makphi.sh server            avvio da server (server.env: rete, chiave d'accesso, percorsi)
#   makphi.sh update            porta le immagini al codice in programma/ (file in immagini/ o costruzione) e,
#                                se MakPhi è attivo, lo riavvia come era partito (desktop o server)
#   opzioni: --no-browser --no-menu --no-data --no-qmean
#            --uniclust <cartella>  cartella con UniClust30/UniRef30 (qualunque versione; auto = ricerca automatica)
#            --with-licenses  la copia portatile include chiavi di licenza, posta.env e chiave d'accesso (solo per sé)
#            --move-prosa  sposta su questo computer, senza chiedere, la licenza ProSA attiva su un altro
#   porta: dal desktop la prima libera da 8765 a 8800 (si riparte dall'ultima usata); MAKPHI_PORT=<porta> nell'ambiente
#          ne chiede una precisa (se è occupata ci si ferma). Da server quella di server.env (o di MAKPHI_PORT).
set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"   # programma/: il codice
BASE="$(cd "$ROOT/.." && pwd)"                               # cartella di MakPhi: avviatori, Guida, dati, immagini
COMPOSE="$ROOT/launcher/compose.yml"
ENV_FILE="$BASE/.env.locale"
DATA_DIR="$BASE/data"
IMAGES_DIR="$BASE/immagini"
VERSION="$(head -n1 "$ROOT/launcher/VERSION" 2>/dev/null | tr -d '[:space:]')"   # unica fonte della versione
ACTION="start"; DEST=""; UNKNOWN=""; NO_BROWSER=0; NO_MENU=0; NO_DATA=0; NO_QMEAN=0; WITH_LICENSES=0; MOVE_PROSA=0
UNICLUST_CHOICE=""; UNICLUST_CHOICE_SET=0; UNICLUST_MANUAL=""
while [ $# -gt 0 ]; do
  case "$1" in
    --no-browser) NO_BROWSER=1 ;;
    --no-menu) NO_MENU=1 ;;
    --no-data) NO_DATA=1 ;;
    --with-licenses) WITH_LICENSES=1 ;;
    --no-qmean) NO_QMEAN=1 ;;
    --move-prosa) MOVE_PROSA=1 ;;
    --uniclust) UNICLUST_CHOICE="${2:-}"; UNICLUST_CHOICE_SET=1; shift
                case "$UNICLUST_CHOICE" in auto|automatic) UNICLUST_CHOICE="" ;; esac ;;
    start|stop|status|logs|check|prepare|server|update) ACTION="$1" ;;
    # dalla 6.0.0 le azioni non hanno alias italiani: una parola sconosciuta diventerebbe la destinazione di
    # prepare (`makphi.sh arresta` avvierebbe MakPhi), quindi si distingue e ci si ferma più sotto, con fail()
    -*) UNKNOWN="$1" ;;
    *) DEST="$1" ;;
  esac
  shift
done

case "$(uname -s)" in
  Darwin) OS=mac ;;
  Linux) OS=linux ;;
  MINGW*|MSYS*|CYGWIN*) OS=windows ;;
  *) OS=other ;;
esac

c_cyan=$'\033[36m'; c_yellow=$'\033[33m'; c_red=$'\033[31m'; c_green=$'\033[32m'; c_dim=$'\033[2m'; c_off=$'\033[0m'
say()   { printf '  %s\n' "$*"; }
title() { printf '\n  %s%s%s\n' "$c_cyan" "$*" "$c_off"; }
warn()  { printf '  %s%s%s\n' "$c_yellow" "$*" "$c_off"; }
fail()  { printf '\n  %s[!] %s%s\n\n' "$c_red" "$*" "$c_off"; exit 1; }

# Argomenti sconosciuti (si controllano qui perché fail() è definita ora): un'azione o un'opzione con il nome
# vecchio non deve far fare all'avviatore un'altra cosa senza dirlo
if [ -n "$UNKNOWN" ]; then
  fail "Unknown option: $UNKNOWN (--no-browser, --no-menu, --no-data, --no-qmean, --with-licenses, --move-prosa, --uniclust <folder>)."
fi
if [ -n "$DEST" ] && [ "$ACTION" != prepare ]; then
  fail "Unknown action: $DEST (start, stop, status, logs, check, prepare, server, update). A folder is only given to prepare."
fi

# ------------------------------------------------------------------------------------- da BioLoom (fino alla 4.4.0)
# Il programma si chiamava BioLoom: variabili BIOLOOM_*, progetto compose "bioloom" (container e volumi bioloom_*).
# Le variabili della shell valgono come le MAKPHI_* (che prevalgono); .env.locale e server.env si riscrivono una volta
# con i nomi nuovi, conservando l'originale in <file>.bioloom.
for _k in $(compgen -e | grep '^BIOLOOM_'); do
  _n="MAKPHI_${_k#BIOLOOM_}"
  [ -n "${!_n+x}" ] || export "$_n=${!_k}"
  unset "$_k"
done
for _f in "$BASE/.env.locale" "$BASE/server.env"; do
  [ -f "$_f" ] && grep -q '^[[:space:]]*BIOLOOM_' "$_f" || continue
  # cp -p e poi la riscrittura nello stesso file: server.env conserva permessi e proprietario (contiene la chiave)
  cp -p "$_f" "$_f.bioloom" && sed 's/BIOLOOM_/MAKPHI_/g' "$_f.bioloom" > "$_f" \
    && printf '  %s\n' "$(basename "$_f"): BioLoom variables renamed to MAKPHI_* (the original is in $(basename "$_f").bioloom)"
done
unset _k _n _f

[ -n "$VERSION" ] || fail "The file programma/launcher/VERSION (the MakPhi version) is missing: the programma folder is incomplete, copy it again."
# Le variabili della shell prevalgono su --env-file: una MAKPHI_VERSION vecchia in .env.locale o server.env non conta
export MAKPHI_VERSION="$VERSION"
# Porta chiesta con MAKPHI_PORT. Non resta nell'ambiente: compose la preferirebbe alla porta che l'avviatore sceglie e
# scrive in .env.locale (e "aggiorna" non riavvierebbe MakPhi com'era); da server start_server la riesporta
REQ_PORT="${MAKPHI_PORT:-}"
unset MAKPHI_PORT

# comando da suggerire nei messaggi: quello della Guida, con il percorso (questo script non è nel PATH)
LAUNCH_CMD="$BASE/start-makphi.sh"; [ -f "$LAUNCH_CMD" ] || LAUNCH_CMD="$ROOT/launcher/makphi.sh"
case "$LAUNCH_CMD" in *' '*) LAUNCH_CMD="\"$LAUNCH_CMD\"" ;; esac

compose() {
  [ -n "$LEGACY_VOLUMES" ] || legacy_volumes
  if [ "$LEGACY_VOLUMES" = - ]; then docker compose -f "$COMPOSE" --env-file "$ENV_FILE" "$@"
  else docker compose -f "$COMPOSE" -f "$LEGACY_VOLUMES" --env-file "$ENV_FILE" "$@"; fi
}

# Volumi di BioLoom su questo computer (indice MMseqs2, copie di UniClust e profili HHblits): si riusano con il nome
# vecchio finché non c'è quello nuovo, dichiarandoli esterni in un secondo file compose rifatto a ogni esecuzione
# (la cartella può passare da un computer all'altro). LEGACY_VOLUMES: il file, "-" senza volumi vecchi, vuoto se
# Docker non ha ancora risposto (si riprova alla prossima chiamata di compose).
LEGACY_VOLUMES=""
legacy_volumes() {
  local file="$BASE/.volumi-bioloom.yml" have v body=""
  have="$(docker volume ls -q 2>/dev/null)" || return 0
  for v in cache qmean_cache; do
    printf '%s\n' "$have" | grep -qx "makphi_$v" && continue
    printf '%s\n' "$have" | grep -qx "bioloom_$v" || continue
    body="$body  $v:"$'\n'"    name: bioloom_$v"$'\n'"    external: true"$'\n'
  done
  if [ -z "$body" ]; then rm -f "$file"; LEGACY_VOLUMES=-; return 0; fi
  printf '# Written by the launcher on every run: BioLoom volumes (up to 4.4.0) reused by MakPhi\nvolumes:\n%s' \
    "$body" > "$file" && LEGACY_VOLUMES="$file"
}

legacy_containers() {  # prima di avviare: i container di BioLoom (progetto "bioloom") tengono la porta. Se sono in
  # esecuzione si arrestano solo con il consenso, come un'altra copia (single_instance); i volumi e i dati restano
  local answer=""
  [ -n "$(docker ps -aq --filter label=com.docker.compose.project=bioloom 2>/dev/null)" ] || return 0
  if [ -n "$(docker ps -q --filter label=com.docker.compose.project=bioloom 2>/dev/null)" ]; then
    warn "BioLoom is running, the name of MakPhi up to 4.4.0: it has to be stopped to continue"
    warn "(the running computations are interrupted; the data stays in its own data folder)."
    if [ "$NO_MENU" = 0 ]; then read -r -p "  Stop it and continue? [y/N] " answer || answer=""; fi
    case "$answer" in
      [yY]*) ;;
      *) fail "$1: BioLoom is still running. Stop it first (Stop BioLoom, or docker compose -p bioloom down) and try again." ;;
    esac
  fi
  say "Removing the BioLoom containers (volumes and data stay)..."
  docker compose -p bioloom down --remove-orphans >/dev/null 2>&1 \
    || fail "The BioLoom containers were not removed: try docker compose -p bioloom down and try again."
}

env_val() {  # valore di $1 nel file $2 letto come fa docker compose: ultima riga, senza spazi ai lati, virgolette e
  # commento a fine riga (" # ..." fuori dalle virgolette)
  local v=""
  [ -f "$2" ] && v="$(sed -n "s/^$1=//p" "$2" | tail -n1 | tr -d '\r' | sed 's/^[[:space:]]*//')"
  case "$v" in
    \"*) v="${v#\"}"; v="${v%%\"*}" ;;
    \'*) v="${v#\'}"; v="${v%%\'*}" ;;
    *) v="$(printf '%s' "$v" | sed 's/[[:space:]]#.*$//;s/[[:space:]]*$//')" ;;
  esac
  printf '%s' "$v"
}

compose_path() {  # percorso di un file env com'è per compose: i relativi partono dalla cartella di compose.yml
  case "$1" in
    ""|/*|[A-Za-z]:*) printf '%s' "$1" ;;
    *) printf '%s' "$ROOT/launcher/$1" ;;
  esac
}

server_data() {  # cartella dati di server.env (MAKPHI_DATA_PATH; predefinita quella di compose.yml)
  local d
  d="$(env_val MAKPHI_DATA_PATH "$BASE/server.env")"
  compose_path "${d:-../../data}"
}

# ------------------------------------------------------------------------------------------- Docker
docker_desktop_note() {  # licenza di Docker Desktop (termini di Docker: abbonamento a pagamento per l'uso professionale
  # negli enti pubblici, di qualunque dimensione, e nelle organizzazioni con almeno 250 dipendenti o almeno 10 milioni di
  # dollari di fatturato annuo) e alternative
  warn "Docker Desktop is free for personal use, for education and in small companies (fewer than 250 employees and less"
  warn "than 10 million dollars in annual revenue); in public bodies, even small ones, and in other organizations, if the"
  warn "use is not educational, check the license (https://www.docker.com/pricing/). As an alternative, any program that"
  local alt="Rancher Desktop or Podman Desktop with Docker compatibility"
  [ "$OS" = mac ] && alt="Colima, $alt"
  warn "provides the docker and docker compose commands (not tested with MakPhi): $alt."
}

ensure_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    warn "Docker is not installed. MakPhi runs inside Docker:"
    case "$OS" in
      mac) warn "install Docker Desktop for Mac (https://www.docker.com/products/docker-desktop/)."; docker_desktop_note ;;
      windows) warn "install Docker Desktop (https://www.docker.com/products/docker-desktop/)."; docker_desktop_note ;;
      *) warn "install Docker Engine with the compose plugin (free: https://docs.docker.com/engine/install/)." ;;
    esac
    exit 1
  fi
  local out
  out="$(docker info --format '{{.ServerVersion}}' 2>&1)" && return 0
  if printf '%s' "$out" | grep -qi "permission denied"; then
    fail "This user cannot use Docker: add it to the docker group (sudo usermod -aG docker \$USER) and log in again."
  fi
  if [ "$OS" = mac ]; then
    printf '  %sStarting Docker Desktop' "$c_yellow"
    open -a Docker >/dev/null 2>&1 || fail "Docker Desktop could not be started: open it by hand."
    for _ in $(seq 1 90); do
      sleep 2; printf '.'
      docker info >/dev/null 2>&1 && { printf '%s\n' "$c_off"; return 0; }
    done
    printf '%s\n' "$c_off"; fail "Docker Desktop did not answer within 3 minutes."
  fi
  fail "Docker is not running: start it (e.g. sudo systemctl start docker) and try again."
}

have_image() { docker image inspect "$1" >/dev/null 2>&1; }

LOADED_TAR=""   # ultimo file di immagini/ caricato: aggiornare l'immagine non lo ricarica

ensure_image() {  # $1 immagine  $2 file tar  $3 servizio compose
  have_image "$1" && return 0
  if [ -f "$IMAGES_DIR/$2" ]; then
    warn "Loading image $1 from the 'immagini' folder (a few minutes)..."
    docker load -i "$IMAGES_DIR/$2" >/dev/null && have_image "$1" && { LOADED_TAR="$IMAGES_DIR/$2"; return 0; }
    warn "Loading failed: trying to build the image."
  fi
  if [ -f "$ROOT/docker/Dockerfile" ]; then
    warn "First installation: building image $1 (internet needed, 10-20 minutes)."
    compose build "$3" && return 0
  fi
  return 1
}

# ------------------------------------------------------------------------------------------- impronta del codice
# docker/impronta.sh riassume in un hash i file di backend/, frontend/ e docker/ che entrano nell'immagine e la build
# lo salva in /app/IMPRONTA: se i due valori differiscono, il codice in programma/ è cambiato (anche a parità di
# versione) senza ricostruire l'immagine. Senza gli strumenti per calcolarla il controllo si salta.
CODE_IMPRONTA=""; CODE_IMPRONTA_SET=0

code_impronta() {  # imposta CODE_IMPRONTA, una volta sola (vuota se non si può calcolare)
  [ "$CODE_IMPRONTA_SET" = 1 ] && return 0
  CODE_IMPRONTA_SET=1
  [ -f "$ROOT/docker/impronta.sh" ] || return 0
  CODE_IMPRONTA="$(sh "$ROOT/docker/impronta.sh" "$ROOT" 2>/dev/null)" || CODE_IMPRONTA=""
  case "$CODE_IMPRONTA" in *[!0-9a-f]*) CODE_IMPRONTA="" ;; esac
  [ "${#CODE_IMPRONTA}" = 64 ] || CODE_IMPRONTA=""
}

image_impronta() {  # impronta salvata nell'immagine $1: vuota se l'immagine manca o non ha /app/IMPRONTA (immagini
  # precedenti); uscita 1 se Docker non ha potuto avviare il container (non si sa)
  local out rc
  have_image "$1" || return 0   # senza immagine "docker run" la cercherebbe su Docker Hub
  # MSYS_NO_PATHCONV: in Git Bash /app/IMPRONTA non va convertito in un percorso di Windows
  out="$(MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' docker run --rm --platform linux/amd64 --entrypoint cat "$1" /app/IMPRONTA 2>/dev/null)"
  rc=$?
  case "$rc" in
    0) printf '%s' "$out" | tr -d '[:space:]' ;;
    1) ;;   # cat: file assente
    *) return 1 ;;
  esac
}

image_outdated() {  # vero se l'immagine $1 non corrisponde al codice in programma/ (falso se non si può sapere)
  local imp
  code_impronta
  [ -n "$CODE_IMPRONTA" ] || return 1
  imp="$(image_impronta "$1")" || return 1
  [ "$imp" != "$CODE_IMPRONTA" ]
}

image_current() {  # vero se si sa che l'immagine $1 corrisponde al codice in programma/
  local imp
  code_impronta
  [ -n "$CODE_IMPRONTA" ] || return 1
  imp="$(image_impronta "$1")" || return 1
  [ "$imp" = "$CODE_IMPRONTA" ]
}

vendor_missing() {  # strumenti con licenza che una costruzione non includerebbe (pacchetti assenti in docker/vendor/)
  local m=""
  [ -f "$ROOT/docker/vendor/procheck/procheck.tar.gz" ] || m="PROCHECK"
  [ -f "$ROOT/docker/vendor/prosa/prosa2003.linux.tar.gz" ] || m="${m:+$m e }ProSA"
  printf '%s' "$m"
}

VENDOR_WARNED=0
warn_vendor() {  # avviso, una volta sola, prima di una costruzione che perderebbe PROCHECK o ProSA
  local missing
  missing="$(vendor_missing)"
  [ -n "$missing" ] || return 1
  [ "$VENDOR_WARNED" = 1 ] && return 0
  VENDOR_WARNED=1
  warn "The new image will not have $missing: the packages are not in programma/docker/vendor/ (see the README there)."
}

update_makphi_image() {  # porta makphi:$VERSION al codice: prima il file in immagini/, poi la costruzione
  local img="makphi:$VERSION" tarfile="$IMAGES_DIR/makphi-$VERSION.tar"
  if [ -f "$tarfile" ] && [ "$LOADED_TAR" != "$tarfile" ]; then
    warn "Loading image $img from the 'immagini' folder (a few minutes)..."
    if docker load -i "$tarfile" >/dev/null && have_image "$img"; then
      LOADED_TAR="$tarfile"
      if ! image_outdated "$img"; then say "${c_green}Image $img updated from the 'immagini' folder.${c_off}"; return 0; fi
      warn "The image in the 'immagini' folder comes from different code too."
    else
      warn "Loading failed."
    fi
  fi
  if [ ! -f "$ROOT/docker/Dockerfile" ]; then
    warn "Image $img does not match the code in programma/ and cannot be rebuilt (programma/docker/Dockerfile is missing)."
    return 1
  fi
  warn "Building image $img from the code in programma/ (internet needed; a few minutes, 10-20 the first time)."
  warn_vendor
  compose build makphi || { warn "Building image $img failed (see the messages above)."; return 1; }
  if image_outdated "$img"; then
    warn "The image $img that was built still does not match the code in programma/."
    return 1
  fi
  say "${c_green}Image $img rebuilt from the code in programma/.${c_off}"
}

update_qmean_image() {  # $1 cartella di UniClust configurata; QMEAN si aggiorna se è in uso o se c'è il suo file
  local img="makphi-qmean:$VERSION" tarfile="$IMAGES_DIR/makphi-qmean-$VERSION.tar"
  have_image "$img" || [ -f "$tarfile" ] || [ -n "$1" ] || return 0
  if [ -f "$tarfile" ]; then
    warn "Loading image $img from the 'immagini' folder (a few minutes)..."
    if docker load -i "$tarfile" >/dev/null && have_image "$img"; then
      say "${c_green}Image $img updated from the 'immagini' folder.${c_off}"; return 0
    fi
    warn "Loading failed: trying to build the image."
  fi
  if [ -f "$ROOT/docker/qmean/Dockerfile" ]; then
    warn "Building image $img (internet needed)..."
    if compose --profile qmean build qmean; then say "${c_green}Image $img updated.${c_off}"; return 0; fi
  fi
  warn "Image $img was not updated: local QMEAN keeps the image it had (if it had one)."
}

check_image() {  # all'avvio, dopo ensure_image: immagine costruita da un codice diverso da quello in programma/
  local server="${1:-0}" answer="" ask="[Y/n]" tarfile="$IMAGES_DIR/makphi-$VERSION.tar"
  image_outdated "makphi:$VERSION" || return 0
  if [ "$server" = 0 ] && [ "$NO_MENU" = 0 ]; then
    warn "The MakPhi image does not match the code in programma/ (updated without rebuilding the image)."
    # senza un file in immagini/ da caricare si ricostruisce: se così si perdono PROCHECK o ProSA, Invio vale "no"
    if { [ ! -f "$tarfile" ] || [ "$LOADED_TAR" = "$tarfile" ]; } && warn_vendor; then ask="[y/N]"; fi
    read -r -p "  Update it now? $ask " answer || answer="n"
    case "$answer" in
      [yY]*) answer=y ;;
      [nN]*) answer=n ;;
      *) if [ "$ask" = "[y/N]" ]; then answer=n; else answer=y; fi ;;
    esac
    [ "$answer" = y ] && update_makphi_image && return 0
    warn "Starting with the existing image: to update it use $LAUNCH_CMD update"
    return 0
  fi
  warn "The MakPhi image does not match the code in programma/ (updated without rebuilding the image):"
  warn "to update it use $LAUNCH_CMD update. Starting with the existing image."
}

stale_running() {  # vero se un container di MakPhi in esecuzione usa un'immagine diversa da quella attuale
  local service id img want
  for service in makphi qmean; do
    id="$(compose --profile qmean ps -q --status running "$service" 2>/dev/null | head -n1)"
    [ -n "$id" ] || continue
    img="makphi:$VERSION"; [ "$service" = qmean ] && img="makphi-qmean:$VERSION"
    # immagine attuale assente (aggiornamento non riuscito): riavviare farebbe solo ritentare la costruzione a compose
    want="$(docker image inspect --format '{{.Id}}' "$img" 2>/dev/null)"
    [ -n "$want" ] || continue
    [ "$(docker inspect --format '{{.Image}}' "$id" 2>/dev/null)" != "$want" ] && return 0
  done
  return 1
}

running_env_file() {  # --env-file con cui compose ha avviato il MakPhi in esecuzione (etichetta del container): vuoto
  # se non è in esecuzione, "?" se l'etichetta manca (compose precedente alla 2.20 circa)
  local id lab
  id="$(compose ps -q --status running makphi 2>/dev/null | head -n1)"
  [ -n "$id" ] || return 0
  lab="$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project.environment_file"}}' "$id" 2>/dev/null)"
  case "$lab" in ""|"<no value>") printf '?' ;; *) printf '%s' "$lab" ;; esac
}

SERVER_MODE=0
use_running_env() {  # file per arresta, stato, log, verifica e aggiorna: quello con cui è partito MakPhi. Imposta
  # ENV_FILE e SERVER_MODE: 1 = server.env, 0 = .env.locale, vuoto = ci sono tutti e due e non si sa quale usa il
  # MakPhi in esecuzione. Un .env.locale senza MAKPHI_PORT non viene da un avvio sul desktop: è quello minimo che le
  # versioni precedenti creavano anche sul server con "arresta" o "log".
  SERVER_MODE=0
  [ -f "$BASE/server.env" ] || return 0
  if ! grep -q '^MAKPHI_PORT=' "$ENV_FILE" 2>/dev/null; then
    SERVER_MODE=1
  else
    case "$(running_env_file)" in   # compose ps va bene con l'uno o l'altro file: il progetto è sempre "makphi"
      *server.env) SERVER_MODE=1 ;;
      ""|*.env.locale) ;;           # spento: conta il desktop (server.env può essere rimasto da una prova)
      *) SERVER_MODE="" ;;
    esac
  fi
  [ "$SERVER_MODE" = 1 ] && ENV_FILE="$BASE/server.env"
  return 0
}

# ------------------------------------------------------------------------------------------- un MakPhi alla volta
# Le copie di MakPhi su uno stesso computer (per esempio quella installata e quella della chiavetta) hanno lo stesso
# progetto compose "makphi", quindi gli stessi container e volumi: avviarne una ricreerebbe i container dell'altra con
# un'altra cartella dati. Il progetto non cambia nome da una copia all'altra (il volume cache con l'indice MMseqs2
# resterebbe orfano): prima di avviare si guarda da quale cartella è partito il MakPhi in esecuzione (etichetta
# working_dir che compose mette ai container: la cartella di compose.yml).
OTHER_DIR=""; OTHER_DATA=""

same_dir() {  # vero se il percorso $1, scritto da compose su questo computer, è la cartella $2. -ef confronta la
  # cartella, non il testo: vale con maiuscole diverse (NTFS, APFS) e con link simbolici; i percorsi di Windows
  # (compose avviato da PowerShell) passano da cygpath in Git Bash e da wslpath in WSL
  local p="$1"
  case "$p" in
    [A-Za-z]:[\\/]*)
      if command -v cygpath >/dev/null 2>&1; then p="$(cygpath -u "$p")"
      elif command -v wslpath >/dev/null 2>&1; then p="$(wslpath -u "$p" 2>/dev/null)"; fi ;;
  esac
  [ -n "$p" ] && [ "$p" -ef "$2" ]
}

find_other() {  # imposta OTHER_DIR (cartella di MakPhi del MakPhi in esecuzione, se non è questa) e OTHER_DATA (la
  # sua cartella dati); vuote se non è in esecuzione, se è questa copia o se non si può sapere
  local id dir
  OTHER_DIR=""; OTHER_DATA=""
  id="$(compose ps -q --status running makphi 2>/dev/null | head -n1)"
  [ -n "$id" ] || id="$(compose --profile qmean ps -q --status running 2>/dev/null | head -n1)"
  [ -n "$id" ] || return 0
  dir="$(docker inspect --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$id" 2>/dev/null)"
  case "$dir" in ""|"<no value>") return 0 ;; esac
  same_dir "$dir" "$ROOT/launcher" && return 0
  OTHER_DIR="$(printf '%s' "$dir" | sed -E 's#[\\/]+$##; s#[\\/]programma[\\/]launcher$##')"
  OTHER_DATA="$(docker inspect --format '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Source}}{{end}}{{end}}' "$id" 2>/dev/null)"
  # Docker Desktop mostra i bind mount con il percorso della sua macchina virtuale: si riporta quello del computer
  case "$OTHER_DATA" in
    /run/desktop/mnt/host/[a-zA-Z]/*|/host_mnt/[a-zA-Z]/*|/mnt/host/[a-zA-Z]/*)  # Windows: /run/desktop/mnt/host/d/...
      OTHER_DATA="$(printf '%s' "$OTHER_DATA" | sed -E 's#^/(run/desktop/mnt/host|host_mnt|mnt/host)/([a-zA-Z])/#\2:/#' |
                    awk '{ print toupper(substr($0, 1, 1)) substr($0, 2) }')" ;;
    /host_mnt/*) OTHER_DATA="${OTHER_DATA#/host_mnt}" ;;  # macOS (Docker Desktop meno recenti)
  esac
}

single_instance() {  # prima di avviare: il MakPhi partito da un'altra cartella si arresta solo con il consenso
  # (domanda; con --no-menu ci si ferma). $1 = cosa si annulla, per il messaggio
  local answer=""
  legacy_containers "$1"
  find_other
  [ -n "$OTHER_DIR" ] || return 0
  warn "MakPhi is already running from another folder: $OTHER_DIR"
  warn "The copies of MakPhi on this computer use the same containers: it has to be stopped to continue"
  warn "(the running computations are interrupted; its data stays in ${OTHER_DATA:-that folder})."
  if [ "$NO_MENU" = 0 ]; then read -r -p "  Stop it and continue? [y/N] " answer || answer=""; fi
  case "$answer" in
    [yY]*) ;;
    *) fail "$1: the MakPhi of $OTHER_DIR is still running. To use this copy stop it first ($LAUNCH_CMD stop) and try again." ;;
  esac
  warn "Stopping the MakPhi started from $OTHER_DIR..."
  compose --profile qmean down --remove-orphans || fail "Stopping failed (see the messages above)."
}

note_other() {  # stato, log, verifica: avviso se mostrano il MakPhi di un'altra cartella
  find_other
  [ -z "$OTHER_DIR" ] || warn "The running MakPhi was started from another folder: $OTHER_DIR"
}

# ------------------------------------------------------------------------------------------- UniClust30/UniRef30 e QMTL
# Qualunque versione: HH-suite 3 (<nome>_a3m.ffindex) o HH-suite 2 (<nome>_a3m_db.index), anche più versioni.
# Il worker QMEAN riconosce formati e versioni; qui basta trovare le cartelle e montare quella che le contiene.
uniclust_names() {  # nomi dei database presenti in una cartella
  local f
  for f in "$1"/*_a3m.ffindex "$1"/*_a3m_db.index; do
    [ -s "$f" ] || continue
    f="$(basename "$f")"; f="${f%_a3m.ffindex}"; printf '%s\n' "${f%_a3m_db.index}"
  done | sort -u
}

is_uniclust() { [ -n "$1" ] && [ -d "$1" ] && [ -n "$(uniclust_names "$1")" ]; }

uniclust_below() {  # cartelle con un database dentro $1 (fino a 3 livelli)
  [ -n "$1" ] && [ -d "$1" ] || return 0
  find "$1" -maxdepth 4 -type f \( -name '*_a3m.ffindex' -o -name '*_a3m_db.index' \) -size +0 \
       -not -path '*/.*' 2>/dev/null | while IFS= read -r f; do dirname "$f"; done | sort -u
}

common_parent() {  # cartella comune a tutte le righe in ingresso
  awk 'NR == 1 { n = split($0, first, "/"); common = n; next }
       { m = split($0, cur, "/"); i = 1; while (i <= common && i <= m && first[i] == cur[i]) i++; common = i - 1 }
       END { out = ""; for (i = 1; i <= common; i++) out = out (i > 1 ? "/" : "") first[i]; print (out == "" ? "/" : out) }'
}

version_key() { printf '%s\n' "$1" | sed -nE 's/.*((19|20)[0-9]{2})[_.-]?([0-9]{2}).*/\1\3/p' | head -n1; }

is_qmtl() { [ -n "$1" ] && [ -f "$1/VERSION" ] && [ -f "$1/indexer.dat" ]; }

search_roots() {
  case "$OS" in
    mac) ls -d /Volumes/*/ 2>/dev/null; echo "$HOME" ;;
    linux) ls -d /media/"${USER:-x}"/*/ /run/media/"${USER:-x}"/*/ /media/*/ /mnt/*/ 2>/dev/null; echo "$HOME" ;;
    windows) local l; for l in c d e f g h i j k l m n o p q r s t u v w x y z; do [ -d "/$l" ] && echo "/$l/"; done ;;
  esac
}

find_databases() {  # imposta UNICLUST (cartella da montare), UNICLUST_NAMES, QMTL, ARCHIVE
  UNICLUST=""; UNICLUST_NAMES=""; ARCHIVE=""; QMTL="${SAVED_QMTL:-}"
  is_qmtl "$QMTL" || QMTL=""
  local found
  [ "${FORCE_SCAN:-0}" = 1 ] && [ -z "${SAVED_MANUAL:-}" ] && SAVED_UNICLUST=""  # R: nuova ricerca sui dischi
  found="$(uniclust_below "${SAVED_UNICLUST:-}")"
  if [ -n "$found" ]; then
    UNICLUST="$SAVED_UNICLUST"
  elif [ -n "${SAVED_MANUAL:-}" ] && [ -n "${SAVED_UNICLUST:-}" ]; then
    warn "The folder given for UniClust30 ($SAVED_UNICLUST) cannot be reached: searching the disks."
    UNICLUST_MANUAL=""
  fi
  if [ -z "$UNICLUST" ]; then
    say "${c_dim}Searching the connected disks for UniClust30/UniRef30...${c_off}"
    local root best="" best_key="" dir key names drive
    while IFS= read -r root; do
      [ -d "$root" ] || continue
      found="$(find "$root" -maxdepth 4 -type f \( -name '*_a3m.ffindex' -o -name '*_a3m_db.index' \) -size +0 \
                 -not -path '*/node_modules/*' -not -path '*/.*' 2>/dev/null | while IFS= read -r f; do dirname "$f"; done | sort -u)"
      if [ -z "$found" ]; then
        [ -z "$ARCHIVE" ] && ARCHIVE="$(find "$root" -maxdepth 4 -type f -iname '*uni*.tar.gz' -not -path '*/.*' 2>/dev/null | head -n1)"
        continue
      fi
      while IFS= read -r dir; do
        for names in $(uniclust_names "$dir"); do
          key="$(version_key "$names")"
          if [ -z "$best" ] || [ "${key:-0}" -gt "${best_key:-0}" ]; then best="$dir"; best_key="${key:-0}"; drive="$root"; fi
        done
      done <<< "$found"
      [ -n "$best" ] && break  # primo disco con database (se ce ne sono su più dischi, conta il primo trovato)
    done < <(search_roots)
    if [ -n "$best" ]; then
      found="$(uniclust_below "$drive")"
      if [ "$(printf '%s\n' "$found" | grep -c .)" -gt 1 ]; then UNICLUST="$(printf '%s\n' "$found" | common_parent)"; else UNICLUST="$best"; fi
      UNICLUST_MANUAL=""
    fi
  fi
  if [ -n "$UNICLUST" ]; then
    UNICLUST_NAMES="$(uniclust_below "$UNICLUST" | while IFS= read -r dir; do uniclust_names "$dir"; done | sort -u | paste -sd ',' - | sed 's/,/, /g')"
  fi
  if [ -z "$QMTL" ]; then
    local root hit
    while IFS= read -r root; do
      [ -d "$root" ] || continue
      while IFS= read -r hit; do
        is_qmtl "$(dirname "$hit")" && { QMTL="$(dirname "$hit")"; break; }
      done < <(find "$root" -maxdepth 4 -type f -name 'indexer.dat' 2>/dev/null)
      [ -n "$QMTL" ] && break
    done < <(search_roots)
  fi
}

ask_uniclust() {  # cartella indicata a mano (menu U o --uniclust)
  local path
  say "Give the folder that contains UniClust30/UniRef30 (the parent one too, if there are several versions)."
  read -r -p "  Path (enter = automatic search): " path || return 1
  path="${path%\"}"; path="${path#\"}"
  if [ -n "$path" ] && [ -z "$(uniclust_below "$path")" ]; then
    warn "No HH-suite database in $path (looking for *_a3m.ffindex or *_a3m_db.index files)."
    return 1
  fi
  UNICLUST_CHOICE="$path"; UNICLUST_CHOICE_SET=1
}

# ------------------------------------------------------------------------------------------- licenze, porta, file .env
prosa_mac() {  # MAC della licenza ProSA nella cartella dati $1 (predefinita: data/)
  local lic="${1:-$DATA_DIR}/licenses/prosa/LicenseDB"
  [ -f "$lic" ] || return 0
  awk 'NF >= 4 && $3 ~ /^[0-9A-Fa-f]{12}$/ { m = tolower($3); printf "%s:%s:%s:%s:%s:%s\n", substr(m,1,2), substr(m,3,2), substr(m,5,2), substr(m,7,2), substr(m,9,2), substr(m,11,2); exit }' "$lic"
}

norm_mac() {  # MAC scritto a mano (server.env) nella forma aa:bb:cc:dd:ee:ff; vuoto se non è un MAC
  printf '%s\n' "$1" | tr -d '"'"'"':.-' | tr '[:upper:]' '[:lower:]' \
    | awk 'length($0) == 12 && $0 ~ /^[0-9a-f]+$/ { printf "%s:%s:%s:%s:%s:%s\n", substr($0,1,2), substr($0,3,2), substr($0,5,2), substr($0,7,2), substr($0,9,2), substr($0,11,2) }'
}

# La licenza ProSA vale per un computer alla volta: il primo computer che applica il MAC di LicenseDB la lega a sé
# in licenses/prosa/computer (una riga "<mac> <computer>" per licenza), che viaggia con la cartella dati; gli altri
# non applicano quel MAC finché la licenza non viene spostata (domanda o --sposta-prosa).
sha256_hex() {  # SHA-256 esadecimale dello standard input (vuoto se manca lo strumento)
  if command -v sha256sum >/dev/null 2>&1; then sha256sum | awk '{ print $1 }'
  elif command -v shasum >/dev/null 2>&1; then shasum -a 256 | awk '{ print $1 }'
  elif command -v openssl >/dev/null 2>&1; then openssl dgst -sha256 | awk '{ print $NF }'
  fi
}

computer_id() {  # 16 cifre esadecimali che identificano questo computer (vuoto se non si ottiene)
  local raw="" f
  case "$OS" in
    # /reg:64: da un Git Bash a 32 bit reg vedrebbe il registro a 32 bit, dove MachineGuid non c'è
    windows) raw="$(MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*' reg query 'HKLM\SOFTWARE\Microsoft\Cryptography' /v MachineGuid \
                      /reg:64 2>/dev/null | awk '$1 == "MachineGuid" { print $NF }')" ;;
    mac) raw="$(ioreg -rd1 -c IOPlatformExpertDevice 2>/dev/null | awk -F'"' '/IOPlatformUUID/ { print $4; exit }')" ;;
    linux)
      # WSL: il computer è Windows (stesso valore di Git Bash e PowerShell), non la distribuzione
      if grep -qi microsoft /proc/sys/kernel/osrelease 2>/dev/null && command -v reg.exe >/dev/null 2>&1; then
        raw="$(reg.exe query 'HKLM\SOFTWARE\Microsoft\Cryptography' /v MachineGuid /reg:64 2>/dev/null \
                 | awk '$1 == "MachineGuid" { print $NF }')"
      fi
      for f in /etc/machine-id /var/lib/dbus/machine-id; do
        [ -z "$raw" ] && [ -s "$f" ] && raw="$(head -n1 "$f")"
      done ;;
  esac
  raw="$(printf '%s' "$raw" | tr -d '\r' | sed 's/^[[:space:]]*//;s/[[:space:]]*$//' | tr '[:upper:]' '[:lower:]')"
  [ -n "$raw" ] || return 0
  printf 'makphi-computer:%s' "$raw" | sha256_hex | cut -c1-16
}

# Nel file il MAC si confronta normalizzato (minuscole, solo cifre esadecimali): una riga corretta a mano con le
# maiuscole o senza i due punti vale come quella scritta dall'avviatore.
prosa_bind() {  # lega la licenza col MAC $1 al computer $2 nel file $3
  local tmp="$3.$$"
  ( umask 077
    { [ -f "$3" ] && tr -d '\r' < "$3" \
        | awk -v m="$1" 'BEGIN { gsub(/:/, "", m) } NF { k = tolower($1); gsub(/[^0-9a-f]/, "", k); if (k != m) print }'
      printf '%s %s\n' "$1" "$2"; } > "$tmp" ) \
    && mv -f "$tmp" "$3" || { rm -f "$tmp"; return 1; }
  chmod 600 "$3" 2>/dev/null || true
}

PROSA_STATE=""   # licenza ProSA: vuoto (nessuna), attivata, questo, spostata, altro, senza-id

prosa_check() {  # $1 MAC della licenza  $2 cartella dati  $3 1 = si può chiedere; vero se il MAC si può applicare
  local file="$2/licenses/prosa/computer" id bound="" answer=""
  id="$(computer_id)"
  if [ -z "$id" ]; then PROSA_STATE=no-id; return 0; fi
  [ -f "$file" ] && bound="$(tr -d '\r' < "$file" \
    | awk -v m="$1" 'BEGIN { gsub(/:/, "", m) } { k = tolower($1); gsub(/[^0-9a-f]/, "", k) } k == m { print tolower($2); exit }')"
  if [ "$bound" = "$id" ]; then PROSA_STATE=this; return 0; fi
  if [ -z "$bound" ]; then
    prosa_bind "$1" "$id" "$file" || warn "ProSA: the license computer could not be recorded in $file."
    PROSA_STATE=activated; return 0
  fi
  warn "ProSA: the license is active on another computer (it is valid for one computer at a time)."
  warn "To use it here ask for a key for this computer, or move it here (the other computer loses it)."
  if [ "$MOVE_PROSA" = 1 ]; then
    answer=y
  elif [ "$3" = 1 ]; then
    read -r -p "  Move the ProSA license to this computer? [y/N] " answer || answer=""
  else
    warn "To move it here run again with --move-prosa."
  fi
  case "$answer" in
    [yY]*) if prosa_bind "$1" "$id" "$file"; then PROSA_STATE=moved; return 0; fi
           warn "ProSA: the move could not be recorded in $file: the license was not moved." ;;
  esac
  PROSA_STATE=other
  return 1
}

random_mac() { printf '02:%02x:%02x:%02x:%02x:%02x\n' $((RANDOM % 256)) $((RANDOM % 256)) $((RANDOM % 256)) $((RANDOM % 256)) $((RANDOM % 256)); }

port_free() {  # $1 porta, $2 indirizzo (127.0.0.1): libera se lì nessun programma accetta connessioni
  local host="${2:-127.0.0.1}" rc=0
  case "$host" in
    # anche in locale un programma bloccato (coda delle connessioni piena) terrebbe ferma la connessione per minuti,
    # perché Linux scarta le richieste in più invece di rifiutarle: con timeout, dopo 3 s senza risposta, la porta è
    # occupata (una porta chiusa in locale rifiuta subito). Senza timeout (di solito su macOS) si prova senza limite;
    # su Windows non serve, e 3 s sarebbero pochi: rifiuta sempre, anche una porta chiusa dopo circa 2 s
    127.*|::1)
      if [ "$OS" != windows ] && command -v timeout >/dev/null 2>&1; then
        # shellcheck disable=SC2016 # $0 e $1 sono quelli della shell figlia
        { timeout 3 bash -c 'exec 3<>"/dev/tcp/$0/$1"' "$host" "$1"; } 2>/dev/null || rc=$?
        # 0: un programma accetta; 124, o 128 e oltre (timeout di busybox, ucciso da un segnale): nessuna risposta
        [ "$rc" != 0 ] && [ "$rc" != 124 ] && [ "$rc" -lt 128 ]
      else
        ! (exec 3<>"/dev/tcp/$host/$1") 2>/dev/null
      fi ;;
    # un indirizzo di rete che non risponde terrebbe ferma la connessione per minuti: senza timeout decide Docker
    *) command -v timeout >/dev/null 2>&1 || return 0
       # shellcheck disable=SC2016 # $0 e $1 sono quelli della shell figlia
       ! timeout 3 bash -c 'exec 3<>"/dev/tcp/$0/$1"' "$host" "$1" 2>/dev/null ;;
  esac
}

valid_port() {  # stampa $1 se è una porta TCP (da 1 a 65535), senza zeri iniziali; uscita 1 altrimenti
  case "$1" in ""|*[!0-9]*) return 1 ;; esac
  [ "${#1}" -le 5 ] || return 1
  set -- "$((10#$1))"
  [ "$1" -ge 1 ] && [ "$1" -le 65535 ] || return 1
  printf '%s' "$1"
}

probe_host() {  # indirizzo dove guardare se la porta di MAKPHI_BIND=$1 è occupata: per tutte le interfacce (0.0.0.0)
  # basta 127.0.0.1, dove risponde anche chi ascolta su tutte
  case "$1" in ""|0.0.0.0|localhost|::|"[::]") printf '127.0.0.1' ;; "[::1]") printf '::1' ;; *) printf '%s' "$1" ;; esac
}

port_hint() {  # come vedere quali programmi ascoltano sulle porte, per i messaggi
  case "$OS" in
    windows) printf 'netstat -ano | findstr LISTENING, the number at the end is the process in Task Manager' ;;
    mac) printf 'lsof -nP -iTCP -sTCP:LISTEN' ;;
    *) printf 'ss -ltnp' ;;
  esac
}

own_port() {  # porta pubblicata dal MakPhi in esecuzione (vuota se non è in esecuzione): per lui è libera, compose
  # ricrea il container. $1 = porta da supporre se compose non la dice
  local p
  compose ps --status running --services 2>/dev/null | grep -qx makphi || return 0
  p="$(compose port makphi 8765 2>/dev/null | tail -n1 | tr -d '\r')"; p="${p##*:}"
  case "$p" in ""|*[!0-9]*) p="$1" ;; esac
  printf '%s' "$p"
}

port_range() { local p="$1"; while [ "$p" -le "$2" ]; do printf '%s\n' "$p"; p=$((p + 1)); done; }   # da $1 a $2

pick_port() {  # prima porta libera: $1 (l'ultima usata), poi le seguenti fino a 8800 e da 8765; $2 = porta del MakPhi
  # in esecuzione, libera per lui. Uscita 1 se sono tutte occupate
  local p list
  if [ "$1" -ge 8765 ] && [ "$1" -le 8800 ]; then
    list="$1 $(port_range $(($1 + 1)) 8800) $(port_range 8765 $(($1 - 1)))"
  else
    list="$1 $(port_range 8765 8800)"
  fi
  for p in $list; do
    if [ "$p" = "$2" ] || port_free "$p"; then printf '%s' "$p"; return 0; fi
  done
  return 1
}

host_path() {  # percorso comprensibile da Docker (su Git Bash per Windows: C:\...)
  if [ "$OS" = windows ] && command -v cygpath >/dev/null 2>&1; then cygpath -w "$1"; else printf '%s\n' "$1"; fi
}

read_saved() {
  SAVED_UNICLUST=""; SAVED_QMTL=""; SAVED_PORT=""; SAVED_MAC=""; SAVED_MAC_LIC=""; SAVED_MANUAL=""
  [ -f "$ENV_FILE" ] || return 0
  SAVED_UNICLUST="$(sed -n 's/^UNICLUST_PATH=//p' "$ENV_FILE" | tr -d '\r')"
  SAVED_MANUAL="$(sed -n 's/^UNICLUST_MANUAL=//p' "$ENV_FILE" | tr -d '\r')"
  SAVED_QMTL="$(sed -n 's/^QMTL_PATH=//p' "$ENV_FILE" | tr -d '\r')"
  if [ "$OS" = windows ] && command -v cygpath >/dev/null 2>&1; then
    [ -n "$SAVED_UNICLUST" ] && SAVED_UNICLUST="$(cygpath -u "$SAVED_UNICLUST")"
    [ -n "$SAVED_QMTL" ] && SAVED_QMTL="$(cygpath -u "$SAVED_QMTL")"
  fi
  SAVED_PORT="$(sed -n 's/^MAKPHI_PORT=//p' "$ENV_FILE" | tr -d '\r')"
  SAVED_MAC="$(sed -n 's/^MAKPHI_MAC=//p' "$ENV_FILE" | tr -d '\r')"
  SAVED_MAC_LIC="$(sed -n 's/^MAKPHI_MAC_FROM_LICENSE=//p' "$ENV_FILE" | tr -d '\r')"
}

ensure_env() { [ -f "$ENV_FILE" ] || printf 'MAKPHI_VERSION=%s\n' "$VERSION" > "$ENV_FILE"; }

url_host() { case "$1" in *:*) printf '[%s]' "$1" ;; *) printf '%s' "$1" ;; esac; }   # IPv6 fra [] negli URL

health_ok() {  # $1 porta  $2 indirizzo: vero se MakPhi risponde a /api/health. Senza curl una richiesta HTTP scritta
  # a mano: la sola connessione non basta, perché la porta pubblicata da Docker la accetta anche prima che MakPhi ascolti
  if command -v curl >/dev/null 2>&1; then
    # --noproxy: curl manderebbe al proxy di http_proxy anche 127.0.0.1 (o l'IP del server), comune sui server degli
    # enti; --max-time come il read -t 5 qui sotto, così un proxy irraggiungibile non blocca ogni tentativo
    curl -fsS --noproxy '*' --max-time 5 "http://$(url_host "$2"):$1/api/health" >/dev/null 2>&1
  else
    (exec 3<>"/dev/tcp/$2/$1" || exit 1
     printf 'GET /api/health HTTP/1.0\r\nHost: %s:%s\r\n\r\n' "$(url_host "$2")" "$1" >&3
     IFS= read -r -t 5 line <&3 || exit 1
     case "$line" in "HTTP/1."?" 200"*) exit 0 ;; *) exit 1 ;; esac) 2>/dev/null
  fi
}

wait_healthy() {  # $1 porta  $2 indirizzo (127.0.0.1)  $3 1 = smette di aspettare se il container di MakPhi si ferma.
  # Uscita: 0 risponde; 1 nessuna risposta in 2 minuti; 2 container fermo; 3 container che Docker riavvia (restart di
  # compose.yml, MAKPHI_RESTART): MakPhi è uscito con un errore e riparte, di solito per ripeterlo. I riavvii si
  # contano dal primo controllo: un container che compose non ha ricreato può averne di vecchi
  local port="$1" host="${2:-127.0.0.1}" watch="${3:-0}" id="" state="" status count policy restarts=""
  for _ in $(seq 1 120); do
    health_ok "$port" "$host" && return 0
    if [ "$watch" = 1 ]; then
      [ -n "$id" ] || id="$(compose ps -a -q makphi 2>/dev/null | head -n1 | tr -d '\r')"
      state=""
      [ -n "$id" ] && state="$(docker inspect --format \
        '{{.State.Status}} {{.RestartCount}} {{.HostConfig.RestartPolicy.Name}}' "$id" 2>/dev/null | tr -d '\r')"
      if [ -n "$state" ]; then
        read -r status count policy <<< "$state"
        case "$status" in
          exited|dead) case "$policy" in ""|no) return 2 ;; *) return 3 ;; esac ;;   # fra un'uscita e il riavvio
          restarting) return 3 ;;
        esac
        [ -n "$restarts" ] || restarts="$count"
        [ "$count" = "$restarts" ] || return 3
      fi
    fi
    sleep 1
  done
  return 1
}

open_url() {
  case "$OS" in
    mac) open "$1" ;;
    linux) xdg-open "$1" >/dev/null 2>&1 || say "Open in the browser: $1" ;;
    windows) cmd //c start "" "$1" ;;
  esac
}

apple_silicon() {  # Mac con processore Apple (uname -m dice x86_64 se la shell gira in Rosetta: lo dice sysctl)
  [ "$OS" = mac ] || return 1
  [ "$(uname -m)" = arm64 ] || [ "$(sysctl -n hw.optional.arm64 2>/dev/null)" = 1 ]
}

loopback() { case "$1" in ""|127.*|localhost|::1|"[::1]") return 0 ;; *) return 1 ;; esac; }   # MAKPHI_BIND locale

# ------------------------------------------------------------------------------------------- azioni
start_local() {
  title "MakPhi $VERSION"
  ensure_docker
  mkdir -p "$DATA_DIR" || fail "The data folder $DATA_DIR could not be created."
  if ! touch "$DATA_DIR/.scrittura" 2>/dev/null; then fail "The data folder $DATA_DIR is not writable."; fi
  rm -f "$DATA_DIR/.scrittura"
  ensure_env
  single_instance "Startup canceled"
  read_saved
  if [ "$UNICLUST_CHOICE_SET" = 1 ]; then
    SAVED_UNICLUST="$UNICLUST_CHOICE"
    SAVED_MANUAL="${UNICLUST_CHOICE:+1}"
  fi
  UNICLUST_MANUAL="$SAVED_MANUAL"
  find_databases
  local mac port run_port
  mac="$(prosa_mac)"; MAC_LIC=""; PROSA_STATE=""
  if [ -n "$mac" ] && prosa_check "$mac" "$DATA_DIR" "$((1 - NO_MENU))"; then
    MAC_LIC=1
  elif [ -n "$SAVED_MAC" ] && [ -z "$SAVED_MAC_LIC" ]; then
    mac="$SAVED_MAC"   # senza licenza (o con la licenza su un altro computer): il MAC locale di questo computer
  else
    mac="$(random_mac)"
  fi
  port="$(valid_port "$SAVED_PORT")" || port=8765
  ensure_env
  run_port="$(own_port "$port")"
  if [ -n "$REQ_PORT" ]; then
    port="$(valid_port "$REQ_PORT")" || fail "MAKPHI_PORT=$REQ_PORT is not a valid port (a number from 1 to 65535)."
    [ "$port" = "$run_port" ] || port_free "$port" \
      || fail "Port $port (MAKPHI_PORT) is already used by another program: close it (to see which one: $(port_hint)) or choose another port with MAKPHI_PORT."
  elif ! port="$(pick_port "$port" "$run_port")"; then
    port="$(valid_port "$SAVED_PORT")" || port=8765
    if [ "$port" -ge 8765 ] && [ "$port" -le 8800 ]; then port=""; fi   # già nell'intervallo: non si ripete
    fail "No free port for MakPhi: ${port:+port $port and }ports 8765 to 8800 are all used by other programs. Close one of them (to see which ones: $(port_hint)) or choose a free port, for example: MAKPHI_PORT=9000 $LAUNCH_CMD"
  fi
  {
    echo "# Written by the MakPhi launcher: the configuration of this computer (it is not to be copied elsewhere)."
    echo "MAKPHI_VERSION=$VERSION"
    echo "MAKPHI_PORT=$port"
    echo "MAKPHI_MAC=$mac"
    [ -n "$MAC_LIC" ] && echo "MAKPHI_MAC_FROM_LICENSE=1"
    if [ -n "$UNICLUST" ]; then
      echo "UNICLUST_PATH=$(host_path "$UNICLUST")"
      [ -n "$UNICLUST_MANUAL" ] && echo "UNICLUST_MANUAL=1"
      echo "COMPOSE_PROFILES=qmean"
      echo "MAKPHI_QMEAN_URL=http://qmean:8080"
      [ -n "$QMTL" ] && echo "QMTL_PATH=$(host_path "$QMTL")"
    fi
  } > "$ENV_FILE"
  ensure_image "makphi:$VERSION" "makphi-$VERSION.tar" makphi \
    || fail "The MakPhi image is not available: copy the 'immagini' folder from the original USB drive or connect to the internet."
  check_image
  if [ -n "$UNICLUST" ] && ! ensure_image "makphi-qmean:$VERSION" "makphi-qmean-$VERSION.tar" qmean; then
    warn "The QMEAN image is not available: local QMEAN stays off."
    sed -i.bak '/^UNICLUST_PATH=/d;/^COMPOSE_PROFILES=/d;/^QMTL_PATH=/d;/^MAKPHI_QMEAN_URL=/d' "$ENV_FILE" && rm -f "$ENV_FILE.bak"
    UNICLUST=""
  fi
  say "${c_dim}Starting the containers...${c_off}"
  [ -z "$UNICLUST" ] && compose --profile qmean rm -sf qmean >/dev/null 2>&1
  compose up -d --remove-orphans || fail "Docker could not start MakPhi (see the messages above)."
  wait_healthy "$port" || fail "MakPhi is not answering: check with $LAUNCH_CMD logs"
  local url="http://127.0.0.1:$port" hint=""
  title "MakPhi is ready: $url"
  say "Data:        $DATA_DIR"
  if [ -n "$UNICLUST" ]; then
    say "${c_green}QMEAN:       local, ${UNICLUST_NAMES:-?} in $UNICLUST${QMTL:+ + QMTL (QMEANDisCo)}${c_off}"
    case "$UNICLUST_NAMES" in *,*) say "${c_dim}             version to use: Settings > Databases (the most recent one by default)${c_off}" ;; esac
  elif [ -n "$ARCHIVE" ]; then
    say "${c_yellow}QMEAN:       found the archive $ARCHIVE but it is not extracted: extract it on the disk and press R (Restart)${c_off}"
  else
    say "${c_yellow}QMEAN:       local is off (no disk with UniClust30/UniRef30; press U to give the folder)${c_off}"
  fi
  case "$PROSA_STATE" in
    activated) say "ProSA:       license activated on this computer, MAC applied" ;;
    this)     say "ProSA:       license of this computer, MAC applied" ;;
    moved)    say "ProSA:       license moved to this computer, MAC applied" ;;
    no-id)    say "ProSA:       license found, MAC applied (computer not identified: no check)" ;;
    other)    if [ "$NO_MENU" = 1 ]; then hint="to move it here: --move-prosa"; else hint="press R to move it here"; fi
              say "${c_yellow}ProSA:       license active on another computer, MAC not applied ($hint)${c_off}" ;;
    *)        say "ProSA:       no license (it is uploaded from Settings > Licenses)" ;;
  esac
  # le immagini sono amd64 (MODELLER, ProSA, QMEAN esistono solo per x86); ProSA è x86 a 32 bit, che Rosetta 2 non esegue
  if apple_silicon; then
    say "ARM Mac:     amd64 containers under emulation, slower; ProSA (32-bit x86) may not work"
    say "             in Docker Desktop turn on: Use Rosetta for x86_64/amd64 emulation on Apple Silicon"
  fi
  [ "$NO_BROWSER" = 1 ] || open_url "$url"
  [ "$NO_MENU" = 1 ] || menu "$url"
}

menu() {
  local key
  while true; do
    printf '\n  [A] Open in the browser   [V] Check the tools   [L] Logs   [R] Restart (search the disks again)\n'
    printf '  [U] Give the UniClust30/UniRef30 folder   [S] Stop MakPhi and quit\n'
    printf '  [C] Close (MakPhi keeps running)\n'
    read -r -p "  Choice: " key || return 0
    case "$(printf '%s' "$key" | tr '[:lower:]' '[:upper:]')" in
      A) open_url "$1" ;;
      V) compose exec makphi python -m makphi.selftest ;;
      L) compose logs --tail 60 ;;
      R) FORCE_SCAN=1; start_local; return ;;
      U) if ask_uniclust; then start_local; return; fi ;;
      S) stop_all; return ;;
      C) return ;;
    esac
  done
}

stop_all() {
  local data="$DATA_DIR"
  use_running_env; ensure_env
  if [ "$SERVER_MODE" = 1 ]; then
    data="$(server_data)"; [ -d "$data" ] && data="$(cd "$data" && pwd)"
  fi
  # MakPhi partito da un'altra copia: si arresta lo stesso (i container sono gli stessi, "Stop MakPhi" non chiede
  # e la cartella di quella copia può non esserci più, per esempio una chiavetta tolta), dicendo quale è
  find_other
  if [ -n "$OTHER_DIR" ]; then
    warn "The running MakPhi was started from another folder: $OTHER_DIR"
    data="${OTHER_DATA:-$OTHER_DIR}"
  fi
  warn "Stopping MakPhi (the running computations are interrupted)..."
  compose --profile qmean down
  printf '  %sMakPhi is stopped. The data stays in %s.%s\n' "$c_green" "$data" "$c_off"
}

portable_data() {  # copia di data/ nella copia portatile; gli argomenti sono esclusioni in più
  tar -C "$BASE" --exclude=.scratch --exclude=.localcache "$@" -cf - data | tar -C "$DEST" -xf -
}

leftover() {  # primo file nei percorsi dati, esclusi README.md e i file nascosti o di sistema (.DS_Store, ._README.md
  # che macOS crea sulle chiavette exFAT, desktop.ini, Thumbs.db): servono a riconoscere i resti di una copia precedente
  find "$@" -type f ! -name README.md ! -name '.*' ! -name desktop.ini ! -name Thumbs.db 2>/dev/null | head -n1
}

prepare_portable() {
  [ -n "$DEST" ] || { [ "$NO_MENU" = 1 ] && fail "Give the destination folder."; read -r -p "  Destination folder: " DEST; }
  [ -n "$DEST" ] || fail "No destination."
  ensure_docker
  mkdir -p "$DEST" && DEST="$(cd "$DEST" && pwd)"
  # -ef confronta il file, non la stringa: vale anche con maiuscole diverse (APFS, NTFS) e con link simbolici
  [ "$DEST" -ef "$BASE" ] && fail "The destination is the MakPhi folder itself: choose another one."
  title "Preparing the portable copy in $DEST"
  ensure_env
  # Prima le immagini: se quella di MakPhi non corrisponde al codice in programma/ la si aggiorna, e se non si può
  # la copia si ferma qui (una copia con immagine vecchia e codice nuovo non deve uscire)
  mkdir -p "$DEST/immagini"
  local spec name tarname service
  for spec in "makphi:$VERSION makphi-$VERSION.tar makphi" "makphi-qmean:$VERSION makphi-qmean-$VERSION.tar qmean"; do
    read -r name tarname service <<< "$spec"
    [ "$service" = qmean ] && [ "$NO_QMEAN" = 1 ] && continue
    ensure_image "$name" "$tarname" "$service" || { warn "Image $name is not available: not included."; continue; }
    if [ "$service" = makphi ] && image_outdated "$name"; then
      warn "Image $name does not match the code in programma/: updating it before saving it."
      update_makphi_image || fail "Image $name was not updated: the copy would hold an image different from the code. Copy stopped."
    fi
    say "Saving image $name (a few minutes)..."
    docker save -o "$DEST/immagini/$tarname" "$name" || fail "Saving $name failed."
  done
  local f
  # LICENSE e THIRD_PARTY_NOTICES.md: licenza di MakPhi e avvisi (con l'offerta del sorgente) del software nelle immagini
  for f in "Start MakPhi.bat" "Stop MakPhi.bat" "Start MakPhi.command" "Stop MakPhi.command" start-makphi.sh \
           README.md "READ ME.txt" LICENSE THIRD_PARTY_NOTICES.md .gitattributes .gitignore; do
    [ -e "$BASE/$f" ] && cp -p "$BASE/$f" "$DEST/"
  done
  # Pacchetti con licenza (PROCHECK, ProSA: vedi docker/vendor/README.md) mai nella copia. vendor/ resta con il
  # README e le sottocartelle vuote perché il Dockerfile la copia (COPY docker/vendor/prosa/ fallisce se manca):
  # senza pacchetti la build prosegue e MakPhi mostra quegli strumenti come "non installato".
  tar -C "$BASE" --exclude=node_modules --exclude=dist --exclude=__pycache__ --exclude=.pytest_cache \
      --exclude=programma/docker/vendor -cf - Guida programma | tar -C "$DEST" -xf - || fail "Copying the program failed."
  mkdir -p "$DEST/programma/docker/vendor/procheck" "$DEST/programma/docker/vendor/prosa" || fail "Copying the program failed."
  [ -f "$ROOT/docker/vendor/README.md" ] && cp -p "$ROOT/docker/vendor/README.md" "$DEST/programma/docker/vendor/"
  # Chiavi di licenza, posta.env (password SMTP) e chiave d'accesso del server: solo con --con-licenze
  if [ "$NO_DATA" = 0 ] && [ -d "$DATA_DIR" ]; then
    if [ "$WITH_LICENSES" = 1 ]; then
      say "Copying the data (projects, results, licenses, database)..."
      portable_data || fail "Copying the data failed."
    else
      say "Copying the data (projects, results, database; without licenses and access key)..."
      portable_data --exclude=data/licenses --exclude=data/access_key || fail "Copying the data failed."
    fi
  fi
  # resti di una copia fatta con una versione precedente, che copiava pacchetti e chiavi: si segnalano, non si cancellano
  local left=""
  [ -n "$(leftover "$DEST/programma/docker/vendor")" ] && left="pacchetti con licenza in programma/docker/vendor"
  if [ "$WITH_LICENSES" = 0 ] && [ -n "$(leftover "$DEST/data/licenses" "$DEST/data/access_key")" ]; then
    left="${left:+$left, }licenses or access key in data"
  fi
  title "The portable copy is ready: $DEST"
  say "The destination computer only needs Docker: double-click 'Start MakPhi' (.bat, .command or start-makphi.sh)."
  if [ "$NO_DATA" = 1 ] || [ ! -d "$DATA_DIR" ]; then
    warn "Data and licenses not copied: on the destination computer the licenses are entered in Settings > Licenses."
  elif [ "$WITH_LICENSES" = 1 ]; then
    warn "The copy holds license keys and personal passwords (data/licenses, data/access_key): do not give it to anyone."
  else
    warn "Licenses not copied: on the destination computer they are entered in Settings > Licenses (MODELLER, ProSA)"
    warn "and posta.env, if needed, has to be created again in data/licenses. To include them redo the copy with --with-licenses."
  fi
  [ -n "$left" ] && warn "Files of an earlier copy are left in the destination ($left): delete them if the copy goes to someone else."
  warn "The images in 'immagini' contain MODELLER and, if installed, PROCHECK and ProSA II: the copy is for personal"
  warn "use (or for the group, if the licenses allow it) and is not to be redistributed."
}

start_server() {
  local server_env="$BASE/server.env"
  ensure_docker
  if [ ! -f "$server_env" ]; then
    local key
    key="$(LC_ALL=C tr -dc 'A-Za-z0-9' < /dev/urandom | head -c 24)"
    sed "s/^MAKPHI_ACCESS_KEY=.*/MAKPHI_ACCESS_KEY=$key/" "$ROOT/launcher/server.env.example" > "$server_env"
    chmod 600 "$server_env"
    title "$server_env created"
    say "Access key generated: $key"
    say "MakPhi will listen on 127.0.0.1 only (MAKPHI_BIND): from other computers through an SSH tunnel or an HTTPS reverse proxy."
    say "Check the paths (data folder, UniClust30) and the port, then run again: $LAUNCH_CMD server"
    exit 0
  fi
  ENV_FILE="$server_env"
  check_env_version
  single_instance "Startup canceled"
  # valori letti come li legge compose (virgolette, commenti a fine riga); percorsi relativi a compose.yml
  local uniclust data mac lic_mac port bind origin
  uniclust="$(compose_path "$(env_val UNICLUST_PATH "$server_env")")"
  data="$(server_data)"
  mkdir -p "$data" 2>/dev/null
  # porta fissa: se un altro programma la usa ci si ferma qui, prima di caricare o costruire le immagini, con un
  # messaggio chiaro (compose fallirebbe dopo, con "address already in use" o "ports are not available")
  bind="${MAKPHI_BIND:-$(env_val MAKPHI_BIND "$server_env")}"   # per compose la variabile della shell prevale
  if [ -n "$REQ_PORT" ]; then
    origin="MAKPHI_PORT"; port="$REQ_PORT"
  else
    origin="MAKPHI_PORT in server.env"; port="$(env_val MAKPHI_PORT "$server_env")"; port="${port:-8765}"
  fi
  port="$(valid_port "$port")" || fail "$origin is not a valid port (a number from 1 to 65535): ${REQ_PORT:-$(env_val MAKPHI_PORT "$server_env")}"
  [ -z "$REQ_PORT" ] || export MAKPHI_PORT="$port"   # come prima: la variabile della shell prevale su server.env
  [ "$port" = "$(own_port "$port")" ] || port_free "$port" "$(probe_host "$bind")" \
    || fail "Port $port ($origin) is already used by another program${bind:+ on $bind}: close it (to see which one: $(port_hint)) or change $origin and run $LAUNCH_CMD server again"
  # ProSA: se MAKPHI_MAC è il MAC della licenza nella cartella dati, vale un computer alla volta come sul desktop;
  # con la licenza su un altro computer il container prende il MAC predefinito di compose.yml (come senza licenza)
  mac="$(norm_mac "$(env_val MAKPHI_MAC "$server_env")")"
  lic_mac="$(prosa_mac "$data")"; PROSA_STATE=""
  if [ -n "$lic_mac" ] && [ "$mac" = "$lic_mac" ] && ! prosa_check "$lic_mac" "$data" 0; then
    export MAKPHI_MAC=02:42:b1:00:00:01
  fi
  ensure_image "makphi:$VERSION" "makphi-$VERSION.tar" makphi || fail "The MakPhi image is not available."
  check_image 1
  if [ -n "$uniclust" ]; then
    [ -n "$(uniclust_below "$uniclust")" ] || fail "UNICLUST_PATH in server.env holds no UniClust30/UniRef30 database (within 3 levels): $uniclust"
    ensure_image "makphi-qmean:$VERSION" "makphi-qmean-$VERSION.tar" qmean || fail "The QMEAN image is not available."
    COMPOSE_PROFILES=qmean MAKPHI_QMEAN_URL=http://qmean:8080 compose up -d --remove-orphans || fail "Startup failed."
  else
    compose up -d --remove-orphans || fail "Startup failed."
  fi
  # compose up non aspetta MakPhi: un errore all'avvio (per esempio MAKPHI_ACCESS_KEY troppo corta, il backend esce
  # con il motivo nel log) passerebbe inosservato. Con MAKPHI_BIND=0.0.0.0 si interroga 127.0.0.1 (probe_host)
  local host rc=0
  host="$(probe_host "$bind")"
  say "${c_dim}Waiting for MakPhi to answer on http://$(url_host "$host"):$port ...${c_off}"
  wait_healthy "$port" "$host" 1 || rc=$?
  if [ "$rc" != 0 ]; then
    warn "Last lines of the MakPhi log:"
    compose logs --tail 30 makphi
    case "$rc" in
      1) fail "MakPhi is not answering on http://$(url_host "$host"):$port after 2 minutes: the reason is usually in the lines above (the whole log: $LAUNCH_CMD logs)." ;;
      2) fail "MakPhi stopped during startup: the reason is in the lines above (often a value in server.env, for instance a MAKPHI_ACCESS_KEY shorter than 16 characters). Fix it and run $LAUNCH_CMD server again" ;;
      *) fail "MakPhi stopped during startup: the reason is in the lines above (often a value in server.env, for instance a MAKPHI_ACCESS_KEY shorter than 16 characters). Fix it and run $LAUNCH_CMD server again; meanwhile Docker keeps restarting it (MAKPHI_RESTART), to stop that: $LAUNCH_CMD stop" ;;
    esac
  fi
  title "MakPhi (server) started on port $port"
  say "Access is protected by the key in server.env (MAKPHI_ACCESS_KEY). For HTTPS use a reverse proxy (see 'Guida/5 - USB drive and server.md')."
  if loopback "$bind"; then
    say "Reachable from this server only; from other computers through an SSH tunnel: ssh -N -L $port:127.0.0.1:$port user@server"
  else
    # la porta pubblicata da Docker passa dalle sue regole NAT, prima di quelle di firewalld o ufw
    warn "MAKPHI_BIND=$bind: MakPhi is reachable from the network over HTTP, with the access key and cookies in the clear, and"
    warn "the port Docker publishes bypasses the firewall (firewalld, ufw). MAKPHI_BIND=127.0.0.1 with an HTTPS reverse"
    warn "proxy or an SSH tunnel is better ('Guida/5 - USB drive and server.md')."
  fi
  case "$PROSA_STATE" in
    activated) say "ProSA: license activated on this computer, MAC applied." ;;
    moved)     say "ProSA: license moved to this computer, MAC applied." ;;
    other)     warn "ProSA: license active on another computer, MAC not applied (to move it here: --move-prosa)." ;;
  esac
}

ENV_VERSION_CHECKED=0
check_env_version() {  # server.env di una versione precedente: MAKPHI_VERSION non conta più, vale programma/launcher/VERSION
  local v
  [ "$ENV_VERSION_CHECKED" = 1 ] && return 0
  ENV_VERSION_CHECKED=1
  v="$(env_val MAKPHI_VERSION "$ENV_FILE")"
  [ -z "$v" ] || [ "$v" = "$VERSION" ] \
    || warn "$(basename "$ENV_FILE"): MAKPHI_VERSION=$v is ignored, version $VERSION is used (programma/launcher/VERSION)."
}

image_ids() { printf '%s %s' "$(docker image inspect --format '{{.Id}}' "makphi:$VERSION" 2>/dev/null)" \
                               "$(docker image inspect --format '{{.Id}}' "makphi-qmean:$VERSION" 2>/dev/null)"; }

update_all() {  # azione aggiorna: immagini al codice in programma/, poi riavvio se MakPhi è attivo, con il file
  # (server.env o .env.locale) con cui era partito
  local running=0 ok=1 uniclust="" before
  ensure_docker
  use_running_env; ensure_env
  title "Updating the MakPhi $VERSION images"
  if [ "$SERVER_MODE" = 1 ]; then
    check_env_version
    uniclust="$(env_val UNICLUST_PATH "$ENV_FILE")"
  else
    read_saved; uniclust="$SAVED_UNICLUST"
    # non si sa quale dei due file usa MakPhi: QMEAN è in uso se UniClust è configurato in uno dei due
    [ -z "$SERVER_MODE" ] && [ -z "$uniclust" ] && uniclust="$(env_val UNICLUST_PATH "$BASE/server.env")"
  fi
  compose ps --status running --services 2>/dev/null | grep -qx makphi && running=1
  before="$(image_ids)"
  if image_current "makphi:$VERSION"; then
    say "${c_green}Image makphi:$VERSION already matches the code in programma/.${c_off}"
  else
    update_makphi_image || ok=0
  fi
  update_qmean_image "$uniclust"
  if [ "$running" = 0 ]; then
    [ "$(image_ids)" = "$before" ] || say "MakPhi is not running: the updated images will be used on the next start."
  elif ! stale_running; then
    if [ "$ok" = 1 ]; then say "MakPhi is running and already uses the current images: no restart."
    else say "MakPhi keeps running with the image it had: no restart."; fi
  elif [ -z "$SERVER_MODE" ]; then
    warn "Whether MakPhi started from the desktop (.env.locale) or as a server (server.env) is unknown: restart it yourself to use"
    warn "the updated images ($LAUNCH_CMD stop, then the start you usually use)."
  elif [ "$SERVER_MODE" = 1 ]; then
    single_instance "Riavvio annullato"
    warn "Restarting MakPhi with the updated images and the settings of server.env (the running computations are interrupted)..."
    start_server
  else
    single_instance "Riavvio annullato"
    if [ -n "$OTHER_DIR" ]; then
      # arrestato il MakPhi di un'altra copia: questa si avvia come dal desktop (porta, licenze, UniClust), perché il
      # suo .env.locale può non venire da un avvio
      start_local
    else
      warn "Restarting MakPhi with the updated images (the running computations are interrupted)..."
      compose up -d --remove-orphans || fail "Docker could not restart MakPhi (see the messages above)."
      wait_healthy "${SAVED_PORT:-8765}" || fail "MakPhi is not answering: check with $LAUNCH_CMD logs"
      title "MakPhi is ready: http://127.0.0.1:${SAVED_PORT:-8765}"
    fi
  fi
  [ "$ok" = 1 ] || fail "Image makphi:$VERSION was not updated (see the messages above)."
}

# Server con Podman ma senza compose (per esempio RHEL 8, Podman 2.x): le stesse azioni con podman run. L'avvio dal
# desktop e aggiorna senza server.env finirebbero su "docker compose" con errori poco chiari: si dice cosa fare
if command -v podman >/dev/null 2>&1 && ! docker compose version >/dev/null 2>&1; then
  podman_opts=""; [ "$MOVE_PROSA" = 1 ] && podman_opts="--move-prosa"
  [ "$NO_MENU" = 1 ] && podman_opts="$podman_opts --no-menu"
  # shellcheck disable=SC2086 # podman_opts va diviso negli spazi: una parola per opzione
  case "$ACTION" in
    server) exec bash "$ROOT/launcher/makphi-podman.sh" start $podman_opts ;;
    # anche senza server.env (copia nuova, per esempio): i container hanno nomi fissi, quindi arresta ferma il MakPhi
    # acceso da qualunque cartella sia partito, come con Docker; per queste azioni bastano i predefiniti di server.env
    stop|status|logs|check) exec bash "$ROOT/launcher/makphi-podman.sh" "$ACTION" $podman_opts ;;
    update)
      # senza server.env il riavvio non saprebbe come avviare MakPhi: makphi-podman.sh creerebbe il file e uscirebbe
      [ -f "$BASE/server.env" ] && exec bash "$ROOT/launcher/makphi-podman.sh" update $podman_opts
      fail "This computer has Podman without compose and MakPhi is not configured as a server yet (server.env is missing): create it with $LAUNCH_CMD server, then run $LAUNCH_CMD update again ('Guida/5 - USB drive and server.md')." ;;
    start)
      # può essere un desktop (Fedora, Podman Desktop sul Mac, Docker senza il plugin compose), dove serve Docker con
      # compose, o un server con solo Podman, dove MakPhi si avvia con "server": si danno le due strade
      warn "This computer has Podman but not Docker with compose, which is needed to start MakPhi from the desktop:"
      if [ "$OS" = mac ]; then
        warn "install Docker Desktop for Mac (https://www.docker.com/products/docker-desktop/; 'Guida/1 - Getting started.md')."
        docker_desktop_note
      else
        warn "install Docker Desktop, or Docker Engine with the compose plugin (https://docs.docker.com/engine/install/;"
        warn "'Guida/1 - Getting started.md')."
      fi
      warn "On a server with Podman only, MakPhi starts as a server instead: $LAUNCH_CMD server"
      warn "(the first time it creates server.env; 'Guida/5 - USB drive and server.md')."
      exit 1 ;;
  esac
fi

case "$ACTION" in
  start) start_local ;;
  stop) stop_all ;;
  status) use_running_env; ensure_env; note_other; compose --profile qmean ps ;;
  logs) use_running_env; ensure_env; note_other; compose logs --tail 200 ;;
  check) use_running_env; ensure_env; note_other; compose exec makphi python -m makphi.selftest ;;
  prepare) prepare_portable ;;
  server) start_server ;;
  update) update_all ;;
esac
