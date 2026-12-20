"""Turn files the user attached (button or drag-and-drop) into AI input."""
from __future__ import annotations

import mimetypes
from pathlib import Path

IMAGE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
               ".webp": "image/webp", ".gif": "image/gif"}
MAX_IMAGE = 5 * 2**20
MAX_PDF = 20 * 2**20
MAX_TEXT = 150_000


def load(paths: list[str]) -> list[dict]:
    """Return items: {kind: image|pdf|text|other, path, data?, mime?, text?, note?}."""
    items = []
    for raw in paths or []:
        p = Path(raw)
        try:
            if not p.exists():
                items.append({"kind": "other", "path": str(p), "note": "file not found"})
                continue
            if p.is_dir():
                names = sorted(c.name + ("/" if c.is_dir() else "") for c in list(p.iterdir())[:200])
                items.append({"kind": "text", "path": str(p), "text": "Folder contents:\n" + "\n".join(names)})
                continue
            ext = p.suffix.lower()
            size = p.stat().st_size
            if ext in IMAGE_TYPES and size <= MAX_IMAGE:
                items.append({"kind": "image", "path": str(p), "data": p.read_bytes(), "mime": IMAGE_TYPES[ext]})
            elif ext in IMAGE_TYPES:
                items.append({"kind": "image", "path": str(p), **_shrink(p)})
            elif ext == ".pdf" and size <= MAX_PDF:
                items.append({"kind": "pdf", "path": str(p), "data": p.read_bytes(), "mime": "application/pdf"})
            else:
                text = _as_text(p)
                if text is not None:
                    if len(text) > MAX_TEXT:
                        text = text[:MAX_TEXT] + "\n... [file cut, too long]"
                    items.append({"kind": "text", "path": str(p), "text": text})
                else:
                    mime = mimetypes.guess_type(p.name)[0] or "binary"
                    items.append({"kind": "other", "path": str(p),
                                  "note": f"{mime}, {size // 1024} KB (cannot be read directly)"})
        except OSError as e:
            items.append({"kind": "other", "path": str(p), "note": f"cannot read: {e}"})
    return items


def _shrink(p: Path) -> dict:
    from io import BytesIO
    from PIL import Image
    img = Image.open(p)
    img.thumbnail((2000, 2000))
    buf = BytesIO()
    img.convert("RGB").save(buf, "JPEG", quality=85)
    return {"data": buf.getvalue(), "mime": "image/jpeg"}


def _as_text(p: Path) -> str | None:
    data = p.read_bytes()[: MAX_TEXT * 2]
    if b"\x00" in data[:4096]:
        return None
    for enc in ("utf-8", "cp1251"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return None


def header(items: list[dict]) -> str:
    lines = ["[The user attached these files:]"]
    for it in items:
        extra = f" - {it['note']}" if it.get("note") else ""
        lines.append(f"- {it['path']} ({it['kind']}){extra}")
    return "\n".join(lines)
