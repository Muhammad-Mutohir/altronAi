"""Brain #3: OpenRouter (openrouter.ai) free models, with the same PC tools.

Works where Google's Gemini API is not offered (for example Russia). Uses the
OpenAI-compatible chat API with tool calling. The list of free models changes
often, so it is read live from OpenRouter and cached; the user may also pin one.
"""
from __future__ import annotations

import base64
import json
import os
import threading
import time
from types import SimpleNamespace

import requests

from . import tools
from .brain import MAX_STEPS, Brain

API = "https://openrouter.ai/api/v1"
# Preferred free models, best first. Only ones that exist right now (and support tools) are used.
PREFERRED = ["z-ai/glm-5.3:free", "~z-ai/glm-latest:free", "nvidia/nemotron-3-ultra-550b-a55b:free",
             "google/gemma-4-31b-it:free", "nvidia/nemotron-3.5-super-vl:free",
             "nvidia/nemotron-3.5-lightning:free", "google/gemma-4-26b-a4b-it:free"]
# Used when the live list cannot be read (some networks/countries get 403 on /models).
FALLBACK = [{"id": "z-ai/glm-5.3:free", "vision": False}, {"id": "nvidia/nemotron-3-ultra-550b-a55b:free", "vision": False},
            {"id": "google/gemma-4-31b-it:free", "vision": True}, {"id": "nvidia/nemotron-3.5-super-vl:free", "vision": True},
            {"id": "nvidia/nemotron-3.5-lightning:free", "vision": False}, {"id": "google/gemma-4-26b-a4b-it:free", "vision": True}]
HEADERS = {"User-Agent": "UltronAssistant/1.0", "HTTP-Referer": "https://github.com/Muhammad-Mutohir/altronAi",
           "X-Title": "Ultron Assistant"}
TIMEOUT = {"low": 60, "medium": 90, "high": 150}
RETRY_NEXT = {404, 408, 429, 500, 502, 503, 504}
_cache = {"t": 0.0, "models": []}
_cache_lock = threading.Lock()


def free_models() -> list[dict]:
    """Free models that accept tools, preferred ones first. Cached for an hour."""
    with _cache_lock:
        if _cache["models"] and time.time() - _cache["t"] < 3600:
            return _cache["models"]
        key = os.environ.get("OPENROUTER_API_KEY", "").strip()
        try:
            r = requests.get(f"{API}/models", timeout=30,
                             headers={**HEADERS, **({"Authorization": f"Bearer {key}"} if key else {})})
            r.raise_for_status()
        except requests.exceptions.ProxyError:
            raise
        except Exception as e:
            print("openrouter: model list not available, using the built-in list:", e)
            return [dict(m, ctx=0) for m in FALLBACK]
        out = []
        for m in r.json().get("data", []):
            if not m.get("id", "").endswith(":free") or "tools" not in (m.get("supported_parameters") or []):
                continue
            mods = (m.get("architecture") or {}).get("input_modalities") or []
            out.append({"id": m["id"], "vision": "image" in mods, "ctx": m.get("context_length") or 0})
        rank = {mid: i for i, mid in enumerate(PREFERRED)}
        out.sort(key=lambda m: (rank.get(m["id"], 99), -m["ctx"]))
        _cache.update(t=time.time(), models=out)
        return out


def _tool_specs():
    return [{"type": "function", "function": {"name": n, "description": t["description"],
                                              "parameters": t["schema"]}}
            for n, t in tools.TOOLS.items()]


def _data_url(data: bytes, mime: str) -> str:
    return f"data:{mime};base64,{base64.b64encode(data).decode()}"


