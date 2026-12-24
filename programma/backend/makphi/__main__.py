"""Avvio: `python -m makphi [--port 8765] [--host 127.0.0.1] [--no-browser]`.

Comandi: `python -m makphi rerun <pacchetto.zip> [--data <cartella>]` (riesecuzione di un pacchetto di
riproducibilità, makphi/cli.py)."""

from __future__ import annotations

import argparse
import os
import sys
import threading
import time
import webbrowser


def main() -> None:
    if len(sys.argv) > 1 and sys.argv[1] == "rerun":  # comando, non avvio del server
        from .cli import rerun_main

        sys.exit(rerun_main(sys.argv[2:]))
    parser = argparse.ArgumentParser(prog="makphi", description="MakPhi - homology modeling",
                                     epilog="Commands: rerun <package.zip> [--data <folder>] reruns a reproducibility "
                                            "package and compares the results.")
    parser.add_argument("--host", default=os.environ.get("MAKPHI_HOST", "127.0.0.1"),
                        help="Listening address (default 127.0.0.1: this computer only)")
    parser.add_argument("--port", type=int, default=int(os.environ.get("MAKPHI_PORT", "8765")))
    parser.add_argument("--data-dir", help="Data folder (default: <installation>/data)")
    parser.add_argument("--no-browser", action="store_true", help="Do not open the browser at startup")
    args = parser.parse_args()

    if args.data_dir:
        os.environ["MAKPHI_DATA_DIR"] = os.path.abspath(args.data_dir)
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    import uvicorn

    from . import __version__
    from .app import create_app

    app = create_app()
    config = uvicorn.Config(app, host=args.host, port=args.port, log_level="warning")
    server = uvicorn.Server(config)
    url = f"http://{'127.0.0.1' if args.host in ('0.0.0.0', '::') else args.host}:{args.port}"

    def announce() -> None:
        while not server.started:
            time.sleep(0.1)
        app.state.core.server = server
        print(f"\n  MakPhi v{__version__} running at {url}\n  Data: {app.state.core.paths.data}\n  Press Ctrl+C to "
              "stop.\n", flush=True)
        if not args.no_browser:
            webbrowser.open(url)

    threading.Thread(target=announce, daemon=True).start()
    server.run()
    if not server.started:  # avvio non riuscito (es. chiave d'accesso troppo corta): esce con errore come uvicorn.run
        sys.exit(3)


if __name__ == "__main__":
    main()
