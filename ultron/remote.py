"""Ultron Link: the user's iPhone / Android phone talks to Ultron over the home Wi-Fi.

* HTTPS server on the local network (self-signed certificate, so the phone browser may
  use the camera). The phone opens the page from a QR code that contains a secret token;
  nothing works without that token.
* The phone page can chat with Ultron, see the PC screen, and use the phone CAMERA for
  hand tracking (MediaPipe runs on the phone): the hand moves the PC mouse (pinch = grab /
  drag, so it rotates and moves 3D objects in any 3D program) or drives Ultron's own
  holographic 3D scene.
* A second plain-HTTP listener on 127.0.0.1 only serves the same libraries and a hand-data
  stream to Ultron's own window.
All big libraries are downloaded once by the PC into models/web and served from there,
so the phone does not need access to Google or CDNs.
"""
from __future__ import annotations

import asyncio
import base64
import datetime
import ipaddress
import json
import math
import mimetypes
import secrets
import socket
import threading
import time
from pathlib import Path

APP_DIR = Path(__file__).resolve().parent.parent
WEB_DIR = APP_DIR / "models" / "web"
UI_DIR = APP_DIR / "ui"
PHONE_PORT = 8443
LOCAL_PORT = 8766
MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/"
ASSETS = {
    "vision_bundle.mjs": MP + "vision_bundle.mjs",
    "wasm/vision_wasm_internal.js": MP + "wasm/vision_wasm_internal.js",
    "wasm/vision_wasm_internal.wasm": MP + "wasm/vision_wasm_internal.wasm",
    "hand_landmarker.task": "https://storage.googleapis.com/mediapipe-models/hand_landmarker/"
                            "hand_landmarker/float16/latest/hand_landmarker.task",
    "three.module.js": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.module.js",
    "three.core.js": "https://cdn.jsdelivr.net/npm/three@0.187.0/build/three.core.js",
}
mimetypes.add_type("application/javascript", ".mjs")
mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("application/wasm", ".wasm")


def lan_ip() -> str:
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))  # no packet is sent; just picks the LAN interface
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def _dist(a, b) -> float:
    return math.dist(a[:3] if len(a) > 2 else a, b[:3] if len(b) > 2 else b)


class OneEuro:
    """One Euro filter: very smooth when the hand is still, fast when it moves (no lag, no shake)."""

    def __init__(self, min_cutoff: float = 1.2, beta: float = 0.02, d_cutoff: float = 1.0):
        self.min_cutoff, self.beta, self.d_cutoff = min_cutoff, beta, d_cutoff
        self.x = self.dx = None
        self.t = 0.0

    @staticmethod
    def _alpha(cutoff: float, dt: float) -> float:
        tau = 1.0 / (2 * math.pi * cutoff)
        return 1.0 / (1.0 + tau / dt)

    def __call__(self, x: float, t: float) -> float:
        if self.x is None:
            self.x, self.dx, self.t = x, 0.0, t
            return x
        dt = max(1e-3, t - self.t)
        self.t = t
        dx = (x - self.x) / dt
        self.dx += self._alpha(self.d_cutoff, dt) * (dx - self.dx)
        cutoff = self.min_cutoff + self.beta * abs(self.dx)
        self.x += self._alpha(cutoff, dt) * (x - self.x)
        return self.x


def _extended(lm, tip: int, pip: int) -> bool:
    """A finger is straight when its tip is farther from the wrist than its middle joint."""
    return _dist(lm[tip], lm[0]) > _dist(lm[pip], lm[0]) * 1.12


