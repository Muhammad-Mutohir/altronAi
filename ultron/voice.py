"""Ultron's voice (text-to-speech + robotic effect) and ears (speech-to-text).

TTS: free Microsoft neural voices through edge-tts (needs internet), made deeper
and metallic with a small DSP chain. Offline fallback: the Windows built-in voice.
STT: faster-whisper running locally on the CPU (model downloads once, ~140 MB).
"""
from __future__ import annotations

import asyncio
import os
import re

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
import tempfile
import threading
from pathlib import Path

import numpy as np
import sounddevice as sd
import soundfile as sf

VOICES = {
    "en-US-ChristopherNeural": "Christopher (deep, US)",
    "en-US-GuyNeural": "Guy (US)",
    "en-US-EricNeural": "Eric (US)",
    "en-GB-RyanNeural": "Ryan (UK)",
    "en-GB-ThomasNeural": "Thomas (UK)",
    "en-AU-WilliamNeural": "William (AU)",
    "ru-RU-DmitryNeural": "Dmitry (Russian)",
}
DEFAULT_VOICE = "en-US-ChristopherNeural"
RUSSIAN_VOICE = "ru-RU-DmitryNeural"
WAKE_PROMPT = "Ultron. Ультрон. Альтрон."
TMP = Path(tempfile.gettempdir()) / "ultron_voice"
MODELS_DIR = Path(__file__).resolve().parent.parent / "models"
TMP.mkdir(exist_ok=True)


# ------------------------------------------------------------------ text prep

def speech_text(text: str, limit: int = 900) -> str:
    """Make chat text suitable for speaking: drop code, links and markdown."""
    text = re.sub(r"```.*?```", " I have put the code on your screen. ", text, flags=re.S)
    text = re.sub(r"`([^`]*)`", r"\1", text)
    text = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", text)
    text = re.sub(r"https?://\S+", "the link", text)
    text = re.sub(r"[*_#>|]+", "", text)
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) > limit:
        cut = text[:limit]
        text = cut[: max(cut.rfind(". "), cut.rfind("? "), cut.rfind("! "), 200) + 1] + \
            " The rest is on your screen."
    return text


_CACHE: dict = {}
VOICES_DIR = Path(__file__).resolve().parent.parent / "voices"
PIPER_VOICES = {"ru": "ru_RU-dmitri-medium", "en": "en_GB-alan-medium"}
_PIPER: dict = {}
_PIPER_LOCK = threading.Lock()


def split_chunks(text: str) -> list[str]:
    """First chunk = first sentence (fast start); then chunks of ~220 characters."""
    sentences = [x.strip() for x in re.split(r"(?<=[.!?…])\s+", text) if x.strip()]
    if not sentences:
        return []
    chunks = [sentences[0]]
    i = 1
    if len(chunks[0]) < 25 and len(sentences) > 1:  # tiny first sentence: add the next one
        chunks[0] += " " + sentences[1]
        i = 2
    cur = ""
    for sent in sentences[i:]:
        if cur and len(cur) + len(sent) > 220:
            chunks.append(cur)
            cur = sent
        else:
            cur = (cur + " " + sent).strip()
    if cur:
        chunks.append(cur)
    return chunks


# ------------------------------------------------------------------ DSP

def robotize(x: np.ndarray, sr: int, amount: float) -> np.ndarray:
    """Deep, cold, synthetic colour: bass lift, metallic comb + ring modulation."""
    if x.ndim > 1:
        x = x.mean(axis=1)
    x = x.astype(np.float32)
    if amount > 0:
        n = len(x)
        t = np.arange(n, dtype=np.float32) / sr
        ring = x * np.sin(2 * np.pi * 42.0 * t)

        def delayed(sec: float) -> np.ndarray:
            d = int(sec * sr)
            out = np.zeros_like(x)
            out[d:] = x[: n - d]
            return out

        y = x + amount * (0.32 * ring + 0.42 * delayed(0.0085) + 0.22 * delayed(0.019))
        # EQ in the frequency domain: more chest, less hiss
        spec = np.fft.rfft(y)
        freqs = np.fft.rfftfreq(len(y), 1 / sr)
        gain = np.ones_like(freqs)
        gain[freqs < 260] = 1.0 + 0.8 * amount
        gain[freqs > 5500] = 1.0 - 0.45 * amount
        y = np.fft.irfft(spec * gain, n=len(y)).astype(np.float32)
        y = np.tanh(y * (1.0 + 0.6 * amount))
    else:
        y = x
    peak = float(np.abs(y).max()) or 1.0
    return (y / peak * 0.9).astype(np.float32)


