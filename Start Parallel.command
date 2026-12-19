#!/usr/bin/env python3
"""Finder launcher for Parallel on macOS."""

import os
import re
import subprocess
from http.client import HTTPConnection, HTTPException
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = 8240
URL = f"http://localhost:{PORT}/"


class Handler(SimpleHTTPRequestHandler):
    def log_request(self, *args):
        pass

    def send_header(self, keyword, value):
        if keyword.lower() == "content-type" and value.startswith("video/"):
            super().send_header("Accept-Ranges", "bytes")
        super().send_header(keyword, value)

    def do_GET(self):
        # Safari and other media players request one slice at a time when
        # joining Camera 12 midway through a song. Stream only that slice.
        path = self.translate_path(self.path)
        content_type = self.guess_type(path)
        match = re.fullmatch(r"bytes=([0-9]{0,20})-([0-9]{0,20})",
                             self.headers.get("Range", "").strip(), re.I)
        if (not match or not any(match.groups()) or not content_type.startswith("video/")
                or "If-Modified-Since" in self.headers or not os.path.isfile(path)):
            return super().do_GET()

        try:
            source = open(path, "rb")
        except OSError:
            return super().do_GET()
        with source:
            stat = os.fstat(source.fileno())
            size = stat.st_size
            modified = self.date_time_string(stat.st_mtime)
            if self.headers.get("If-Range", modified) != modified:
                return super().do_GET()
            first, last = match.groups()
            start = int(first) if first else max(0, size - int(last))
            end = min(size - 1, int(last)) if first and last else size - 1
            if start > end:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return

            remaining = end - start + 1
            source.seek(start)
            self.send_response(206)
            self.send_header("Content-Type", content_type)
            self.send_header("Last-Modified", modified)
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            self.send_header("Content-Length", str(remaining))
            self.end_headers()
            while remaining:
                chunk = source.read(min(remaining, 64 * 1024))
                if not chunk:
                    break
                try:
                    self.wfile.write(chunk)
                except (BrokenPipeError, ConnectionResetError):
                    break  # The browser sought to another position.
                remaining -= len(chunk)


def already_running():
    connection = HTTPConnection("localhost", PORT, timeout=2)
    try:
        connection.request("GET", "/")
        response = connection.getresponse()
        title = next(line.strip() for line in Path("index.html").read_bytes().splitlines()
                     if b"<title>" in line)
        if response.status == 200 and title in response.read(16384):
            return True
    except ConnectionRefusedError:
        return False
    except (OSError, HTTPException):
        pass
    finally:
        connection.close()
    raise SystemExit(f"Could not verify Parallel on port {PORT}. Close the other service and try again.")


def open_browser():
    if subprocess.call(["/usr/bin/open", URL]):
        print(f"Open {URL} in your browser.")


def main():
    os.chdir(Path(__file__).resolve().parent)
    if already_running():
        open_browser()
        return
    try:
        server = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError as error:
        raise SystemExit(f"Could not start Parallel on port {PORT}. {error}")
    with server:
        print(f"Parallel is running at {URL}")
        print("Leave this window open. Press Control-C to stop.")
        open_browser()
        server.serve_forever()


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nParallel stopped.")
