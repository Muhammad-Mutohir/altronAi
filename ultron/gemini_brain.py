"""Free brain: Google Gemini (free tier of the Gemini API) with the same PC tools.

Same interface as brain.Brain (chat / reset / cancel / busy) and the same
approval gate for risky tools, so the UI does not care which brain is used.
"""
from __future__ import annotations

import os
from types import SimpleNamespace

from . import tools
from .brain import MAX_STEPS, Brain

# Model plans per "Thinking depth" setting: (model, thinking level or None=default).
# Measured: gemini-3.5-flash-lite with MINIMAL thinking answers a tool command in ~4 s.
MODEL_PLANS = {
    "low": [("gemini-3.5-flash-lite", "MINIMAL"), ("gemini-3.5-flash", "MINIMAL"), ("gemini-3.8-flash", "LOW")],
    "medium": [("gemini-3.5-flash", "LOW"), ("gemini-3.5-flash-lite", "LOW"), ("gemini-3.8-flash", "LOW")],
    "high": [("gemini-4-hydrogen", None), ("gemini-3.8-flash", None), ("gemini-3.5-flash", None),
             ("gemini-3.5-flash-lite", "LOW")],
}
# While looking at the screen and clicking: flash-lite misses buttons, 3.5-flash hits them.
SCREEN_PLAN = [("gemini-3.5-flash", "MINIMAL"), ("gemini-3.8-flash", "LOW"), ("gemini-3.5-flash-lite", "LOW")]
GEMINI_MODELS = [m for m, _ in MODEL_PLANS["high"]]
TIMEOUT_MS = {"low": 20_000, "medium": 35_000, "high": 60_000}
RETRY_NEXT = {404, 429, 500, 502, 503, 504}  # model missing / its quota used up / overloaded


def _strip_extra(schema):
    """Gemini's schema dialect: drop additionalProperties everywhere."""
    if isinstance(schema, dict):
        return {k: _strip_extra(v) for k, v in schema.items() if k != "additionalProperties"}
    if isinstance(schema, list):
        return [_strip_extra(v) for v in schema]
    return schema


def _declarations():
    return [{"name": n, "description": t["description"], "parameters_json_schema": _strip_extra(t["schema"])}
            for n, t in tools.TOOLS.items()]


def _fix_numbers(name: str, args: dict) -> dict:
    """Gemini may send JSON numbers as floats; our integer fields want ints."""
    props = tools.TOOLS.get(name, {}).get("schema", {}).get("properties", {})
    out = dict(args or {})
    for k, v in out.items():
        if props.get(k, {}).get("type") == "integer" and isinstance(v, float) and v.is_integer():
            out[k] = int(v)
    return out


