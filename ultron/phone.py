"""Phone link for Ultron through a free Telegram bot.

From the phone the user can chat with Ultron, get screenshots, and shut down / restart /
lock the PC. Ultron can send alerts to the phone (reminders, problems on the PC).

Security: the bot obeys exactly ONE Telegram chat: the one that sent the 6-digit pairing
code shown in Ultron's SETTINGS. Every other chat is ignored. Dangerous actions still
need an ALLOW tap.
"""
from __future__ import annotations

import ctypes
import os
import random
import threading
import time
from pathlib import Path

import requests

APP_DIR = Path(__file__).resolve().parent.parent
INBOX = APP_DIR / "inbox"

HELP = ("Ultron is linked to this phone.\n\n"
        "Just write a command, like you would on the PC: \"what's on my screen?\", "
        "\"open YouTube\", \"remind me at 18:00 to call mom\". You can also send photos and files.\n\n"
        "Quick commands:\n"
        "/screen - screenshot of the PC\n"
        "/status - disk, memory, uptime\n"
        "/off - shut down the PC\n"
        "/restart - restart the PC\n"
        "/sleep - sleep mode\n"
        "/lock - lock the PC\n"
        "/cancel - cancel a pending shutdown\n"
        "/protect - Protection Protocol (demo): status screen + one-time code\n"
        "/unlock - turn the Protection Protocol off\n"
        "/stop - stop what Ultron is doing")


class PhoneLink:
    def __init__(self, settings: dict, save_settings, on_message, on_answer, on_stop):
        self.settings = settings
        self._save = save_settings          # () -> None
        self._on_message = on_message       # (text, files) -> reply text
        self._on_answer = on_answer         # (cid, ok) -> None
        self._on_stop = on_stop             # () -> None
        self.code = f"{random.randint(0, 999999):06d}"
        self.state = "off"                  # off | bad_token | waiting | linked | offline
        self.bot_name = ""
        self._offset = 0
        self._http = requests.Session()
        self._token_seen = None
        self.on_protect = None              # (cmd: "on" | "off" | "yes" | "no") -> None

    # ------------------------------------------------------------ basics
    @property
    def token(self) -> str:
        return os.environ.get("TELEGRAM_BOT_TOKEN", "").strip()

    @property
    def chat(self) -> int:
        try:
            return int(self.settings.get("telegram_chat") or 0)
        except (TypeError, ValueError):
            return 0

    @property
    def linked(self) -> bool:
        return bool(self.token and self.chat)

    def _call(self, method: str, **params):
        r = self._http.post(f"https://api.telegram.org/bot{self.token}/{method}", json=params, timeout=40)
        data = r.json()
        if not data.get("ok"):
            raise RuntimeError(f"{r.status_code}: {data.get('description')}")
        return data["result"]

    def send(self, text: str, chat: int | None = None, **extra):
        chat = chat or self.chat
        if not (self.token and chat):
            return None
        try:
            return self._call("sendMessage", chat_id=chat, text=text[:4000], **extra)
        except Exception as e:
            print("phone send failed:", e)
            return None

    def send_photo(self, png: bytes, caption: str = ""):
        if not self.linked:
            return
        try:
            self._http.post(f"https://api.telegram.org/bot{self.token}/sendPhoto",
                            data={"chat_id": str(self.chat), "caption": caption[:1000]},
                            files={"photo": ("screen.jpg", png, "image/jpeg")}, timeout=60)
        except Exception as e:
            print("phone photo failed:", e)

    def ask(self, cid: str, tool_name: str, action: str):
        """Approval card with ALLOW / DENY buttons on the phone."""
        self.send(f"⚠ Ultron wants to do this:\n\n{action}",
                  reply_markup={"inline_keyboard": [[{"text": "✅ ALLOW", "callback_data": f"ok:{cid}"},
                                                     {"text": "❌ DENY", "callback_data": f"no:{cid}"}]]})

    def unlink(self):
        self.settings["telegram_chat"] = 0
        self._save()
        self.code = f"{random.randint(0, 999999):06d}"

    # ------------------------------------------------------------ polling
    def start(self):
        threading.Thread(target=self._loop, daemon=True).start()

    def _loop(self):
        while True:
            token = self.token
            if not token:
                self.state = "off"
                time.sleep(3)
                continue
            if token != self._token_seen:
                try:
                    self.bot_name = self._call("getMe").get("username", "")
                    self._token_seen = token
                    if self.chat:
                        self.send("🔴 Ultron is online. The PC is on.\n/help - what I can do from here")
                except Exception as e:
                    print("telegram token problem:", e)
                    self.state = "bad_token" if "401" in str(e) or "404" in str(e) else "offline"
                    time.sleep(15)
                    continue
            self.state = "linked" if self.chat else "waiting"
            try:
                updates = self._call("getUpdates", offset=self._offset, timeout=25,
                                     allowed_updates=["message", "callback_query"])
            except Exception as e:
                print("telegram poll error:", e)
                self.state = "bad_token" if "401" in str(e) else "offline"
                time.sleep(10)
                continue
            for u in updates:
                self._offset = u["update_id"] + 1
                try:
                    self._handle(u)
                except Exception as e:
                    print("telegram handler error:", e)

    def _handle(self, u: dict):
        if "callback_query" in u:
            q = u["callback_query"]
            if q.get("message", {}).get("chat", {}).get("id") != self.chat:
                return
            data = q.get("data") or ""
            if data.startswith("pp:"):
                if self.on_protect:
                    self.on_protect("yes" if data == "pp:ok" else "no")
                try:
                    self._call("answerCallbackQuery", callback_query_id=q["id"])
                    self._call("editMessageReplyMarkup", chat_id=self.chat,
                               message_id=q["message"]["message_id"], reply_markup={"inline_keyboard": []})
                except Exception:
                    pass
                return
            ok, _, cid = data.partition(":")
            self._on_answer(cid, ok == "ok")
            try:
                self._call("answerCallbackQuery", callback_query_id=q["id"],
                           text="Allowed" if ok == "ok" else "Denied")
                self._call("editMessageReplyMarkup", chat_id=self.chat,
                           message_id=q["message"]["message_id"], reply_markup={"inline_keyboard": []})
            except Exception:
                pass
            return

        m = u.get("message") or {}
        chat = m.get("chat", {}).get("id")
        text = (m.get("text") or m.get("caption") or "").strip()
        if not chat:
            return
        if not self.chat:  # pairing
            if self.code in text.replace(" ", ""):
                self.settings["telegram_chat"] = chat
                self._save()
                self.state = "linked"
                self.send("✅ Linked! Ultron will obey only this chat.\n\n" + HELP, chat)
            else:
                self.send("Send the 6-digit code shown in Ultron → ⚙ SETTINGS → Phone.", chat)
            return
        if chat != self.chat:
            return  # a stranger: ignore completely

        cmd = text.split()[0].lower().split("@")[0] if text.startswith("/") else ""
        if cmd in ("/start", "/help"):
            self.send(HELP)
            return
        if cmd == "/stop":
            self._on_stop()
            self.send("Stopped.")
            return
        if cmd in ("/protect", "/unlock"):
            if self.on_protect:
                self.on_protect("on" if cmd == "/protect" else "off")
            return
        quick = {"/screen": "Take a screenshot and tell me in one sentence what is on the screen.",
                 "/status": "Give me a short system status: disk space, memory, uptime.",
                 "/off": "Shut down the computer.", "/shutdown": "Shut down the computer.",
                 "/restart": "Restart the computer.", "/sleep": "Put the computer to sleep.",
                 "/lock": "Lock the computer.", "/cancel": "Cancel the pending shutdown."}
        if cmd in quick:
            text = quick[cmd]
        files = self._download(m)
        if not text and not files:
            return
        threading.Thread(target=self._reply, args=(text or "Look at the attached file(s).", files),
                         daemon=True).start()

    def _reply(self, text: str, files: list[str]):
        try:
            self._call("sendChatAction", chat_id=self.chat, action="typing")
        except Exception:
            pass
        reply = self._on_message(text, files)
        if reply:
            self.send(reply)

    def _download(self, m: dict) -> list[str]:
        """Save photos/documents sent from the phone into the inbox folder."""
        items = []
        if m.get("photo"):
            items.append((m["photo"][-1]["file_id"], f"photo_{m['message_id']}.jpg"))
        if m.get("document"):
            d = m["document"]
            items.append((d["file_id"], Path(d.get("file_name") or f"file_{m['message_id']}").name))
        out = []
        for file_id, name in items:
            try:
                info = self._call("getFile", file_id=file_id)
                data = self._http.get(f"https://api.telegram.org/file/bot{self.token}/{info['file_path']}", timeout=60).content
                INBOX.mkdir(exist_ok=True)
                path = INBOX / name
                path.write_bytes(data)
                out.append(str(path))
            except Exception as e:
                print("phone download failed:", e)
        return out


