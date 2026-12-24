#!/bin/bash
# Avvio di MakPhi su Linux (serve Docker). Arresto: ./start-makphi.sh stop
# Su un server: ./start-makphi.sh server
cd "$(dirname "$0")" || exit 1
exec bash programma/launcher/makphi.sh "$@"
