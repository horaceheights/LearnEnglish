"""Cut soft-3D mascot pictures off their flat magenta background.

alpha comes from how magenta a pixel is (min(R,B) - G); edge pixels are
un-premultiplied against the measured background so no pink fringe is left.
"""
from __future__ import annotations
from collections import deque
import numpy as np
from PIL import Image, ImageFilter


def magenta(px: np.ndarray) -> np.ndarray:
    r, g, b = px[..., 0], px[..., 1], px[..., 2]
    return np.minimum(r, b) - g


def largest_component(mask: np.ndarray) -> np.ndarray:
    h, w = mask.shape
    seen = np.zeros_like(mask, dtype=bool)
    best: list[tuple[int, int]] = []
    for y, x in zip(*np.nonzero(mask)):
        if seen[y, x]:
            continue
        q = deque([(int(y), int(x))]); seen[y, x] = True; comp = []
        while q:
            cy, cx = q.popleft(); comp.append((cy, cx))
            for ny in range(max(0, cy - 1), min(h, cy + 2)):
                for nx in range(max(0, cx - 1), min(w, cx + 2)):
                    if mask[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True; q.append((ny, nx))
        if len(comp) > len(best):
            best = comp
    out = np.zeros_like(mask, dtype=bool)
    if best:
        ys, xs = zip(*best); out[np.array(ys), np.array(xs)] = True
    return out


def key(img: Image.Image) -> Image.Image:
    rgb = img.convert("RGB")
    px = np.asarray(rgb).astype(np.float32)
    m = magenta(px)                      # unclipped: negative for orange, cream, navy
    bg = np.median(px[m > 180], axis=0)
    M = float(min(bg[0], bg[2]) - bg[1])
    floor = float(np.percentile(m[m > 180], 0.5))   # background noise floor
    Mk = min(floor - 4.0, 0.95 * M)

    # pass 1: rough alpha, used only to find the solid inside of the character
    a1 = 1.0 - np.clip(m / Mk, 0.0, 1.0)
    solid = Image.fromarray(((a1 > 0.6) * 255).astype(np.uint8))
    core = np.asarray(solid.filter(ImageFilter.MinFilter(9))) > 0

    # the character's own colour near each edge pixel: blur of the solid inside
    w8 = Image.fromarray((core * 255).astype(np.uint8))
    pre = Image.fromarray((px * core[..., None]).astype(np.uint8))
    R = 9
    wb = np.asarray(w8.filter(ImageFilter.GaussianBlur(R))).astype(np.float32) / 255.0
    fb = np.asarray(pre.filter(ImageFilter.GaussianBlur(R))).astype(np.float32)
    known = wb > 0.02
    F = np.where(known[..., None], fb / np.maximum(wb, 1e-3)[..., None], px)
    mF = np.minimum(magenta(F), 40.0)

    # pass 2: solve the mix  m(P) = a*m(F) + (1-a)*M  for a
    a2 = np.clip((Mk - m) / np.maximum(Mk - mF, 1.0), 0.0, 1.0)
    a = np.where(core, 1.0, np.where(known, a2, a1))
    a = np.where(a < 0.03, 0.0, a)

    # keep only the character (drop stray specks), found on a quarter-size mask
    h, w = a.shape
    q = 4
    hh, ww = h // q * q, w // q * q
    small = (a[:hh, :ww].reshape(hh // q, q, ww // q, q).max(axis=(1, 3)) > 0.08)
    keep_small = largest_component(small)
    keep = np.zeros((h, w), dtype=bool)
    keep[:hh, :ww] = np.repeat(np.repeat(keep_small, q, axis=0), q, axis=1)
    a = np.where(keep, a, 0.0)

    # take the background colour back out of the soft edge
    safe = np.maximum(a, 0.02)[..., None]
    col = np.where(a[..., None] >= 0.999, px, (px - (1.0 - a[..., None]) * bg) / safe)
    col = np.clip(col, 0, 255)
    # thin edge pixels take the character's own nearby colour, so no green or pink line is left
    t = np.clip((a - 0.45) / 0.5, 0.0, 1.0)[..., None]
    col = np.where(known[..., None] & (a[..., None] < 0.999), t * col + (1.0 - t) * F, col)
    # whatever magenta cast is left anywhere: pull R and B down to G
    e = np.clip(np.minimum(col[..., 0], col[..., 2]) - col[..., 1] - 6.0, 0, None)
    col[..., 0] -= e; col[..., 2] -= e
    col = np.clip(col, 0, 255)
    out = np.dstack([col, a * 255.0]).round().astype(np.uint8)
    out[out[..., 3] == 0] = 0
    return Image.fromarray(out, "RGBA")


def cells(sheet: Image.Image, cols=3, rows=2):
    w, h = sheet.size
    for r in range(rows):
        for c in range(cols):
            yield sheet.crop((round(c * w / cols), round(r * h / rows), round((c + 1) * w / cols), round((r + 1) * h / rows)))


def feet_center(alpha: np.ndarray) -> float:
    ys, xs = np.nonzero(alpha > 40)
    top, bot = ys.min(), ys.max()
    band = ys >= bot - (bot - top) * 0.05
    return float(xs[band].mean())


def place(frames: list[Image.Image], canvas: int, target_h: int, bottom: int) -> list[Image.Image]:
    """Same height for every frame, feet on one spot, whole set centred."""
    scaled = []
    for f in frames:
        f = f.crop(f.getbbox())
        s = target_h / f.height
        f = f.resize((max(1, round(f.width * s)), target_h), Image.Resampling.LANCZOS)
        fc = feet_center(np.asarray(f)[..., 3])
        scaled.append((f, fc))
    left = max(fc for f, fc in scaled)
    right = max(f.width - fc for f, fc in scaled)
    total = left + right
    shrink = min(1.0, (canvas - 8) / total)
    out = []
    if shrink < 1.0:
        scaled2 = []
        for f, fc in scaled:
            f2 = f.resize((round(f.width * shrink), round(f.height * shrink)), Image.Resampling.LANCZOS)
            scaled2.append((f2, fc * shrink))
        scaled = scaled2; left *= shrink; right *= shrink; total = left + right
    anchor = (canvas - total) / 2 + left
    for f, fc in scaled:
        c = Image.new("RGBA", (canvas, canvas), (0, 0, 0, 0))
        c.alpha_composite(f, (round(anchor - fc), canvas - bottom - f.height))
        out.append(c)
    return out


def contact(frames, path, bg=(251, 247, 239)):
    w = sum(f.width for f in frames)
    sheet = Image.new("RGB", (w, frames[0].height * 2), bg)
    x = 0
    for f in frames:
        sheet.paste(f, (x, 0), f)
        dark = Image.new("RGB", f.size, (30, 41, 59)); dark.paste(f, (0, 0), f)
        sheet.paste(dark, (x, f.height)); x += f.width
    sheet.save(path, quality=90)


if __name__ == "__main__":
    # python scripts/key_mascot_sheet.py   (run from the repository root)
    from pathlib import Path
    root = Path(__file__).resolve().parents[1] / "mobile/assets/mascots/soft3d"
    listen = [key(c) for c in cells(Image.open(root / "source/listening-sheet.png"))]
    grade = [key(c) for c in cells(Image.open(root / "source/grading-sheet.png"))]
    cheer = key(Image.open(root / "source/celebrating.png"))
    for i, f in enumerate(place(listen, 512, 470, 8), 1):
        f.save(root / f"listening-{i:02d}.png", optimize=True)
    for i, f in enumerate(place(grade, 512, 470, 8), 1):
        f.save(root / f"grading-{i:02d}.png", optimize=True)
    for name in ("speaking", "building"):   # the section messages, 2026-12-25; not frames of a sequence
        place([key(Image.open(root / f"source/{name}.png"))], 512, 470, 8)[0].save(root / f"{name}.png", optimize=True)
    place([cheer], 768, 716, 12)[0].save(root / "celebrating.png", optimize=True)
    place([listen[2]], 768, 716, 12)[0].save(root / "waving.png", optimize=True)   # the third listening pose waves
