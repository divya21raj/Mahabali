#!/usr/bin/env python3
"""Draw the Mahabali home-screen icon without extra dependencies."""

import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "public"


def chunk(tag: bytes, data: bytes) -> bytes:
    return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)


def color_at(x: int, y: int, size: int) -> tuple[int, int, int, int]:
    nx = x / size
    ny = y / size
    white = (255, 255, 255, 255)
    teal = (15, 118, 110, 255)
    plates = (
        (0.14, 0.22, 0.38, 0.62),
        (0.22, 0.32, 0.32, 0.68),
        (0.68, 0.78, 0.32, 0.68),
        (0.78, 0.86, 0.38, 0.62),
    )
    if 0.32 <= nx <= 0.68 and 0.455 <= ny <= 0.545:
        return white
    for left, right, top, bottom in plates:
        if left <= nx <= right and top <= ny <= bottom:
            return white
    return teal


def write_png(path: Path, size: int) -> None:
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            rows.extend(color_at(x, y, size))
    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b"")
    path.write_bytes(png)


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    write_png(ROOT / "apple-touch-icon.png", 180)
    write_png(ROOT / "pwa-192.png", 192)
    write_png(ROOT / "pwa-512.png", 512)


if __name__ == "__main__":
    main()