# ------------------------------------------------------------------ speaking

class Voice:
    def __init__(self, on_state=None):
        self.on_state = on_state or (lambda speaking: None)
        self._lock = threading.Lock()
        self._gen = 0  # bumps on every new speak/stop so old jobs quit
        self.engine = "offline"  # "offline" (Piper, fast) or "online" (Microsoft voices)

    def stop(self):
        self._gen += 1
        sd.stop()
        self.on_state(False)

    def speak(self, text: str, voice: str = DEFAULT_VOICE, robot: float = 0.6, depth: int = 20):
        text = speech_text(text)
        if not text:
            return
        self.stop()
        gen = self._gen
        threading.Thread(target=self._speak, args=(text, voice, robot, gen, depth), daemon=True).start()

    def render(self, text: str, voice: str = DEFAULT_VOICE, robot: float = 0.6,
               depth: int = 20) -> tuple[np.ndarray, int, str]:
        """Return (samples, sample_rate, engine_name). Short phrases are cached."""
        if re.search(r"[а-яА-ЯёЁ]", text) and not voice.startswith("ru-"):
            voice = RUSSIAN_VOICE  # Russian text needs a Russian voice
        key = (text, voice, round(robot, 2), int(depth), self.engine)
        if key in _CACHE:
            return _CACHE[key]
        order = [self._piper_audio, self._edge_audio] if self.engine == "offline" \
            else [self._edge_audio, self._piper_audio]
        data = sr = engine = None
        for fn in order:
            try:
                data, sr, engine = fn(text, voice, depth)
                break
            except Exception as e:
                print(f"voice engine {fn.__name__} failed:", e)
        if data is None:
            data, sr = self._sapi(text)
            # Built-in fallback voice is higher, so slow + deepen it a little.
            sr = int(sr * 0.84)
            engine = "windows"
        out = (robotize(data, sr, robot), sr, engine)
        if len(text) <= 40 and engine != "windows":
            if len(_CACHE) > 60:
                _CACHE.clear()
            _CACHE[key] = out
        return out

    def prewarm(self, phrases, voice=DEFAULT_VOICE, robot=0.6, depth=20):
        """Render short phrases (like the wake reply) ahead of time so they play instantly."""
        def run():
            for ph in phrases:
                try:
                    self.render(ph, voice, robot, depth)
                except Exception:
                    pass
        threading.Thread(target=run, daemon=True).start()

    def _speak(self, text, voice, robot, gen, depth=20):
        """Speak sentence by sentence: the first sentence starts playing while the
        rest is still being generated, so the voice starts much sooner."""
        import queue
        chunks = split_chunks(text)
        q: "queue.Queue" = queue.Queue()

        def producer():
            for ch in chunks:
                if gen != self._gen:
                    break
                try:
                    q.put(self.render(ch, voice, robot, depth))
                except Exception as e:
                    print("voice error:", e)
            q.put(None)

        with self._lock:
            if gen != self._gen:
                return
            threading.Thread(target=producer, daemon=True).start()
            started = False
            try:
                while True:
                    item = q.get()
                    if item is None or gen != self._gen:
                        break
                    data, sr, _ = item
                    if not started:
                        self.on_state(True)
                        started = True
                    sd.play(data, sr)
                    sd.wait()
            except Exception as e:  # never crash the app because of audio
                print("voice error:", e)
            finally:
                if gen == self._gen:
                    self.on_state(False)

    def _edge_audio(self, text, voice, depth):
        data, sr = self._edge(text, voice, depth)
        return data, sr, "edge-tts"

    def _piper_audio(self, text, voice, depth):
        """Offline neural voice (Piper): ~0.3 s per sentence, no internet needed.
        Depth lowers the pitch by playing back slower, and the speech is generated
        faster by the same amount so the tempo stays natural."""
        from piper_tts import PiperVoice, SynthesisConfig
        lang = "ru" if re.search(r"[а-яА-ЯёЁ]", text) else "en"
        name = PIPER_VOICES[lang]
        with _PIPER_LOCK:
            if name not in _PIPER:
                _PIPER[name] = PiperVoice.load(str(VOICES_DIR / f"{name}.onnx"))
            pv = _PIPER[name]
            factor = max(0.62, 1.0 - max(0, min(int(depth), 45)) / 110)
            cfg = SynthesisConfig(length_scale=factor * 1.08)
            chunks = list(pv.synthesize(text, syn_config=cfg))
        if not chunks:
            raise RuntimeError("no audio")
        audio = np.concatenate([c.audio_float_array for c in chunks]).astype(np.float32)
        return audio, int(chunks[0].sample_rate * factor), "offline"

    def _edge(self, text: str, voice: str, depth: int = 20) -> tuple[np.ndarray, int]:
        """Get speech from the free Microsoft voice service.

        The service is unreliable on some networks (dropped or hanging requests), so
        every attempt sends TWO identical requests at once and uses whichever answers
        first. A request that hangs is abandoned after a few seconds."""
        import io
        import edge_tts

        depth = max(0, min(int(depth), 45))

        async def one() -> bytes:
            c = edge_tts.Communicate(text, voice, rate="-8%", pitch=f"{-depth:+d}Hz")
            buf = bytearray()
            async for m in c.stream():
                if m["type"] == "audio":
                    buf += m["data"]
            if not buf:
                raise RuntimeError("no audio")
            return bytes(buf)

        async def hedged(limit: float) -> bytes:
            tasks = [asyncio.create_task(one()) for _ in range(2)]
            try:
                for fut in asyncio.as_completed(tasks, timeout=limit):
                    try:
                        return await fut
                    except asyncio.TimeoutError:
                        raise
                    except Exception:
                        continue  # this copy failed; wait for the other one
                raise RuntimeError("both requests failed")
            finally:
                for t in tasks:
                    t.cancel()

        last = None
        for attempt in range(3):
            try:
                mp3 = asyncio.run(hedged(6 + len(text) / 30 + attempt * 4))
                data, sr = sf.read(io.BytesIO(mp3), dtype="float32")
                return data, sr
            except Exception as e:
                last = e
        raise last

    def _sapi(self, text: str) -> tuple[np.ndarray, int]:
        import pyttsx3

        path = TMP / f"sapi_{threading.get_ident()}.wav"
        engine = pyttsx3.init()
        russian = bool(re.search(r"[а-яА-ЯёЁ]", text))
        wanted = ("irina", "pavel", "russian", "ru-ru") if russian else ("david", "mark", "zira", "english", "en-us")
        for v in engine.getProperty("voices"):
            label = f"{v.name} {v.id} {getattr(v, 'languages', '')}".lower()
            if any(w in label for w in wanted):
                engine.setProperty("voice", v.id)
                break
        engine.setProperty("rate", 165)
        engine.save_to_file(text, str(path))
        engine.runAndWait()
        data, sr = sf.read(str(path), dtype="float32")
        return data, sr