class HandMouse:
    """Hand -> PC mouse.
    * Cursor follows the PALM (not the fingertips), so pinching does not move it.
    * Pinch thumb+index = left button (quick pinch = click, two quick = double click, hold = drag).
    * Pinch thumb+middle = right button.
    * Index + middle finger up (others folded), move up/down = scroll.
    * The cursor freezes for a moment when a pinch starts, so clicks land where you aimed.
    * Hand lost for 0.4 s = everything is let go."""

    FREEZE = 0.18

    def __init__(self):
        self.fx, self.fy = OneEuro(), OneEuro()
        self.x = self.y = None
        self.left = self.right = False
        self.seen = 0.0
        self.frozen_until = 0.0
        self.down_frames = {"left": 0, "right": 0}
        self.scroll_y = None
        self.gesture = "move"

    def update(self, lm: list):
        from . import control
        now = time.time()
        try:
            size = _dist(lm[0], lm[9]) or 1e-3
            pin_i = _dist(lm[4], lm[8]) / size
            pin_m = _dist(lm[4], lm[12]) / size
            # palm centre: stays put while the fingers pinch
            px = sum(lm[k][0] for k in (0, 5, 9, 13, 17)) / 5
            py = sum(lm[k][1] for k in (0, 5, 9, 13, 17)) / 5
            tx = max(0.0, min(1.0, (px - 0.2) / 0.6)) * 1000
            ty = max(0.0, min(1.0, (py - 0.2) / 0.6)) * 1000
            sx, sy = self.fx(tx, now), self.fy(ty, now)
            control.check_stop()

            two_up = (_extended(lm, 8, 6) and _extended(lm, 12, 10)
                      and not _extended(lm, 16, 14) and not _extended(lm, 20, 18) and pin_i > 0.45)
            if two_up and not (self.left or self.right):
                self.gesture = "scroll"
                if self.scroll_y is not None:
                    notches = int((self.scroll_y - py) * 40)
                    if notches:
                        control._send(control._mouse(control.WHEEL, data=notches * 120))
                        self.scroll_y = py
                else:
                    self.scroll_y = py
                self.seen = now
                return
            self.scroll_y = None

            for button, pin in (("left", pin_i), ("right", pin_m)):
                held = getattr(self, button)
                other = self.right if button == "left" else self.left
                if not held and not other:
                    self.down_frames[button] = self.down_frames[button] + 1 if pin < 0.30 else 0
                    if self.down_frames[button] >= 2:          # 2 frames in a row: not a flicker
                        self.frozen_until = now + self.FREEZE
                        control._send(control._abs(self.x if self.x is not None else sx,
                                                   self.y if self.y is not None else sy))
                        control.button_down(button)
                        setattr(self, button, True)
                elif held and pin > 0.48:
                    control.button_up(button)
                    setattr(self, button, False)
                    self.down_frames[button] = 0
                    self.frozen_until = now + 0.08               # release where you clicked
            self.gesture = "drag" if (self.left or self.right) else "move"
            if now >= self.frozen_until:
                self.x, self.y = sx, sy
                control._send(control._abs(sx, sy))
            self.seen = now
        except control.Stopped:
            self.release()

    def release(self):
        from . import control
        if self.left:
            control.button_up("left")
        if self.right:
            control.button_up("right")
        self.left = self.right = False
        self.down_frames = {"left": 0, "right": 0}
        self.scroll_y = None
        self.x = self.y = None
        self.fx, self.fy = OneEuro(), OneEuro()


