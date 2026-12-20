"""Mouse, keyboard and screen control for Ultron (Windows, no extra libraries).

Coordinates are always 0..1000 on the main screen: (0,0) = top-left corner,
(1000,1000) = bottom-right corner. That matches how Gemini reads positions in
images, and it does not depend on screen resolution or Windows scaling.

Safety: moving the real mouse into the TOP-LEFT corner of the screen stops
Ultron's control immediately (checked before every action).
"""
from __future__ import annotations

import ctypes
import time
from ctypes import wintypes
from io import BytesIO

user32 = ctypes.WinDLL("user32", use_last_error=True)
ULONG_PTR = ctypes.c_size_t


class MOUSEINPUT(ctypes.Structure):
    _fields_ = [("dx", wintypes.LONG), ("dy", wintypes.LONG), ("mouseData", wintypes.DWORD),
                ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", ULONG_PTR)]


class KEYBDINPUT(ctypes.Structure):
    _fields_ = [("wVk", wintypes.WORD), ("wScan", wintypes.WORD), ("dwFlags", wintypes.DWORD),
                ("time", wintypes.DWORD), ("dwExtraInfo", ULONG_PTR)]


class HARDWAREINPUT(ctypes.Structure):
    _fields_ = [("uMsg", wintypes.DWORD), ("wParamL", wintypes.WORD), ("wParamH", wintypes.WORD)]


class _U(ctypes.Union):
    _fields_ = [("mi", MOUSEINPUT), ("ki", KEYBDINPUT), ("hi", HARDWAREINPUT)]


class INPUT(ctypes.Structure):
    _fields_ = [("type", wintypes.DWORD), ("u", _U)]


MOVE, LDOWN, LUP, RDOWN, RUP, MDOWN, MUP, WHEEL, ABSOLUTE = \
    0x1, 0x2, 0x4, 0x8, 0x10, 0x20, 0x40, 0x800, 0x8000
KEYUP, UNICODE, EXTENDED = 0x2, 0x4, 0x1

KEYS = {
    "ctrl": 0x11, "control": 0x11, "shift": 0x10, "alt": 0x12, "win": 0x5B, "windows": 0x5B,
    "enter": 0x0D, "return": 0x0D, "esc": 0x1B, "escape": 0x1B, "tab": 0x09, "backspace": 0x08,
    "delete": 0x2E, "del": 0x2E, "insert": 0x2D, "space": 0x20, "up": 0x26, "down": 0x28,
    "left": 0x25, "right": 0x27, "home": 0x24, "end": 0x23, "pageup": 0x21, "pagedown": 0x22,
    "capslock": 0x14, "printscreen": 0x2C, "menu": 0x5D,
    **{f"f{i}": 0x6F + i for i in range(1, 13)},
}
EXTENDED_KEYS = {0x26, 0x28, 0x25, 0x27, 0x24, 0x23, 0x21, 0x22, 0x2E, 0x2D, 0x5B, 0x5D}


class Stopped(Exception):
    pass


def _send(*inputs: INPUT):
    arr = (INPUT * len(inputs))(*inputs)
    user32.SendInput(len(inputs), arr, ctypes.sizeof(INPUT))


def _mouse(flags: int, dx: int = 0, dy: int = 0, data: int = 0) -> INPUT:
    i = INPUT(type=0)
    i.u.mi = MOUSEINPUT(dx, dy, data & 0xFFFFFFFF, flags, 0, 0)
    return i


SCANCODE = 0x8


def _key(vk: int = 0, scan: int = 0, flags: int = 0) -> INPUT:
    i = INPUT(type=1)
    if vk in EXTENDED_KEYS:
        flags |= EXTENDED
    if vk and not flags & UNICODE:
        # Games (DirectX/raw input) read hardware scan codes, not virtual keys.
        scan = user32.MapVirtualKeyW(vk, 0)
        if scan:
            flags |= SCANCODE
    i.u.ki = KEYBDINPUT(vk, scan, flags, 0, 0)
    return i


def cursor() -> tuple[int, int]:
    """Current mouse position in 0..1000 coordinates."""
    pt = wintypes.POINT()
    user32.GetCursorPos(ctypes.byref(pt))
    w, h = user32.GetSystemMetrics(0), user32.GetSystemMetrics(1)
    return round(pt.x / max(w, 1) * 1000), round(pt.y / max(h, 1) * 1000)


def check_stop():
    pt = wintypes.POINT()
    user32.GetCursorPos(ctypes.byref(pt))
    if pt.x <= 2 and pt.y <= 2:
        release_all()
        raise Stopped("STOPPED: the user moved the mouse into the top-left corner to stop Ultron's control.")


def _clamp(v) -> int:
    return max(0, min(1000, int(round(float(v)))))


def _abs(x, y) -> INPUT:
    return _mouse(MOVE | ABSOLUTE, int(_clamp(x) / 1000 * 65535), int(_clamp(y) / 1000 * 65535))


def move(x, y):
    check_stop()
    _send(_abs(x, y))
    time.sleep(0.05)


def click(x, y, button: str = "left", double: bool = False):
    move(x, y)
    down, up = {"left": (LDOWN, LUP), "right": (RDOWN, RUP), "middle": (MDOWN, MUP)}.get(button, (LDOWN, LUP))
    for _ in range(2 if double else 1):
        _send(_mouse(down), _mouse(up))
        time.sleep(0.08)


def drag(x1, y1, x2, y2):
    move(x1, y1)
    _send(_mouse(LDOWN))
    time.sleep(0.1)
    for k in range(1, 11):  # move in steps so apps notice the drag
        _send(_abs(x1 + (x2 - x1) * k / 10, y1 + (y2 - y1) * k / 10))
        time.sleep(0.03)
    _send(_mouse(LUP))


def scroll(x, y, amount: int):
    """amount > 0 scrolls up, < 0 scrolls down (in wheel notches)."""
    move(x, y)
    _send(_mouse(WHEEL, data=int(amount) * 120))


def type_text(text: str):
    check_stop()
    for ch in text:
        if ch == "\n":
            _send(_key(0x0D), _key(0x0D, flags=KEYUP))
            continue
        units = ch.encode("utf-16-le")
        for k in range(0, len(units), 2):
            code = int.from_bytes(units[k:k + 2], "little")
            _send(_key(0, code, UNICODE), _key(0, code, UNICODE | KEYUP))
        time.sleep(0.004)


def press(combo: str):
    """Press a key or combination like 'enter', 'ctrl+c', 'alt+tab', 'win+d'."""
    check_stop()
    vks = []
    for name in combo.lower().replace(" ", "").split("+"):
        if name in KEYS:
            vks.append(KEYS[name])
        elif len(name) == 1 and name.isalnum():
            vks.append(ord(name.upper()))
        else:
            raise ValueError(f"unknown key '{name}'")
    _send(*[_key(v) for v in vks])
    time.sleep(0.03)
    _send(*[_key(v, flags=KEYUP) for v in reversed(vks)])


def _vks(combo: str) -> list[int]:
    out = []
    for name in combo.lower().replace(" ", "").split("+"):
        if name in KEYS:
            out.append(KEYS[name])
        elif len(name) == 1 and name.isalnum():
            out.append(ord(name.upper()))
        else:
            raise ValueError(f"unknown key '{name}'")
    return out


def hold(combo: str, seconds: float):
    """Hold keys down (e.g. 'w' or 'w+shift' to run forward in a game), then release."""
    check_stop()
    vks = _vks(combo)
    _send(*[_key(v) for v in vks])
    try:
        end = time.time() + max(0.05, min(float(seconds), 10.0))
        while time.time() < end:
            time.sleep(0.05)
            check_stop()
            _send(*[_key(v) for v in vks])  # auto-repeat, like a real held key
    finally:
        _send(*[_key(v, flags=KEYUP) for v in reversed(vks)])


# ---------------------------------------------------------------- game controls
HELD_KEYS: set[int] = set()
HELD_BUTTONS: set[str] = set()
_BTN = {"left": (LDOWN, LUP), "right": (RDOWN, RUP), "middle": (MDOWN, MUP)}


def key_down(combo: str):
    """Press keys and KEEP them down (e.g. keep running with 'w' while looking around)."""
    check_stop()
    vks = _vks(combo)
    _send(*[_key(v) for v in vks])
    HELD_KEYS.update(vks)


def key_up(combo: str):
    vks = _vks(combo)
    _send(*[_key(v, flags=KEYUP) for v in reversed(vks)])
    HELD_KEYS.difference_update(vks)


def button_down(button: str = "left"):
    check_stop()
    _send(_mouse(_BTN.get(button, _BTN["left"])[0]))
    HELD_BUTTONS.add(button)


def button_up(button: str = "left"):
    _send(_mouse(_BTN.get(button, _BTN["left"])[1]))
    HELD_BUTTONS.discard(button)


def look(dx: float, dy: float, seconds: float = 0.25):
    """Relative mouse movement in small steps: turns the camera in 3D games (they ignore jumps)."""
    check_stop()
    steps = max(1, int(max(0.02, min(float(seconds), 3.0)) / 0.01))
    done_x = done_y = 0
    for k in range(1, steps + 1):
        tx, ty = int(round(dx * k / steps)), int(round(dy * k / steps))
        _send(_mouse(MOVE, tx - done_x, ty - done_y))
        done_x, done_y = tx, ty
        time.sleep(0.01)


def release_all():
    """Let go of every key and mouse button Ultron is holding."""
    for v in list(HELD_KEYS):
        _send(_key(v, flags=KEYUP))
    HELD_KEYS.clear()
    for b in list(HELD_BUTTONS):
        _send(_mouse(_BTN[b][1]))
    HELD_BUTTONS.clear()


def screenshot(max_side: int = 1280, fmt: str = "JPEG") -> tuple[bytes, int, int]:
    """JPEG (or PNG) of the main screen with a red ring where the mouse is."""
    from PIL import ImageDraw, ImageGrab
    img = ImageGrab.grab(all_screens=False).convert("RGB")
    cx, cy = cursor()
    x, y = cx / 1000 * img.width, cy / 1000 * img.height
    d = ImageDraw.Draw(img)
    r = max(8, img.width // 160)
    d.ellipse([x - r, y - r, x + r, y + r], outline=(255, 0, 0), width=3)
    img.thumbnail((max_side, max_side))
    buf = BytesIO()
    if fmt == "PNG":
        img.save(buf, "PNG")
    else:
        img.save(buf, "JPEG", quality=80)
    return buf.getvalue(), img.width, img.height