# ------------------------------------------------------------------ listening

class Ears:
    SR = 16000

    def __init__(self, model_size: str = "base"):
        self.model_size = model_size
        self._model = None
        self._model_lock = threading.Lock()
        self._chunks: list[np.ndarray] = []
        self._stream = None

    def load(self):
        with self._model_lock:
            if self._model is None:
                from faster_whisper import WhisperModel
                # Model files live inside the Ultron folder, so uninstalling removes them too.
                self._model = WhisperModel(self.model_size, device="cpu", compute_type="int8",
                                           download_root=str(MODELS_DIR))
        return self._model

    @property
    def ready(self) -> bool:
        return self._model is not None

    def start(self):
        if self._stream is not None:
            return
        self._chunks = []

        def cb(indata, frames, time_info, status):
            self._chunks.append(indata[:, 0].copy())

        self._stream = sd.InputStream(samplerate=self.SR, channels=1, dtype="float32", callback=cb)
        self._stream.start()

    def stop(self, language: str | None = None) -> str:
        if self._stream is None:
            return ""
        self._stream.stop()
        self._stream.close()
        self._stream = None
        if not self._chunks:
            return ""
        audio = np.concatenate(self._chunks)
        if len(audio) < self.SR * 0.4:  # under 0.4 s: nothing said
            return ""
        return self.transcribe(audio, language)

    def transcribe(self, audio: np.ndarray, language: str | None = None) -> str:
        model = self.load()
        with self._model_lock:
            segments, _ = model.transcribe(audio, beam_size=1, vad_filter=True,
                                           language=language or None, initial_prompt=WAKE_PROMPT)
            return " ".join(s.text.strip() for s in segments).strip()
