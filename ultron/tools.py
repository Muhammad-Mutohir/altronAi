"""PC tools Ultron can use.

Every tool has:
  - a JSON schema (sent to Claude)
  - a "check" function: returns None if the action is safe to run right away,
    or a text that describes the EXACT action, shown to the user for approval
  - a "run" function that does the work and returns text for Claude
"""
from __future__ import annotations

import ctypes
import fnmatch
import os
import platform
import shutil
import subprocess
import time
import webbrowser
import winreg
from datetime import datetime
from pathlib import Path
from urllib.parse import quote_plus

# ---------------------------------------------------------------- helpers

CREATE_NO_WINDOW = 0x08000000
MAX_OUTPUT = 8000
RISKY_OPEN_EXT = {".exe", ".bat", ".cmd", ".ps1", ".msi", ".vbs", ".js", ".jse",
                  ".wsf", ".scr", ".com", ".lnk", ".reg", ".hta", ".pif"}
SKIP_DIRS = {"node_modules", ".git", "__pycache__", ".venv", "venv", "$recycle.bin",
             "appdata", "windows", "program files", "program files (x86)",
             "programdata", "system volume information", ".gradle", ".m2", ".cache"}


def _known_folder(csidl: int, fallback: str) -> Path:
    buf = ctypes.create_unicode_buffer(260)
    if ctypes.windll.shell32.SHGetFolderPathW(None, csidl, None, 0, buf) == 0 and buf.value:
        return Path(buf.value)
    return Path.home() / fallback


HOME = Path.home()
DESKTOP = _known_folder(0x10, "Desktop")
DOCUMENTS = _known_folder(0x05, "Documents")
PROJECTS_DIR = DESKTOP / "Ultron Projects"


def user_folders() -> dict[str, Path]:
    folders = {
        "Desktop": DESKTOP,
        "Documents": DOCUMENTS,
        "Downloads": HOME / "Downloads",
        "Pictures": _known_folder(0x27, "Pictures"),
        "Music": _known_folder(0x0D, "Music"),
        "Videos": _known_folder(0x0E, "Videos"),
    }
    onedrive = os.environ.get("OneDrive")
    if onedrive:
        folders["OneDrive"] = Path(onedrive)
    return {k: v for k, v in folders.items() if v.exists()}


def _p(path: str) -> Path:
    """Turn a user/model supplied path into an absolute Path."""
    path = os.path.expandvars(os.path.expanduser(path.strip().strip('"')))
    p = Path(path)
    if not p.is_absolute():
        p = HOME / p
    return p.resolve()


def _clip(text: str, limit: int = MAX_OUTPUT) -> str:
    if len(text) <= limit:
        return text
    return text[:limit] + f"\n... [cut, {len(text) - limit} more characters]"


# ---------------------------------------------------------------- open apps

APP_ALIASES = {
    "chrome": "chrome", "google chrome": "chrome", "google": "chrome",
    "edge": "msedge", "microsoft edge": "msedge",
    "firefox": "firefox", "opera": "opera", "brave": "brave",
    "notepad": "notepad", "calculator": "calc", "calc": "calc",
    "paint": "mspaint", "explorer": "explorer", "file explorer": "explorer",
    "files": "explorer", "cmd": "cmd", "command prompt": "cmd",
    "powershell": "powershell", "terminal": "wt", "windows terminal": "wt",
    "task manager": "taskmgr", "control panel": "control",
    "word": "winword", "excel": "excel", "powerpoint": "powerpnt",
    "outlook": "outlook", "vs code": "code", "vscode": "code",
    "visual studio code": "code", "snipping tool": "snippingtool",
    "spotify": "spotify", "discord": "discord", "steam": "steam",
    "telegram": "telegram",
}
URI_APPS = {
    "settings": "ms-settings:", "windows settings": "ms-settings:",
    "store": "ms-windows-store:", "microsoft store": "ms-windows-store:",
    "camera": "microsoft.windows.camera:", "clock": "ms-clock:",
    "mail": "outlookmail:", "calendar": "outlookcal:",
    "photos": "ms-photos:", "weather": "bingweather:",
}


def _app_path_from_registry(exe: str) -> str | None:
    key_path = rf"Software\Microsoft\Windows\CurrentVersion\App Paths\{exe}.exe"
    for root in (winreg.HKEY_CURRENT_USER, winreg.HKEY_LOCAL_MACHINE):
        try:
            with winreg.OpenKey(root, key_path) as k:
                value, _ = winreg.QueryValueEx(k, None)
                value = os.path.expandvars(value.strip('"'))
                if value and Path(value).exists():
                    return value
        except OSError:
            pass
    return None


def _start_menu_shortcuts():
    roots = [
        Path(os.environ.get("ProgramData", r"C:\ProgramData")) / r"Microsoft\Windows\Start Menu\Programs",
        Path(os.environ.get("APPDATA", "")) / r"Microsoft\Windows\Start Menu\Programs",
        DESKTOP, Path(r"C:\Users\Public\Desktop"),
    ]
    for root in roots:
        if root.exists():
            yield from root.rglob("*.lnk")
            yield from root.rglob("*.url")


