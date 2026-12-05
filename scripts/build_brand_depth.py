"""Logo A (soft depth): relight the approved flat logo and draw launch-screen pieces."""
from __future__ import annotations
import re
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ORANGE, BLUE, LENS, WHITE, TEAL = range(5)
BASE = np.array([(244, 117, 33), (40, 119, 200), (168, 90, 74), (255, 255, 255), (69, 201, 207)], dtype=np.float32)
GRAD = {  # top, middle (at 45%), bottom
    ORANGE: [(255, 157, 77), (244, 117, 33), (226, 89, 10)],
    BLUE: [(87, 166, 240), (40, 119, 200), (26, 92, 171)],
    LENS: [(188, 104, 83), (168, 90, 74), (138, 68, 54)],
}
SHADOW = {ORANGE: (196, 74, 8), BLUE: (18, 70, 142), LENS: (120, 55, 40)}


def blur(arr: np.ndarray, r: float) -> np.ndarray:
    im = Image.fromarray(np.clip(arr * 255.0, 0, 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.GaussianBlur(r))).astype(np.float32) / 255.0


def shift(arr: np.ndarray, dy: int, dx: int = 0) -> np.ndarray:
    out = np.zeros_like(arr)
    h, w = arr.shape
    ys, yd = (slice(0, h - dy), slice(dy, h)) if dy >= 0 else (slice(-dy, h), slice(0, h + dy))
    xs, xd = (slice(0, w - dx), slice(dx, w)) if dx >= 0 else (slice(-dx, w), slice(0, w + dx))
    out[yd, xd] = arr[ys, xs]
    return out


def ramp(t: np.ndarray, stops) -> np.ndarray:
    top, mid, bot = (np.array(s, dtype=np.float32) for s in stops)
    u = np.clip(t / 0.45, 0, 1)[..., None]
    v = np.clip((t - 0.45) / 0.55, 0, 1)[..., None]
    return np.where(t[..., None] < 0.45, top + (mid - top) * u, mid + (bot - mid) * v)


def labels(rgb: np.ndarray, alpha: np.ndarray | None = None) -> np.ndarray:
    """Which brand colour each pixel is. Compared by hue (edge pixels are darker than the flat colour)."""
    def norm(c):
        return c / np.maximum(c.max(axis=-1, keepdims=True), 1.0)
    d = ((norm(rgb)[..., None, :] - norm(BASE)[None, None, :, :]) ** 2).sum(-1)
    lab = d.argmin(-1)
    if alpha is not None:
        # the wave is the block of teal rows at the bottom; teal-looking pixels above it
        # are only light edges of the dots and letters, so they take their next-best colour
        solid = (lab == TEAL) & (alpha > 0.9)
        rows = solid.sum(axis=1)
        top = len(rows)
        while top > 0 and rows[top - 1] == 0:
            top -= 1          # empty margin under the wave
        while top > 0 and rows[top - 1] > 0:
            top -= 1          # the wave itself
        d2 = d.copy(); d2[..., TEAL] = 1e9
        above = np.zeros_like(lab, dtype=bool); above[:top, :] = True
        lab = np.where((lab == TEAL) & above, d2.argmin(-1), lab)
    return lab