class OpenRouterBrain(Brain):
    def __init__(self, ui, settings):
        super().__init__(ui, settings)
        self.messages: list[dict] = []
        self._model = None
        self._http = requests.Session()

    def reset(self):
        super().reset()
        self.messages = []

    # ------------------------------------------------------------------ main loop
    def chat(self, user_text: str, attachments: list[dict] | None = None) -> str:
        self.busy = True
        self._cancel.clear()
        snapshot = len(self.messages)
        self._screen_mode = any(a["kind"] == "image" for a in attachments or [])
        self.messages.append({"role": "user", "content": self._user_content(user_text, attachments or [])})
        final_text = ""
        try:
            key = os.environ.get("OPENROUTER_API_KEY", "").strip()
            if not key:
                del self.messages[snapshot:]
                self.ui.error("No OpenRouter key yet. Click ⚙ SETTINGS and paste your free OpenRouter key.")
                return ""
            for _ in range(MAX_STEPS):
                if self._cancel.is_set():
                    del self.messages[snapshot:]
                    return ""
                self.ui.thinking(True)
                try:
                    self._prune_screens()
                    msg = self._generate(key)
                finally:
                    self.ui.thinking(False)
                if self._cancel.is_set():
                    del self.messages[snapshot:]
                    return ""
                calls = msg.get("tool_calls") or []
                keep = {"role": "assistant", "content": msg.get("content") or ""}
                if calls:
                    keep["tool_calls"] = calls
                self.messages.append(keep)
                text = (msg.get("content") or "").strip()
                if text:
                    final_text = text
                    self.ui.begin_reply()
                    self.ui.delta(text)
                if not calls:
                    return final_text
                images = []
                for c in calls:
                    fn = c.get("function") or {}
                    try:
                        args = json.loads(fn.get("arguments") or "{}") or {}
                    except json.JSONDecodeError:
                        args = None
                    tu = SimpleNamespace(id=c.get("id") or fn.get("name"), name=fn.get("name", ""),
                                         input=args if isinstance(args, dict) else {})
                    if args is None or tu.name not in tools.TOOLS:
                        r = {"content": "INVALID_JSON: the tool call could not be read. Send it again.",
                             "is_error": True}
                    else:
                        r = self._run_tool(tu, truncated=False)
                    img = r.pop("_image", None)
                    if img:
                        images.append(img)
                        self._screen_mode = True
                    self.messages.append({"role": "tool", "tool_call_id": tu.id, "content": str(r["content"])})
                if images:
                    self.messages.append({"role": "user", "content": [
                        {"type": "text", "text": "Screenshot(s) from the tool results above:"}] + [
                        {"type": "image_url", "image_url": {"url": _data_url(d, m)}} for d, m in images]})
            self.ui.notice("Stopped after too many steps.")
            return final_text
        except _ApiError as e:
            del self.messages[snapshot:]
            if e.code == 401:
                self.ui.error("OpenRouter rejected the key. Open ⚙ SETTINGS and paste a valid key "
                              "from openrouter.ai/keys.")
            elif e.code == 429:
                self.ui.error("Free OpenRouter limit reached for now (free models have a daily limit). "
                              "Try again later.")
            elif e.code == 403:
                self.ui.error("OpenRouter refuses requests from this internet connection (403 — usually the country "
                              "is blocked). Put your VPN app's address into ⚙ SETTINGS → 'Proxy / VPN port' "
                              "(for example http://127.0.0.1:10809), or turn the VPN on for the whole PC.")
            elif e.code == 402:
                self.ui.error("OpenRouter says this model needs credit. Leave 'OpenRouter model' empty in "
                              "SETTINGS so Ultron picks a free one.")
            else:
                self.ui.error(f"OpenRouter error ({e.code}): {e.text}")
        except requests.exceptions.ProxyError:
            del self.messages[snapshot:]
            self.ui.error("The proxy in ⚙ SETTINGS does not answer. Check its address, or that your VPN app is on.")
        except (requests.exceptions.ConnectionError, requests.exceptions.Timeout):
            del self.messages[snapshot:]
            self.ui.error("Cannot reach OpenRouter. Check the internet connection (or the proxy in ⚙ SETTINGS).")
        except Exception as e:
            del self.messages[snapshot:]
            self.ui.error(f"Internal error: {type(e).__name__}: {e}")
        finally:
            self.busy = False
        return ""

    # ------------------------------------------------------------------ helpers
    def _plan(self) -> list[str]:
        pinned = (self.settings.get("openrouter_model") or "").strip()
        try:
            models = free_models()
        except Exception as e:
            if pinned:
                return [pinned]
            raise _ApiError(0, f"could not load the list of free models: {e}")
        if self._screen_mode:  # screenshots in the conversation: only models that can see images
            seeing = [m for m in models if m["vision"]]
            models = seeing or models
        ids = [m["id"] for m in models]
        if pinned:
            ids = [pinned] + [i for i in ids if i != pinned]
        if self._model in ids:  # the one that answered last time first
            ids.remove(self._model)
            ids.insert(0, self._model)
        return ids[:6]

    def _generate(self, key: str) -> dict:
        effort = self.settings.get("effort", "low")
        last = None
        for model in self._plan():
            body = {"model": model, "messages": [{"role": "system", "content": self._system}] + self.messages,
                    "tools": _tool_specs(), "tool_choice": "auto"}
            try:
                r = self._http.post(f"{API}/chat/completions", json=body, timeout=TIMEOUT.get(effort, 60),
                                    headers={**HEADERS, "Authorization": f"Bearer {key}"})
            except requests.exceptions.Timeout as e:
                print(f"openrouter {model}: timeout, trying next model")
                last = e
                continue
            data = {}
            try:
                data = r.json()
            except ValueError:
                pass
            err = data.get("error") if isinstance(data, dict) else None
            if r.status_code != 200 or err:
                code = (err or {}).get("code") if isinstance(err, dict) else None
                code = code if isinstance(code, int) else r.status_code
                text = (err or {}).get("message") if isinstance(err, dict) else r.text[:300]
                if code == 401:
                    raise _ApiError(code, text or "")
                if code in RETRY_NEXT or code in (400, 402, 403):
                    print(f"openrouter {model}: {code} {str(text)[:120]}, trying next model")
                    last = _ApiError(code, text or "")
                    continue
                raise _ApiError(code, text or "")
            choice = (data.get("choices") or [{}])[0]
            msg = choice.get("message") or {}
            if not msg.get("content") and not msg.get("tool_calls"):
                print(f"openrouter {model}: empty answer, trying next model")
                last = _ApiError(502, "empty answer")
                continue
            self._model = model
            return msg
        if isinstance(last, Exception):
            raise last
        raise _ApiError(503, "no free model answered")

    @staticmethod
    def _user_content(user_text, attachments):
        from . import attachments as att
        if not attachments:
            return user_text or "(no message)"
        parts = []
        for it in attachments:
            if it["kind"] == "image":
                parts.append({"type": "image_url", "image_url": {"url": _data_url(it["data"], it["mime"])}})
            elif it["kind"] == "text":
                parts.append({"type": "text", "text": f"=== {it['path']} ===\n{it['text']}"})
            elif it["kind"] == "pdf":
                parts.append({"type": "file", "file": {"filename": os.path.basename(it["path"]),
                                                       "file_data": _data_url(it["data"], it["mime"])}})
        parts.append({"type": "text", "text": att.header(attachments) + "\n\n" + (user_text or "(no message)")})
        return parts

    def _prune_screens(self, keep: int = 2):
        found = [m for m in self.messages if m["role"] == "user" and isinstance(m["content"], list)
                 and any(p.get("type") == "image_url" for p in m["content"])
                 and m["content"][0].get("text", "").startswith("Screenshot(s)")]
        for m in found[:-keep] if len(found) > keep else []:
            m["content"] = "[older screenshot removed]"


class _ApiError(Exception):
    def __init__(self, code: int, text: str):
        super().__init__(f"{code}: {text}")
        self.code, self.text = code, text