def find_app(name: str) -> tuple[str, str] | None:
    """Return (kind, target) for an app name, or None if not found."""
    low = name.strip().lower().removesuffix(".exe")
    if low in URI_APPS:
        return "uri", URI_APPS[low]
    exe = APP_ALIASES.get(low, low)
    target = _app_path_from_registry(exe) or shutil.which(exe)
    if target:
        return "exe", target
    best = None
    for lnk in _start_menu_shortcuts():
        stem = lnk.stem.lower()
        if "uninstall" in stem:
            continue
        if stem == low:
            best = lnk
            break
        if low in stem and (best is None or len(stem) < len(best.stem)):
            best = lnk
    if best:
        return "shortcut", str(best)
    return None


def open_app_run(inp: dict) -> str:
    name = inp["name"].strip()
    hit = find_app(name)
    if not hit:
        return f"ERROR: could not find an app called '{name}' on this PC."
    os.startfile(hit[1])
    return f"Opened {name} ({hit[1]})."


# ---------------------------------------------------------------- web

def open_website_run(inp: dict) -> str:
    url = inp["url"].strip()
    if not url.lower().startswith(("http://", "https://")):
        url = "https://" + url
    webbrowser.open(url)
    return f"Opened {url} in the default browser."


def web_search_run(inp: dict) -> str:
    q = inp["query"].strip()
    url = "https://www.google.com/search?q=" + quote_plus(q)
    webbrowser.open(url)
    return f"Opened a Google search for: {q}"


# ---------------------------------------------------------------- files

def find_files_run(inp: dict) -> str:
    pattern = inp["name"].strip()
    if not any(c in pattern for c in "*?["):
        pattern = f"*{pattern}*"
    pattern = pattern.lower()
    max_results = max(1, min(int(inp.get("max_results") or 30), 200))
    if inp.get("folder"):
        roots = [_p(inp["folder"])]
    else:
        roots = list(dict.fromkeys(user_folders().values()))
    found: list[str] = []
    deadline = time.time() + 20
    for root in roots:
        if not root.exists():
            continue
        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [d for d in dirnames if d.lower() not in SKIP_DIRS and not d.startswith(".")]
            for d in dirnames:
                if fnmatch.fnmatch(d.lower(), pattern):
                    found.append(str(Path(dirpath) / d) + "\\  [folder]")
            for f in filenames:
                if fnmatch.fnmatch(f.lower(), pattern):
                    found.append(str(Path(dirpath) / f))
            if len(found) >= max_results or time.time() > deadline:
                break
        if len(found) >= max_results or time.time() > deadline:
            break
    where = ", ".join(str(r) for r in roots)
    if not found:
        return f"No files or folders matching '{inp['name']}' found in: {where}"
    note = " (search stopped early: time limit)" if time.time() > deadline else ""
    found = found[:max_results]
    more = " (showing the first results only)" if len(found) == max_results else ""
    return f"Found {len(found)} match(es) in {where}{note}{more}:\n" + "\n".join(found)


def list_folder_run(inp: dict) -> str:
    p = _p(inp["path"])
    if not p.exists():
        return f"ERROR: {p} does not exist."
    if p.is_file():
        return f"{p} is a file ({p.stat().st_size} bytes)."
    lines = []
    for i, child in enumerate(sorted(p.iterdir(), key=lambda c: (c.is_file(), c.name.lower()))):
        if i >= 300:
            lines.append("... (more items not shown)")
            break
        try:
            lines.append(f"{child.name}{'/' if child.is_dir() else f'  ({child.stat().st_size} bytes)'}")
        except OSError:
            lines.append(child.name)
    return f"Contents of {p}:\n" + ("\n".join(lines) or "(empty)")


def read_file_run(inp: dict) -> str:
    p = _p(inp["path"])
    if not p.is_file():
        return f"ERROR: {p} is not a file."
    data = p.read_bytes()[:100_000]
    for enc in ("utf-8", "cp1251"):
        try:
            return _clip(data.decode(enc), 30000)
        except UnicodeDecodeError:
            continue
    return "ERROR: this file is not a text file."


def open_path_check(inp: dict) -> str | None:
    p = _p(inp["path"])
    if p.suffix.lower() in RISKY_OPEN_EXT:
        return f"Open / run this program or script:\n{p}"
    return None


def open_path_run(inp: dict) -> str:
    p = _p(inp["path"])
    if not p.exists():
        return f"ERROR: {p} does not exist."
    os.startfile(str(p))
    return f"Opened {p}."


def write_file_check(inp: dict) -> str:
    p = _p(inp["path"])
    verb = "OVERWRITE existing file" if p.exists() else "Create new file"
    preview = _clip(inp["content"], 600)
    return f"{verb}:\n{p}\n\n--- content preview ---\n{preview}"


def write_file_run(inp: dict) -> str:
    p = _p(inp["path"])
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(inp["content"], encoding="utf-8")
    return f"Wrote {len(inp['content'])} characters to {p}."


def delete_path_check(inp: dict) -> str:
    p = _p(inp["path"])
    kind = "folder (and everything inside)" if p.is_dir() else "file"
    return f"Move this {kind} to the Recycle Bin:\n{p}"


