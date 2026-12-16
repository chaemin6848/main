#!/usr/bin/env python3
"""Draws the app icon (1024×1024 PNG) with no dependencies.

  python make_icon.py out.png
build_app.sh then turns it into Qwen3.icns with sips + iconutil.
"""

import math
import struct
import sys
import zlib

N = 1024
SS = 2  # supersampling per axis


def png(path: str, rows: list[bytes]) -> None:
    raw = b"".join(b"\x00" + r for r in rows)

    def chunk(t: bytes, d: bytes) -> bytes:
        return struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xFFFFFFFF)

    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", N, N, 8, 6, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(raw, 9)))
        f.write(chunk(b"IEND", b""))


def squircle(x: float, y: float) -> bool:
    # macOS-style rounded square inside the 1024 grid (824 px body, 100 px margin)
    cx = cy = N / 2
    half = 412
    dx, dy = abs(x - cx) / half, abs(y - cy) / half
    return dx ** 5 + dy ** 5 <= 1


def glyph(x: float, y: float) -> bool:
    # a "Q": thick ring plus a diagonal tail
    cx, cy = N / 2, N / 2 - 10
    r = math.hypot(x - cx, y - cy)
    if 190 <= r <= 290:
        return True
    # tail: a rounded bar from inside the ring to the lower right
    ax, ay, bx, by = cx + 95, cy + 95, cx + 285, cy + 285
    vx, vy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy)))
    return math.hypot(x - (ax + t * vx), y - (ay + t * vy)) <= 50


def color(y: float) -> tuple[float, float, float]:
    # violet → indigo vertical gradient
    t = y / N
    top, bot = (138, 92, 255), (61, 45, 196)
    return tuple(top[i] + (bot[i] - top[i]) * t for i in range(3))


def main() -> None:
    out = sys.argv[1] if len(sys.argv) > 1 else "icon.png"
    rows = []
    n = SS * SS
    for py in range(N):
        row = bytearray()
        for px in range(N):
            body = ink = 0
            for sy in range(SS):
                for sx in range(SS):
                    x, y = px + (sx + 0.5) / SS, py + (sy + 0.5) / SS
                    if squircle(x, y):
                        body += 1
                        if glyph(x, y):
                            ink += 1
            if body == 0:
                row += b"\x00\x00\x00\x00"
                continue
            r, g, b = color(py)
            k = ink / body
            r, g, b = (r + (255 - r) * k, g + (255 - g) * k, b + (255 - b) * k)
            row += bytes((round(r), round(g), round(b), round(255 * body / n)))
        rows.append(bytes(row))
    png(out, rows)


if __name__ == "__main__":
    main()