class GeminiBrain(Brain):
    def __init__(self, ui, settings):
        super().__init__(ui, settings)
        self.contents: list = []
        self._model = None

    def reset(self):
        super().reset()
        self.contents = []

    def chat(self, user_text: str, attachments: list[dict] | None = None) -> str:
        from google import genai
        from google.genai import errors, types

        self.busy = True
        self._cancel.clear()
        snapshot = len(self.contents)
        self._screen_mode = False
        self.contents.append(types.Content(role="user", parts=self._user_parts(types, user_text, attachments or [])))
        final_text = ""
        try:
            key = os.environ.get("GEMINI_API_KEY", "").strip()
            if not key:
                del self.contents[snapshot:]
                self.ui.error("No free Gemini key yet. Click ⚙ SETTINGS and paste your Gemini API key.")
                return ""
            # No SDK-level retries: when a model is overloaded we switch to the next one instead.
            effort = self.settings.get("effort", "low")
            if effort not in MODEL_PLANS:
                effort = "low"
            client = genai.Client(api_key=key, http_options=types.HttpOptions(
                timeout=TIMEOUT_MS[effort], retry_options=types.HttpRetryOptions(attempts=1)))
            base = dict(
                system_instruction=self._system,
                tools=[types.Tool(function_declarations=_declarations())],
                automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
            )
            config = (types, base, MODEL_PLANS[effort])
            for _ in range(MAX_STEPS):
                if self._cancel.is_set():
                    del self.contents[snapshot:]
                    return ""
                self.ui.thinking(True)
                try:
                    self._prune_screens(types)
                    resp = self._generate(client, config, errors)
                finally:
                    self.ui.thinking(False)
                if self._cancel.is_set():
                    del self.contents[snapshot:]
                    return ""
                cand = (resp.candidates or [None])[0]
                if cand is None or cand.content is None:
                    del self.contents[snapshot:]
                    reason = getattr(cand, "finish_reason", None) or getattr(resp, "prompt_feedback", None)
                    self.ui.error(f"Gemini gave no answer ({reason}). Try saying it differently.")
                    return ""
                # Keep the model's own content unchanged (it carries thought signatures).
                self.contents.append(cand.content)
                text = "".join(p.text for p in (cand.content.parts or [])
                               if getattr(p, "text", None) and not getattr(p, "thought", False)).strip()
                if text:
                    final_text = text
                    self.ui.begin_reply()
                    self.ui.delta(text)
                calls = resp.function_calls or []
                if not calls:
                    return final_text
                parts, images = [], []
                for fc in calls:
                    tu = SimpleNamespace(id=fc.id or fc.name, name=fc.name, input=_fix_numbers(fc.name, fc.args))
                    r = self._run_tool(tu, truncated=False)
                    img = r.pop("_image", None)
                    if img:
                        images.append(types.Part.from_bytes(data=img[0], mime_type=img[1]))
                        self._screen_mode = True
                    key_name = "error" if r.get("is_error") else "result"
                    parts.append(types.Part.from_function_response(
                        name=fc.name, response={key_name: r["content"]}, id=fc.id))
                self.contents.append(types.Content(role="user", parts=parts + images))
            self.ui.notice("Stopped after too many steps.")
            return final_text
        except errors.ClientError as e:
            del self.contents[snapshot:]
            msg = str(getattr(e, "message", "") or e)
            if e.code == 429:
                self.ui.error("Free Gemini limit reached for now. Wait a minute (or until tomorrow for the "
                              "daily limit) and try again.")
            elif "location is not supported" in msg.lower() or "not available in your country" in msg.lower():
                self.ui.error("Google does not offer Gemini in this country. Open ⚙ SETTINGS and either put your "
                              "VPN app's address into 'Proxy', or switch Brain to 'OpenRouter free models'.")
            elif e.code in (401, 403) or "API key" in msg or "API_KEY" in msg:
                self.ui.error("Google rejected the Gemini key. Open ⚙ SETTINGS and paste a valid key "
                              "from aistudio.google.com/apikey.")
            else:
                self.ui.error(f"Gemini error ({e.code}): {msg}")
        except errors.ServerError:
            del self.contents[snapshot:]
            self.ui.error("Google's servers are busy right now. Try again in a moment.")
        except Exception as e:
            del self.contents[snapshot:]
            name = type(e).__name__
            if "Connect" in name or "Timeout" in name:
                self.ui.error("Cannot reach Google. Check your internet connection"
                              + (" and that your VPN app (the proxy in ⚙ SETTINGS) is on." if os.environ.get("ULTRON_PROXY") else "."))
            else:
                self.ui.error(f"Internal error: {name}: {e}")
        finally:
            self.busy = False
        return ""

    @staticmethod
    def _user_parts(types, user_text, attachments):
        from . import attachments as att
        if not attachments:
            return [types.Part(text=user_text)]
        parts = []
        for it in attachments:
            if it["kind"] in ("image", "pdf"):
                parts.append(types.Part.from_bytes(data=it["data"], mime_type=it["mime"]))
            elif it["kind"] == "text":
                parts.append(types.Part(text=f"=== {it['path']} ===\n{it['text']}"))
        parts.append(types.Part(text=att.header(attachments) + "\n\n" + (user_text or "(no message)")))
        return parts

    def _prune_screens(self, types, keep: int = 2):
        """Old screenshots make every request bigger and slower: keep only the newest ones."""
        found = []
        for c in self.contents:
            parts = c.parts or []
            if c.role == "user" and any(getattr(p, "function_response", None) for p in parts):
                for i, p in enumerate(parts):
                    if getattr(p, "inline_data", None):
                        found.append((c, i))
        for c, i in found[:-keep] if len(found) > keep else []:
            c.parts[i] = types.Part(text="[older screenshot removed]")

    def _generate(self, client, config, errors):
        types, base, plan = config
        if getattr(self, "_screen_mode", False) and self.settings.get("effort", "low") != "high":
            plan = SCREEN_PLAN
        # Try the model that answered last time first, then the rest of the plan.
        plan = sorted(plan, key=lambda mp: mp[0] != self._model)
        last = None
        for model, level in plan:
            cfg = types.GenerateContentConfig(
                **base, thinking_config=types.ThinkingConfig(thinking_level=level) if level else None)
            try:
                resp = client.models.generate_content(model=model, contents=self.contents, config=cfg)
                self._model = model
                return resp
            except (errors.ClientError, errors.ServerError) as e:
                if e.code in RETRY_NEXT or (e.code == 400 and "thinking" in str(e).lower()):
                    print(f"gemini {model}: {e.code}, trying next model")
                    last = e
                    continue
                raise
            except Exception as e:
                if "Timeout" in type(e).__name__:  # too slow right now: try the next one
                    print(f"gemini {model}: timeout, trying next model")
                    last = e
                    continue
                raise
        raise last
