"""Fast gate: every downloadable image pack, word pack and Preview course catalog in the
generated indexes must be in the committed upload record.

Standard library only, so pull-request CI can run it in seconds, before any
install. A lesson change that regenerates a catalog must ship the record that
scripts/sync_media_to_r2.py --apply --content-packs writes; otherwise Preview
would stop at its Cloudflare verification 35 minutes in (2026-12-02).
"""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
MANIFEST_PATH = ROOT / 'docs/product/media-upload-manifest.json'


def missing_content_packs(manifest):
    """Multilingual phase 4 (2026-11-29): every downloadable image pack in the
    bundled index must be in the upload inventory under its content key."""
    index = json.loads((ROOT/'mobile/src/generated/bundled-image-packs.json').read_text(encoding='utf-8'))
    errors = []
    for key, pack in index['packs'].items():
        if index['groups'][pack['group']]['bundled']:
            continue
        entry = manifest['objects'].get(f"content/packs/{pack['sha256']}.bin")
        if entry != {'sha256': pack['sha256'], 'bytes': pack['size']}:
            errors.append(f'content pack {key} is not uploaded; run scripts/sync_media_to_r2.py --apply --content-packs')
    # The recorded words of each language after its Unit 1 (2026-12-31).
    words = json.loads((ROOT/'mobile/src/generated/word-audio-packs.json').read_text(encoding='utf-8'))
    for key, pack in words['packs'].items():
        if not pack['bundled'] and manifest['objects'].get(f"content/packs/{pack['sha256']}.bin") != {
                'sha256': pack['sha256'], 'bytes': pack['size']}:
            errors.append(f'word pack {key} is not uploaded; run scripts/sync_media_to_r2.py --apply --content-packs')
    # Preview downloads each course's lesson catalog (phase 4, PR 4, 2026-11-29).
    content = json.loads((ROOT/'mobile/src/generated/content-index.json').read_text(encoding='utf-8'))
    for course_id, catalog in content['catalogs'].items():
        entry = manifest['objects'].get(f"content/catalogs/{catalog['sha256']}.json")
        if entry != {'sha256': catalog['sha256'], 'bytes': catalog['size']}:
            errors.append(f'course catalog {course_id} is not uploaded; run scripts/sync_media_to_r2.py --apply --content-packs')
    return errors


def main():
    errors = missing_content_packs(json.loads(MANIFEST_PATH.read_text(encoding='utf-8')))
    for error in errors:
        print(f'::error::{error}')
    if not errors:
        print('Every downloadable pack and course catalog is in the upload record.')
    return 1 if errors else 0


if __name__ == '__main__':
    sys.exit(main())
