from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_OUTPUT = ROOT / "backend" / "approved-course-audio" / "catalog.json"
# The catalog describes the checked-out candidate and is bound to that content,
# never to a commit ID: a squash merge would leave a branch commit unreachable.
DEFAULT_SOURCE_REF = "working-tree"
COURSE_JSON_PATH = "mobile/src/generated/a1-course.json"
RELEASE_MANIFEST_PATH = "mobile/release-integrity.json"
REGISTRY_PATH = ROOT / "backend" / "approved-course-audio" / "registry.json"
LEGACY_MANIFEST_PATH = ROOT / "frontend" / "lib" / "courseAudioManifest.json"
LEGACY_AUDIO_DIR = ROOT / "frontend" / "public" / "audio-cache"
NEUTRAL_SPEAKER_ROLES = {"teacher", "question", "answer"}


def git_text(ref: str, path: str) -> str:
    if ref in {"HEAD", "working-tree"}:
        local = ROOT / path
        if local.is_file():
            return local.read_text(encoding="utf-8")
    return subprocess.check_output(
        ["git", "show", f"{ref}:{path}"],
        cwd=ROOT,
        text=True,
        encoding="utf-8",
    )


def source_sha256(manifest_text: str, lessons_text: str) -> str:
    """Identify the exact course content the catalog was exported from.

    The hash covers the release manifest and the complete lesson catalog it
    names, with CRLF normalized to LF, so the same content has one identity on
    every checkout and survives a squash merge unchanged.
    """
    digest = hashlib.sha256()
    for text in (manifest_text, lessons_text):
        data = text.replace("\r\n", "\n").encode("utf-8")
        digest.update(len(data).to_bytes(8, "big"))
        digest.update(data)
    return digest.hexdigest()


def build_catalog(source_ref: str) -> dict[str, object]:
    manifest_text = git_text(source_ref, RELEASE_MANIFEST_PATH)
    manifest = json.loads(manifest_text)
    descriptor = manifest.get("combinedCatalog", manifest["catalog"])
    lessons_text = git_text(source_ref, descriptor["path"])
    lessons = json.loads(lessons_text)
    # The release manifest at the same commit pins the complete course's size.
    expected = descriptor["lessonCount"]
    if not isinstance(lessons, list) or len(lessons) != expected:
        raise SystemExit(f"Persistent audio must be exported from the complete {expected}-lesson course.")

    assets: dict[str, dict[str, object]] = {}
    for lesson in lessons:
        for card in lesson.get("cards", []):
            for asset in card.get("audio_assets", []):
                asset_id = asset.get("id")
                if not isinstance(asset_id, str) or not asset_id:
                    raise SystemExit("Persistent audio asset has no ID.")
                if asset_id in assets and assets[asset_id] != asset:
                    raise SystemExit(f"Conflicting persistent audio asset: {asset_id}")
                assets[asset_id] = asset

    profiles = {asset.get("profile_id") for asset in assets.values()}
    if len(profiles) != 1 or None in profiles:
        raise SystemExit("Persistent audio catalog must use one exact profile.")

    registry = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
    bindings = set(registry.get("bindings", {}))
    legacy_manifest = json.loads(LEGACY_MANIFEST_PATH.read_text(encoding="utf-8"))
    unavailable: list[str] = []
    legacy_assets = 0
    for asset_id, asset in assets.items():
        if asset_id in bindings:
            continue
        if (
            asset.get("speaker_role") not in NEUTRAL_SPEAKER_ROLES
            or asset.get("variant") == "completion-prompt"
        ):
            unavailable.append(asset_id)
            continue
        key = "\n".join([asset["text"], asset["mode"], "en-US", asset["variant"]])
        source_name = legacy_manifest.get(key)
        source = LEGACY_AUDIO_DIR / source_name if isinstance(source_name, str) else None
        if source is None or not source.is_file() or source.stat().st_size <= 0:
            unavailable.append(asset_id)
            continue
        legacy_assets += 1
    if unavailable:
        raise SystemExit(
            f"Persistent catalog has {len(unavailable)} assets without reviewed audio: "
            + ", ".join(unavailable[:20])
        )

    return {
        "schema_version": 1,
        "profile_id": profiles.pop(),
        "source_sha256": source_sha256(manifest_text, lessons_text),
        "lesson_count": len(lessons),
        "asset_count": len(assets),
        "registry_asset_count": sum(asset_id in bindings for asset_id in assets),
        "legacy_manifest_asset_count": legacy_assets,
        "assets": dict(sorted(assets.items())),
    }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Export immutable audio contracts from the checked-out lesson content."
    )
    parser.add_argument("--source-ref", default=DEFAULT_SOURCE_REF)
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    args = parser.parse_args()

    catalog = build_catalog(args.source_ref)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(catalog, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(
        f"Exported {catalog['asset_count']} immutable assets from {args.source_ref} "
        f"(content {catalog['source_sha256'][:12]}) to {args.output.relative_to(ROOT)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
