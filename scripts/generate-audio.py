"""Generate approved English voice clips; never use runtime/device TTS.
Run from the project root with a Python environment containing edge-tts.
Existing matching outputs are reused; failed jobs are reported, never substituted.
"""
import argparse
import asyncio
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import tempfile

import edge_tts

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public'
OUTPUT = PUBLIC / 'audio'
SCRATCH = Path(os.environ.get('TMPDIR', str(ROOT / 'audio-auditions'))) / 'sylva-production'
SCRATCH.mkdir(parents=True, exist_ok=True)
OUTPUT.mkdir(parents=True, exist_ok=True)

def command(args):
    return subprocess.run(args, cwd=ROOT, check=True, capture_output=True, text=True, encoding='utf-8', errors='replace')

def catalog():
    expr = "import {VOICE_LINES,VOICE_PROFILES} from './src/game/voiceScript.js';console.log(JSON.stringify({lines:VOICE_LINES,profiles:VOICE_PROFILES}));"
    return json.loads(command(['node', '--input-type=module', '-e', expr]).stdout)

def fingerprint(line, profile):
    return hashlib.sha256(json.dumps({'en': line['en'], **profile}, sort_keys=True).encode()).hexdigest()

def encode(src, dst):
    preparation = 'aformat=sample_rates=48000:channel_layouts=stereo,'
    target = 'loudnorm=I=-17:TP=-2:LRA=9'
    measured = command(['ffmpeg', '-nostats', '-i', str(src), '-af', preparation + target + ':print_format=json', '-f', 'null', '-']).stderr
    metrics = json.loads(measured[measured.rfind('{'):measured.rfind('}') + 1])
    normalization = preparation + target + f":measured_I={metrics['input_i']}:measured_TP={metrics['input_tp']}:measured_LRA={metrics['input_lra']}:measured_thresh={metrics['input_thresh']}:offset={metrics['target_offset']}:linear=true"
    command(['ffmpeg', '-y', '-v', 'error', '-i', str(src), '-af', normalization, '-ar', '48000', '-ac', '2', '-codec:a', 'libmp3lame', '-b:a', '128k', str(dst)])

