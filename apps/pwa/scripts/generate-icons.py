#!/usr/bin/env python3
"""Generate MyLife PWA PNG icons from the chromatic mark."""

from __future__ import annotations

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "public" / "icons"


def write_png(path: Path, width: int, height: int, pixels: bytearray) -> None:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + bytes(pixels[y * width * 4 : (y + 1) * width * 4]) for y in range(height))
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    path.write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b""))


def lerp(a: int, b: int, t: float) -> int:
    return int(a + (b - a) * t)


def mix(c1: tuple[int, int, int], c2: tuple[int, int, int], t: float) -> tuple[int, int, int]:
    return (lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t))


def inside_round_rect(x: float, y: float, size: int, radius: float) -> bool:
    if radius <= x <= size - 1 - radius or radius <= y <= size - 1 - radius:
        return 0 <= x <= size - 1 and 0 <= y <= size - 1
    cx = radius if x < radius else size - 1 - radius
    cy = radius if y < radius else size - 1 - radius
    return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2


def render(size: int) -> bytearray:
    pixels = bytearray(size * size * 4)
    radius = size * 0.23
    steel, plum, cream = (65, 101, 138), (76, 57, 87), (247, 244, 248)
    sage, fern = (121, 180, 115), (112, 163, 127)
    cx = cy = (size - 1) / 2
    outer = size * 0.29
    for y in range(size):
        for x in range(size):
            i = (y * size + x) * 4
            if not inside_round_rect(x, y, size, radius):
                continue
            t = (x + y) / (2 * (size - 1))
            color = mix(steel, plum, t)
            dx, dy = x - cx, y - cy
            diamond = abs(dx) / outer + abs(dy) / outer
            if diamond < 0.78:
                color = cream
            if (x - size * 0.72) ** 2 + (y - size * 0.72) ** 2 <= (size * 0.08) ** 2:
                color = sage
            if (x - size * 0.28) ** 2 + (y - size * 0.73) ** 2 <= (size * 0.045) ** 2:
                color = fern
            pixels[i : i + 4] = bytes((*color, 255))
    return pixels


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    for name, size in {
        "favicon-32.png": 32,
        "badge-72.png": 72,
        "apple-touch-icon.png": 180,
        "icon-192.png": 192,
        "icon-512.png": 512,
    }.items():
        write_png(ROOT / name, size, size, render(size))


if __name__ == "__main__":
    main()