def delete_path_run(inp: dict) -> str:
    from send2trash import send2trash
    p = _p(inp["path"])
    if not p.exists():
        return f"ERROR: {p} does not exist."
    send2trash(str(p))
    return f"Moved {p} to the Recycle Bin (it can be restored from there)."


# ---------------------------------------------------------------- projects

def _project_root(inp: dict) -> Path:
    base = _p(inp["location"]) if inp.get("location") else PROJECTS_DIR
    safe_name = "".join(c for c in inp["name"] if c not in '<>:"/\\|?*').strip(" .") or "project"
    return (base / safe_name).resolve()


def _project_files(inp: dict, root: Path) -> list[tuple[Path, str]]:
    out = []
    for f in inp.get("files") or []:
        rel = str(f.get("path", "")).replace("\\", "/").lstrip("/")
        target = (root / rel).resolve()
        if not rel or not target.is_relative_to(root):
            raise ValueError(f"file path '{rel}' leaves the project folder")
        out.append((target, str(f.get("content", ""))))
    return out


def create_project_check(inp: dict) -> str:
    root = _project_root(inp)
    lines = [f"Create project folder:\n{root}", "", "Files:"]
    try:
        for target, content in _project_files(inp, root):
            mark = "  (OVERWRITE)" if target.exists() else ""
            lines.append(f"  {target.relative_to(root)}  ({len(content)} chars){mark}")
    except ValueError as e:
        lines.append(f"  [invalid: {e}]")
    if not inp.get("files"):
        lines.append("  (empty folder)")
    return "\n".join(lines)


def create_project_run(inp: dict) -> str:
    root = _project_root(inp)
    files = _project_files(inp, root)
    root.mkdir(parents=True, exist_ok=True)
    for target, content in files:
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(content, encoding="utf-8")
    return f"Created project at {root} with {len(files)} file(s)."


# ---------------------------------------------------------------- shell

def run_command_check(inp: dict) -> str:
    cwd = _p(inp["cwd"]) if inp.get("cwd") else HOME
    return f"Run PowerShell command:\n{inp['command']}\n\nin folder: {cwd}"


def run_command_run(inp: dict) -> str:
    cwd = _p(inp["cwd"]) if inp.get("cwd") else HOME
    if not cwd.exists():
        return f"ERROR: folder {cwd} does not exist."
    script = ("[Console]::OutputEncoding=[Text.Encoding]::UTF8; "
              "$ProgressPreference='SilentlyContinue'; " + inp["command"])
    try:
        r = subprocess.run(
            ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script],
            cwd=str(cwd), capture_output=True, timeout=180, creationflags=CREATE_NO_WINDOW,
        )
    except subprocess.TimeoutExpired:
        return "ERROR: command took longer than 3 minutes and was stopped."
    out = r.stdout.decode("utf-8", "replace")
    err = r.stderr.decode("utf-8", "replace")
    text = f"exit code: {r.returncode}\n"
    if out.strip():
        text += f"output:\n{out}\n"
    if err.strip():
        text += f"errors:\n{err}\n"
    return _clip(text)


def system_info_run(inp: dict) -> str:
    folders = "\n".join(f"  {k}: {v}" for k, v in user_folders().items())
    total, used, free = shutil.disk_usage(HOME.anchor)
    return (
        f"Time: {datetime.now():%A %d %B %Y, %H:%M}\n"
        f"OS: {platform.platform()}\nUser: {os.environ.get('USERNAME')}\n"
        f"Home: {HOME}\nFolders:\n{folders}\n"
        f"Default projects folder: {PROJECTS_DIR}\n"
        f"Disk {HOME.anchor}: {free // 2**30} GB free of {total // 2**30} GB"
    )


# ---------------------------------------------------------------- media & youtube

VK = {"play_pause": 0xB3, "next": 0xB0, "previous": 0xB1, "stop": 0xB2,
      "mute": 0xAD, "volume_down": 0xAE, "volume_up": 0xAF}


def _press(vk: int):
    ctypes.windll.user32.keybd_event(vk, 0, 0, 0)
    ctypes.windll.user32.keybd_event(vk, 0, 2, 0)


def media_control_run(inp: dict) -> str:
    action = inp["action"]
    if action not in VK:
        return f"ERROR: unknown action '{action}'. Use one of: {', '.join(VK)}"
    steps = 1
    if action in ("volume_up", "volume_down"):
        steps = max(1, min(int(inp.get("steps") or 5), 50))  # each step is about 2%
    for _ in range(steps):
        _press(VK[action])
        time.sleep(0.02)
    return f"Done: {action}" + (f" x{steps} (about {steps * 2}%)" if steps > 1 else "")


def play_youtube_run(inp: dict) -> str:
    import re
    import urllib.request
    q = inp["query"].strip()
    search = "https://www.youtube.com/results?search_query=" + quote_plus(q)
    try:
        req = urllib.request.Request(search, headers={"User-Agent": "Mozilla/5.0", "Accept-Language": "en"})
        html = urllib.request.urlopen(req, timeout=8).read().decode("utf-8", "ignore")
        m = re.search(r'"videoId":"([\w-]{11})"', html)
        if m:
            url = f"https://www.youtube.com/watch?v={m.group(1)}"
            webbrowser.open(url)
            return f"Playing the top YouTube result for '{q}': {url}"
    except Exception:
        pass
    webbrowser.open(search)
    return f"Opened YouTube search results for '{q}' (could not pick a video automatically)."