def inspect(path):
    data = json.loads(command(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,size:stream=sample_rate,channels', '-of', 'json', str(path)]).stdout)
    assert float(data['format']['duration']) > 0.5 and path.stat().st_size > 1000, str(path)
    assert data['streams'][0]['sample_rate'] == '48000' and data['streams'][0]['channels'] == 2
    command(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'null', '-'])
    return {'duration': round(float(data['format']['duration']), 3), 'bytes': path.stat().st_size, 'sha256': hashlib.sha256(path.read_bytes()).hexdigest(), 'decode_ok': True}

def prepare_music(prior, keep_music=False):
    music = OUTPUT / 'music' / 'forest_loop.ogg'
    if keep_music:
        approved = prior.get('music', {})
        if not music.is_file() or not approved.get('sha256'):
            raise RuntimeError('The approved music file and its prior checksum are required.')
        if hashlib.sha256(music.read_bytes()).hexdigest() != approved['sha256']:
            raise RuntimeError('The approved music checksum does not match; no reencoding performed.')
        return {**approved, **inspect(music)}
    music.parent.mkdir(parents=True, exist_ok=True)
    source_music = ROOT / 'audio-auditions' / 'en-v1' / 'forest_clockwork_loop.wav'
    assert source_music.exists(), 'The approved original music source is missing.'
    # Linear gain rather than a time-varying normalizer preserves the periodic seam.
    command(['ffmpeg', '-y', '-v', 'error', '-i', str(source_music), '-af', 'volume=0.8', '-ar', '48000', '-ac', '2', '-codec:a', 'libvorbis', '-q:a', '5', str(music)])
    return {'file': 'audio/music/forest_loop.ogg', 'source': 'audio-auditions/en-v1/forest_clockwork_loop.wav', 'method': '本機原創編排合成音色，核可試聽版循環素材', **inspect(music)}

async def main(keep_music=False):
    data = catalog()
    lines, profiles = data['lines'], data['profiles']
    ids = [line['id'] for line in lines]
    assert len(ids) == len(set(ids))
    assert all(re.fullmatch('[a-z0-9_]+', value) for value in ids)
    assert all(not re.search('[\u3400-\u9fff]', line['en']) for line in lines)
    available = {v['ShortName'] for v in await edge_tts.list_voices()}
    assert all(p['voice'] in available for p in profiles.values()), 'An approved voice is unavailable; no substitutions made.'
    prior_file = OUTPUT / 'manifest.json'
    prior = json.loads(prior_file.read_text(encoding='utf-8')) if prior_file.exists() else {'clips': []}
    preserved_music = prepare_music(prior, keep_music=True) if keep_music else None
    prior_by_id = {row['id']: row for row in prior['clips']}
    semaphore = asyncio.Semaphore(3)
    rows = []
    failures = []
    async def one(line):
        profile = profiles[line['speaker']]
        dst = PUBLIC / line['file']
        dst.parent.mkdir(parents=True, exist_ok=True)
        digest = fingerprint(line, profile)
        async with semaphore:
            try:
                cached = prior_by_id.get(line['id'], {})
                if not (dst.exists() and cached.get('source_hash') == digest):
                    src = SCRATCH / f"{line['id']}.mp3"
                    for attempt in range(3):
                        try:
                            await edge_tts.Communicate(line['en'], profile['voice'], rate=profile['rate'], pitch=profile['pitch']).save(str(src))
                            break
                        except Exception:
                            if attempt == 2:
                                raise
                            await asyncio.sleep(2 ** (attempt + 1))
                    await asyncio.to_thread(encode, src, dst)
                qa = await asyncio.to_thread(inspect, dst)
                row = {**line, **profile, **qa, 'source_hash': digest}
                rows.append(row)
                # A per-clip checkpoint permits safe resumption after interruption.
                (SCRATCH / f"{line['id']}.json").write_text(json.dumps(row, ensure_ascii=False, indent=2), encoding='utf-8')
                print(f"OK {len(rows)}/{len(lines)} {line['id']} {qa['duration']}s", flush=True)
            except Exception as error:
                failures.append({'id': line['id'], 'error': str(error)})
                print(f"FAILED {line['id']}: {error}", flush=True)
    # Recover matching checkpoints even when a previous batch stopped before manifest output.
    for checkpoint in SCRATCH.glob('*.json'):
        try:
            row = json.loads(checkpoint.read_text(encoding='utf-8'))
            prior_by_id.setdefault(row['id'], row)
        except (ValueError, KeyError):
            pass
    await asyncio.gather(*(one(line) for line in lines))
    if failures:
        (OUTPUT / 'generation-errors.json').write_text(json.dumps(failures, ensure_ascii=False, indent=2), encoding='utf-8')
        raise RuntimeError(f'{len(failures)} clips failed; successful checkpoints retained for retry.')
    by_id = {row['id']: row for row in rows}
    assert set(by_id) == set(ids)
    rows = [by_id[line_id] for line_id in ids]
    music_record = preserved_music or prepare_music(prior)
    voice_locales = {speaker: '-'.join(profile['voice'].split('-')[:2]) for speaker, profile in profiles.items()}
    locales = set(voice_locales.values())
    manifest = {'language': next(iter(locales)) if len(locales) == 1 else 'en', 'voice_locales': voice_locales, 'subtitle_language': 'zh-TW', 'approval': {'sylva': 'A (English audition v2)', 'master': 'A', 'music': 'approved audition'}, 'profiles': profiles, 'count': len(rows), 'clips': rows, 'music': music_record, 'verification': '逐檔完整解碼、格式與時長檢查；不代表真人聽感或真人攝影機測試。'}
    prior_file.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding='utf-8')
    docs = ROOT / 'docs'
    docs.mkdir(exist_ok=True)
    profile_note = '核可聲線：' + '；'.join(f"{profile['label']}（`{profile['voice']}`，語速 `{profile['rate']}`、音高 `{profile['pitch']}`）" for profile in profiles.values()) + '。'
    report = ['# 英文配音正式台詞總表', '', profile_note, '中文保留原遊戲文案。配音依 mazeGraph.js 實際玩法，不使用舊 stages.js。', '非角色敘事改由 SYLVA 觀察口吻朗讀；結局場景描寫保留文字，只錄兩位角色的對白。', '信件／日記提供選擇朗讀，不與寶箱導引同時自動播放。', '', f'## 配音檔案：{len(rows)} 段', '', '| ID | 角色 | 觸發情境 | 秒數 |', '| --- | --- | --- | --- |']
    for row in rows:
        report.append(f"| `{row['id']}` | {profiles[row['speaker']]['label']} | {row['trigger']} | {row['duration']} |")
    for row in rows:
        report.extend(['', f"## {row['id']}", '', row['en'], '', row['zh']])
    (docs / 'audio-script.zh-TW.md').write_text('\n'.join(report), encoding='utf-8')
    print(json.dumps({'voice_count': len(rows), 'duration_total': round(sum(r['duration'] for r in rows), 2), 'music': music_record, 'music_preserved': keep_music, 'output': str(OUTPUT)}, ensure_ascii=True, indent=2), flush=True)

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--keep-music', action='store_true', help='Verify and retain the previously approved OGG bytes without reencoding.')
    asyncio.run(main(keep_music=parser.parse_args().keep_music))
