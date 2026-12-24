# Avviatore di MakPhi per Windows: avvia i container Docker, trova il disco con UniClust30,
# applica le licenze e apre il browser. Lo richiamano "Start MakPhi.bat" e "Stop MakPhi.bat".
#
#   makphi.ps1                       avvio con menu
#   makphi.ps1 -Action stop          arresto
#   makphi.ps1 -Action prepare -Destination E:\MakPhi   copia portatile (chiavetta) con le immagini
#   makphi.ps1 -Action update        porta le immagini al codice in programma\ (file in immagini\ o costruzione) e,
#                                     se MakPhi è attivo, lo riavvia
#   makphi.ps1 -UniClust E:\database   cartella con UniClust30/UniRef30 (qualunque versione; auto = ricerca automatica)
#   opzioni: -NoBrowser -NoMenu (avvio senza interazione, per script e test)
#            -NoData -NoQmean (copia portatile senza dati o senza l'immagine di QMEAN)
#            -WithLicenses  la copia portatile include chiavi di licenza, posta.env e chiave d'accesso (solo per sé)
#            -MoveProsa  sposta su questo computer, senza chiedere, la licenza ProSA attiva su un altro
#   porta: la prima libera da 8765 a 8800 (si riparte dall'ultima usata); la variabile d'ambiente MAKPHI_PORT ne chiede
#          una precisa (se è occupata ci si ferma)
param(
    [ValidateSet("start", "stop", "status", "logs", "check", "prepare", "update")]
    [string]$Action = "start",
    [string]$Destination = "",
    [switch]$NoBrowser,
    [switch]$NoMenu,
    [switch]$NoData,
    [switch]$NoQmean,
    [switch]$WithLicenses,
    [switch]$MoveProsa,
    [string]$UniClust = $null
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot   # programma\: il codice
$Base = Split-Path -Parent $Root           # cartella di MakPhi: avviatori, Guida, dati, immagini
$Compose = Join-Path $PSScriptRoot "compose.yml"
$EnvFile = Join-Path $Base ".env.locale"
$DataDir = Join-Path $Base "data"
$ImagesDir = Join-Path $Base "immagini"
# -LiteralPath qui e altrove: con -Path una cartella con le parentesi quadre nel nome (es. "Lab [2026]") verrebbe
# presa per un'espressione con caratteri jolly e i file non si troverebbero
$Version = (Get-Content -LiteralPath (Join-Path $PSScriptRoot "VERSION") -ErrorAction SilentlyContinue | Select-Object -First 1)   # unica fonte della versione
if ($Version) { $Version = $Version.Trim() }
# comando da suggerire nei messaggi: quello della Guida (più -NoProfile, come il .bat), con il percorso completo. Va sia nel
# Prompt dei comandi sia in PowerShell (la console predefinita di Terminale); "Start MakPhi.bat" seguito dagli
# argomenti funzionerebbe solo nel Prompt dei comandi
$LaunchCmd = "powershell -NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`""
$Impronta = Join-Path $PSScriptRoot "impronta.ps1"   # Get-MakPhiImpronta: impronta del codice in programma\
if (Test-Path -LiteralPath $Impronta) { . $Impronta }
$script:UniclustChoice = $null
$script:ForceScan = $false
if ($PSBoundParameters.ContainsKey("UniClust")) {
    $script:UniclustChoice = $UniClust.Trim().Trim('"')
    if ($script:UniclustChoice -in @("auto", "automatica")) { $script:UniclustChoice = "" }  # "" si perde tra processi PowerShell
}

function Say([string]$text, [string]$color = "Gray") { Write-Host $text -ForegroundColor $color }
function Title([string]$text) { Write-Host ""; Write-Host "  $text" -ForegroundColor Cyan }
function Fail([string]$text) {
    Write-Host ""
    Write-Host "  [!] $text" -ForegroundColor Red
    Write-Host ""
    exit 1
}

# ------------------------------------------------------------------------------------- da BioLoom (fino alla 4.4.0)
# Il programma si chiamava BioLoom: variabili BIOLOOM_*, progetto compose "bioloom" (container e volumi bioloom_*).
# Le variabili d'ambiente valgono come le MAKPHI_* (che prevalgono); .env.locale si riscrive una volta con i nomi
# nuovi, conservando l'originale in .env.locale.bioloom.
foreach ($item in @(Get-ChildItem Env: | Where-Object { $_.Name -like "BIOLOOM_*" })) {
    $new = "MAKPHI_" + $item.Name.Substring("BIOLOOM_".Length)
    if ($null -eq [Environment]::GetEnvironmentVariable($new)) { [Environment]::SetEnvironmentVariable($new, $item.Value) }
    [Environment]::SetEnvironmentVariable($item.Name, $null)
}
if ((Test-Path -LiteralPath $EnvFile) -and (Select-String -LiteralPath $EnvFile -Pattern '^\s*BIOLOOM_' -Quiet)) {
    Copy-Item -LiteralPath $EnvFile -Destination "$EnvFile.bioloom" -Force
    $text = [IO.File]::ReadAllText($EnvFile) -creplace 'BIOLOOM_', 'MAKPHI_'
    [IO.File]::WriteAllText($EnvFile, $text, (New-Object Text.UTF8Encoding $false))
    Say "  .env.locale: BioLoom variables renamed to MAKPHI_* (the original is in .env.locale.bioloom)"
}

if (-not $Version) { Fail "The file programma\launcher\VERSION (the MakPhi version) is missing: the programma folder is incomplete, copy it again." }
# Le variabili d'ambiente prevalgono su --env-file: una MAKPHI_VERSION vecchia in .env.locale non conta
$env:MAKPHI_VERSION = $Version
# Porta chiesta con MAKPHI_PORT. Non resta nell'ambiente: docker compose la preferirebbe alla porta che l'avviatore
# sceglie e scrive in .env.locale (e "aggiorna" non riavvierebbe MakPhi com'era)
$RequestedPort = "$env:MAKPHI_PORT".Trim()
Remove-Item Env:MAKPHI_PORT -ErrorAction SilentlyContinue

function Invoke-Docker([string[]]$Arguments, [switch]$Quiet) {
    # Docker scrive i messaggi di avanzamento su stderr: in PowerShell 5.1 non vanno trattati come errori.
    $previous = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    try {
        if ($Quiet) {
            $out = & docker @Arguments 2>&1 | ForEach-Object { "$_" }
            return @{ Code = $LASTEXITCODE; Output = ($out -join "`n") }
        }
        & docker @Arguments 2>&1 | ForEach-Object { Write-Host "  $_" -ForegroundColor DarkGray }
        return @{ Code = $LASTEXITCODE; Output = "" }
    } finally {
        $ErrorActionPreference = $previous
    }
}

function Compose([string[]]$Arguments, [switch]$Quiet) {
    if (-not $script:LegacyVolumes) { $script:LegacyVolumes = Get-LegacyVolumes }
    $base = @("compose", "-f", $Compose)
    if ($script:LegacyVolumes -ne "-" -and $script:LegacyVolumes) { $base += @("-f", $script:LegacyVolumes) }
    $base += @("--env-file", $EnvFile)
    return Invoke-Docker ($base + $Arguments) -Quiet:$Quiet
}

# Volumi di BioLoom su questo computer (indice MMseqs2, copie di UniClust e profili HHblits): si riusano con il nome
# vecchio finché non c'è quello nuovo, dichiarandoli esterni in un secondo file compose rifatto a ogni esecuzione
# (la cartella può passare da un computer all'altro). LegacyVolumes: il file, "-" senza volumi vecchi, vuoto se
# Docker non ha ancora risposto (si riprova alla prossima chiamata di Compose).
$script:LegacyVolumes = ""
function Get-LegacyVolumes {
    $file = Join-Path $Base ".volumi-bioloom.yml"
    try { $r = Invoke-Docker @("volume", "ls", "-q") -Quiet } catch { return "" }
    if ($r.Code -ne 0) { return "" }
    $have = @("$($r.Output)" -split "`n" | ForEach-Object { $_.Trim() })
    $lines = @()
    foreach ($v in @("cache", "qmean_cache")) {
        if ($have -contains "makphi_$v" -or $have -notcontains "bioloom_$v") { continue }
        $lines += @("  ${v}:", "    name: bioloom_$v", "    external: true")
    }
    if ($lines.Count -eq 0) { Remove-Item -LiteralPath $file -ErrorAction SilentlyContinue; return "-" }
    $lines = @("# Scritto dall'avviatore a ogni esecuzione: volumi di BioLoom (fino alla 4.4.0) riusati da MakPhi", "volumes:") + $lines
    [IO.File]::WriteAllLines($file, $lines, (New-Object Text.UTF8Encoding $false))
    return $file
}

function Remove-LegacyContainers([string]$what) {  # prima di avviare: i container di BioLoom (progetto "bioloom")
    # tengono la porta. In esecuzione si arrestano solo con il consenso, come un'altra copia; volumi e dati restano
    $filter = "label=com.docker.compose.project=bioloom"
    $all = Invoke-Docker @("ps", "-aq", "--filter", $filter) -Quiet
    if ($all.Code -ne 0 -or -not "$($all.Output)".Trim()) { return }
    if ("$((Invoke-Docker @("ps", "-q", "--filter", $filter) -Quiet).Output)".Trim()) {
        Say "  BioLoom is running, the name of MakPhi up to 4.4.0: it has to be stopped to continue" Yellow
        Say "  (the running computations are interrupted; the data stays in its own data folder)." Yellow
        $answer = ""
        if (-not $NoMenu) { $answer = Read-Host "  Stop it and continue? [y/N]" }
        if ("$answer".Trim() -notmatch '^[yY]') {
            Fail "${what}: BioLoom is still running. Stop it first (Stop BioLoom, or docker compose -p bioloom down) and try again."
        }
    }
    Say "  Removing the BioLoom containers (volumes and data stay)..." Yellow
    if ((Invoke-Docker @("compose", "-p", "bioloom", "down", "--remove-orphans") -Quiet).Code -ne 0) {
        Fail "The BioLoom containers were not removed: try docker compose -p bioloom down and try again."
    }
}

# ---------------------------------------------------------------------------------------- configurazione locale
function Read-EnvFile {
    $values = @{}
    if (Test-Path -LiteralPath $EnvFile) {
        foreach ($line in Get-Content -LiteralPath $EnvFile) {
            if ($line -match '^\s*([A-Z_]+)=(.*)$') { $values[$Matches[1]] = $Matches[2] }
        }
    }
    return $values
}

function Write-EnvFile($values) {
    $lines = @("# Generato dall'avviatore di MakPhi: configurazione di questo computer (non va copiata altrove).")
    foreach ($k in ($values.Keys | Sort-Object)) { $lines += "$k=$($values[$k])" }
    [IO.File]::WriteAllLines($EnvFile, $lines, (New-Object Text.UTF8Encoding $false))
}

function Ensure-EnvFile {  # .env.locale minimo, se manca: docker compose --env-file non parte senza il file
    if (-not (Test-Path -LiteralPath $EnvFile)) { Write-EnvFile @{ MAKPHI_VERSION = $Version } }
}

# ---------------------------------------------------------------------------------------- Docker
function Ensure-Docker {
    if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
        Say "  Docker is not installed on this computer." Yellow
        Say "  MakPhi runs inside Docker: install Docker Desktop, restart the computer if asked, then double-click" Yellow
        Say "  'Start MakPhi' again." Yellow
        # termini di Docker: abbonamento a pagamento per l'uso professionale negli enti pubblici, di qualunque dimensione,
        # e nelle organizzazioni con almeno 250 dipendenti o almeno 10 milioni di dollari di fatturato annuo (gratuito per
        # uso personale, didattico e nelle aziende piccole)
        Say "  Docker Desktop is free for personal use, for education and in small companies (fewer than 250 employees and" Yellow
        Say "  less than 10 million dollars in annual revenue); in public bodies, even small ones, and in other organizations," Yellow
        Say "  if the use is not educational, check the license (https://www.docker.com/pricing/). As an alternative, any" Yellow
        Say "  program that provides the docker and docker compose commands (not tested with MakPhi): Rancher Desktop or" Yellow
        Say "  Podman Desktop with Docker compatibility." Yellow
        if (-not $NoMenu) {
            $answer = Read-Host "  Open the Docker Desktop download page? (Y/n)"
            if ($answer -notmatch '^[nN]') { Start-Process "https://www.docker.com/products/docker-desktop/" }
        }
        exit 1
    }
    $probe = Invoke-Docker @("info", "--format", "{{.ServerVersion}}") -Quiet
    if ($probe.Code -eq 0) { return }
    $desktop = @(
        (Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"),
        (Join-Path $env:LOCALAPPDATA "Docker\Docker Desktop.exe")
    ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
    if (-not $desktop) { Fail "Docker is installed but is not running: start it and try again." }
    Write-Host "  Starting Docker Desktop (it may take a minute)" -ForegroundColor Yellow -NoNewline
    Start-Process $desktop | Out-Null
    for ($i = 0; $i -lt 90; $i++) {
        Start-Sleep -Seconds 2
        Write-Host "." -NoNewline -ForegroundColor Yellow
        if ((Invoke-Docker @("info", "--format", "{{.ServerVersion}}") -Quiet).Code -eq 0) { Write-Host ""; return }
    }
    Write-Host ""
    Fail "Docker Desktop did not answer within 3 minutes. Open it by hand, wait until it is ready and try again."
}

function Test-Image([string]$name) {
    return (Invoke-Docker @("image", "inspect", $name, "--format", "{{.Id}}") -Quiet).Code -eq 0
}

$script:LoadedTar = ""   # ultimo file di immagini\ caricato: aggiornare l'immagine non lo ricarica

function Ensure-Image([string]$name, [string]$tarName, [string]$service) {
    if (Test-Image $name) { return $true }
    $tar = Join-Path $ImagesDir $tarName
    if (Test-Path -LiteralPath $tar) {
        Say "  Loading image $name from the 'immagini' folder (a few minutes)..." Yellow
        if ((Invoke-Docker @("load", "-i", $tar)).Code -eq 0 -and (Test-Image $name)) { $script:LoadedTar = $tar; return $true }
        Say "  Loading failed: trying to build the image." Yellow
    }
    if (Test-Path -LiteralPath (Join-Path $Root "docker\Dockerfile")) {
        Say "  First installation: building image $name." Yellow
        Say "  Internet is needed and it takes 10-20 minutes; after that, starting is immediate." Yellow
        if ((Compose @("build", $service)).Code -eq 0) { return $true }
    }
    return $false
}

function Get-ImageId([string]$name) {  # identificativo dell'immagine, "" se manca
    $r = Invoke-Docker @("image", "inspect", $name, "--format", "{{.Id}}") -Quiet
    if ($r.Code -ne 0) { return "" }
    return "$(@($r.Output -split "`r?`n" | Where-Object { $_ -match '^sha256:[0-9a-f]+$' }) | Select-Object -Last 1)"
}

# ---------------------------------------------------------------------------------------- impronta del codice
# impronta.ps1 (stessa definizione di docker\impronta.sh) riassume in un hash i file di backend\, frontend\ e docker\
# che entrano nell'immagine e la build salva lo stesso hash in /app/IMPRONTA: se i due valori differiscono, il codice
# in programma\ è cambiato (anche a parità di versione) senza ricostruire l'immagine. Se non si può calcolare
# (impronta.ps1 assente o file illeggibili) il controllo si salta.
$script:CodeImpronta = $null
$script:CodeImprontaSet = $false

function Get-CodeImpronta {  # impronta del codice in programma\, calcolata una volta sola ($null se non si può)
    if (-not $script:CodeImprontaSet) {
        $script:CodeImprontaSet = $true
        if (Get-Command Get-MakPhiImpronta -ErrorAction SilentlyContinue) {
            try { $script:CodeImpronta = Get-MakPhiImpronta $Root } catch { $script:CodeImpronta = $null }
        }
        if ("$($script:CodeImpronta)" -cnotmatch '^[0-9a-f]{64}$') { $script:CodeImpronta = $null }
    }
    return $script:CodeImpronta
}

function Get-ImageImpronta([string]$name) {
    # impronta salvata nell'immagine: "" se l'immagine manca o non ha /app/IMPRONTA (immagini precedenti),
    # $null se Docker non ha potuto avviare il container (non si sa)
    if (-not (Test-Image $name)) { return "" }   # senza immagine "docker run" la cercherebbe su Docker Hub
    $r = Invoke-Docker @("run", "--rm", "--platform", "linux/amd64", "--entrypoint", "cat", $name, "/app/IMPRONTA") -Quiet
    if ($r.Code -eq 0) {
        # l'uscita contiene anche stderr (avvisi di Docker): conta solo la riga con l'impronta
        return "$(@($r.Output -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -cmatch '^[0-9a-f]{64}$' }) | Select-Object -First 1)"
    }
    if ($r.Code -eq 1) { return "" }   # cat: file assente
    return $null
}

function Test-ImageOutdated([string]$name) {  # vero se l'immagine non corrisponde al codice in programma\ (falso se non si sa)
    $code = Get-CodeImpronta
    if (-not $code) { return $false }
    $image = Get-ImageImpronta $name
    if ($null -eq $image) { return $false }
    return $image -ne $code
}

function Test-ImageCurrent([string]$name) {  # vero se si sa che l'immagine corrisponde al codice in programma\
    $code = Get-CodeImpronta
    if (-not $code) { return $false }
    $image = Get-ImageImpronta $name
    return ($null -ne $image) -and ($image -eq $code)
}

function Get-VendorMissing {  # strumenti con licenza che una costruzione non includerebbe (pacchetti assenti in docker\vendor\)
    $missing = @()
    if (-not (Test-Path -LiteralPath (Join-Path $Root "docker\vendor\procheck\procheck.tar.gz") -PathType Leaf)) { $missing += "PROCHECK" }
    if (-not (Test-Path -LiteralPath (Join-Path $Root "docker\vendor\prosa\prosa2003.linux.tar.gz") -PathType Leaf)) { $missing += "ProSA" }
    return ($missing -join " e ")
}

$script:VendorWarned = $false
function Warn-Vendor {  # avviso, una volta sola, prima di una costruzione che perderebbe PROCHECK o ProSA; vero se mancano
    $missing = Get-VendorMissing
    if (-not $missing) { return $false }
    if (-not $script:VendorWarned) {
        $script:VendorWarned = $true
        Say "  The new image will not have ${missing}: the packages are not in programma\docker\vendor\ (see the README there)." Yellow
    }
    return $true
}

function Update-MakPhiImage {  # porta makphi:<versione> al codice: prima il file in immagini\, poi la costruzione
    $img = "makphi:$Version"
    $tar = Join-Path $ImagesDir "makphi-$Version.tar"
    if ((Test-Path -LiteralPath $tar) -and $script:LoadedTar -ne $tar) {
        Say "  Loading image $img from the 'immagini' folder (a few minutes)..." Yellow
        if ((Invoke-Docker @("load", "-i", $tar)).Code -eq 0 -and (Test-Image $img)) {
            $script:LoadedTar = $tar
            if (-not (Test-ImageOutdated $img)) { Say "  Image $img updated from the 'immagini' folder." Green; return $true }
            Say "  The image in the 'immagini' folder comes from different code too." Yellow
        } else {
            Say "  Loading failed." Yellow
        }
    }
    if (-not (Test-Path -LiteralPath (Join-Path $Root "docker\Dockerfile"))) {
        Say "  Image $img does not match the code in programma\ and cannot be rebuilt (programma\docker\Dockerfile is missing)." Yellow
        return $false
    }
    Say "  Building image $img from the code in programma\ (internet needed; a few minutes, 10-20 the first time)." Yellow
    [void](Warn-Vendor)
    if ((Compose @("build", "makphi")).Code -ne 0) { Say "  Building image $img failed (see the messages above)." Yellow; return $false }
    if (Test-ImageOutdated $img) { Say "  The image $img that was built still does not match the code in programma\." Yellow; return $false }
    Say "  Image $img rebuilt from the code in programma\." Green
    return $true
}

function Update-QmeanImage([string]$uniclust) {  # QMEAN si aggiorna se è in uso (immagine o UniClust configurato) o se c'è il suo file
    $img = "makphi-qmean:$Version"
    $tar = Join-Path $ImagesDir "makphi-qmean-$Version.tar"
    if (-not ((Test-Image $img) -or (Test-Path -LiteralPath $tar) -or $uniclust)) { return }
    if (Test-Path -LiteralPath $tar) {
        Say "  Loading image $img from the 'immagini' folder (a few minutes)..." Yellow
        if ((Invoke-Docker @("load", "-i", $tar)).Code -eq 0 -and (Test-Image $img)) { Say "  Image $img updated from the 'immagini' folder." Green; return }
        Say "  Loading failed: trying to build the image." Yellow
    }
    if (Test-Path -LiteralPath (Join-Path $Root "docker\qmean\Dockerfile")) {
        Say "  Building image $img (internet needed)..." Yellow
        if ((Compose @("--profile", "qmean", "build", "qmean")).Code -eq 0) { Say "  Image $img updated." Green; return }
    }
    Say "  Image $img was not updated: local QMEAN keeps the image it had (if it had one)." Yellow
}

function Check-Image {  # all'avvio, dopo Ensure-Image: immagine costruita da un codice diverso da quello in programma\
    if (-not (Test-ImageOutdated "makphi:$Version")) { return }
    if (-not $NoMenu) {
        Say "  The MakPhi image does not match the code in programma\ (updated without rebuilding the image)." Yellow
        # senza un file in immagini\ da caricare si ricostruisce: se così si perdono PROCHECK o ProSA, Invio vale "no"
        $tar = Join-Path $ImagesDir "makphi-$Version.tar"
        $default = $true
        if (((-not (Test-Path -LiteralPath $tar -PathType Leaf)) -or $script:LoadedTar -eq $tar) -and (Warn-Vendor)) { $default = $false }
        $ask = if ($default) { "[Y/n]" } else { "[y/N]" }
        $answer = Read-Host "  Update it now? $ask"
        if ($null -eq $answer) { $answer = "n" }   # fine dell'input (nessuna tastiera): no
        $answer = $answer.Trim()
        if ($answer -match '^[yY]') { $yes = $true }
        elseif ($answer -match '^[nN]') { $yes = $false }
        else { $yes = $default }
        if ($yes -and (Update-MakPhiImage)) { return }
        Say "  Starting with the existing image: to update it use $LaunchCmd -Action update" Yellow
        return
    }
    Say "  The MakPhi image does not match the code in programma\ (updated without rebuilding the image):" Yellow
    Say "  to update it use $LaunchCmd -Action update. Starting with the existing image." Yellow
}

function Test-StaleRunning {  # vero se un container di MakPhi in esecuzione usa un'immagine diversa da quella attuale
    foreach ($service in @("makphi", "qmean")) {
        $ps = Compose @("--profile", "qmean", "ps", "-q", "--status", "running", $service) -Quiet
        $id = @($ps.Output -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -match '^[0-9a-f]{12,64}$' }) | Select-Object -First 1
        if (-not $id) { continue }
        $img = if ($service -eq "qmean") { "makphi-qmean:$Version" } else { "makphi:$Version" }
        # immagine attuale assente (aggiornamento non riuscito): riavviare farebbe solo ritentare la costruzione a compose
        $want = Get-ImageId $img
        if (-not $want) { continue }
        $used = Invoke-Docker @("inspect", "--format", "{{.Image}}", $id) -Quiet
        $usedId = "$(@($used.Output -split "`r?`n" | Where-Object { $_ -match '^sha256:[0-9a-f]+$' }) | Select-Object -Last 1)"
        if ($usedId -ne $want) { return $true }
    }
    return $false
}

# ---------------------------------------------------------------------------------------- UniClust30/UniRef30 e QMTL
# Qualunque versione: HH-suite 3 (<nome>_a3m.ffindex) o HH-suite 2 (<nome>_a3m_db.index), anche più versioni.
# Il worker QMEAN riconosce formati e versioni; qui basta trovare le cartelle e montare quella che le contiene.
function Get-UniclustNames([string]$dir) {
    $names = @()
    foreach ($pattern in @("*_a3m.ffindex", "*_a3m_db.index")) {
        foreach ($f in Get-ChildItem -LiteralPath $dir -Filter $pattern -File -ErrorAction SilentlyContinue) {
            if ($f.Length -gt 0) { $names += ($f.Name -replace '_a3m(_db)?\.(ffindex|index)$', '') }
        }
    }
    return @($names | Select-Object -Unique)
}

function Test-Uniclust([string]$dir) {
    return [bool]($dir -and (Test-Path -LiteralPath $dir -PathType Container) -and (Get-UniclustNames $dir).Count -gt 0)
}

function Get-UniclustBelow([string]$root) {
    # cartelle con un database dentro $root, fino a 3 livelli (come il worker, che ne esplora 4)
    if (-not $root -or -not (Test-Path -LiteralPath $root -PathType Container)) { return @() }
    $all = @($root)
    $level = @($root)
    for ($depth = 0; $depth -lt 3; $depth++) {
        $next = @()
        foreach ($p in $level) {
            $next += @(Get-ChildItem -LiteralPath $p -Directory -ErrorAction SilentlyContinue | Where-Object { -not $_.Name.StartsWith(".") } | ForEach-Object { $_.FullName })
        }
        $all += $next
        $level = $next
    }
    return @($all | Where-Object { Test-Uniclust $_ })
}

function Get-VersionKey([string]$text) {
    if ($text -match '(19|20)(\d{2})[_\-.]?(\d{2})') { return "$($Matches[1])$($Matches[2])$($Matches[3])" }
    return "000000"
}

function Get-CommonParent([string[]]$paths) {
    $first = $paths[0].TrimEnd('\') -split '\\'
    $count = $first.Count
    foreach ($p in $paths) {
        $parts = $p.TrimEnd('\') -split '\\'
        $i = 0
        while ($i -lt [Math]::Min($count, $parts.Count) -and $first[$i] -ieq $parts[$i]) { $i++ }
        $count = $i
    }
    $common = ($first[0..([Math]::Max(0, $count - 1))] -join '\')
    if ($common -match '^[A-Za-z]:$') { $common += '\' }
    return $common
}

function Test-Qmtl([string]$dir) {
    # niente Join-Path: in PowerShell 5.1 fallisce se l'unità (disco scollegato) non esiste
    if (-not $dir -or -not (Test-Path -LiteralPath $dir -PathType Container)) { return $false }
    return (Test-Path -LiteralPath ([IO.Path]::Combine($dir, "VERSION"))) -and (Test-Path -LiteralPath ([IO.Path]::Combine($dir, "indexer.dat")))
}

function Get-CandidateDirs {
    # Tutte le unità collegate (qualunque lettera): 4 livelli di cartelle sui dischi dati ed esterni,
    # 3 sul disco di sistema (più lento da esplorare); i dischi esterni per primi.
    $skip = @('Windows', 'Program Files', 'Program Files (x86)', 'ProgramData', '$Recycle.Bin', 'System Volume Information', 'Recovery', 'PerfLogs', 'AppData', 'node_modules', '.git')
    $system = [IO.Path]::GetPathRoot($env:SystemRoot)
    $drives = @(Get-PSDrive -PSProvider FileSystem -ErrorAction SilentlyContinue | Where-Object { $_.Root -and (Test-Path -LiteralPath $_.Root) } | ForEach-Object { $_.Root })
    $drives = @($drives | Sort-Object { if ($_ -ieq $system) { 1 } else { 0 } }, { $_ })
    foreach ($root in $drives) {
        $maxDepth = if ($root -ieq $system) { 3 } else { 4 }
        $level = @($root)
        for ($depth = 0; $depth -lt $maxDepth; $depth++) {
            $next = @()
            foreach ($p in $level) {
                $next += @(Get-ChildItem -LiteralPath $p -Directory -Force -ErrorAction SilentlyContinue |
                    Where-Object { $skip -notcontains $_.Name -and -not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) } |
                    ForEach-Object { $_.FullName })
            }
            $next
            $level = $next
        }
    }
}

function Find-Databases($saved) {
    # Restituisce la cartella da montare (che contiene tutte le versioni trovate sullo stesso disco), i nomi
    # delle versioni, la QMTL e gli eventuali archivi non estratti.
    $result = @{ Uniclust = ""; Qmtl = ""; Names = @(); Archives = @(); Manual = ($saved["UNICLUST_MANUAL"] -eq "1") }
    $savedPath = $saved["UNICLUST_PATH"]
    if ($script:ForceScan -and -not $result.Manual) { $savedPath = "" }  # R: nuova ricerca sui dischi
    $below = Get-UniclustBelow $savedPath
    if ($below.Count) {
        $result.Uniclust = $savedPath
        $result.Names = @($below | ForEach-Object { Get-UniclustNames $_ } | Select-Object -Unique)
    } elseif ($result.Manual -and $savedPath) {
        Say "  The folder given for UniClust30 ($savedPath) cannot be reached: searching the disks." Yellow
    }
    if (Test-Qmtl $saved["QMTL_PATH"]) { $result.Qmtl = $saved["QMTL_PATH"] }
    if ($result.Uniclust -and ($result.Qmtl -or -not $saved["QMTL_PATH"])) { return $result }
    Say "  Searching the connected disks for UniClust30/UniRef30..." DarkGray
    $found = @()
    foreach ($dir in Get-CandidateDirs) {
        if (-not $result.Uniclust -and (Test-Uniclust $dir)) { $found += $dir }
        if (-not $result.Qmtl -and (Test-Qmtl $dir)) { $result.Qmtl = $dir }
        if (-not $result.Uniclust) {
            foreach ($a in Get-ChildItem -LiteralPath $dir -Filter "*.tar.gz" -File -ErrorAction SilentlyContinue) {
                if ($a.Name -match 'uniclust|uniref|hhsuite') { $result.Archives += $a.FullName }
            }
        }
    }
    if (-not $result.Uniclust -and $found.Count) {
        # più versioni: si monta la cartella comune a quelle del disco che ha la versione più recente
        $best = $found | Sort-Object { (Get-UniclustNames $_ | ForEach-Object { Get-VersionKey $_ } | Sort-Object -Descending | Select-Object -First 1) } -Descending | Select-Object -First 1
        $drive = [IO.Path]::GetPathRoot($best)
        $sameDrive = @($found | Where-Object { [IO.Path]::GetPathRoot($_) -ieq $drive })
        $result.Uniclust = if ($sameDrive.Count -gt 1) { Get-CommonParent $sameDrive } else { $best }
        $result.Names = @($sameDrive | ForEach-Object { Get-UniclustNames $_ } | Select-Object -Unique)
        $result.Manual = $false
    }
    return $result
}

function Read-UniclustPath {
    Say "  Give the folder that contains UniClust30/UniRef30 (the parent folder too, if there are several versions)." White
    $path = Read-Host "  Path (enter = automatic search)"
    if ($null -eq $path) { return $null }   # fine dell'input: nessuna scelta
    $path = $path.Trim().Trim('"')
    if (-not $path) { return "" }
    if (-not (Get-UniclustBelow $path).Count) {
        Say "  No HH-suite database in $path (looking for *_a3m.ffindex or *_a3m_db.index files)." Yellow
        return $null
    }
    return $path
}

# ---------------------------------------------------------------------------------------- licenze e porta
function Get-ProsaMac {
    $lic = Join-Path $DataDir "licenses\prosa\LicenseDB"
    if (-not (Test-Path -LiteralPath $lic)) { return "" }
    foreach ($line in Get-Content -LiteralPath $lic) {
        $fields = $line.Trim() -split '\s+'
        if ($fields.Count -ge 4 -and $fields[2] -match '^[0-9A-Fa-f]{12}$') {
            $h = $fields[2].ToLower()
            return ($h.Substring(0, 2), $h.Substring(2, 2), $h.Substring(4, 2), $h.Substring(6, 2), $h.Substring(8, 2), $h.Substring(10, 2)) -join ":"
        }
    }
    return ""
}

function New-LocalMac {
    $bytes = New-Object byte[] 5
    (New-Object Random).NextBytes($bytes)
    return "02:" + (($bytes | ForEach-Object { $_.ToString("x2") }) -join ":")
}

# La licenza ProSA vale per un computer alla volta: il primo computer che applica il MAC di LicenseDB la lega a sé
# in licenses\prosa\computer (una riga "<mac> <computer>" per licenza), che viaggia con la cartella dati; gli altri
# non applicano quel MAC finché la licenza non viene spostata (domanda o -MoveProsa). Stessa formula degli
# avviatori bash e Podman: su questo Windows Git Bash ottiene lo stesso identificativo.
function Get-ComputerId {  # 16 cifre esadecimali che identificano questo computer ("" se non si ottiene)
    $raw = ""
    try { $raw = "$((Get-ItemProperty -Path "HKLM:\SOFTWARE\Microsoft\Cryptography" -Name MachineGuid -ErrorAction Stop).MachineGuid)" } catch { }
    if (-not $raw.Trim()) {
        # PowerShell a 32 bit vede la vista a 32 bit del registro, dove MachineGuid non c'è
        try {
            $hklm = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
            $key = $hklm.OpenSubKey("SOFTWARE\Microsoft\Cryptography")
            if ($key) { $raw = "$($key.GetValue("MachineGuid"))"; $key.Close() }
            $hklm.Close()
        } catch { }
    }
    $raw = $raw.Trim().ToLowerInvariant()
    if (-not $raw) { return "" }
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $hash = $sha.ComputeHash((New-Object Text.UTF8Encoding $false).GetBytes("makphi-computer:$raw")) } finally { $sha.Dispose() }
    return ([BitConverter]::ToString($hash) -replace '-', '').ToLowerInvariant().Substring(0, 16)
}

# Nel file il MAC si confronta normalizzato (minuscole, solo cifre esadecimali): una riga corretta a mano con le
# maiuscole o senza i due punti vale come quella scritta dall'avviatore.
function Get-MacKey([string]$text) { return ($text.ToLowerInvariant() -creplace '[^0-9a-f]', '') }

function Get-ProsaComputer([string]$file, [string]$mac) {  # computer (minuscolo) a cui è legata la licenza col MAC $mac ("" se nessuno)
    if (-not (Test-Path -LiteralPath $file)) { return "" }
    $key = Get-MacKey $mac
    foreach ($line in Get-Content -LiteralPath $file) {
        $fields = @($line.Trim() -split '\s+')
        if ((Get-MacKey $fields[0]) -ceq $key) {   # la prima riga della licenza decide, anche se non ha il computer
            if ($fields.Count -ge 2) { return $fields[1].ToLowerInvariant() }
            return ""
        }
    }
    return ""
}

function Set-ProsaComputer([string]$file, [string]$mac, [string]$id) {  # lega la licenza col MAC $mac al computer $id
    # Fine riga LF, come gli avviatori bash. Permessi lasciati come sono: la cartella dati passa da un computer
    # all'altro e un'ACL legata all'utente di questo impedirebbe agli altri di leggere il file.
    try {
        $lines = @()
        if (Test-Path -LiteralPath $file) {
            # tolte le righe della stessa licenza in qualunque forma (maiuscole, senza due punti): sostituite, non duplicate
            $key = Get-MacKey $mac
            $lines = @(Get-Content -LiteralPath $file | Where-Object { $_.Trim() -and (Get-MacKey (($_.Trim() -split '\s+')[0])) -cne $key })
        }
        $lines += "$mac $id"
        $tmp = "$file.tmp"
        [IO.File]::WriteAllText($tmp, (($lines -join "`n") + "`n"), (New-Object Text.UTF8Encoding $false))
        Move-Item -LiteralPath $tmp -Destination $file -Force
        return $true
    } catch {
        return $false
    }
}

$script:ProsaState = ""   # licenza ProSA: "" (nessuna), activated, this, moved, other, no-id

function Test-ProsaComputer([string]$mac) {  # vero se il MAC della licenza ProSA si può applicare su questo computer
    $file = Join-Path $DataDir "licenses\prosa\computer"
    $id = Get-ComputerId
    if (-not $id) { $script:ProsaState = "no-id"; return $true }
    $bound = Get-ProsaComputer $file $mac
    if ($bound -eq $id) { $script:ProsaState = "this"; return $true }
    if (-not $bound) {
        if (-not (Set-ProsaComputer $file $mac $id)) { Say "  ProSA: the license computer could not be recorded in $file." Yellow }
        $script:ProsaState = "activated"; return $true
    }
    Say "  ProSA: the license is active on another computer (it is valid for one computer at a time)." Yellow
    Say "  To use it here ask for a key for this computer, or move it here (the other computer loses it)." Yellow
    $answer = ""
    if ($MoveProsa) { $answer = "y" }
    elseif (-not $NoMenu) { $answer = Read-Host "  Move the ProSA license to this computer? [y/N]" }
    else { Say "  To move it here run again with -MoveProsa." Yellow }
    if ("$answer".Trim() -match '^[yY]') {
        if (Set-ProsaComputer $file $mac $id) { $script:ProsaState = "moved"; return $true }
        Say "  ProSA: the move could not be recorded in ${file}: the license was not moved." Yellow
    }
    $script:ProsaState = "other"
    return $false
}

function Test-PortFree([int]$port) {  # libera se su 127.0.0.1 nessuno risponde e se si può aprire
    # Prima una connessione: chi ascolta su tutte le interfacce (0.0.0.0) risponde subito, ma non sempre impedisce a
    # TcpListener di aprire 127.0.0.1. Su una porta chiusa Windows ritenta per circa 2 s: dopo 300 ms si passa oltre
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        if ($client.ConnectAsync([System.Net.IPAddress]::Loopback, $port).Wait(300) -and $client.Connected) { return $false }
    } catch {
    } finally {
        $client.Close()
    }
    # poi l'apertura, che trova anche le porte riservate da Windows (netsh interface ipv4 show excludedportrange)
    $listener = $null
    try {
        $listener = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $port)
        $listener.Start()
        return $true
    } catch {
        return $false
    } finally {
        if ($listener) { $listener.Stop() }
    }
}

function Get-ValidPort([string]$text) {  # porta TCP (da 1 a 65535) come intero; 0 se $text non lo è
    $p = 0
    $t = "$text".Trim()
    if ($t -match '^\d{1,5}$' -and [int]::TryParse($t, [ref]$p) -and $p -ge 1 -and $p -le 65535) { return $p }
    return 0
}

function Get-OwnPort([int]$assumed) {  # porta pubblicata dal MakPhi in esecuzione (0 se non è in esecuzione): per lui è
    # libera, compose ricrea il container. $assumed se compose non la dice
    if (-not (Test-Running)) { return 0 }
    $r = Compose @("port", "makphi", "8765") -Quiet
    $line = @($r.Output -split "`r?`n" | Where-Object { $_ -match ':\d+\s*$' }) | Select-Object -Last 1
    if ($r.Code -eq 0 -and $line -match ':(\d+)\s*$') { return [int]$Matches[1] }
    return $assumed
}

function Find-FreePort([int]$first, [int]$own) {  # prima porta libera: $first (l'ultima usata), poi le seguenti fino a
    # 8800 e da 8765; $own (MakPhi in esecuzione) conta come libera. 0 se sono tutte occupate
    $list = @($first)
    if ($first -ge 8765 -and $first -le 8800) {
        for ($p = $first + 1; $p -le 8800; $p++) { $list += $p }
        for ($p = 8765; $p -lt $first; $p++) { $list += $p }
    } else {
        for ($p = 8765; $p -le 8800; $p++) { $list += $p }
    }
    foreach ($p in $list) { if ($p -eq $own -or (Test-PortFree $p)) { return $p } }
    return 0
}

# come vedere quali programmi usano le porte, per i messaggi
$PortHint = "netstat -ano | findstr LISTENING; the number at the end is the process, in Task Manager > Details"

function Test-Running {
    $ps = Compose @("ps", "--status", "running", "--services") -Quiet
    return ($ps.Output -split "`r?`n") -contains "makphi"
}

# ---------------------------------------------------------------------------------------- un MakPhi alla volta
# Le copie di MakPhi su uno stesso computer (per esempio quella installata e quella della chiavetta) hanno lo stesso
# progetto compose "makphi", quindi gli stessi container e volumi: avviarne una ricreerebbe i container dell'altra con
# un'altra cartella dati. Il progetto non cambia nome da una copia all'altra (il volume cache con l'indice MMseqs2
# resterebbe orfano): prima di avviare si guarda da quale cartella è partito il MakPhi in esecuzione (etichetta
# working_dir che compose mette ai container: la cartella di compose.yml).
function Get-RunningContainerId {  # un container di MakPhi in esecuzione, prima quello di makphi ("" se nessuno)
    foreach ($a in @(@("ps", "-q", "--status", "running", "makphi"), @("--profile", "qmean", "ps", "-q", "--status", "running"))) {
        $ps = Compose $a -Quiet
        $id = @($ps.Output -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -match '^[0-9a-f]{12,64}$' }) | Select-Object -First 1
        if ($id) { return $id }
    }
    return ""
}

