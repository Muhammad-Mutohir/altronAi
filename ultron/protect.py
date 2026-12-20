"""'Protection Protocol' demo mode.

Activated from the phone (/protect). Ultron shows a full-screen status screen and asks
for a one-time confirmation code. The code is generated locally (never a password) and
is sent only to the owner's linked phone. 3 wrong attempts put the ASSISTANT's session
into a locked/standby state until the owner checks it manually. It never shuts the PC
down, never locks Windows, and never stops the window from closing normally.
"""
import hmac
import secrets
import threading

MAX_ATTEMPTS = 3


class Protocol:
    def __init__(self, settings: dict, save_settings, ui_js, phone):
        self.settings = settings
        self._save = save_settings      # () -> None
        self._js = ui_js                # (fn, *args) -> None
        self._phone = phone             # PhoneLink
        self._lock = threading.Lock()
        self.code = ""
        self.attempts = 0
        self.state = settings.get("protect_state", "off")
        if self.state not in ("off", "active", "locked"):
            self.state = "off"

    # ------------------------------------------------------------ helpers
    @property
    def on(self) -> bool:
        return self.state != "off"

    def _set_state(self, state: str):
        self.state = state
        self.settings["protect_state"] = state
        self._save()

    def view(self) -> dict:
        return {"state": self.state, "attempts": self.attempts, "max": MAX_ATTEMPTS}

    def _push(self):
        self._js("protectView", self.view())

    def _send(self, text: str, buttons: bool = False):
        if not self._phone.linked:
            return
        extra = {}
        if buttons:
            extra["reply_markup"] = {"inline_keyboard": [[
                {"text": "✅ Подтверждаю", "callback_data": "pp:ok"},
                {"text": "❌ Отклонить", "callback_data": "pp:no"}]]}
        try:
            self._phone.send(text, **extra)
        except Exception as e:
            print("protect: phone send failed:", e)

    # ------------------------------------------------------------ actions
    def activate(self):
        with self._lock:
            self.code = f"{secrets.randbelow(1_000_000):06d}"
            self.attempts = 0
            self._set_state("active")
        self._push()
        self._send("🛡 Протокол защиты активен (демо-режим).\n\n"
                   f"Одноразовый код подтверждения: {self.code}\n"
                   f"Его нужно ввести на экране компьютера. Попыток: {MAX_ATTEMPTS}.\n\n"
                   "Или ответь кнопкой ниже. Снять протокол: /unlock", buttons=True)

    def resume(self):
        """After a restart: show the screen again with a fresh code (the old one is not stored)."""
        if self.state == "active":
            self.activate()
        elif self.state == "locked":
            self._push()

    def check(self, entered: str) -> dict:
        entered = "".join(ch for ch in str(entered or "") if ch.isdigit())
        with self._lock:
            if self.state != "active":
                return {**self.view(), "ok": False}
            if self.code and hmac.compare_digest(entered, self.code):
                ok = True
            else:
                ok = False
                self.attempts += 1
                if self.attempts >= MAX_ATTEMPTS:
                    self.code = ""
                    self._set_state("locked")
        if ok:
            self.deactivate("Код подтверждён на компьютере ✅")
            return {**self.view(), "ok": True}
        if self.state == "locked":
            self._send(f"⚠️ Протокол защиты: {MAX_ATTEMPTS} неверные попытки ввода кода.\n"
                       "Сессия ассистента заблокирована, нужна ручная проверка.\n"
                       "Компьютер НЕ выключен. Снять блокировку: /unlock")
        else:
            self._send(f"❗ Неверный код на компьютере: попытка {self.attempts} из {MAX_ATTEMPTS}.")
        self._push()
        return {**self.view(), "ok": False}

    def answer(self, approved: bool):
        """The owner's ✅ / ❌ from the phone."""
        if not self.on:
            self._send("Протокол защиты сейчас не активен.")
            return
        if approved:
            self.deactivate("Подтверждено с телефона ✅")
        else:
            with self._lock:
                self.code = ""
                self._set_state("locked")
            self._push()
            self._send("❌ Отклонено. Сессия ассистента заблокирована до ручной проверки.\n"
                       "Компьютер НЕ выключен. Снять блокировку: /unlock")

    def deactivate(self, reason: str = "Снято владельцем"):
        with self._lock:
            was_on = self.on
            self.code = ""
            self.attempts = 0
            self._set_state("off")
        self._push()
        if was_on:
            self._send(f"🟢 Протокол защиты снят. {reason}")
