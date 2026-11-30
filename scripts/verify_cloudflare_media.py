"""Release gate: prove every published course media/audio byte on the CDN."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import sys
import httpx

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from backend.app.cloudflare_media import MEDIA_BASE_URL, object_url, retry_transient_cdn_read, verify_inventory

def verify_media_object(client, key, value):
    def verify():
        # A retry starts a new stream and a new digest; partial bytes are discarded.
        digest = hashlib.sha256()
        count = 0
        with client.stream('GET', object_url(key)) as response:
            response.raise_for_status()
            for chunk in response.iter_bytes():
                digest.update(chunk)
                count += len(chunk)
        if count != value['bytes'] or digest.hexdigest() != value['sha256']:
            raise ValueError('checksum/size mismatch')
    retry_transient_cdn_read(verify)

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
    # Preview downloads each course's lesson catalog (phase 4, PR 4, 2026-11-29).
    content = json.loads((ROOT/'mobile/src/generated/content-index.json').read_text(encoding='utf-8'))
    for course_id, catalog in content['catalogs'].items():
        entry = manifest['objects'].get(f"content/catalogs/{catalog['sha256']}.json")
        if entry != {'sha256': catalog['sha256'], 'bytes': catalog['size']}:
            errors.append(f'course catalog {course_id} is not uploaded; run scripts/sync_media_to_r2.py --apply --content-packs')
    return errors

def main():
    result = verify_inventory(full=True)
    manifest = json.loads((ROOT/'docs/product/media-upload-manifest.json').read_text(encoding='utf-8'))
    if manifest['base_url'] != MEDIA_BASE_URL:
        raise RuntimeError('Unexpected course media origin')
    errors = list(result.pop('errors'))
    errors.extend(missing_content_packs(manifest))
    with httpx.Client(timeout=60, headers={'Accept-Encoding':'identity'}) as client:
        def check(item):
            key, value = item
            try:
                verify_media_object(client, key, value)
            except Exception as error:
                return f'{key}: {error}'
        with ThreadPoolExecutor(max_workers=16) as pool:
            errors.extend(error for error in pool.map(check, manifest['objects'].items()) if error)
    print(json.dumps({**result, 'media_object_count':manifest['object_count'], 'errors':errors}, indent=2))
    return int(bool(errors) or not result['ready'])

if __name__ == '__main__':
    raise SystemExit(main())