# ---------------------------------------------------------------- PC health watch
class _MEM(ctypes.Structure):
    _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]


def memory_load() -> int:
    m = _MEM()
    m.dwLength = ctypes.sizeof(_MEM)
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
    return int(m.dwMemoryLoad)


def _cpu_times():
    idle, kern, user = (ctypes.c_ulonglong() for _ in range(3))
    ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle), ctypes.byref(kern), ctypes.byref(user))
    return idle.value, kern.value + user.value


def watch_health(alert, interval: int = 60):
    """Call alert(text) when something is wrong. Each kind of alert at most once per hour."""
    import shutil
    last: dict[str, float] = {}
    streak = {"ram": 0, "cpu": 0}
    prev = _cpu_times()

    def fire(kind: str, text: str):
        if time.time() - last.get(kind, 0) > 3600:
            last[kind] = time.time()
            alert(text)

    while True:
        time.sleep(interval)
        try:
            free = shutil.disk_usage("C:\\").free / 1024 ** 3
            if free < 2:
                fire("disk", f"⚠ Disk C is almost full: only {free:.1f} GB left. Programs may crash.")
            streak["ram"] = streak["ram"] + 1 if memory_load() >= 93 else 0
            if streak["ram"] >= 3:
                fire("ram", f"⚠ Memory is {memory_load()}% full for 3+ minutes. The PC may freeze.")
            now = _cpu_times()
            busy = 1 - (now[0] - prev[0]) / max(now[1] - prev[1], 1)
            prev = now
            streak["cpu"] = streak["cpu"] + 1 if busy > 0.95 else 0
            if streak["cpu"] >= 5:
                fire("cpu", "⚠ The processor is at 95-100% for 5+ minutes. Something heavy (or a virus) is running.")
        except Exception as e:
            print("health watch error:", e)