function Test-SameDir([string]$a, [string]$b) {  # stessa cartella a meno di maiuscole e separatori (NTFS non li distingue)
    try {
        $fa = [IO.Path]::GetFullPath($a.Replace('/', '\')).TrimEnd('\')
        $fb = [IO.Path]::GetFullPath($b.Replace('/', '\')).TrimEnd('\')
    } catch { return $false }
    return $fa -ieq $fb
}

function Get-InspectJson([string]$id, [string]$field) {  # campo di docker inspect come oggetto ($null se non si legge).
    # {{json ...}} e non {{index ... "etichetta"}}: PowerShell 5.1 toglie le virgolette interne agli argomenti dei programmi
    $r = Invoke-Docker @("inspect", "--format", "{{json $field}}", $id) -Quiet
    if ($r.Code -ne 0) { return $null }
    $line = @($r.Output -split "`r?`n" | Where-Object { $_ -match '^\s*[\[{]' }) | Select-Object -First 1
    if (-not $line) { return $null }
    try { return ($line | ConvertFrom-Json) } catch { return $null }
}

function Get-OtherInstance {  # MakPhi in esecuzione partito da un'altra cartella: @{ Dir; Data }; $null se non è in
    # esecuzione, se è questa copia o se non si può sapere
    $id = Get-RunningContainerId
    if (-not $id) { return $null }
    $labels = Get-InspectJson $id ".Config.Labels"
    if (-not $labels) { return $null }
    $dir = "$($labels.'com.docker.compose.project.working_dir')"
    if (-not $dir -or (Test-SameDir $dir $PSScriptRoot)) { return $null }
    $data = "$(@(Get-InspectJson $id ".Mounts" | Where-Object { $_.Destination -eq "/data" } | ForEach-Object { $_.Source }) | Select-Object -First 1)"
    # Docker Desktop mostra i bind mount con il percorso della sua macchina virtuale (/run/desktop/mnt/host/d/...):
    # si riporta quello di Windows
    if ($data -match '^/(?:run/desktop/mnt/host|host_mnt|mnt/host)/([a-zA-Z])(/.*)?$') {
        $data = "$($Matches[1].ToUpper()):" + $(if ($Matches[2]) { $Matches[2] -replace '/', '\' } else { '\' })
    }
    return @{ Dir = ($dir.TrimEnd('\', '/') -replace '[\\/]programma[\\/]launcher$', ''); Data = $data }
}

function Confirm-SingleInstance([string]$what) {  # prima di avviare: il MakPhi partito da un'altra cartella si arresta
    # solo con il consenso (domanda; con -NoMenu ci si ferma). $what = cosa si annulla, per il messaggio
    Remove-LegacyContainers $what
    $other = Get-OtherInstance
    if (-not $other) { return }
    $data = if ($other.Data) { $other.Data } else { "that folder" }
    Say "  MakPhi is already running from another folder: $($other.Dir)" Yellow
    Say "  The copies of MakPhi on this computer use the same containers: it has to be stopped to continue" Yellow
    Say "  (the running computations are interrupted; its data stays in $data)." Yellow
    $answer = ""
    if (-not $NoMenu) { $answer = Read-Host "  Stop it and continue? [y/N]" }
    if ("$answer".Trim() -notmatch '^[yY]') {
        Fail "${what}: the MakPhi of $($other.Dir) is still running. To use this copy stop it first ($LaunchCmd -Action stop) and try again."
    }
    Say "  Stopping the MakPhi started from $($other.Dir)..." Yellow
    if ((Compose @("--profile", "qmean", "down", "--remove-orphans")).Code -ne 0) { Fail "Stopping failed (see the messages above)." }
}

function Show-OtherInstance {  # stato, log, verifica: avviso se mostrano il MakPhi di un'altra cartella
    $other = Get-OtherInstance
    if ($other) { Say "  The running MakPhi was started from another folder: $($other.Dir)" Yellow }
}

function Wait-Healthy([int]$port) {
    for ($i = 0; $i -lt 120; $i++) {
        try {
            $r = Invoke-WebRequest -UseBasicParsing -TimeoutSec 3 "http://127.0.0.1:$port/api/health"
            if ($r.StatusCode -eq 200) { return $true }
        } catch { }
        Start-Sleep -Seconds 1
    }
    return $false
}

# ---------------------------------------------------------------------------------------- azioni
function Start-MakPhi {
    Title "MakPhi $Version"
    Ensure-Docker
    New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
    $probe = Join-Path $DataDir ".scrittura"
    try { Set-Content -LiteralPath $probe -Value "ok"; Remove-Item -LiteralPath $probe -Force } catch { Fail "The data folder $DataDir is not writable (is the USB drive write-protected?)." }
    Ensure-EnvFile
    Confirm-SingleInstance "Startup canceled"

    $saved = Read-EnvFile
    if ($script:UniclustChoice -ne $null) {
        # cartella indicata a mano (-UniClust o menu U): vuota = torna alla ricerca automatica
        $saved["UNICLUST_PATH"] = $script:UniclustChoice
        $saved["UNICLUST_MANUAL"] = if ($script:UniclustChoice) { "1" } else { "" }
    }
    $cfg = @{}
    $cfg["MAKPHI_VERSION"] = $Version
    try {
        $dbs = Find-Databases $saved
    } catch {
        # UniClust è facoltativo: un problema nella ricerca non deve impedire l'avvio di MakPhi
        Say "  The UniClust30 search failed ($($_.Exception.Message)): local QMEAN stays off." Yellow
        $dbs = @{ Uniclust = ""; Qmtl = ""; Names = @(); Archives = @(); Manual = $false }
    }
    # MAC della licenza ProSA se vale su questo computer; altrimenti (nessuna licenza o licenza attiva su un altro
    # computer) il MAC locale di questo computer
    $mac = Get-ProsaMac
    $script:ProsaState = ""
    if ($mac -and (Test-ProsaComputer $mac)) { $cfg["MAKPHI_MAC"] = $mac; $cfg["MAKPHI_MAC_FROM_LICENSE"] = "1" }
    elseif ($saved["MAKPHI_MAC"] -and -not $saved["MAKPHI_MAC_FROM_LICENSE"]) { $cfg["MAKPHI_MAC"] = $saved["MAKPHI_MAC"] }
    else { $cfg["MAKPHI_MAC"] = New-LocalMac }

    $port = Get-ValidPort $saved["MAKPHI_PORT"]
    if (-not $port) { $port = 8765 }
    $current = $saved.Clone()
    $current["MAKPHI_VERSION"] = $Version
    foreach ($k in @("UNICLUST_PATH", "QMTL_PATH", "COMPOSE_PROFILES", "MAKPHI_QMEAN_URL")) { $current.Remove($k) }  # il disco può non esserci più
    Write-EnvFile $current  # per interrogare lo stato dei container con la configurazione attuale
    $own = Get-OwnPort $port
    if ($RequestedPort) {
        $port = Get-ValidPort $RequestedPort
        if (-not $port) { Fail "MAKPHI_PORT=$RequestedPort is not a valid port (a number from 1 to 65535)." }
        if ($port -ne $own -and -not (Test-PortFree $port)) {
            Fail "Port $port (MAKPHI_PORT) is already used by another program: close it (to see which one: $PortHint) or choose another port with MAKPHI_PORT."
        }
    } else {
        $free = Find-FreePort $port $own
        if (-not $free) {
            $also = if ($port -lt 8765 -or $port -gt 8800) { "port $port and " } else { "" }   # già nell'intervallo: non si ripete
            Fail ("No free port for MakPhi: ${also}ports 8765 to 8800 are all used by other programs. Close one of them " +
                  "(to see which ones: $PortHint) or choose a free port with MAKPHI_PORT, for instance in PowerShell " +
                  "`$env:MAKPHI_PORT = 9000 (in the Command Prompt: set MAKPHI_PORT=9000) and then $LaunchCmd")
        }
        $port = $free
    }
    $cfg["MAKPHI_PORT"] = "$port"
    if ($dbs.Uniclust) {
        $cfg["UNICLUST_PATH"] = $dbs.Uniclust
        if ($dbs.Manual) { $cfg["UNICLUST_MANUAL"] = "1" }
        $cfg["COMPOSE_PROFILES"] = "qmean"
        $cfg["MAKPHI_QMEAN_URL"] = "http://qmean:8080"
        if ($dbs.Qmtl) { $cfg["QMTL_PATH"] = $dbs.Qmtl }
    }
    Write-EnvFile $cfg

    if (-not (Ensure-Image "makphi:$Version" "makphi-$Version.tar" "makphi")) {
        Fail "The MakPhi image is not available: copy the 'immagini' folder from the original USB drive or connect to the internet."
    }
    Check-Image
    if ($dbs.Uniclust -and -not (Ensure-Image "makphi-qmean:$Version" "makphi-qmean-$Version.tar" "qmean")) {
        Say "  The QMEAN image is not available: local QMEAN stays off." Yellow
        $cfg.Remove("COMPOSE_PROFILES"); $cfg.Remove("UNICLUST_PATH"); $cfg.Remove("QMTL_PATH"); $cfg.Remove("MAKPHI_QMEAN_URL")
        Write-EnvFile $cfg
        $dbs.Uniclust = ""   # il riepilogo non deve dire "QMEAN: locale" (come UNICLUST="" nell'avviatore bash)
    }

    Say "  Starting the containers..." DarkGray
    if (-not $cfg["COMPOSE_PROFILES"]) { Compose @("--profile", "qmean", "rm", "-sf", "qmean") -Quiet | Out-Null }
    if ((Compose @("up", "-d", "--remove-orphans")).Code -ne 0) { Fail "Docker could not start MakPhi (see the messages above)." }
    if (-not (Wait-Healthy $port)) { Fail "MakPhi is not answering: check with $LaunchCmd -Action logs" }

    $url = "http://127.0.0.1:$port"
    Title "MakPhi is ready: $url"
    Say "  Data:        $DataDir"
    if ($dbs.Uniclust -and $cfg["COMPOSE_PROFILES"]) {
        # Docker Desktop vede solo i dischi collegati quando è partito: se la cartella montata è vuota, va riavviato
        $seen = Compose @("exec", "-T", "qmean", "sh", "-c", "ls -A /uniclust_src | head -n 1") -Quiet
        if ($seen.Code -eq 0 -and -not $seen.Output.Trim()) {
            Say "  Docker does not see the UniClust30 disk yet (it was connected after Docker Desktop started)." Yellow
            Say "  Close Docker Desktop from its own menu (Quit), then 'Start MakPhi' again." Yellow
        }
    }
    if ($dbs.Uniclust) {
        $versions = if ($dbs.Names.Count) { ($dbs.Names -join ", ") } else { "?" }
        Say "  QMEAN:       local, $versions in $($dbs.Uniclust)$(if ($dbs.Qmtl) { " + QMTL (QMEANDisCo)" })" Green
        if ($dbs.Names.Count -gt 1) { Say "               version to use: Settings > Databases (the most recent one by default)" DarkGray }
    } elseif ($dbs.Archives.Count) {
        Say "  QMEAN:       found the archive $($dbs.Archives[0]) but it is not extracted: extract it on the disk and press R (Restart)" DarkYellow
    } else {
        Say "  QMEAN:       local is off (no disk with UniClust30/UniRef30 connected; press U to give the folder)" DarkYellow
    }
    switch ($script:ProsaState) {
        "activated" { Say "  ProSA:       license activated on this computer, MAC applied" }
        "this" { Say "  ProSA:       license of this computer, MAC applied" }
        "moved" { Say "  ProSA:       license moved to this computer, MAC applied" }
        "no-id" { Say "  ProSA:       license found, MAC applied (computer not identified: no check)" }
        "other" {
            $hint = if ($NoMenu) { "to move it here: -MoveProsa" } else { "press R to move it here" }
            Say "  ProSA:       license active on another computer, MAC not applied ($hint)" DarkYellow
        }
        default { Say "  ProSA:       no license (it is uploaded from Settings > Licenses)" }
    }
    if (-not $NoBrowser) { Start-Process $url }
    if (-not $NoMenu) { Show-Menu $url }
}

function Show-Menu([string]$url) {
    while ($true) {
        Write-Host ""
        Say "  [A] Open in the browser   [V] Check the tools   [L] Logs   [R] Restart (search the disks again)" White
        Say "  [U] Give the UniClust30/UniRef30 folder   [S] Stop MakPhi and quit" White
        Say "  [C] Close this window (MakPhi keeps running)" White
        $key = Read-Host "  Choice"
        if ($null -eq $key) { return }   # fine dell'input: come C
        switch ($key.Trim().ToUpper()) {
            "A" { Start-Process $url }
            "V" { Compose @("exec", "makphi", "python", "-m", "makphi.selftest") | Out-Null }
            "L" { Compose @("logs", "--tail", "60") | Out-Null }
            "R" { $script:ForceScan = $true; Start-MakPhi; return }
            "U" {
                $choice = Read-UniclustPath
                if ($choice -ne $null) { $script:UniclustChoice = $choice; Start-MakPhi; return }
            }
            "S" { Stop-MakPhi; return }
            "C" { return }
        }
    }
}

function Stop-MakPhi {
    Ensure-EnvFile
    $data = $DataDir
    # MakPhi partito da un'altra copia: si arresta lo stesso (i container sono gli stessi, "Stop MakPhi" non chiede
    # e la cartella di quella copia può non esserci più, per esempio una chiavetta tolta), dicendo quale è
    $other = Get-OtherInstance
    if ($other) {
        Say "  The running MakPhi was started from another folder: $($other.Dir)" Yellow
        $data = if ($other.Data) { $other.Data } else { $other.Dir }
    }
    Say "  Stopping MakPhi (the running computations are interrupted)..." Yellow
    Compose @("--profile", "qmean", "down") | Out-Null
    Say "  MakPhi is stopped. The data stays in $data." Green
}

function Get-ImageIds { return "$(Get-ImageId "makphi:$Version") $(Get-ImageId "makphi-qmean:$Version")" }

function Update-MakPhi {  # azione aggiorna: immagini al codice in programma\, poi riavvio se MakPhi è attivo
    Ensure-Docker
    Ensure-EnvFile
    $saved = Read-EnvFile
    Title "Updating the MakPhi $Version images"
    $running = Test-Running
    $before = Get-ImageIds
    $ok = $true
    if (Test-ImageCurrent "makphi:$Version") {
        Say "  Image makphi:$Version already matches the code in programma\." Green
    } elseif (-not (Update-MakPhiImage)) {
        $ok = $false
    }
    Update-QmeanImage $saved["UNICLUST_PATH"]
    if (-not $running) {
        if ((Get-ImageIds) -ne $before) { Say "  MakPhi is not running: the updated images will be used on the next start." }
    } elseif (-not (Test-StaleRunning)) {
        if ($ok) { Say "  MakPhi is running and already uses the current images: no restart." }
        else { Say "  MakPhi keeps running with the image it had: no restart." }
    } elseif (Get-OtherInstance) {
        # MakPhi di un'altra copia: arrestato (con il consenso) si avvia questa come dal desktop (porta, licenze,
        # UniClust), perché il suo .env.locale può non venire da un avvio
        Confirm-SingleInstance "Restart canceled"
        Start-MakPhi
    } else {
        # stesse impostazioni dell'ultimo avvio (.env.locale): compose ricrea i container con le immagini nuove
        Say "  Restarting MakPhi with the updated images (the running computations are interrupted)..." Yellow
        if ((Compose @("up", "-d", "--remove-orphans")).Code -ne 0) { Fail "Docker could not restart MakPhi (see the messages above)." }
        $port = Get-ValidPort $saved["MAKPHI_PORT"]
        if (-not $port) { $port = 8765 }
        if (-not (Wait-Healthy $port)) { Fail "MakPhi is not answering: check with $LaunchCmd -Action logs" }
        Title "MakPhi is ready: http://127.0.0.1:$port"
    }
    if (-not $ok) { Fail "Image makphi:$Version was not updated (see the messages above)." }
}

function Find-Leftover([string[]]$paths) {  # primo file nei percorsi, esclusi README.md e i file nascosti o di sistema
    # (.DS_Store, ._README.md che macOS crea sulle chiavette exFAT, desktop.ini, Thumbs.db): resti di una copia precedente
    Get-ChildItem -LiteralPath $paths -Recurse -File -Force -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -ne "README.md" -and -not $_.Name.StartsWith(".") -and $_.Name -notin @("desktop.ini", "Thumbs.db") } |
        Select-Object -First 1
}

function Export-Portable {
    if (-not $Destination) {
        if ($NoMenu) { Fail "Give the destination with -Destination." }
        $Destination = Read-Host "  Destination folder (e.g. E:\MakPhi on the USB drive)"
    }
    if (-not $Destination) { Fail "No destination." }
    Ensure-Docker
    New-Item -ItemType Directory -Force -Path $Destination | Out-Null
    $dest = (Resolve-Path -LiteralPath $Destination).Path
    if ($dest.TrimEnd('\') -ieq $Base.TrimEnd('\')) { Fail "The destination is the MakPhi folder itself: choose another one." }
    Title "Preparing the portable copy in $dest"
    Ensure-EnvFile
    # Prima le immagini: se quella di MakPhi non corrisponde al codice in programma\ la si aggiorna, e se non si può
    # la copia si ferma qui (una copia con immagine vecchia e codice nuovo non deve uscire)
    $imgDir = Join-Path $dest "immagini"
    New-Item -ItemType Directory -Force -Path $imgDir | Out-Null
    $images = @(, @("makphi:$Version", "makphi-$Version.tar", "makphi"))
    if (-not $NoQmean) { $images += , @("makphi-qmean:$Version", "makphi-qmean-$Version.tar", "qmean") }
    foreach ($img in $images) {
        if (-not (Ensure-Image $img[0] $img[1] $img[2])) { Say "  Image $($img[0]) is not available: not included." Yellow; continue }
        if ($img[2] -eq "makphi" -and (Test-ImageOutdated $img[0])) {
            Say "  Image $($img[0]) does not match the code in programma\: updating it before saving it." Yellow
            if (-not (Update-MakPhiImage)) { Fail "Image $($img[0]) was not updated: the copy would hold an image different from the code. Copy stopped." }
        }
        Say "  Saving image $($img[0]) (a few minutes)..." DarkGray
        if ((Invoke-Docker @("save", "-o", (Join-Path $imgDir $img[1]), $img[0])).Code -ne 0) { Fail "Saving $($img[0]) failed." }
    }
    # LICENSE e THIRD_PARTY_NOTICES.md: licenza di MakPhi e avvisi (con l'offerta del sorgente) del software nelle immagini
    $files = @("Start MakPhi.bat", "Stop MakPhi.bat", "Start MakPhi.command", "Stop MakPhi.command", "start-makphi.sh",
               "README.md", "READ ME.txt", "LICENSE", "THIRD_PARTY_NOTICES.md", ".gitattributes", ".gitignore")
    foreach ($f in $files) { if (Test-Path -LiteralPath (Join-Path $Base $f)) { Copy-Item -LiteralPath (Join-Path $Base $f) -Destination $dest -Force } }
    # Pacchetti con licenza (PROCHECK, ProSA: vedi docker\vendor\README.md) mai nella copia. vendor\ resta con il
    # README e le sottocartelle vuote perché il Dockerfile la copia (COPY docker/vendor/prosa/ fallisce se manca):
    # senza pacchetti la build prosegue e MakPhi mostra quegli strumenti come "non installato".
    $vendor = Join-Path $Root "docker\vendor"
    $destVendor = Join-Path $dest "programma\docker\vendor"
    $dirs = @{ "Guida" = @(); "programma" = @("__pycache__", ".pytest_cache", "node_modules", "dist", $vendor) }
    foreach ($d in $dirs.Keys) {
        $rcArgs = @((Join-Path $Base $d), (Join-Path $dest $d), "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP")
        if ($dirs[$d].Count) { $rcArgs += "/XD"; $rcArgs += $dirs[$d] }
        robocopy @rcArgs | Out-Null
        if ($LASTEXITCODE -ge 8) { Fail "Copying $d failed." }
    }
    foreach ($sub in @("procheck", "prosa")) { New-Item -ItemType Directory -Force -Path (Join-Path $destVendor $sub) | Out-Null }
    if (Test-Path -LiteralPath (Join-Path $vendor "README.md")) { Copy-Item -LiteralPath (Join-Path $vendor "README.md") -Destination $destVendor -Force }
    # Chiavi di licenza, posta.env (password SMTP) e chiave d'accesso del server: solo con -WithLicenses
    if (-not $NoData -and (Test-Path -LiteralPath $DataDir)) {
        $rcArgs = @($DataDir, (Join-Path $dest "data"), "/E", "/NFL", "/NDL", "/NJH", "/NJS", "/NP", "/XD", ".scratch", ".localcache")
        if ($WithLicenses) {
            Say "  Copying the data (projects, results, licenses, database)..." DarkGray
        } else {
            Say "  Copying the data (projects, results, database; without licenses and access key)..." DarkGray
            $rcArgs += @((Join-Path $DataDir "licenses"), "/XF", (Join-Path $DataDir "access_key"))
        }
        robocopy @rcArgs | Out-Null
        if ($LASTEXITCODE -ge 8) { Fail "Copying the data failed." }
    }
    # resti di una copia fatta con una versione precedente, che copiava pacchetti e chiavi: si segnalano, non si cancellano
    $left = @()
    if (Find-Leftover @($destVendor)) { $left += "licensed packages in programma\docker\vendor" }
    if (-not $WithLicenses -and (Find-Leftover @((Join-Path $dest "data\licenses"), (Join-Path $dest "data\access_key")))) {
        $left += "licenses or access key in data"
    }
    Title "The portable copy is ready: $dest"
    Say "  The destination computer only needs Docker (Docker Desktop or a program providing the docker and docker compose commands):"
    Say "  double-click 'Start MakPhi'."
    if ($NoData -or -not (Test-Path -LiteralPath $DataDir)) {
        Say "  Data and licenses not copied: on the destination computer the licenses are entered in Settings > Licenses." Yellow
    } elseif ($WithLicenses) {
        Say "  The copy holds license keys and personal passwords (data\licenses, data\access_key): do not give it to anyone." Yellow
    } else {
        Say "  Licenses not copied: on the destination computer they are entered in Settings > Licenses (MODELLER, ProSA)" Yellow
        Say "  and posta.env, if needed, has to be created again in data\licenses. To include them redo the copy with -WithLicenses." Yellow
    }
    if ($left.Count) { Say "  Files of an earlier copy are left in the destination ($($left -join ', ')): delete them if the copy goes to someone else." Yellow }
    Say "  The images in 'immagini' contain MODELLER and, if installed, PROCHECK and ProSA II: the copy is for personal" Yellow
    Say "  use (or for the group, if the licenses allow it) and is not to be redistributed." Yellow
}

switch ($Action) {
    "start" { Start-MakPhi }
    "stop" { Stop-MakPhi }
    "status" { Ensure-EnvFile; Show-OtherInstance; Compose @("--profile", "qmean", "ps") | Out-Null }
    "logs" { Ensure-EnvFile; Show-OtherInstance; Compose @("logs", "--tail", "200") | Out-Null }
    "check" { Ensure-EnvFile; Show-OtherInstance; Compose @("exec", "makphi", "python", "-m", "makphi.selftest") | Out-Null }
    "prepare" { Export-Portable }
    "update" { Update-MakPhi }
}
