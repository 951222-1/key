"""Read-back verification of every published audio asset and build copy."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
manifest = json.loads((ROOT / 'public/audio/manifest.json').read_text(encoding='utf-8'))
entries = manifest['clips'] + [manifest['music']]
assert len(manifest['clips']) == manifest['count'] == 85
expected = {row['file'] for row in manifest['clips']}
actual = {str(path.relative_to(ROOT / 'public')).replace('\\', '/') for path in (ROOT / 'public/audio/voice').glob('*.mp3')}
assert actual == expected

def check(job):
    base, row = job
    with urllib.request.urlopen(base + row['file'], timeout=15) as response:
        assert response.status == 200
        body = response.read()
        mime = response.headers.get('Content-Type')
        assert mime and mime.startswith('audio/'), row['file']
    assert hashlib.sha256(body).hexdigest() == row['sha256'], row['file']
    assert (ROOT / 'dist' / row['file']).read_bytes() == body
    return {'url': base + row['file'], 'bytes': len(body), 'content_type': mime, 'sha256_matches': True}

bases = json.loads(os.environ.get('SYLVA_ASSET_BASES', '["http://127.0.0.1:5174/", "http://127.0.0.1:5187/key/"]'))
for base in bases:
    with urllib.request.urlopen(base, timeout=10) as response:
        assert response.status == 200 and b'<script' in response.read()
with ThreadPoolExecutor(8) as executor:
    results = list(executor.map(check, [(base, row) for base in bases for row in entries]))
report = {'voice_count': manifest['count'], 'music_count': 1, 'base_paths_tested': bases, 'verified_http_assets': len(results), 'all_dist_bytes_identical': True, 'results': results}
(ROOT / 'docs/audio-qa/asset-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps({k: v for k, v in report.items() if k != 'results'}, ensure_ascii=True, indent=2))