def close_app_check(inp: dict) -> str:
    return f"Close (force quit) the program:\n{inp['name']}\nUnsaved work in it will be lost."


def close_app_run(inp: dict) -> str:
    name = inp["name"].strip().lower().removesuffix(".exe")
    exe = APP_ALIASES.get(name, name)
    r = subprocess.run(["taskkill", "/IM", f"{exe}.exe", "/F"], capture_output=True,
                       creationflags=CREATE_NO_WINDOW)
    out = (r.stdout + r.stderr).decode("cp866", "replace").strip()
    return out if r.returncode == 0 else f"ERROR: could not close {exe}.exe: {out}"


# ---------------------------------------------------------------- screen

LAST_SCREEN = {"png": None, "n": 0}


def _shot(text: str) -> dict:
    from . import control
    png, w, h = control.screenshot()
    LAST_SCREEN["png"] = png
    LAST_SCREEN["n"] += 1
    cx, cy = control.cursor()
    return {"text": f"{text} Screenshot of the main screen attached ({w}x{h} px). "
                    f"Mouse (red ring) is at x={cx}, y={cy} on the 0-1000 scale.",
            "image": png, "mime": "image/jpeg"}


def take_screenshot_run(inp: dict):
    return _shot("")


# ---------------------------------------------------------------- mouse & keyboard control
CONTROL = {"granted": False}  # reset at the start of every user message


def control_check(inp: dict) -> str | None:
    if CONTROL["granted"]:
        return None
    return ("Let Ultron take control of your MOUSE and KEYBOARD for this task.\n"
            "To stop him at any moment: move your mouse into the TOP-LEFT corner of the screen.")


def _control(fn):
    def run(inp: dict):
        from . import control
        CONTROL["granted"] = True
        try:
            msg = fn(control, inp)
        except control.Stopped as e:
            CONTROL["granted"] = False
            return str(e)
        time.sleep(0.7)  # let the screen update before looking again
        return _shot(msg)
    return run


computer_click_run = _control(lambda c, i: (c.click(i["x"], i["y"], i.get("button", "left"), bool(i.get("double"))),
                                            f"Clicked at x={i['x']}, y={i['y']}.")[1])
computer_type_run = _control(lambda c, i: (c.type_text(i["text"]), i.get("press_enter") and c.press("enter"),
                                           f"Typed {len(i['text'])} characters.")[2])
computer_key_run = _control(lambda c, i: (c.press(i["keys"]), f"Pressed {i['keys']}.")[1])
computer_scroll_run = _control(lambda c, i: (c.scroll(i["x"], i["y"], int(i["amount"])),
                                             f"Scrolled {i['amount']}.")[1])
computer_hold_key_run = _control(lambda c, i: (c.hold(i["keys"], i["seconds"]),
                                               f"Held {i['keys']} for {i['seconds']} s.")[1])
computer_move_run = _control(lambda c, i: (c.move(i["x"], i["y"]), f"Mouse moved to x={i['x']}, y={i['y']}.")[1])


def computer_wait_run(inp: dict):
    time.sleep(max(0.2, min(float(inp["seconds"]), 30.0)))
    return _shot(f"Waited {inp['seconds']} s.")


computer_drag_run = _control(lambda c, i: (c.drag(i["x1"], i["y1"], i["x2"], i["y2"]), "Dragged.")[1])


GAME_DO = ("key", "hold", "down", "up", "click", "mouse_down", "mouse_up", "move", "look", "type", "wait", "scroll")


def _game_actions(c, inp: dict) -> str:
    """Run a fast burst of game inputs with NO screenshots in between (like a human combo)."""
    steps = inp.get("steps") or []
    if not isinstance(steps, list) or not steps:
        raise ValueError("steps must be a non-empty list")
    done, start = [], time.time()
    for n, st in enumerate(steps[:40], 1):
        if time.time() - start > 20:
            done.append("(stopped: burst longer than 20 s)")
            break
        do = str(st.get("do", "")).lower()
        k, sec = str(st.get("keys", "")), float(st.get("seconds", 0.2) or 0.2)
        if do == "key":
            c.press(k)
        elif do == "hold":
            c.hold(k, sec)
        elif do == "down":
            c.key_down(k)
        elif do == "up":
            c.key_up(k)
        elif do == "click":
            if "x" in st and "y" in st:
                c.click(st["x"], st["y"], st.get("button", "left"), bool(st.get("double")))
            else:
                c.button_down(st.get("button", "left")); time.sleep(0.04); c.button_up(st.get("button", "left"))
        elif do == "mouse_down":
            if "x" in st and "y" in st:
                c.move(st["x"], st["y"])
            c.button_down(st.get("button", "left"))
        elif do == "mouse_up":
            c.button_up(st.get("button", "left"))
        elif do == "move":
            c.move(st["x"], st["y"])
        elif do == "look":
            c.look(float(st.get("dx", 0)), float(st.get("dy", 0)), sec)
        elif do == "type":
            c.type_text(str(st.get("text", "")))
        elif do == "wait":
            time.sleep(max(0.0, min(sec, 5.0)))
        elif do == "scroll":
            c.scroll(st.get("x", 500), st.get("y", 500), int(st.get("amount", -3)))
        else:
            raise ValueError(f"step {n}: unknown 'do' {do!r}, use one of {', '.join(GAME_DO)}")
        done.append(do)
    held = len(c.HELD_KEYS) + len(c.HELD_BUTTONS)
    return (f"Did {len(done)} steps in {time.time() - start:.1f} s: {', '.join(done)}."
            + (f" Still HOLDING {held} key(s)/button(s) - send 'up' / 'mouse_up' to release." if held else ""))