class Remote:
    def __init__(self, settings: dict, save_settings, on_chat, on_event=None):
        self.settings = settings
        self._save = save_settings
        self._on_chat = on_chat            # (text) -> reply text (blocking)
        self._on_event = on_event or (lambda *a: None)   # (kind, data) for the UI
        self._loop = None
        self._thread = None
        self.phones: set = set()
        self.ui_socks: set = set()
        self.mouse = HandMouse()
        self.mode = "mouse"
        self.assets_state = "unknown"      # unknown | downloading | ready | failed
        self.error = ""
        if not settings.get("remote_token"):
            settings["remote_token"] = secrets.token_urlsafe(12)
            save_settings()

    # ------------------------------------------------------------ public
    @property
    def token(self) -> str:
        return self.settings["remote_token"]

    @property
    def url(self) -> str:
        return f"https://{lan_ip()}:{PHONE_PORT}/?k={self.token}"

    def running(self) -> bool:
        return bool(self._thread and self._thread.is_alive())

    def start(self):
        if self.running():
            return
        self._thread = threading.Thread(target=self._run, daemon=True, name="ultron-link")
        self._thread.start()
        threading.Thread(target=self.ensure_assets, daemon=True).start()

    def info(self) -> dict:
        import segno
        url = self.url
        qr = segno.make(url, error="m").svg_data_uri(scale=6, dark="#ff3030", light="#07080b", border=2)
        return {"url": url, "qr": qr, "running": self.running(), "phones": len(self.phones),
                "assets": self.assets_state, "error": self.error, "mode": self.mode}

    def new_token(self):
        self.settings["remote_token"] = secrets.token_urlsafe(12)
        self._save()
        for ws in list(self.phones):  # old links stop working right away
            self._call(ws.close())

    # ------------------------------------------------------------ assets
    def ensure_assets(self):
        import requests
        missing = [n for n in ASSETS if not (WEB_DIR / n).exists()]
        if not missing:
            self.assets_state = "ready"
            return
        self.assets_state = "downloading"
        try:
            for name in missing:
                dest = WEB_DIR / name
                dest.parent.mkdir(parents=True, exist_ok=True)
                tmp = dest.with_suffix(dest.suffix + ".part")
                with requests.get(ASSETS[name], stream=True, timeout=60) as r:
                    r.raise_for_status()
                    with open(tmp, "wb") as f:
                        for chunk in r.iter_content(1 << 16):
                            f.write(chunk)
                tmp.replace(dest)
            self.assets_state = "ready"
        except Exception as e:
            self.assets_state = "failed"
            self.error = f"Could not download hand-tracking files: {e}"
            print("ultron link:", self.error)

    # ------------------------------------------------------------ certificate
    def _cert(self) -> tuple[Path, Path]:
        from cryptography import x509
        from cryptography.hazmat.primitives import hashes, serialization
        from cryptography.hazmat.primitives.asymmetric import ec
        from cryptography.x509.oid import NameOID
        ip = lan_ip()
        crt, key, stamp = WEB_DIR / "link-cert.pem", WEB_DIR / "link-key.pem", WEB_DIR / "link-ip.txt"
        if crt.exists() and key.exists() and stamp.exists() and stamp.read_text() == ip:
            return crt, key
        WEB_DIR.mkdir(parents=True, exist_ok=True)
        k = ec.generate_private_key(ec.SECP256R1())
        name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "Ultron Link")])
        now = datetime.datetime.now(datetime.timezone.utc)
        alt = [x509.IPAddress(ipaddress.ip_address(ip)), x509.IPAddress(ipaddress.ip_address("127.0.0.1")),
               x509.DNSName("localhost")]
        cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(k.public_key())
                .serial_number(x509.random_serial_number()).not_valid_before(now - datetime.timedelta(days=1))
                .not_valid_after(now + datetime.timedelta(days=800))
                .add_extension(x509.SubjectAlternativeName(alt), critical=False)
                .sign(k, hashes.SHA256()))
        key.write_bytes(k.private_bytes(serialization.Encoding.PEM, serialization.PrivateFormat.PKCS8,
                                        serialization.NoEncryption()))
        crt.write_bytes(cert.public_bytes(serialization.Encoding.PEM))
        stamp.write_text(ip)
        return crt, key

    # ------------------------------------------------------------ server
    def _call(self, coro):
        if self._loop:
            asyncio.run_coroutine_threadsafe(coro, self._loop)

    def _run(self):
        try:
            self._loop = asyncio.new_event_loop()
            asyncio.set_event_loop(self._loop)
            self._loop.run_until_complete(self._serve())
            self._loop.run_forever()
        except Exception as e:
            self.error = f"Ultron Link could not start: {e}"
            print(self.error)

    async def _serve(self):
        import ssl
        from aiohttp import web

        def app(phone: bool):
            a = web.Application(client_max_size=8 << 20)
            a.router.add_get("/web/{path:.+}", self._static)
            if phone:
                a.router.add_get("/", self._page)
                a.router.add_get("/ws", self._phone_ws)
            else:
                a.router.add_get("/ui", self._ui_ws)
            return a

        crt, key = self._cert()
        ctx = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
        ctx.load_cert_chain(str(crt), str(key))
        for application, host, port, sctx in ((app(True), "0.0.0.0", PHONE_PORT, ctx),
                                               (app(False), "127.0.0.1", LOCAL_PORT, None)):
            runner = web.AppRunner(application, access_log=None)
            await runner.setup()
            await web.TCPSite(runner, host, port, ssl_context=sctx).start()
        asyncio.ensure_future(self._watchdog())

    async def _watchdog(self):
        while True:  # hand left the camera / phone stopped sending: never keep a button pressed
            await asyncio.sleep(0.2)
            if (self.mouse.left or self.mouse.right) and time.time() - self.mouse.seen > 0.4:
                self.mouse.release()

    def _authorized(self, request) -> bool:
        k = request.query.get("k", "")
        return bool(k) and secrets.compare_digest(k, self.token)

    async def _static(self, request):
        from aiohttp import web
        rel = request.match_info["path"]
        base = WEB_DIR.resolve()
        path = (base / rel).resolve()
        if base not in path.parents or not path.is_file() or path.name.startswith("link-"):
            raise web.HTTPNotFound()
        return web.FileResponse(path, headers={"Cache-Control": "max-age=86400",
                                               "Access-Control-Allow-Origin": "*"})

    async def _page(self, request):
        from aiohttp import web
        if not self._authorized(request):
            return web.Response(status=403, text="Ultron Link: scan the QR code shown in Ultron on your PC.")
        return web.FileResponse(UI_DIR / "phone.html", headers={"Cache-Control": "no-store"})

    async def _phone_ws(self, request):
        from aiohttp import web
        if not self._authorized(request):
            raise web.HTTPForbidden()
        ws = web.WebSocketResponse(heartbeat=20, max_msg_size=4 << 20)
        await ws.prepare(request)
        self.phones.add(ws)
        self._on_event("phones", len(self.phones))
        await ws.send_json({"t": "hello", "assets": self.assets_state, "mode": self.mode})
        try:
            async for msg in ws:
                if msg.type != web.WSMsgType.TEXT:
                    continue
                try:
                    m = json.loads(msg.data)
                except ValueError:
                    continue
                await self._handle(ws, m)
        finally:
            self.phones.discard(ws)
            self.mouse.release()
            self._on_event("phones", len(self.phones))
            await self._to_ui({"t": "hands", "hands": []})
        return ws

    async def _handle(self, ws, m: dict):
        t = m.get("t")
        if t == "hands":
            hands = m.get("hands") or []
            self.mode = m.get("mode") if m.get("mode") in ("scene", "gesture") else "mouse"
            if self.mode == "mouse":
                if hands:
                    self.mouse.update(hands[0]["lm"])
                else:
                    self.mouse.release()
            else:
                self.mouse.release()
            await self._to_ui({"t": "hands", "hands": hands, "mode": self.mode})
        elif t == "chat":
            text = str(m.get("text", ""))[:4000].strip()
            if text:
                reply = await asyncio.get_running_loop().run_in_executor(None, self._on_chat, text)
                await ws.send_json({"t": "reply", "text": reply or ""})
        elif t == "screen":
            from . import control
            jpg, _, _ = await asyncio.get_running_loop().run_in_executor(None, lambda: control.screenshot(1100))
            await ws.send_json({"t": "screen", "jpg": base64.b64encode(jpg).decode()})
        elif t == "status":
            await ws.send_json({"t": "status", "assets": self.assets_state, "error": self.error})

    async def _to_ui(self, data: dict):
        if not self.ui_socks:
            return
        txt = json.dumps(data)
        for ws in list(self.ui_socks):
            try:
                await ws.send_str(txt)
            except Exception:
                self.ui_socks.discard(ws)

    async def _ui_ws(self, request):
        from aiohttp import web
        ws = web.WebSocketResponse(heartbeat=20)
        await ws.prepare(request)
        self.ui_socks.add(ws)
        try:
            async for _ in ws:
                pass
        finally:
            self.ui_socks.discard(ws)
        return ws
