#!/usr/bin/env python3
"""Draw the app icons: an orange caret bar on a dark rounded square.

Dependency-free (zlib + struct). Geometry matches icons/icon.svg.
Run from the repo root:  python3 tools/make-icons.py
"""
import math
import struct
import zlib
from pathlib import Path

BG = (0x16, 0x16, 0x16)
BAR = (0xFF, 0x6A, 0x2B)

# Geometry on a 512 canvas.
CORNER = 112  # rounded-square radius (non-maskable icons only)
BAR_W, BAR_H = 44, 248
BAR_R = BAR_W / 2


def interval(y, left, top, right, bottom, r):
    """Horizontal span of a rounded rectangle at height y, or None."""
    if y < top or y > bottom:
        return None
    dy = max(top + r - y, y - (bottom - r), 0)
    dx = r - math.sqrt(max(r * r - dy * dy, 0)) if dy > 0 else 0
    return left + dx, right - dx


def coverage(span, px):
    if span is None:
        return 0.0
    return max(0.0, min(span[1], px + 1) - max(span[0], px))


def render(size, rounded):
    s = size / 512
    bar = (
        (512 - BAR_W) / 2 * s,
        (512 - BAR_H) / 2 * s,
        (512 + BAR_W) / 2 * s,
        (512 + BAR_H) / 2 * s,
        BAR_R * s,
    )
    sub = 4
    rows = []
    for py in range(size):
        ys = [py + (i + 0.5) / sub for i in range(sub)]
        bg_spans = [interval(y, 0, 0, size, size, CORNER * s if rounded else 0) for y in ys]
        bar_spans = [interval(y, *bar) for y in ys]
        row = bytearray([0])  # PNG filter type 0
        for px in range(size):
            a = sum(coverage(sp, px) for sp in bg_spans) / sub
            b = sum(coverage(sp, px) for sp in bar_spans) / sub
            rgb = [round(BG[i] + (BAR[i] - BG[i]) * b) for i in range(3)]
            row += bytes(rgb + [round(a * 255)])
        rows.append(bytes(row))
    return png(size, b"".join(rows))


def png(size, raw):
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


out = Path("icons")
out.mkdir(exist_ok=True)
(out / "icon-192.png").write_bytes(render(192, rounded=True))
(out / "icon-512.png").write_bytes(render(512, rounded=True))
(out / "icon-maskable-512.png").write_bytes(render(512, rounded=False))
(out / "apple-touch-icon.png").write_bytes(render(180, rounded=False))
print("wrote", ", ".join(sorted(p.name for p in out.glob("*.png"))))