game_actions_run = _control(_game_actions)


def release_keys_run(inp: dict) -> str:
    from . import control
    control.release_all()
    return "Released every held key and mouse button."


# ---------------------------------------------------------------- power & phone
def power_check(inp: dict) -> str | None:
    a = inp["action"]
    if a in ("lock", "cancel"):
        return None
    return {"shutdown": "SHUT DOWN the computer (in 60 seconds)",
            "restart": "RESTART the computer (in 60 seconds)",
            "sleep": "Put the computer to SLEEP"}.get(a, f"power action: {a}")


def power_run(inp: dict) -> str:
    a = inp["action"]
    cmds = {
        "shutdown": ["shutdown", "/s", "/t", "60", "/c", "Ultron: shutting down in 60 seconds."],
        "restart": ["shutdown", "/r", "/t", "60", "/c", "Ultron: restarting in 60 seconds."],
        "cancel": ["shutdown", "/a"],
        "lock": ["rundll32.exe", "user32.dll,LockWorkStation"],
        "sleep": ["rundll32.exe", "powrprof.dll,SetSuspendState", "0,1,0"],
    }
    if a not in cmds:
        return "ERROR: action must be shutdown, restart, sleep, lock or cancel"
    subprocess.run(cmds[a], creationflags=0x08000000, capture_output=True)
    return {"shutdown": "Shutdown in 60 seconds (say 'cancel shutdown' to stop it).",
            "restart": "Restart in 60 seconds.", "cancel": "Shutdown/restart cancelled.",
            "lock": "Computer locked.", "sleep": "Going to sleep."}[a]


PHONE = {"send": None}  # set by the app when the phone (Telegram) is linked


def send_phone_message_run(inp: dict) -> str:
    if not PHONE["send"]:
        return "ERROR: the phone is not linked yet (SETTINGS -> Phone)."
    PHONE["send"](inp["text"])
    return "Message sent to the user's phone."


# ---------------------------------------------------------------- HUB: 3D worlds, panels, themes, timer
UI = {"js": None}  # set by the app: UIBridge._js(fn, *args) runs window.ultron.fn(...) in the window
WORLDS = ("solar earth blackhole galaxy warp saturn comet nebula moon dna atom orbitals h2o co2 ch4 nh3 benzene ethanol nacl "
          "diamond c60 lorenz mobius klein tesseract knots tree menger sierpinski wave mandel sunflower spiro pendulums cradle "
          "interference magnet doublependulum prism sound fireworks balls tornado swarm matrix city terrain ocean volcano heart "
          "clock cube3 snow fireflies bridge").split()
PANELS = ("worlds", "lab", "holo", "jarvis", "focus", "quiz", "briefing", "themes", "gestures", "hub", "sound", "close")
THEMES = ("ultron", "jarvis", "gold", "toxic", "violet", "cyan", "ice", "pink")


def _ui(fn: str, *args) -> bool:
    if not UI["js"]:
        return False
    UI["js"](fn, *args)
    return True


def show_3d_run(inp: dict) -> str:
    w = inp["world"].strip().lower()
    if not _ui("showWorld", w):
        return "ERROR: the window is not ready."
    return f"Opened 3D world '{w}'." + ("" if w in WORLDS else " (matched by name; ids: " + ", ".join(WORLDS) + ")")


def open_panel_run(inp: dict) -> str:
    p = inp["panel"].strip().lower()
    if p not in PANELS:
        return f"ERROR: unknown panel. Use one of: {', '.join(PANELS)}"
    return "Opened " + p if _ui("openPanel", p) else "ERROR: the window is not ready."


def set_theme_run(inp: dict) -> str:
    t = inp["theme"].strip().lower()
    if t not in THEMES:
        return f"ERROR: unknown theme. Use one of: {', '.join(THEMES)}"
    return "Theme set to " + t if _ui("setTheme", t) else "ERROR: the window is not ready."


def focus_timer_run(inp: dict) -> str:
    m = max(1, min(int(inp.get("minutes") or 25), 180))
    return f"Focus timer started for {m} minutes." if _ui("focusStart", m) else "ERROR: the window is not ready."


# ---------------------------------------------------------------- reminders & memory

APP_DIR = Path(__file__).resolve().parent.parent
REMINDERS_FILE = APP_DIR / "reminders.json"
MEMORY_FILE = APP_DIR / "memory.json"


def _load(path: Path) -> list:
    import json
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return []


def _save(path: Path, data: list):
    import json
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def load_reminders() -> list:
    return _load(REMINDERS_FILE)


def save_reminders(items: list):
    _save(REMINDERS_FILE, items)