def relight(im: Image.Image, k: float = 1.0, keep_wave: bool = True) -> Image.Image:
    """k scales every pixel distance (1 for the 736px-wide artwork, 2 for a doubled copy)."""
    px = np.asarray(im.convert("RGBA")).astype(np.float32)
    rgb, a = px[..., :3].copy(), px[..., 3] / 255.0
    lab = labels(rgb, a)
    vis = a > 0.02
    art = vis & (lab != TEAL)
    h, w = a.shape

    # the mark and the word are lit separately, each over its own height
    cols = np.nonzero(art.any(axis=0))[0]
    gaps = np.nonzero(np.diff(cols) > 6 * k)[0]
    split = (cols[gaps[0]] + cols[gaps[0] + 1]) // 2 if len(gaps) else w
    t = np.zeros((h, w), dtype=np.float32)
    for x0, x1 in ((0, split), (split, w)):
        rows = np.nonzero(art[:, x0:x1].any(axis=1))[0]
        if len(rows):
            top, bot = rows.min(), rows.max()
            yy = np.clip((np.arange(h) - top) / max(1, bot - top), 0, 1)
            t[:, x0:x1] = yy[:, None]
    # a slight sideways lean to the light, like the board's 165deg / 195deg gradients
    xx = (np.arange(w)[None, :] / w - 0.5) * 0.10
    out = rgb.copy()
    for L in (ORANGE, BLUE, LENS):
        m = (lab == L) & vis
        tt = np.clip(t + (xx if L == ORANGE else -xx if L == BLUE else 0), 0, 1)
        delta = ramp(tt, GRAD[L]) - BASE[L]
        out = np.where(m[..., None], out + delta, out)

    # soft bevel: a light inner edge on top, a darker one underneath, per colour shape
    for L in (ORANGE, BLUE, LENS):
        m = blur(((lab == L) & vis) * a, 0.6 * k)
        d = max(1, round(3 * k))
        hi = blur(np.clip(m - shift(m, d, 0), 0, 1), 1.4 * k) * m
        lo = blur(np.clip(m - shift(m, -d, 0), 0, 1), 1.6 * k) * m
        out = out + (255.0 - out) * (0.34 * hi)[..., None]
        out = out * (1.0 - 0.22 * lo)[..., None]

    # the three dots sit a little above the lens
    dots = blur(((lab == WHITE) & vis) * a, 0.5 * k)
    under = blur(shift(dots, round(2 * k), 0), 1.8 * k) * (1.0 - np.clip(dots * 1.5, 0, 1))
    out = out * (1.0 - 0.38 * under)[..., None]
    yy = np.arange(h, dtype=np.float32)[:, None] * np.ones((1, w), dtype=np.float32)
    rows = np.nonzero((dots > 0.5).any(axis=1))[0]
    if len(rows):
        td = np.clip((yy - rows.min()) / max(1, rows.max() - rows.min()), 0, 1)
        out = np.where((dots > 0.5)[..., None], out * (1.0 - 0.07 * td)[..., None], out)

    # coloured drop shadow under the mark and the letters (never under the wave)
    sh_rgb = np.zeros((h, w, 3), dtype=np.float32)
    sh_a = np.zeros((h, w), dtype=np.float32)
    for L, strength in ((ORANGE, 0.34), (BLUE, 0.34), (LENS, 0.34)):
        m = ((lab == L) & vis) * a
        s = blur(shift(m, round(5 * k), 0), 4.5 * k) * strength
        col = np.array(SHADOW[L], dtype=np.float32)
        tot = sh_a + s * (1 - sh_a)
        sh_rgb = np.where(tot[..., None] > 1e-4, (sh_rgb * sh_a[..., None] + col * (s * (1 - sh_a))[..., None]) / np.maximum(tot, 1e-4)[..., None], sh_rgb)
        sh_a = tot

    art_a = a if keep_wave else a * (lab != TEAL)
    final_a = art_a + sh_a * (1 - art_a)
    final = (np.clip(out, 0, 255) * art_a[..., None] + sh_rgb * (sh_a * (1 - art_a))[..., None]) / np.maximum(final_a, 1e-4)[..., None]
    res = np.dstack([np.clip(final, 0, 255), final_a * 255.0]).round().astype(np.uint8)
    res[res[..., 3] == 0] = 0
    return Image.fromarray(res, "RGBA")


