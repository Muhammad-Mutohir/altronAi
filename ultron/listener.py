"""Always-on listening with a wake word ("Ultron" / "Ультрон" / "Альтрон").

The microphone stays open. A simple loudness detector cuts the audio into phrases.
Each phrase is transcribed locally (faster-whisper). If the phrase contains the
wake word, the words after it are sent as a command. Saying only the wake word
makes Ultron answer and wait ~8 seconds for the command.
Listening pauses while Ultron is speaking, so he does not hear himself.
"""
from __future__ import annotations

import queue
import re
import threading
import time

import numpy as np
import sounddevice as sd

SR = 16000
FRAME = 480  # 30 ms
WAKE_RE = re.compile(
    r"\b(ultron|ultra|ultrons|altron|alltron|ul tron|ультрон|альтрон|алтрон|ультрона|альтрона|ультра|ультран|альтран)\b[\s,.!?:;-]*",
    re.IGNORECASE)
FOLLOW_UP_SECONDS = 8.0


class AlwaysListener:
    def __init__(self, ears, on_command, on_wake, on_state, language_getter):
        self.ears = ears
        self.on_command = on_command      # (text) -> None
        self.on_wake = on_wake            # () -> None   (wake word alone)
        self.on_state = on_state          # (state: "off"|"idle"|"hearing"|"thinking") -> None
        self.language = language_getter   # () -> "en" | "ru" | None
        self._stream = None
        self._q: "queue.Queue[np.ndarray]" = queue.Queue()
        self._paused_until = 0.0
        self._hold = False                # paused by speaking / push-to-talk / busy
        self._awake_until = 0.0
        self.running = False
        # phrase detector state
        self._noise = 0.004
        self._buf: list[np.ndarray] = []
        self._speech = False
        self._silence = 0
        self._pre: list[np.ndarray] = []

    # ------------------------------------------------------------ control
    def start(self):
        if self.running:
            return
        self.running = True
        threading.Thread(target=self._worker, daemon=True).start()
        self._stream = sd.InputStream(samplerate=SR, channels=1, dtype="float32",
                                      blocksize=FRAME, callback=self._cb)
        self._stream.start()
        self.on_state("idle")

    def stop(self):
        self.running = False
        if self._stream is not None:
            try:
                self._stream.stop()
                self._stream.close()
            except Exception:
                pass
            self._stream = None
        self._reset_phrase()
        self.on_state("off")

    def hold(self, on: bool):
        """Pause while Ultron speaks or the user uses push-to-talk."""
        self._hold = on
        if on:
            self._reset_phrase()
        else:
            self._paused_until = time.time() + 0.6  # let the speaker's echo die out

    def wake_window(self):
        self._awake_until = time.time() + FOLLOW_UP_SECONDS

    # ------------------------------------------------------------ audio
    def _reset_phrase(self):
        self._buf, self._pre = [], []
        self._speech, self._silence = False, 0

    def _cb(self, indata, frames, time_info, status):
        if not self.running:
            return
        x = indata[:, 0].copy()
        if self._hold or time.time() < self._paused_until:
            return
        rms = float(np.sqrt(np.mean(x * x)) + 1e-9)
        start_th = max(0.012, self._noise * 3.2)
        if not self._speech:
            # slowly track background noise level
            self._noise = 0.97 * self._noise + 0.03 * min(rms, 0.05)
            self._pre.append(x)
            self._pre = self._pre[-10:]  # keep 300 ms before speech starts
            if rms > start_th:
                self._speech = True
                self._buf = list(self._pre)
                self._silence = 0
                self.on_state("hearing")
        else:
            self._buf.append(x)
            if rms < max(0.008, self._noise * 2.0):
                self._silence += 1
            else:
                self._silence = 0
            n = len(self._buf)
            if self._silence > 27 or n > 500:  # 0.8 s of quiet, or 15 s max
                audio = np.concatenate(self._buf)
                self._reset_phrase()
                if n - 27 > 12:  # at least ~0.35 s of real sound
                    self._q.put(audio)
                else:
                    self.on_state("idle")

    def _worker(self):
        while self.running:
            try:
                audio = self._q.get(timeout=0.5)
            except queue.Empty:
                continue
            try:
                self.on_state("thinking")
                text = self.ears.transcribe(audio, self.language() or None)
            except Exception as e:
                print("listener transcribe error:", e)
                text = ""
            finally:
                if self.running:
                    self.on_state("idle")
            if text:
                self._handle(text)

    def _handle(self, text: str):
        m = WAKE_RE.search(text)
        if m:
            command = text[m.end():].strip(" ,.!?-:;")
            if len(command) >= 2:
                self._awake_until = 0
                self.on_command(command)
            else:
                self.wake_window()
                self.on_wake()
        elif time.time() < self._awake_until:
            self._awake_until = 0
            cleaned = text.strip(" ,.!?")
            if len(cleaned) >= 2:
                self.on_command(cleaned)