def set_reminder_run(inp: dict) -> str:
    from datetime import timedelta
    now = datetime.now()
    if inp.get("minutes") is not None:
        due = now + timedelta(minutes=float(inp["minutes"]))
    elif inp.get("at"):
        s = inp["at"].strip()
        due = None
        for fmt in ("%Y-%m-%d %H:%M", "%H:%M", "%d.%m.%Y %H:%M"):
            try:
                due = datetime.strptime(s, fmt)
                break
            except ValueError:
                continue
        if due is None:
            return "ERROR: 'at' must look like 'HH:MM' or 'YYYY-MM-DD HH:MM'."
        if due.year == 1900:
            due = due.replace(year=now.year, month=now.month, day=now.day)
            if due <= now:
                due += timedelta(days=1)
    else:
        return "ERROR: give either 'minutes' or 'at'."
    items = load_reminders()
    rid = max([i["id"] for i in items], default=0) + 1
    items.append({"id": rid, "text": inp["text"], "due": due.strftime("%Y-%m-%d %H:%M:%S")})
    save_reminders(items)
    return f"Reminder #{rid} set for {due:%A %d %B %H:%M}: {inp['text']}"


def list_reminders_run(inp: dict) -> str:
    items = load_reminders()
    if not items:
        return "No reminders set."
    return "\n".join(f"#{i['id']} at {i['due'][:16]}: {i['text']}" for i in items)


def cancel_reminder_run(inp: dict) -> str:
    items = load_reminders()
    left = [i for i in items if i["id"] != inp["id"]]
    if len(left) == len(items):
        return f"ERROR: no reminder #{inp['id']}."
    save_reminders(left)
    return f"Reminder #{inp['id']} cancelled."


def load_memory() -> list:
    return _load(MEMORY_FILE)


def remember_run(inp: dict) -> str:
    notes = load_memory()
    notes.append({"note": inp["note"], "saved": datetime.now().strftime("%Y-%m-%d")})
    _save(MEMORY_FILE, notes[-100:])
    return "Saved to long-term memory."


def forget_run(inp: dict) -> str:
    text = inp["text"].lower()
    notes = load_memory()
    left = [n for n in notes if text not in n["note"].lower()]
    _save(MEMORY_FILE, left)
    return f"Forgot {len(notes) - len(left)} note(s)."


# ---------------------------------------------------------------- registry

def _schema(props: dict, required: list[str]) -> dict:
    return {"type": "object", "properties": props, "required": required, "additionalProperties": False}


S = {"type": "string"}

N = {"type": "number"}
B = {"type": "boolean"}

