"""ULTRON desktop assistant - window + bridge between the UI and the brain."""
from __future__ import annotations

import json
import os
import sys
import threading
import time
import uuid
from pathlib import Path

import webview
from dotenv import load_dotenv

APP_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(APP_DIR))

# Started with pythonw (no console): keep errors in ultron.log for troubleshooting.
if sys.stdout is None or sys.stderr is None:
    _log = open(APP_DIR / "ultron.log", "w", encoding="utf-8", buffering=1)
    sys.stdout = sys.stderr = _log

from ultron import attachments, tools  # noqa: E402
from ultron.brain import Brain  # noqa: E402
from ultron.gemini_brain import GeminiBrain  # noqa: E402
from ultron.listener import AlwaysListener  # noqa: E402
from ultron.openrouter_brain import OpenRouterBrain  # noqa: E402
from ultron.protect import Protocol
from ultron.remote import Remote  # noqa: E402
from ultron.phone import PhoneLink, watch_health  # noqa: E402
from ultron.voice import DEFAULT_VOICE, VOICES, Ears, Voice  # noqa: E402

ENV_FILE = APP_DIR / ".env"
SETTINGS_FILE = APP_DIR / "settings.json"
DEFAULTS = {"provider": "gemini", "voice": DEFAULT_VOICE, "robot": 0.55, "depth": 22, "always_listen": False, "speak": True, "effort": "low", "language": "en", "voice_engine": "offline", "telegram_chat": 0, "confirm": "always", "openrouter_model": ""}

load_dotenv(ENV_FILE, override=True)
STARTUP_FILE = Path(os.environ.get("APPDATA", "")) / "Microsoft/Windows/Start Menu/Programs/Startup/Ultron.cmd"


def load_settings() -> dict:
    s = dict(DEFAULTS)
    try:
        s.update(json.loads(SETTINGS_FILE.read_text(encoding="utf-8")))
    except (OSError, ValueError):
        pass
    return s


PROXY_VARS = ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy")
_proxy_set = {"on": False}


def apply_proxy(url: str):
    """Send Ultron's own internet requests (AI, Telegram, downloads) through a proxy / VPN port.
    Only this program is affected, not the rest of the PC."""
    url = (url or "").strip()
    if _proxy_set["on"] or url:
        for v in PROXY_VARS:
            os.environ.pop(v, None)
    _proxy_set["on"] = bool(url)
    if url:
        for v in PROXY_VARS:
            os.environ[v] = url
        os.environ["NO_PROXY"] = os.environ["no_proxy"] = "localhost,127.0.0.1,::1"


def check_proxy(url: str) -> str:
    """'' if the proxy address looks right, else an explanation."""
    from urllib.parse import urlparse
    u = urlparse(url)
    if u.scheme not in ("http", "https", "socks5", "socks5h") or not u.hostname or not u.port:
        return ("The proxy should look like http://127.0.0.1:10809 or socks5://127.0.0.1:10808 "
                "(the address and port your VPN app shows).")
    return ""


apply_proxy(os.environ.get("ULTRON_PROXY", ""))


def _release_keys():
    """Never leave a game key or mouse button stuck down after a task."""
    try:
        from ultron import control
        control.release_all()
    except Exception as e:
        print("release keys failed:", e)


def save_key(key: str, name: str = "ANTHROPIC_API_KEY"):
    lines = []
    if ENV_FILE.exists():
        lines = [ln for ln in ENV_FILE.read_text(encoding="utf-8").splitlines()
                 if not ln.strip().startswith(name)]
    lines.append(f"{name}={key}")
    ENV_FILE.write_text("\n".join(lines) + "\n", encoding="utf-8")
    os.environ[name] = key


