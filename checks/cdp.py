"""A small DevTools driver: a throwaway Chrome, with its own profile, on a random port.
Set CHROME to the browser's path if it is not where Windows installs it."""
import atexit
import base64
import json
import os
import pathlib
import re
import shutil
import subprocess
import tempfile
import time
import urllib.request

import websocket


def owner_token():
    """The hash in gl/debug-key.js, which is what a tab keeps once the owner has given the passphrase (gl/gate.js): the checks are the owner, and open the switches of the address."""
    try:
        m = re.search(r'hash: "([0-9a-f]+)"', (pathlib.Path(__file__).resolve().parent.parent / "gl" / "debug-key.js").read_text(encoding="utf-8"))
    except OSError:
        m = None
    return m.group(1) if m else ""


CHROME = os.environ.get("CHROME", r"C:\Program Files\Google\Chrome\Application\chrome.exe")


class Browser:
    def __init__(self, width=1300, height=900, headless=True, flags=(), owner=True):
        self.profile = tempfile.mkdtemp(prefix="cdp-")
        self.proc = None
        self.owner = owner
        atexit.register(self.close)  # (a check that crashes still takes its profile away)
        try:
            self._start(width, height, headless, flags)
        except BaseException:
            self.close()
            raise

    def _start(self, width, height, headless, flags):
        args = [CHROME, "--remote-debugging-port=0", f"--user-data-dir={self.profile}",
                "--no-first-run", "--no-default-browser-check", f"--window-size={width},{height}",
                # keep painting when the window opens behind another one
                "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding",
                "--disable-background-timer-throttling"]
        if headless:
            args.append("--headless=new")
        self.proc = subprocess.Popen(args + list(flags) + ["about:blank"])
        port_file = pathlib.Path(self.profile) / "DevToolsActivePort"
        for _ in range(100):
            try:
                if port_file.exists() and port_file.read_text().strip():
                    break
            except PermissionError:  # Chrome is still writing it
                pass
            time.sleep(0.1)
        port = port_file.read_text().split()[0]
        targets = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json"))
        page = next(t for t in targets if t["type"] == "page")
        self.ws = websocket.create_connection(page["webSocketDebuggerUrl"], suppress_origin=True)
        self.n = 0
        self.call("Page.enable")
        self.call("Runtime.enable")
        # the scene is the room (room-gl.js) and Willy comes with it: the checks that look at the room alone leave him out (room-willy = 0; an address with ?willy comes first, as in the checks of his)
        # (and the owner, unless a check says it is a reader: the switches of the address work only for the owner, gl/gate.js)
        token = owner_token() if self.owner else ""
        self.call("Page.addScriptToEvaluateOnNewDocument", source="try { localStorage.setItem('room-willy', '0'); " + (f"sessionStorage.setItem('debug-ok', '{token}'); " if token else "") + "} catch (e) {}")

    def call(self, method, **params):
        self.n += 1
        self.ws.send(json.dumps({"id": self.n, "method": method, "params": params}))
        while True:
            m = json.loads(self.ws.recv())
            if m.get("id") == self.n:
                if "error" in m:
                    raise RuntimeError(m["error"])
                return m.get("result", {})

    def media(self, **features):
        self.call("Emulation.setEmulatedMedia",
                  features=[{"name": k.replace("_", "-"), "value": v} for k, v in features.items()])

    def size(self, w, h, mobile=False):
        self.call("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=1, mobile=mobile)

    def nav(self, url, wait=1.5):
        self.call("Page.navigate", url=url)
        time.sleep(wait)

    def js(self, expr):
        r = self.call("Runtime.evaluate", expression=expr, awaitPromise=True, returnByValue=True)
        if "exceptionDetails" in r:
            raise RuntimeError(r["exceptionDetails"])
        return r["result"].get("value")

    def shot(self, path):
        data = self.call("Page.captureScreenshot", format="png")["data"]
        pathlib.Path(path).write_bytes(base64.b64decode(data))

    def close(self):
        """Closes Chrome and deletes its profile (tens of MB each; they piled up in %TEMP%). Safe to call twice."""
        try:
            ws = getattr(self, "ws", None)
            if ws:
                ws.close()
        finally:
            if self.proc:
                if os.name == "nt":
                    subprocess.run(["taskkill", "/F", "/T", "/PID", str(self.proc.pid)], capture_output=True)
                else:
                    self.proc.kill()
                self.proc = None
            # (Chrome holds its files for a moment after it is killed, on Windows)
            for _ in range(20):
                shutil.rmtree(self.profile, ignore_errors=True)
                if not os.path.exists(self.profile):
                    break
                time.sleep(0.25)

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        self.close()