# ---------- vector mark, drawn large for the launch screen ----------
def path_points(d: str, steps: int = 40):
    toks = re.findall(r"[MmLlCcSsZz]|-?\d*\.?\d+", d)
    i = 0; cmd = None; cur = (0.0, 0.0); last_c2 = None; pts = []
    def num():
        nonlocal i
        v = float(toks[i]); i += 1; return v
    def cubic(p0, p1, p2, p3):
        for s in range(1, steps + 1):
            u = s / steps; v = 1 - u
            pts.append((v**3 * p0[0] + 3 * v * v * u * p1[0] + 3 * v * u * u * p2[0] + u**3 * p3[0],
                        v**3 * p0[1] + 3 * v * v * u * p1[1] + 3 * v * u * u * p2[1] + u**3 * p3[1]))
    while i < len(toks):
        if re.match(r"[A-Za-z]", toks[i]):
            cmd = toks[i]; i += 1
            if cmd in "Zz":
                continue
        rel = cmd.islower(); ox, oy = cur if rel else (0.0, 0.0)
        if cmd in "Mm":
            cur = (ox + num(), oy + num()); pts.append(cur); cmd = "l" if rel else "L"; last_c2 = None
        elif cmd in "Ll":
            cur = (ox + num(), oy + num()); pts.append(cur); last_c2 = None
        elif cmd in "Cc":
            p1 = (ox + num(), oy + num()); p2 = (ox + num(), oy + num()); p3 = (ox + num(), oy + num())
            cubic(cur, p1, p2, p3); cur = p3; last_c2 = p2
        elif cmd in "Ss":
            p1 = (2 * cur[0] - last_c2[0], 2 * cur[1] - last_c2[1]) if last_c2 else cur
            p2 = (ox + num(), oy + num()); p3 = (ox + num(), oy + num())
            cubic(cur, p1, p2, p3); cur = p3; last_c2 = p2
    return pts

P_ORANGE = "M68 8c33 0 60 22 60 50s-27 50-60 50c-9 0-17-1.5-25-4.5L18 116l8-24C14 83 8 71 8 58 8 30 35 8 68 8z"
P_BLUE = "M142 8c-33 0-60 22-60 50s27 50 60 50c9 0 17-1.5 25-4.5L192 116l-8-24c12-9 18-21 18-34 0-28-27-50-60-50z"
P_LENS = "M105 19c14 9 23 23 23 39s-9 30-23 39c-14-9-23-23-23-39s9-30 23-39z"
DOTS = [(84, 60), (105, 60), (126, 60)]

S = 4          # output pixels per logo unit
SS = 3         # supersampling
PADX, PADT, PADB = 14, 10, 26   # logo units of room for the shadow
MW, MH = (210 + 2 * PADX - 0), (124 + PADT + PADB - 8)


def mask_of(points) -> np.ndarray:
    W, H = MW * S * SS, MH * S * SS
    im = Image.new("L", (W, H), 0)
    ImageDraw.Draw(im).polygon([((x + PADX) * S * SS, (y + PADT) * S * SS) for x, y in points], fill=255)
    return np.asarray(im.resize((MW * S, MH * S), Image.Resampling.LANCZOS)).astype(np.float32) / 255.0


def dot_mask() -> np.ndarray:
    W, H = MW * S * SS, MH * S * SS
    im = Image.new("L", (W, H), 0); dr = ImageDraw.Draw(im)
    for cx, cy in DOTS:
        dr.ellipse([((cx - 8 + PADX) * S * SS), ((cy - 8 + PADT) * S * SS), ((cx + 8 + PADX) * S * SS), ((cy + 8 + PADT) * S * SS)], fill=255)
    return np.asarray(im.resize((MW * S, MH * S), Image.Resampling.LANCZOS)).astype(np.float32) / 255.0


def lit_shape(m: np.ndarray, L: int, lean: float, shadow: bool) -> Image.Image:
    h, w = m.shape
    rows = np.nonzero((m > 0.5).any(axis=1))[0]; cols = np.nonzero((m > 0.5).any(axis=0))[0]
    t = np.clip((np.arange(h, dtype=np.float32)[:, None] - rows.min()) / (rows.max() - rows.min()), 0, 1) * np.ones((1, w), dtype=np.float32)
    x = (np.arange(w, dtype=np.float32)[None, :] - cols.min()) / (cols.max() - cols.min()) - 0.5
    col = ramp(np.clip(t + lean * x, 0, 1), GRAD[L])
    d = 2 * S
    hi = blur(np.clip(m - shift(m, d, 0), 0, 1), 1.3 * S) * m
    lo = blur(np.clip(m - shift(m, -d, 0), 0, 1), 1.6 * S) * m
    col = col + (255.0 - col) * (0.38 * hi)[..., None]
    col = col * (1.0 - 0.24 * lo)[..., None]
    if shadow:
        s = blur(shift(m, round(3.2 * S), 0), 3.0 * S) * 0.36
        sc = np.array(SHADOW[L], dtype=np.float32)
        fa = m + s * (1 - m)
        rgb = (col * m[..., None] + sc * (s * (1 - m))[..., None]) / np.maximum(fa, 1e-4)[..., None]
    else:
        fa, rgb = m, col
    res = np.dstack([np.clip(rgb, 0, 255), fa * 255.0]).round().astype(np.uint8)
    res[res[..., 3] == 0] = 0
    return Image.fromarray(res, "RGBA")