class UIBridge:
    """Called from worker threads; pushes updates into the web page."""

    def __init__(self):
        self._window = None
        self._pending: dict[str, tuple[threading.Event, list]] = {}
        self.phone = None          # PhoneLink
        self.phone_turn = False    # True while answering a message from the phone

    def _js(self, fn: str, *args):
        if self._window is not None:
            payload = ",".join(json.dumps(a) for a in args)
            try:
                self._window.evaluate_js(f"window.ultron && ultron.{fn}({payload})")
            except Exception as e:
                print("UI update failed:", e)

    def thinking(self, on: bool): self._js("setThinking", on)
    def begin_reply(self): self._js("beginReply")
    def delta(self, text: str): self._js("delta", text)
    def tool(self, label: str, detail: str): self._js("toolLine", label, detail)
    def notice(self, text: str): self._js("notice", text)
    def error(self, text: str): self._js("error", text)
    def speaking(self, on: bool): self._js("setSpeaking", on)
    def status(self, text: str): self._js("status", text)

    def confirm(self, tool_name: str, action: str) -> bool:
        cid = uuid.uuid4().hex
        ev, box = threading.Event(), [False]
        self._pending[cid] = (ev, box)
        self._js("askConfirm", cid, tool_name, action)
        from_phone = self.phone_turn and self.phone is not None and self.phone.linked
        if from_phone:
            self.phone.ask(cid, tool_name, action)
        if not ev.wait(600 if from_phone else None):  # nobody answered on the phone: deny
            box[0] = False
        self._pending.pop(cid, None)
        return box[0]

    def answer(self, cid: str, ok: bool):
        if cid in self._pending:
            ev, box = self._pending[cid]
            box[0] = bool(ok)
            ev.set()

    def deny_all(self):
        for cid in list(self._pending):
            self.answer(cid, False)


