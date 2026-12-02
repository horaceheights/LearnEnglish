"""Build and install a before -> after "change panel" photo from two reviewed photos.

A movement command (*Sit down.* / *Stand up.*) asks someone to change position, so a
single photo of the result contradicts it: a man who is already seated cannot be told
to sit down. A change panel shows the same crop of two photos of one scene side by side,
the before side desaturated and the after side in full colour, with a drawn arrow
between them, so the picture shows the movement the command asks for. Both photos must
come from one camera position (the after photo an edit of the before one), so only the
person's pose changes.

Each side keeps only the middle of its photo, so a panel never survives the centered
4:5 crop of a four-picture card: the brief item that uses it must say
`"four_card": false`.

    python scripts/build_change_panel.py --before B.png --after A.png --center-x 0.56 \
        --out panel.png [--install --name-prefix a1plus-unit-2 --asset-code d10 \
        --namespace a1plus-unit-2-lesson-v2121]

`--install` writes the exact 1536x1024 runtime WebP (the Gemini installer's conversion)
under a content-addressed name to every course image root, keeps the panel PNG with its
two sources under course-photoreal-sources/<namespace>, and adds the runtime name to the
reviewed-photoreal registry. Existing pixels are never overwritten.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import sys

from PIL import Image, ImageDraw, ImageEnhance

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))
from scripts.audit_course_media_preservation import IMAGE_ROOTS  # noqa: E402
from scripts.install_gemini_pack import REGISTRY, SOURCES, runtime_webp  # noqa: E402

PANEL_SHARE = 0.455  # each side's width as a share of the photo width; the gap holds the arrow
BACKGROUND = (250, 246, 238)
ARROW = (42, 140, 120)


def change_panel(before: Image.Image, after: Image.Image, center_x: float) -> Image.Image:
    """The same centered crop of both photos, before (muted) left, after right, arrow between."""
    if before.size != after.size:
        raise ValueError("The before and after photos must have the same size (one camera, one scene).")
    width, height = before.size
    side = round(width * PANEL_SHARE)
    left = min(max(round(center_x * width) - side // 2, 0), width - side)
    box = (left, 0, left + side, height)
    muted = ImageEnhance.Brightness(ImageEnhance.Color(before.convert("RGB").crop(box)).enhance(0.55)).enhance(0.92)
    panel = Image.new("RGB", (width, height), BACKGROUND)
    panel.paste(muted, (0, 0))
    panel.paste(after.convert("RGB").crop(box), (width - side, 0))
    draw = ImageDraw.Draw(panel)
    cx, cy, radius = width // 2, height // 2, round(height * 0.06)
    draw.ellipse((cx - radius, cy - radius, cx + radius, cy + radius), fill=ARROW)
    scale = radius / 62
    shape = [(-30, -14), (2, -14), (2, -38), (40, 0), (2, 38), (2, 14), (-30, 14)]
    draw.polygon([(cx + x * scale, cy + y * scale) for x, y in shape], fill="white")
    return panel


def install(panel_png: Path, sources: list[Path], prefix: str, code: str, namespace: str, root: Path = ROOT) -> str:
    pixels = runtime_webp(panel_png)
    name = f"{prefix}-{code}-{hashlib.sha256(pixels).hexdigest()[:16]}.webp"
    writes = {}
    for folder in IMAGE_ROOTS:
        path = root / folder / name
        if path.exists() and path.read_bytes() != pixels:
            raise ValueError(f"Refusing to overwrite existing pixels at {path}.")
        writes[path] = pixels
    kept = root / SOURCES.relative_to(ROOT) / namespace
    for source in [panel_png, *sources]:
        target = kept / source.name
        if target.exists() and target.read_bytes() != source.read_bytes():
            raise ValueError(f"Refusing to overwrite a different kept source at {target}.")
        writes[target] = source.read_bytes()
    for path, data in writes.items():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    registry_path = root / REGISTRY.relative_to(ROOT)
    registry = json.loads(registry_path.read_text(encoding="utf-8"))
    registry["files"] = sorted(set(registry["files"]) | {name})
    registry_path.write_text(json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8", newline="\n")
    return name


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--before", type=Path, required=True)
    parser.add_argument("--after", type=Path, required=True)
    parser.add_argument("--center-x", type=float, required=True, help="the person's horizontal centre, 0-1")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--install", action="store_true")
    parser.add_argument("--name-prefix")
    parser.add_argument("--asset-code")
    parser.add_argument("--namespace")
    args = parser.parse_args()
    with Image.open(args.before) as before, Image.open(args.after) as after:
        change_panel(before, after, args.center_x).save(args.out)
    print("built", args.out)
    if args.install:
        if not (args.name_prefix and args.asset_code and args.namespace):
            parser.error("--install needs --name-prefix, --asset-code and --namespace")
        print("installed", install(args.out, [args.before, args.after], args.name_prefix, args.asset_code, args.namespace))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