def lens_layer() -> Image.Image:
    m = mask_of(path_points(P_LENS)); dots = dot_mask()
    base = np.asarray(lit_shape(m, LENS, 0.0, False)).astype(np.float32)
    rgb, a = base[..., :3], base[..., 3] / 255.0
    under = blur(shift(dots, round(1.2 * S), 0), 1.2 * S) * (1 - dots)
    rgb = rgb * (1.0 - 0.42 * under)[..., None]
    h, w = m.shape
    rows = np.nonzero((dots > 0.5).any(axis=1))[0]
    td = np.clip((np.arange(h, dtype=np.float32)[:, None] - rows.min()) / (rows.max() - rows.min()), 0, 1) * np.ones((1, w), dtype=np.float32)
    white = 255.0 * (1.0 - 0.08 * td)[..., None] * np.ones((1, 1, 3), dtype=np.float32)
    fa = np.maximum(a, dots)
    rgb = white * dots[..., None] + rgb * (1 - dots)[..., None]
    res = np.dstack([np.clip(rgb, 0, 255), fa * 255.0]).round().astype(np.uint8)
    res[res[..., 3] == 0] = 0
    return Image.fromarray(res, "RGBA")


if __name__ == "__main__":
    # python scripts/build_brand_depth.py   (run from the repository root)
    from pathlib import Path
    assets = Path(__file__).resolve().parents[1] / "mobile/assets"
    flat_trim = Image.open(assets / "brand-source/neoglot-logo-trimmed-flat.png").convert("RGBA")
    flat_head = Image.open(assets / "brand-source/neoglot-header-logo-flat.png").convert("RGBA")
    # the two in-app logos keep their pixel sizes, so every screen's logo box still fits
    relight(flat_trim).save(assets / "neoglot-logo-trimmed.png", optimize=True)
    relight(flat_head).save(assets / "neoglot-header-logo.png", optimize=True)

    # launch-screen pieces: the two bubbles and their overlap on one canvas
    launch = assets / "launch"
    launch.mkdir(exist_ok=True)
    lit_shape(mask_of(path_points(P_ORANGE)), ORANGE, 0.12, True).save(launch / "bubble-left.png", optimize=True)
    lit_shape(mask_of(path_points(P_BLUE)), BLUE, -0.12, True).save(launch / "bubble-right.png", optimize=True)
    lens_layer().save(launch / "lens.png", optimize=True)

    # the word alone, doubled, relit at that size
    px = np.asarray(flat_trim).astype(np.float32)
    a = px[..., 3] / 255.0
    lab = labels(px[..., :3], a)
    art = (a > 0.02) & (lab != TEAL)
    cols = np.nonzero(art.any(axis=0))[0]
    gaps = np.nonzero(np.diff(cols) > 6)[0]
    x0 = (cols[gaps[0]] + cols[gaps[0] + 1]) // 2
    word = px.copy()
    word[..., 3] = np.where(lab == TEAL, 0, word[..., 3])
    word[:, :x0, 3] = 0
    wim = Image.fromarray(word.astype(np.uint8), "RGBA")
    bb = wim.getbbox()
    pad = 10
    wim = wim.crop((bb[0] - pad, max(0, bb[1] - pad), min(wim.width, bb[2] + pad), bb[3] + pad + 6))
    big = np.asarray(wim.resize((wim.width * 2, wim.height * 2), Image.Resampling.LANCZOS)).astype(np.float32)
    big[..., 3] = np.clip((big[..., 3] / 255.0 - 0.5) * 1.6 + 0.5, 0, 1) * 255.0   # re-crisp the doubled edge
    relight(Image.fromarray(big.astype(np.uint8), "RGBA"), k=2.0, keep_wave=False).save(launch / "wordmark.png", optimize=True)
