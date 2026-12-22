#!/usr/bin/env python3
"""Build the multi-size Windows app icon for ZG Telemetry Deck.

Source: assets/zg_emblem_512.png (the Zylla Gaming emblem, 512x512, dark background),
a higher-resolution copy of the same emblem shown in the dashboard (web/img/zg_logo.png).
The dark square background is removed with a soft circular alpha mask around the
glowing ring, so the icon stays crisp and readable on light and dark Explorer/taskbar
backgrounds without stretching or clipping the emblem.

Output: assets/zg_telemetry.ico with 16, 24, 32, 48, 64, 128 and 256 px frames
(32-bit BGRA BMP frames up to 128 px, PNG-compressed 256 px frame).

Usage:  python3 tools/make_icon.py
"""
import io
import os
import struct

from PIL import Image, ImageFilter
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "assets", "zg_emblem_512.png")
OUT = os.path.join(ROOT, "assets", "zg_telemetry.ico")
SIZES = [16, 24, 32, 48, 64, 128, 256]

RING_OUTER = 216.0   # radius (px in the 512 source) where the ring glow ends
FEATHER = 10.0       # soft edge width outside the ring
PAD_FRAC = 0.02      # transparent padding around the emblem, as a fraction of size


def master() -> Image.Image:
    src = Image.open(SRC).convert("RGB")
    a = np.asarray(src).astype(np.float32)
    h, w = a.shape[:2]
    cy, cx = (h - 1) / 2.0, (w - 1) / 2.0
    yy, xx = np.mgrid[0:h, 0:w]
    r = np.hypot(yy - cy, xx - cx)
    t = np.clip((RING_OUTER + FEATHER - r) / FEATHER, 0.0, 1.0)
    alpha = t * t * (3.0 - 2.0 * t)  # smoothstep
    rgba = np.dstack([a, alpha * 255.0]).round().astype(np.uint8)
    im = Image.fromarray(rgba, "RGBA")
    # square crop around the emblem (no stretching, no clipping)
    bb = im.getchannel("A").point(lambda v: 255 if v > 2 else 0).getbbox()
    side = max(bb[2] - bb[0], bb[3] - bb[1])
    ccx, ccy = (bb[0] + bb[2]) / 2.0, (bb[1] + bb[3]) / 2.0
    half = side / 2.0
    sq = im.crop((int(round(ccx - half)), int(round(ccy - half)),
                  int(round(ccx + half)), int(round(ccy + half))))
    return sq


def frame(m: Image.Image, n: int) -> Image.Image:
    pad = max(1, int(round(n * PAD_FRAC))) if n >= 32 else 0
    inner = n - 2 * pad
    # premultiplied-alpha resize keeps the soft edge free of dark fringes
    small = m.convert("RGBa").resize((inner, inner), Image.LANCZOS).convert("RGBA")
    if n <= 48:  # slight sharpening helps the small frames stay crisp
        rgb = small.convert("RGB").filter(ImageFilter.UnsharpMask(radius=0.8, percent=60, threshold=2))
        small = Image.merge("RGBA", (*rgb.split(), small.getchannel("A")))
    out = Image.new("RGBA", (n, n), (0, 0, 0, 0))
    out.paste(small, (pad, pad))
    return out


def bmp_frame(im: Image.Image) -> bytes:
    n = im.width
    px = np.asarray(im).astype(np.uint8)
    bgra = px[::-1, :, [2, 1, 0, 3]].tobytes()  # bottom-up BGRA
    hdr = struct.pack("<IiiHHIIiiII", 40, n, n * 2, 1, 32, 0, len(bgra), 0, 0, 0, 0)
    row = ((n + 31) // 32) * 4
    and_mask = b"\x00" * (row * n)  # alpha channel does the masking
    return hdr + bgra + and_mask


def png_frame(im: Image.Image) -> bytes:
    b = io.BytesIO()
    im.save(b, format="PNG", optimize=True)
    return b.getvalue()


def write_ico(frames, path):
    blobs = [png_frame(f) if f.width >= 256 else bmp_frame(f) for f in frames]
    off = 6 + 16 * len(frames)
    out = struct.pack("<HHH", 0, 1, len(frames))
    for f, b in zip(frames, blobs):
        d = 0 if f.width >= 256 else f.width
        out += struct.pack("<BBBBHHII", d, d, 0, 0, 1, 32, len(b), off)
        off += len(b)
    with open(path, "wb") as fh:
        fh.write(out + b"".join(blobs))


if __name__ == "__main__":
    m = master()
    frames = [frame(m, n) for n in SIZES]
    write_ico(frames, OUT)
    ico = Image.open(OUT)
    print("wrote", os.path.relpath(OUT, ROOT), sorted(ico.info["sizes"]))