TOOLS = {
    "open_app": dict(
        description="Open an installed application by name, e.g. 'chrome', 'notepad', 'calculator', 'spotify', 'settings', 'vs code'.",
        schema=_schema({"name": {**S, "description": "App name"}}, ["name"]),
        check=None, run=open_app_run, label="Opening app"),
    "open_website": dict(
        description="Open a website URL in the default browser.",
        schema=_schema({"url": S}, ["url"]), check=None, run=open_website_run, label="Opening website"),
    "web_search": dict(
        description="Open a Google search for a query in the browser (for the user to look at).",
        schema=_schema({"query": S}, ["query"]), check=None, run=web_search_run, label="Searching the web"),
    "find_files": dict(
        description=("Search the user's folders (Desktop, Documents, Downloads, Pictures, Music, Videos, OneDrive) "
                     "or a given folder for files/folders whose name matches. Plain text matches anywhere in the "
                     "name; wildcards like *.pdf also work."),
        schema=_schema({"name": S, "folder": {**S, "description": "Optional folder to search in"},
                        "max_results": {"type": "integer"}}, ["name"]),
        check=None, run=find_files_run, label="Searching files"),
    "list_folder": dict(
        description="List what is inside a folder.",
        schema=_schema({"path": S}, ["path"]), check=None, run=list_folder_run, label="Listing folder"),
    "read_file": dict(
        description="Read a text file (first 100 KB).",
        schema=_schema({"path": S}, ["path"]), check=None, run=read_file_run, label="Reading file"),
    "open_path": dict(
        description="Open a file or folder with its default program (e.g. show a folder in Explorer, open a PDF).",
        schema=_schema({"path": S}, ["path"]), check=open_path_check, run=open_path_run, label="Opening"),
    "write_file": dict(
        description="Create or overwrite a single text file. The user must approve.",
        schema=_schema({"path": S, "content": S}, ["path", "content"]),
        check=write_file_check, run=write_file_run, label="Writing file"),
    "create_project": dict(
        description=("Create a new project: a folder plus all its starter files with full, working content "
                     "(e.g. main.py, README.md, requirements.txt, index.html). Default location is the "
                     "'Ultron Projects' folder on the Desktop. The user must approve."),
        schema=_schema({
            "name": {**S, "description": "Project folder name"},
            "location": {**S, "description": "Optional parent folder; default Desktop\\Ultron Projects"},
            "files": {"type": "array",
                      "items": _schema({"path": {**S, "description": "Path relative to the project folder"},
                                        "content": S}, ["path", "content"])},
        }, ["name", "files"]),
        check=create_project_check, run=create_project_run, label="Building project"),
    "delete_path": dict(
        description="Move a file or folder to the Recycle Bin. The user must approve.",
        schema=_schema({"path": S}, ["path"]), check=delete_path_check, run=delete_path_run,
        label="Deleting"),
    "run_command": dict(
        description=("Run a PowerShell command on the user's PC and get its output (installing things, "
                     "running scripts, git, pip, system queries). The user must approve every command."),
        schema=_schema({"command": S, "cwd": {**S, "description": "Optional working folder"}}, ["command"]),
        check=run_command_check, run=run_command_run, label="Running command"),
    "system_info": dict(
        description="Get the current time, OS, user folders and free disk space.",
        schema=_schema({}, []), check=None, run=system_info_run, label="Scanning system"),
    "media_control": dict(
        description=("Control music/video playback and system volume like the keyboard media keys. "
                     "action: play_pause, next, previous, stop, mute, volume_up, volume_down. "
                     "steps (volume only): each step is about 2%."),
        schema=_schema({"action": S, "steps": {"type": "integer"}}, ["action"]),
        check=None, run=media_control_run, label="Media"),
    "play_youtube": dict(
        description="Find a song or video on YouTube and start playing the top result in the browser.",
        schema=_schema({"query": S}, ["query"]), check=None, run=play_youtube_run, label="Playing"),
    "close_app": dict(
        description="Force-close a running program by name (e.g. 'chrome', 'notepad'). The user must approve.",
        schema=_schema({"name": S}, ["name"]), check=close_app_check, run=close_app_run, label="Closing app"),
    "take_screenshot": dict(
        description="Look at the user's screen right now (returns an image). Use when the user asks about "
                    "what is on screen, an error they see, or needs help with what they are doing.",
        schema=_schema({}, []), check=None, run=take_screenshot_run, label="Scanning screen"),
    "computer_click": dict(
        description=("Click on the screen with the mouse. x and y are 0-1000 on the latest screenshot "
                     "(0,0 = top-left, 1000,1000 = bottom-right). Returns a new screenshot so you can check the result."),
        schema=_schema({"x": N, "y": N, "button": S, "double": B}, ["x", "y"]),
        check=control_check, run=computer_click_run, label="Clicking"),
    "computer_type": dict(
        description="Type text with the keyboard into whatever is focused (click the field first). Returns a screenshot.",
        schema=_schema({"text": S, "press_enter": B}, ["text"]),
        check=control_check, run=computer_type_run, label="Typing"),
    "computer_key": dict(
        description="Press a key or shortcut, e.g. 'enter', 'esc', 'ctrl+c', 'ctrl+v', 'alt+tab', 'win+d', 'ctrl+shift+esc'. Returns a screenshot.",
        schema=_schema({"keys": S}, ["keys"]),
        check=control_check, run=computer_key_run, label="Key"),
    "computer_scroll": dict(
        description="Scroll at a point (0-1000 coords). amount > 0 = up, < 0 = down, in wheel notches (3-10 typical). Returns a screenshot.",
        schema=_schema({"x": N, "y": N, "amount": N}, ["x", "y", "amount"]),
        check=control_check, run=computer_scroll_run, label="Scrolling"),
    "computer_drag": dict(
        description="Drag with the left mouse button from (x1,y1) to (x2,y2), 0-1000 coords. Returns a screenshot.",
        schema=_schema({"x1": N, "y1": N, "x2": N, "y2": N}, ["x1", "y1", "x2", "y2"]),
        check=control_check, run=computer_drag_run, label="Dragging"),
    "computer_hold_key": dict(
        description=("Hold a key (or keys like 'w+shift') down for some seconds (max 10), then release. "
                     "For games: walking/driving (w a s d), holding buttons. Returns a screenshot."),
        schema=_schema({"keys": S, "seconds": N}, ["keys", "seconds"]),
        check=control_check, run=computer_hold_key_run, label="Holding key"),
    "computer_move": dict(
        description="Move the mouse without clicking (hover, aim). 0-1000 coords. Returns a screenshot.",
        schema=_schema({"x": N, "y": N}, ["x", "y"]),
        check=control_check, run=computer_move_run, label="Mouse"),
    "game_actions": dict(
        description=("FAST burst of inputs for games, run back-to-back with NO screenshot in between (one "
                     "screenshot at the end). steps = list of objects, each with 'do' = "
                     "key {keys} | hold {keys, seconds} | down {keys} (keep holding, e.g. keep running) | "
                     "up {keys} | click {x,y optional, button} | mouse_down/mouse_up {button, x,y optional} | "
                     "move {x,y} (0-1000 absolute, for menus/cursor games) | look {dx, dy, seconds} "
                     "(RELATIVE mouse in pixels: turns the camera in 3D/first-person games; ~300 = quarter turn, "
                     "tune it) | type {text} | wait {seconds} | scroll {amount}. Up to 40 steps / 20 s. "
                     "Keys put 'down' stay held across calls, so you can keep moving while you think."),
        schema=_schema({"steps": {"type": "array", "items": {"type": "object", "properties": {
            "do": S, "keys": S, "seconds": N, "x": N, "y": N, "dx": N, "dy": N, "button": S,
            "text": S, "amount": N, "double": B}, "required": ["do"]}}}, ["steps"]),
        check=control_check, run=game_actions_run, label="Game combo"),
    "release_keys": dict(
        description="Release every key and mouse button you are holding down (stop moving).",
        schema=_schema({}, []), check=None, run=release_keys_run, label="Released keys"),
    "computer_wait": dict(
        description="Wait some seconds (max 30) for something to load or happen, then look at the screen again.",
        schema=_schema({"seconds": N}, ["seconds"]), check=None, run=computer_wait_run, label="Waiting"),
    "power": dict(
        description="Computer power: 'shutdown' or 'restart' (60 s delay), 'cancel' (stop a pending shutdown), 'sleep', 'lock'.",
        schema=_schema({"action": S}, ["action"]),
        check=power_check, run=power_run, label="Power"),
    "send_phone_message": dict(
        description=("Send a message to the user's phone (Telegram). Use when the user asks, when a long task "
                     "finishes, or when something is wrong on the PC that the user should know about."),
        schema=_schema({"text": S}, ["text"]),
        check=None, run=send_phone_message_run, label="Phone message"),
    "set_reminder": dict(
        description=("Set a reminder. Ultron will say it out loud at that time. Give 'minutes' from now, "
                     "or 'at' as 'HH:MM' (today, or tomorrow if passed) or 'YYYY-MM-DD HH:MM'."),
        schema=_schema({"text": S, "minutes": {"type": "number"}, "at": S}, ["text"]),
        check=None, run=set_reminder_run, label="Reminder set"),
    "list_reminders": dict(
        description="List all upcoming reminders.",
        schema=_schema({}, []), check=None, run=list_reminders_run, label="Reminders"),
    "cancel_reminder": dict(
        description="Cancel a reminder by its number.",
        schema=_schema({"id": {"type": "integer"}}, ["id"]), check=None, run=cancel_reminder_run,
        label="Reminder cancelled"),
    "show_3d": dict(
        description=("Open an interactive 3D world on screen (the user can rotate it by hand). World ids: " + ", ".join(WORLDS) +
                     ". Russian names also work, e.g. 'солнечная система', 'ДНК', 'чёрная дыра'."),
        schema=_schema({"world": S}, ["world"]), check=None, run=show_3d_run, label="3D world"),
    "open_panel": dict(
        description=("Open an Ultron screen: worlds (3D gallery), lab (chemistry lab), holo (hologram), jarvis (live system "
                     "panel: CPU/GPU/RAM/network/processes), focus (focus timer), quiz (science quiz), briefing (spoken "
                     "morning briefing), themes, gestures (hand gesture help), hub (menu of everything), sound (toggle "
                     "sound effects), close (close all of them)."),
        schema=_schema({"panel": S}, ["panel"]), check=None, run=open_panel_run, label="Opening panel"),
    "set_theme": dict(
        description="Change Ultron's colour theme: " + ", ".join(THEMES) + " (jarvis = blue).",
        schema=_schema({"theme": S}, ["theme"]), check=None, run=set_theme_run, label="Theme"),
    "focus_timer": dict(
        description="Start a focus (pomodoro) timer on screen for N minutes; Ultron announces the end and a 5 minute break.",
        schema=_schema({"minutes": {"type": "integer"}}, []), check=None, run=focus_timer_run, label="Focus timer"),
    "remember": dict(
        description=("Save a fact about the user to long-term memory (name, preferences, important info) "
                     "so you know it in future conversations."),
        schema=_schema({"note": S}, ["note"]), check=None, run=remember_run, label="Memorized"),
    "forget": dict(
        description="Delete long-term memory notes containing this text.",
        schema=_schema({"text": S}, ["text"]), check=None, run=forget_run, label="Forgot"),
}


