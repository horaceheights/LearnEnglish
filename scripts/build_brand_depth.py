"""Logo A (soft depth): draw the lit logo (small bubbles above the name), the app icon and the launch-screen pieces."""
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


# ---------- the logo of every screen: small bubbles above the name ----------
# Distances below are in pixels of the 736-wide flat logo; the picture is drawn at twice that.
LOGO_SIZE = (1020, 510)   # twice as wide as tall, so a screen sizes it as `height` by `2 * height`
BUBBLES_WIDTH = 170       # beside the name they were 194 wide; above it they are smaller
TAILS_BELOW_TOP = 14      # the tails end between the N and the l, just above the small letters
WAVE_BELOW_TOP = 147      # lower than in the flat logo: its tall bars now sit under the g
# the flat logo's sound wave, bar by bar: each 5 wide and 12 from the next
WAVE_BARS = [4, 4, 4, 6, 6, 8, 10, 12, 14, 12, 16, 16, 16, 16, 20, 30, 32, 34, 36, 28,
             28, 30, 30, 28, 26, 16, 20, 18, 16, 12, 12, 10, 10, 8, 6, 6, 6, 4, 4]


def stacked_logo(mark: Image.Image, wordmark: Image.Image) -> Image.Image:
    """The lit name with the lit bubbles centred above it and the flat sound wave centred below."""
    k = 2
    W, H = LOGO_SIZE
    solid = np.asarray(wordmark)[..., 3] > 128
    ys, xs = np.nonzero(solid)
    name_top, name_mid = int(ys.min()), (int(xs.min()) + int(xs.max())) / 2

    u = BUBBLES_WIDTH / 194.0                     # flat-logo pixels per unit of the mark's drawing
    small = mark.resize((round(mark.width * u * k / S), round(mark.height * u * k / S)), Image.Resampling.LANCZOS)
    bubbles_top = TAILS_BELOW_TOP - (116 - 8) * u
    wave_bottom = WAVE_BELOW_TOP + max(WAVE_BARS) / 2
    # the name's place on the picture: centred sideways, and the whole logo centred top to bottom
    ox = round(W / 2 - name_mid)
    oy = round((H - (wave_bottom - bubbles_top) * k) / 2 - bubbles_top * k - name_top)

    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.alpha_composite(wordmark, (ox, oy))
    out.alpha_composite(small, (round(W / 2 - (BUBBLES_WIDTH / 2 + (PADX + 8) * u) * k),
                                round(oy + name_top + (TAILS_BELOW_TOP - (116 + PADT) * u) * k)))
    bars = Image.new("L", (W * SS, H * SS), 0)
    draw = ImageDraw.Draw(bars)
    mid_y = (oy + name_top + WAVE_BELOW_TOP * k) * SS
    for index, tall in enumerate(WAVE_BARS):
        mid_x = (W / 2 + (index - (len(WAVE_BARS) - 1) / 2) * 12 * k) * SS
        half_w, half_h = 2.5 * k * SS, tall / 2 * k * SS
        draw.rounded_rectangle([mid_x - half_w, mid_y - half_h, mid_x + half_w, mid_y + half_h], radius=half_w, fill=255)
    wave = Image.new("RGBA", (W, H), tuple(int(c) for c in BASE[TEAL]) + (255,))
    wave.putalpha(bars.resize((W, H), Image.Resampling.LANCZOS))
    out.alpha_composite(wave)
    return out


# ---------- app icon and the phone's launch picture ----------
ICON_CREAM = np.array((250, 245, 237), dtype=np.float32)
ICON_K = 5.5          # the icon's bubble is about 5.5 times as tall as the logo's mark
# How far the bubble's farthest point may sit from the centre, as a share of the picture's width.
# Android shows the middle 72 of an icon layer's 108 units and may round that to a circle;
# 64 units across keeps the whole bubble inside every launcher shape.
ADAPTIVE_REACH = 32 / 108
# The launch picture is drawn 200 units wide on a 288-unit canvas whose middle 192 show;
# at 0.42 that circle clears the bubble and its soft shadow.
SPLASH_REACH = 0.42


def coverage(px: np.ndarray, base: np.ndarray, over: np.ndarray):
    """How much of `over` lies on `base` in each pixel, and how far the pixel is from that blend."""
    axis = over - base
    t = np.clip(((px - base) * axis).sum(-1) / (axis * axis).sum(), 0, 1)
    return t, np.sqrt(((px - (base + t[..., None] * axis)) ** 2).sum(-1))


def grow(mask: np.ndarray, r: int) -> np.ndarray:
    im = Image.fromarray((mask * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.MaxFilter(2 * r + 1))) > 127