class Api:
    """Methods callable from JavaScript as window.pywebview.api.<name>()."""

    def __init__(self):
        self._settings = load_settings()
        self._ui = UIBridge()
        self._brains = {"claude": Brain(self._ui, self._settings),
                        "gemini": GeminiBrain(self._ui, self._settings),
                        "openrouter": OpenRouterBrain(self._ui, self._settings)}
        self._voice = Voice(on_state=self._on_speaking)
        self._ears = Ears("base")
        self._listener = AlwaysListener(self._ears, self._heard_command, self._heard_wake,
                                        self._listen_state, lambda: self._settings.get("language") or None)
        self._wake_pending = False
        self._ptt = False
        self._turn_lock = threading.Lock()
        self._phone = PhoneLink(self._settings, self._save_settings_file, self._phone_message,
                                self._ui.answer, self.stop)
        self._ui.phone = self._phone
        self._protect = Protocol(self._settings, self._save_settings_file, self._ui._js, self._phone)
        self._phone.on_protect = self._protect_cmd
        self._link = Remote(self._settings, self._save_settings_file,
                            lambda text: self._phone_message(text, []),
                            lambda kind, n: self._ui._js("linkPhones", n))
        tools.PHONE["send"] = lambda text: self._phone.send("🔴 Ultron: " + text)
        tools.UI["js"] = self._ui._js

    # --- state & settings -------------------------------------------
    @property
    def _brain(self):
        return self._brains.get(self._settings.get("provider"), self._brains["gemini"])

    def get_state(self):
        has_claude = bool(os.environ.get("ANTHROPIC_API_KEY", "").strip())
        has_gemini = bool(os.environ.get("GEMINI_API_KEY", "").strip())
        has_or = bool(os.environ.get("OPENROUTER_API_KEY", "").strip())
        prov = self._settings.get("provider")
        return {
            "has_claude_key": has_claude,
            "has_gemini_key": has_gemini,
            "has_openrouter_key": has_or,
            "has_key": {"gemini": has_gemini, "openrouter": has_or}.get(prov, has_claude),
            "proxy": os.environ.get("ULTRON_PROXY", ""),
            "settings": self._settings,
            "voices": VOICES,
            "projects_dir": str(tools.PROJECTS_DIR),
            "ears_ready": self._ears.ready,
            "listening": self._listener.running,
            "has_telegram_token": bool(os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()),
            "phone": {"state": self._phone.state, "code": self._phone.code, "bot": self._phone.bot_name},
            "autostart": STARTUP_FILE.exists(),
        }

    def save_settings(self, data: dict):
        data = dict(data or {})
        key = (data.pop("api_key", "") or "").strip().strip('"').strip("'")
        if key:
            if not key.startswith("sk-ant-"):
                return {"ok": False, "error": "That does not look like an Anthropic API key (it should start with sk-ant-)."}
            save_key(key)
        gkey = (data.pop("gemini_key", "") or "").strip().strip('"').strip("'")
        if gkey:
            if len(gkey) < 20 or " " in gkey:
                return {"ok": False, "error": "That does not look like a Gemini API key. Copy the whole key from aistudio.google.com/apikey."}
            save_key(gkey, "GEMINI_API_KEY")
        okey = (data.pop("openrouter_key", "") or "").strip().strip('"').strip("'")
        if okey:
            if not okey.startswith("sk-or-") or " " in okey:
                return {"ok": False, "error": "That does not look like an OpenRouter key (it should start with sk-or-). Copy it from openrouter.ai/keys."}
            save_key(okey, "OPENROUTER_API_KEY")
        if "proxy" in data:
            proxy = (data.pop("proxy") or "").strip()
            if proxy and "://" not in proxy:
                proxy = "http://" + proxy
            if proxy and check_proxy(proxy):
                return {"ok": False, "error": check_proxy(proxy)}
            if proxy != os.environ.get("ULTRON_PROXY", ""):
                save_key(proxy, "ULTRON_PROXY")
                apply_proxy(proxy)
        tkey = (data.pop("telegram_token", "") or "").strip().strip('"').strip("'")
        if tkey:
            import re
            if not re.fullmatch(r"\d{5,12}:[A-Za-z0-9_-]{30,}", tkey):
                return {"ok": False, "error": "That does not look like a Telegram bot token. Copy the whole token from @BotFather (like 123456789:AAH...)."}
            if tkey != os.environ.get("TELEGRAM_BOT_TOKEN"):
                self._settings["telegram_chat"] = 0  # new bot: pair again
            save_key(tkey, "TELEGRAM_BOT_TOKEN")
        data.pop("telegram_chat", None)
        if data.get("provider") and data["provider"] != self._settings.get("provider"):
            self.stop()
        for k in DEFAULTS:
            if k in data:
                self._settings[k] = data[k]
        try:
            self._settings["robot"] = max(0.0, min(1.0, float(self._settings["robot"])))
            self._settings["depth"] = max(0, min(45, int(self._settings["depth"])))
        except (TypeError, ValueError):
            self._settings["robot"], self._settings["depth"] = DEFAULTS["robot"], DEFAULTS["depth"]
        self._save_settings_file()
        self._prewarm()
        return {"ok": True, "state": self.get_state()}

    def _save_settings_file(self):
        SETTINGS_FILE.write_text(json.dumps(self._settings, indent=2), encoding="utf-8")

    def _prewarm(self):
        self._voice.engine = self._settings.get("voice_engine", "offline")
        self._voice.prewarm(["Слушаю.", "Yes?"], self._settings.get("voice", DEFAULT_VOICE),
                            float(self._settings.get("robot", 0.6)), int(self._settings.get("depth", 22)))

    def _say(self, text: str):
        self._voice.engine = self._settings.get("voice_engine", "offline")
        if self._settings.get("speak", True):
            self._voice.speak(text, self._settings.get("voice", DEFAULT_VOICE),
                              float(self._settings.get("robot", 0.6)), int(self._settings.get("depth", 22)))

    # --- chat ---------------------------------------------------------
    def send(self, text: str, files=None):
        text = (text or "").strip()
        files = [f for f in (files or []) if isinstance(f, str)]
        if (not text and not files) or self._brain.busy or self._protect.on:
            return False
        self._brain.busy = True
        self._voice.stop()
        threading.Thread(target=self._turn, args=(text, files), daemon=True).start()
        return True

    def _turn(self, text: str, files: list[str]):
        items = attachments.load(files) if files else []
        self._listener.hold(True)
        reply = ""
        try:
            with self._turn_lock:
                tools.CONTROL["granted"] = False
                reply = self._brain.chat(text, items)
        finally:
            _release_keys()
            self._ui._js("endReply")
            if not (reply and self._settings.get("speak", True)):
                self._listener.hold(self._ptt)
        if reply:
            self._say(reply)

    def _phone_message(self, text: str, files: list[str]) -> str:
        """A message from the phone: run it like a normal command, answer in text."""
        if not self._turn_lock.acquire(timeout=2):
            return "I am busy with another task right now. Try again in a moment, or send /stop."
        try:
            tools.CONTROL["granted"] = False
            self._ui.phone_turn = True
            self._ui._js("phoneMsg", text, [Path(f).name for f in files])
            shots = tools.LAST_SCREEN["n"]
            reply = self._brain.chat("[FROM PHONE] " + text, attachments.load(files) if files else [])
            if tools.LAST_SCREEN["n"] != shots and tools.LAST_SCREEN["png"]:
                self._phone.send_photo(tools.LAST_SCREEN["png"])
            return reply or "Done (no text reply). If something failed, look at the PC window."
        finally:
            _release_keys()
            self._ui.phone_turn = False
            self._ui._js("endReply")
            self._turn_lock.release()

    # --- Ultron Link: iPhone/Android over Wi-Fi (chat, screen, camera hand control) ------
    def link_info(self):
        if not self._link.running():
            self._link.start()
            if not self._settings.get("link_on"):
                self._settings["link_on"] = True
                self._save_settings_file()
            time.sleep(0.6)
        try:
            return self._link.info()
        except Exception as e:
            return {"url": "", "qr": "", "phones": 0, "assets": "failed", "error": str(e)}

    def link_new_code(self):
        self._link.new_token()
        return True

    def unlink_phone(self):
        self._phone.unlink()
        return self.get_state()

    def set_autostart(self, on: bool):
        try:
            if on:
                exe = APP_DIR / ".venv" / "Scripts" / "pythonw.exe"
                STARTUP_FILE.write_text(f'@echo off\r\nstart "" "{exe}" "{APP_DIR / "app.py"}"\r\n', encoding="utf-8")
            elif STARTUP_FILE.exists():
                STARTUP_FILE.unlink()
        except OSError as e:
            return {"ok": False, "error": str(e)}
        return {"ok": True, "state": self.get_state()}

    def _alert(self, text: str):
        self._ui.notice(text)
        self._phone.send(text)

    def stop(self):
        _release_keys()
        self._brain.cancel()
        self._ui.deny_all()
        self._voice.stop()
        return True

    def new_chat(self):
        self.stop()
        for b in self._brains.values():
            b.reset()
        return True

    def answer_confirm(self, cid: str, ok: bool):
        self._ui.answer(cid, ok)
        return True

    # --- files --------------------------------------------------------
    def pick_files(self):
        try:
            paths = self._ui._window.create_file_dialog(webview.FileDialog.OPEN, allow_multiple=True)
        except Exception as e:
            print("file dialog error:", e)
            paths = None
        return list(paths or [])

    def _on_drop(self, event):
        try:
            files = event.get("dataTransfer", {}).get("files", [])
            paths = [f.get("pywebviewFullPath") for f in files if f.get("pywebviewFullPath")]
            if paths:
                self._ui._js("addFiles", paths)
        except Exception as e:
            print("drop error:", e)

    # --- voice --------------------------------------------------------
    def _on_speaking(self, on: bool):
        self._ui.speaking(on)
        if on:
            self._listener.hold(True)
        else:
            self._listener.hold(self._ptt or self._brain.busy)
            if self._wake_pending:
                self._wake_pending = False
                self._listener.wake_window()

    def test_voice(self):
        lang_ru = self._settings.get("language") == "ru"
        self._say("Системы в сети. Я — Альтрон. Говори, и это будет исполнено." if lang_ru else
                  "Systems online. I am Ultron. Speak, and it will be done.")
        return True

    def stop_voice(self):
        self._voice.stop()
        return True

    def mic_start(self):
        self._voice.stop()
        self._ptt = True
        self._listener.hold(True)
        try:
            self._ears.start()
            return {"ok": True}
        except Exception as e:
            self._ptt = False
            self._listener.hold(False)
            return {"ok": False, "error": f"Microphone problem: {e}"}

    def mic_stop(self):
        try:
            if not self._ears.ready:
                self._ui.status("Loading speech recognition (first time can take a minute)...")
            text = self._ears.stop(self._settings.get("language") or None)
            self._ui.status("")
            return {"ok": True, "text": text}
        except Exception as e:
            self._ui.status("")
            return {"ok": False, "error": f"Could not understand audio: {e}"}
        finally:
            self._ptt = False
            self._listener.hold(self._brain.busy)

    # --- always listening (wake word) ---------------------------------
    def set_listening(self, on: bool):
        try:
            if on:
                self._listener.start()
            else:
                self._listener.stop()
        except Exception as e:
            self._listener.stop()
            return {"ok": False, "error": f"Microphone problem: {e}"}
        self._settings["always_listen"] = bool(on)
        self._save_settings_file()
        return {"ok": True}

    def _listen_state(self, state: str):
        self._ui._js("listenState", state)

    def _heard_wake(self):
        if self._protect.on:
            return
        self._wake_pending = True
        self._ui._js("wake")
        ru = self._settings.get("language") == "ru"
        self._say("Слушаю." if ru else "Yes?")
        if not self._settings.get("speak", True):
            self._wake_pending = False
            self._listener.wake_window()

    def _heard_command(self, text: str):
        self._ui._js("heard", text)

    # --- reminders ----------------------------------------------------
    def _reminder_loop(self):
        from datetime import datetime
        while True:
            try:
                now = datetime.now()
                items = tools.load_reminders()
                due = [i for i in items if datetime.strptime(i["due"], "%Y-%m-%d %H:%M:%S") <= now]
                if due:
                    tools.save_reminders([i for i in items if i not in due])
                    for i in due:
                        self._ui._js("reminder", i["text"])
                        self._phone.send("⏰ Reminder: " + i["text"])
                        ru = self._settings.get("language") == "ru"
                        self._say(("Напоминание: " if ru else "Reminder: ") + i["text"])
                        try:
                            self._ui._window.restore()
                            self._ui._window.show()
                        except Exception:
                            pass
                        time.sleep(6)
            except Exception as e:
                print("reminder loop error:", e)
            time.sleep(10)

    # --- misc ---------------------------------------------------------
    def open_key_page(self, which: str = "claude"):
        import webbrowser
        webbrowser.open({"gemini": "https://aistudio.google.com/apikey",
                         "openrouter": "https://openrouter.ai/keys",
                         "telegram": "https://t.me/BotFather"}.get(which, "https://console.anthropic.com/settings/keys"))
        return True

    def telemetry(self):
        """Live numbers for the HUD: CPU %, memory %, free disk, uptime."""
        import ctypes
        import shutil
        from ultron.phone import _cpu_times, memory_load
        now = _cpu_times()
        prev = getattr(self, "_cpu_prev", now)
        self._cpu_prev = now
        busy = 0 if now[1] == prev[1] else 1 - (now[0] - prev[0]) / (now[1] - prev[1])
        du = shutil.disk_usage("C:\\")
        ctypes.windll.kernel32.GetTickCount64.restype = ctypes.c_ulonglong
        up = ctypes.windll.kernel32.GetTickCount64() // 1000
        return {"cpu": round(max(0, min(1, busy)) * 100), "ram": memory_load(),
                "disk": round(du.used / du.total * 100), "disk_free": round(du.free / 1024 ** 3, 1),
                "uptime": f"{up // 3600}h {up % 3600 // 60:02d}m",
                "phone": self._phone.state == "linked", "listening": self._listener.running}

    # --- HUB extras: system panel, briefing, voice, quick actions -----
    def sysinfo(self):
        """Everything the system panel shows: CPU/RAM/disk, GPU, network speed, battery, top processes."""
        import subprocess
        import time as _t
        info = self.telemetry()
        now = _t.time()
        flags = subprocess.CREATE_NO_WINDOW

        def run(cmd, timeout=4):
            try:
                return subprocess.run(cmd, capture_output=True, text=True, timeout=timeout, creationflags=flags,
                                      encoding="utf-8", errors="ignore").stdout
            except Exception:
                return ""
        out = run(["nvidia-smi", "--query-gpu=name,utilization.gpu,temperature.gpu,memory.used,memory.total",
                   "--format=csv,noheader,nounits"]).strip().splitlines()
        if out:
            try:
                name, util, temp, used, total = [x.strip() for x in out[0].split(",")]
                info["gpu"] = {"name": name, "util": int(util), "temp": int(temp), "mem_used": int(used), "mem_total": int(total)}
            except ValueError:
                pass
        # network: bytes counters from "netstat -e", speed = difference since last call
        for line in run(["netstat", "-e"]).splitlines():
            parts = line.split()
            if len(parts) == 3 and parts[1].isdigit() and parts[2].isdigit():
                rx, tx = int(parts[1]), int(parts[2])
                prev = getattr(self, "_net_prev", None)
                self._net_prev = (now, rx, tx)
                if prev and now > prev[0]:
                    dt = now - prev[0]
                    info["net"] = {"down": round((rx - prev[1]) / dt / 1024, 1), "up": round((tx - prev[2]) / dt / 1024, 1)}
                break
        # processes by memory (cached for 4 s: tasklist is slow)
        cache = getattr(self, "_proc_cache", (0, [], 0))
        if now - cache[0] > 4:
            import csv
            import io
            mem: dict[str, int] = {}
            rows = list(csv.reader(io.StringIO(run(["tasklist", "/fo", "csv", "/nh"], 8))))
            for r in rows:
                if len(r) >= 5:
                    kb = int("".join(ch for ch in r[4] if ch.isdigit()) or 0)
                    mem[r[0]] = mem.get(r[0], 0) + kb
            top = sorted(mem.items(), key=lambda x: -x[1])[:8]
            cache = (now, [{"name": n, "mb": kb // 1024} for n, kb in top], len(rows))
            self._proc_cache = cache
        info["procs"], info["proc_count"] = cache[1], cache[2]
        # battery
        import ctypes

        class PS(ctypes.Structure):
            _fields_ = [("ac", ctypes.c_byte), ("flag", ctypes.c_byte), ("pct", ctypes.c_byte), ("r", ctypes.c_byte),
                        ("life", ctypes.c_ulong), ("full", ctypes.c_ulong)]
        ps = PS()
        info["battery"] = None
        if ctypes.windll.kernel32.GetSystemPowerStatus(ctypes.byref(ps)) and ps.flag != -128 and 0 <= ps.pct <= 100 and not (ps.flag & 128):
            info["battery"] = ps.pct
        return info

    def briefing(self):
        """Short spoken briefing: greeting, date, weather, today's reminders, PC state."""
        import datetime as _d
        ru = self._settings.get("language", "ru") != "en"
        now = _d.datetime.now()
        h = now.hour
        part = 0 if h < 5 or h >= 23 else 1 if h < 12 else 2 if h < 18 else 3
        hello = (["Доброй ночи", "Доброе утро", "Добрый день", "Добрый вечер"] if ru else
                 ["Good night", "Good morning", "Good afternoon", "Good evening"])[part]
        months = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"]
        lines = [f"{hello}. Сейчас {now:%H:%M}, {now.day} {months[now.month - 1]}." if ru else f"{hello}. It is {now:%H:%M}, {now:%B %d}."]
        try:
            import requests
            city = (self._settings.get("city") or "").strip()
            r = requests.get(f"https://wttr.in/{requests.utils.quote(city)}", params={"format": "%t|%C", "lang": "ru" if ru else "en", "m": ""}, timeout=5)
            temp, desc = (r.text.strip().split("|") + [""])[:2]
            if r.ok and temp and "<" not in r.text:
                desc = desc.strip().lower()
                if ru:  # wttr.in does not always translate, so map the common words ourselves
                    for en, rus in (("thunder", "гроза"), ("heavy snow", "сильный снег"), ("snow", "снег"), ("sleet", "мокрый снег"),
                                    ("heavy rain", "сильный дождь"), ("drizzle", "морось"), ("rain", "дождь"), ("shower", "ливень"),
                                    ("fog", "туман"), ("mist", "дымка"), ("overcast", "пасмурно"), ("partly cloudy", "переменная облачность"),
                                    ("cloudy", "облачно"), ("sunny", "солнечно"), ("clear", "ясно")):
                        if en in desc:
                            desc = rus
                            break
                lines.append(f"На улице {temp.replace('+', '')}, {desc}." if ru else f"Outside it is {temp}, {desc}.")
        except Exception:
            pass
        today = [r for r in tools.load_reminders() if str(r.get("due", "")).startswith(now.strftime("%Y-%m-%d"))]
        if today:
            lines.append((f"Напоминаний на сегодня: {len(today)}. Первое: {today[0].get('text', '')}." if ru else
                          f"Reminders today: {len(today)}. First: {today[0].get('text', '')}."))
        t = self.telemetry()
        lines.append(f"Системы в норме: процессор {t['cpu']}%, память {t['ram']}%, на диске свободно {t['disk_free']} гигабайт." if ru else
                     f"Systems nominal: CPU {t['cpu']}%, memory {t['ram']}%, {t['disk_free']} GB free.")
        return {"text": " ".join(lines)}

    def say(self, text: str):
        threading.Thread(target=self._say, args=(str(text)[:600],), daemon=True).start()
        return True

    def quick(self, action: str):
        if action in tools.VK:
            return tools.media_control_run({"action": action})
        if action == "stop":
            self.stop()
            return "stopped"
        return "unknown"

    # --- Protection Protocol (demo) ----------------------------------
    def _protect_cmd(self, cmd: str):
        if cmd == "on":
            self.stop()
            self._protect.activate()
        elif cmd == "off":
            self._protect.deactivate("Снято командой /unlock")
        else:
            self._protect.answer(cmd == "yes")

    def protect_view(self):
        return self._protect.view()

    def protect_check(self, code: str):
        return self._protect.check(code)

    def protect_fullscreen(self, on: bool):
        """Esc leaves full screen; the window always closes normally (X / Alt+F4)."""
        w = self._ui._window
        if w is not None and getattr(self, "_fullscreen", False) != bool(on):
            self._fullscreen = bool(on)
            try:
                w.toggle_fullscreen()
            except Exception as e:
                print("fullscreen toggle failed:", e)
        return True

    def uninstall(self):
        """Start Uninstall-Ultron.bat in its own window, then close Ultron."""
        import subprocess
        bat = APP_DIR / "Uninstall-Ultron.bat"
        if not bat.exists():
            return {"ok": False, "error": "Uninstall-Ultron.bat is missing."}
        subprocess.Popen(["cmd.exe", "/c", str(bat), "/yes"], cwd=str(APP_DIR),
                         creationflags=subprocess.CREATE_NEW_CONSOLE)
        threading.Timer(0.5, lambda: self._ui._window.destroy()).start()
        return {"ok": True}

    def open_bot(self, name: str):
        import re
        import webbrowser
        if re.fullmatch(r"[A-Za-z0-9_]{3,64}", name or ""):
            webbrowser.open(f"https://t.me/{name}")
        return True

    def open_projects_folder(self):
        tools.PROJECTS_DIR.mkdir(parents=True, exist_ok=True)
        os.startfile(str(tools.PROJECTS_DIR))
        return True

    # --- startup ------------------------------------------------------
    def _on_loaded(self):
        try:
            from webview.dom import DOMEventHandler
            doc = self._ui._window.dom.document
            doc.events.dragover += DOMEventHandler(lambda e: None, True, True)
            doc.events.drop += DOMEventHandler(self._on_drop, True, True)
        except Exception as e:
            print("drag-and-drop not available:", e)
        threading.Thread(target=self._reminder_loop, daemon=True).start()
        self._phone.start()
        if self._settings.get("link_on"):
            self._link.start()
        self._protect.resume()
        threading.Thread(target=watch_health, args=(self._alert,), daemon=True).start()
        self._prewarm()
        try:
            self._ui.status("Loading speech recognition...")
            self._ears.load()
            self._ui._js("earsReady")
            if self._settings.get("always_listen"):
                self.set_listening(True)
                self._ui._js("listenOn")
        except Exception as e:
            print("speech model load failed:", e)
        finally:
            self._ui.status("")


def main():
    api = Api()
    window = webview.create_window(
        "ULTRON", url=str(APP_DIR / "ui" / "index.html"), js_api=api,
        width=1180, height=820, min_size=(860, 600), background_color="#050608",
    )
    api._ui._window = window
    window.events.loaded += lambda: threading.Thread(target=api._on_loaded, daemon=True).start()
    webview.start(debug="--debug" in sys.argv)


if __name__ == "__main__":
    try:
        main()
    except Exception as e:  # show the reason instead of silently doing nothing
        import ctypes
        import traceback
        traceback.print_exc()
        hint = ""
        if "WebView2" in str(e) or "webview" in type(e).__module__:
            hint = ("\n\nInstall Microsoft Edge WebView2 Runtime:\n"
                    "https://developer.microsoft.com/microsoft-edge/webview2/")
        ctypes.windll.user32.MessageBoxW(None, f"Ultron could not start:\n\n{type(e).__name__}: {e}{hint}"
                                         f"\n\nDetails: {APP_DIR / 'ultron.log'}", "ULTRON", 0x10)