def tool_schemas() -> list[dict]:
    return [
        {"name": n, "description": t["description"], "input_schema": t["schema"],
         "eager_input_streaming": True}
        for n, t in TOOLS.items()
    ]


def validate(name: str, inp) -> str | None:
    """Return an error text if the input does not match the schema, else None."""
    if name not in TOOLS:
        return f"unknown tool {name}"
    if not isinstance(inp, dict):
        return "input must be an object"
    schema = TOOLS[name]["schema"]
    for key in schema["required"]:
        if key not in inp:
            return f"missing required field '{key}'"
    for key, val in inp.items():
        spec = schema["properties"].get(key)
        if spec is None:
            return f"unexpected field '{key}'"
        t = spec["type"]
        ok = (t == "string" and isinstance(val, str)) \
            or (t == "integer" and isinstance(val, int) and not isinstance(val, bool)) \
            or (t == "number" and isinstance(val, (int, float)) and not isinstance(val, bool)) \
            or (t == "array" and isinstance(val, list)) \
            or (t == "boolean" and isinstance(val, bool))
        if not ok:
            return f"field '{key}' must be a {t}"
        if t == "array" and name == "game_actions":
            for n, item in enumerate(val, 1):
                if not isinstance(item, dict) or str(item.get("do", "")).lower() not in GAME_DO:
                    return f"step {n} needs 'do' = one of {', '.join(GAME_DO)}"
        elif t == "array":
            for item in val:
                if not isinstance(item, dict) or not isinstance(item.get("path"), str) \
                        or not isinstance(item.get("content"), str):
                    return "each file needs a 'path' and 'content' string"
    return None