def icon_parts(flat: Image.Image):
    """Split the flat icon into its bubble outline, the blue side and the white letter and wave."""
    px = np.asarray(flat.convert("RGB")).astype(np.float32)
    h, w, _ = px.shape
    dist = lambda c: np.sqrt(((px - c) ** 2).sum(-1))
    d_or, d_bl = dist(BASE[ORANGE]), dist(BASE[BLUE])
    coloured = np.minimum(d_or, d_bl) < np.minimum(dist(ICON_CREAM), dist(BASE[WHITE]))

    # everything the corner can reach without crossing colour is the background
    reach = Image.fromarray(np.where(coloured, 255, 0).astype(np.uint8)).copy()   # a copy can be painted on
    ImageDraw.floodfill(reach, (0, 0), 128)
    outside = np.asarray(reach) == 128
    rim = grow(outside, 2) & grow(~outside, 2)

    # outline: solid inside, and on the rim the share of colour over cream
    near_blue = d_bl < d_or
    rim_or, _ = coverage(px, ICON_CREAM, BASE[ORANGE])
    rim_bl, _ = coverage(px, ICON_CREAM, BASE[BLUE])
    shape = np.where(rim, np.where(near_blue, rim_bl, rim_or), (~outside).astype(np.float32))

    # the white letter and wave: the share of white over whichever colour fits the pixel better
    w_or, miss_or = coverage(px, BASE[ORANGE], BASE[WHITE])
    w_bl, miss_bl = coverage(px, BASE[BLUE], BASE[WHITE])
    white = np.where(miss_bl < miss_or, w_bl, w_or) * (~outside) * (~rim)

    # the colours meet on one straight slanted line, which also runs under the letter
    solid = coloured & ~rim & (white < 0.02)
    ys, xs = np.nonzero(solid & near_blue & np.roll(solid & ~near_blue, 1, axis=1))
    slope, offset = np.polyfit(ys.astype(np.float32), xs.astype(np.float32), 1)
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    blue = np.clip((xx - (slope * yy + offset)) / np.sqrt(1 + slope * slope) + 0.5, 0, 1)
    return shape, blue, white


def icon_art(flat: Image.Image) -> Image.Image:
    """The icon's bubble lit like the logo, with its shadow, on a clear background."""
    k = ICON_K
    shape, blue, white = icon_parts(flat)
    h, w = shape.shape
    rows = np.nonzero((shape > 0.5).any(axis=1))[0]
    cols = np.nonzero((shape > 0.5).any(axis=0))[0]
    t = np.clip((np.arange(h, dtype=np.float32)[:, None] - rows.min()) / (rows.max() - rows.min()), 0, 1) * np.ones((1, w), dtype=np.float32)
    x = ((np.arange(w, dtype=np.float32)[None, :] - cols.min()) / (cols.max() - cols.min()) - 0.5) * 0.10
    col = ramp(np.clip(t + x, 0, 1), GRAD[ORANGE]) * (1 - blue)[..., None] + ramp(np.clip(t - x, 0, 1), GRAD[BLUE]) * blue[..., None]

    # one bubble, one bevel: light along the top edge, deeper along the bottom
    d = round(3 * k)
    hi = blur(np.clip(shape - shift(shape, d, 0), 0, 1), 1.4 * k) * shape
    lo = blur(np.clip(shape - shift(shape, -d, 0), 0, 1), 1.6 * k) * shape
    col = col + (255.0 - col) * (0.34 * hi)[..., None]
    col = col * (1.0 - 0.22 * lo)[..., None]

    # the letter and the wave sit a little above the bubble, like the logo's three dots
    under = blur(shift(white, round(2 * k), 0), 1.8 * k) * (1.0 - np.clip(white * 1.5, 0, 1))
    col = col * (1.0 - 0.38 * under)[..., None]
    lit_rows = np.nonzero((white > 0.5).any(axis=1))[0]
    tw = np.clip((np.arange(h, dtype=np.float32)[:, None] - lit_rows.min()) / (lit_rows.max() - lit_rows.min()), 0, 1) * np.ones((1, w), dtype=np.float32)
    col = (255.0 * (1.0 - 0.07 * tw))[..., None] * white[..., None] + col * (1 - white)[..., None]

    # coloured shadow under the bubble
    sh_rgb = np.zeros((h, w, 3), dtype=np.float32)
    sh_a = np.zeros((h, w), dtype=np.float32)
    for L, part in ((ORANGE, shape * (1 - blue)), (BLUE, shape * blue)):
        s = blur(shift(part, round(5 * k), 0), 4.5 * k) * 0.34
        tot = sh_a + s * (1 - sh_a)
        sh_rgb = np.where(tot[..., None] > 1e-4, (sh_rgb * sh_a[..., None] + np.array(SHADOW[L], dtype=np.float32) * (s * (1 - sh_a))[..., None]) / np.maximum(tot, 1e-4)[..., None], sh_rgb)
        sh_a = tot
    final_a = shape + sh_a * (1 - shape)
    final = (np.clip(col, 0, 255) * shape[..., None] + sh_rgb * (sh_a * (1 - shape))[..., None]) / np.maximum(final_a, 1e-4)[..., None]
    res = np.dstack([np.clip(final, 0, 255), final_a * 255.0]).round().astype(np.uint8)
    res[res[..., 3] == 0] = 0
    return Image.fromarray(res, "RGBA")


