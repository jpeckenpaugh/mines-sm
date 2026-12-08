#!/usr/bin/env python3
"""Serve the browser harness locally and open it in a browser.

Uses only the standard library, so it runs on the pinned Python 3.12 with no
extra packages. A container cannot launch the host's browser, so inside Docker
the `play` service serves the same page at http://localhost:8080 instead.

    python3 scripts/serve.py                 # http://localhost:8080, opens browser
    python3 scripts/serve.py --port 9000 --no-open
"""

from __future__ import annotations

import argparse
import functools
import http.server
import pathlib
import threading
import webbrowser

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = ROOT / "web"


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8080)
    parser.add_argument("--bind", default="127.0.0.1")
    parser.add_argument("--no-open", action="store_true", help="do not launch a browser")
    args = parser.parse_args()

    handler = functools.partial(
        http.server.SimpleHTTPRequestHandler, directory=str(SITE)
    )
    server = http.server.ThreadingHTTPServer((args.bind, args.port), handler)
    url = f"http://localhost:{args.port}/"

    print(f"serving {SITE} at {url} (Ctrl+C to stop)")
    if not args.no_open:
        threading.Timer(0.4, webbrowser.open, args=(url,)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nstopped")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