def build_icons(assets) -> None:
    flat = Image.open(assets / "brand-source/icon-flat.png")
    art = icon_art(flat)
    cream = tuple(int(c) for c in ICON_CREAM) + (255,)

    # the icon keeps the flat one's size, placing and cream
    icon = Image.new("RGBA", art.size, cream)
    icon.alpha_composite(art)
    icon.convert("RGB").save(assets / "icon.png", optimize=True)
    icon.resize((512, 512), Image.Resampling.LANCZOS).save(assets / "play-store-icon.png", optimize=True)

    # the bubble alone, cropped close: the small web icon
    shape = np.asarray(art)[..., 3] > 200
    ys, xs = np.nonzero(shape)
    side = max(xs.max() - xs.min(), ys.max() - ys.min()) + 1
    cx, cy = (xs.min() + xs.max()) // 2, (ys.min() + ys.max()) // 2
    art.crop((cx - side // 2, cy - side // 2, cx - side // 2 + side, cy - side // 2 + side)).resize((48, 48), Image.Resampling.LANCZOS).save(assets / "favicon.png", optimize=True)

    # Android cuts both of the next pictures to a circle, so the bubble is centred on the
    # smallest circle that holds it and scaled to stay inside the part Android shows
    edge = shape & ~np.asarray(Image.fromarray((shape * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))).astype(bool)
    ey, ex = np.nonzero(edge)
    radius, ox, oy = min(
        (np.sqrt(((ex - x) ** 2 + (ey - y) ** 2).max()), x, y)
        for y in range(cy - 40, cy + 41, 2) for x in range(cx - 40, cx + 41, 2)
    )

    def placed(size: int, reach: float, background) -> Image.Image:
        """The bubble on a square of `size`, its farthest point `reach` of the width from the centre."""
        half = round(radius / reach / 2)
        canvas = Image.new("RGBA", (2 * half, 2 * half), background)
        canvas.alpha_composite(art, (half - ox, half - oy))
        return canvas.resize((size, size), Image.Resampling.LANCZOS)

    placed(1024, ADAPTIVE_REACH, cream).convert("RGB").save(assets / "android-icon-foreground.png", optimize=True)
    placed(1024, SPLASH_REACH, (0, 0, 0, 0)).save(assets / "splash-icon.png", optimize=True)

if __name__ == "__main__":
    # python scripts/build_brand_depth.py   (run from the repository root)
    from pathlib import Path
    assets = Path(__file__).resolve().parents[1] / "mobile/assets"
    flat_trim = Image.open(assets / "brand-source/neoglot-logo-trimmed-flat.png").convert("RGBA")
    # launch-screen pieces: the two bubbles and their overlap on one canvas
    launch = assets / "launch"
    launch.mkdir(exist_ok=True)
    mark = Image.new("RGBA", (MW * S, MH * S), (0, 0, 0, 0))
    for name, layer in (("bubble-left", lit_shape(mask_of(path_points(P_ORANGE)), ORANGE, 0.12, True)),
                        ("bubble-right", lit_shape(mask_of(path_points(P_BLUE)), BLUE, -0.12, True)),
                        ("lens", lens_layer())):
        layer.save(launch / f"{name}.png", optimize=True)
        mark.alpha_composite(layer)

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
    wordmark = relight(Image.fromarray(big.astype(np.uint8), "RGBA"), k=2.0, keep_wave=False)
    wordmark.save(launch / "wordmark.png", optimize=True)

    # the logo of every other screen: the same bubbles, smaller, above the same name
    stacked_logo(mark, wordmark).save(assets / "neoglot-logo-trimmed.png", optimize=True)

    # the app icon, its store and web copies, and the phone's own launch picture
    build_icons(assets)
