"""Exercise actual game commands/media in isolated portable-Chrome storage.
Requires websocket-client and a running Vite server plus Chrome CDP on 9333.
This is state-injected automated QA, not a human webcam playthrough.
"""
import base64
import json
import os
from pathlib import Path
import time
from urllib.parse import parse_qs, urlsplit
import urllib.request
import importlib

# The QA interpreter provides websocket-client; no game dependency is added.
websocket = importlib.import_module('websocket')

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'docs' / 'audio-qa'
OUT.mkdir(parents=True, exist_ok=True)
profiles = json.loads((ROOT / 'public/audio/manifest.json').read_text(encoding='utf-8'))['profiles']
expected_cache_key = '|'.join(f"{profile['voice']}:{profile['rate']}:{profile['pitch']}" for profile in profiles.values())

class CDP:
    def __init__(self, url):
        self.ws = websocket.create_connection(url, timeout=35, suppress_origin=True)
        self.seq = 0
        self.events = []
    def call(self, method, params=None):
        self.seq += 1
        self.ws.send(json.dumps({'id': self.seq, 'method': method, 'params': params or {}}))
        while True:
            result = json.loads(self.ws.recv())
            if result.get('id') == self.seq:
                if 'error' in result:
                    raise RuntimeError(result['error'])
                return result.get('result', {})
            if result.get('method') in ['Runtime.exceptionThrown', 'Log.entryAdded']:
                self.events.append(result)
    def evaluate(self, expression):
        if 'await ' in expression:
            expression = '(async()=>{' + expression + '})()'
        result = self.call('Runtime.evaluate', {'expression': expression, 'awaitPromise': True, 'returnByValue': True, 'userGesture': True})
        if 'exceptionDetails' in result:
            raise RuntimeError(json.dumps(result['exceptionDetails']))
        return result['result'].get('value')
    def close(self):
        self.ws.close()

version = json.loads(urllib.request.urlopen('http://127.0.0.1:9333/json/version', timeout=5).read())
browser = CDP(version['webSocketDebuggerUrl'])
# Use a normal tab: this portable Chrome's incognito targets did not advance
# media or receive trusted input. Preserve this dedicated origin's game save.
page = None
original_save = None
storage_captured = False
target = None
checks = []

def get_page() -> CDP:
    assert page is not None, "Browser page has not been attached"
    return page

def record(name, details):
    checks.append({'name': name, 'details': details})
    print('PASS ' + name, flush=True)

def require(expression, message):
    result = get_page().evaluate(expression)
    assert result, message
    return result

def wait_for(expression, timeout=12):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        value = get_page().evaluate(expression)
        if value:
            return value
        time.sleep(0.1)
    raise AssertionError('Timed out: ' + expression)

def browser_zoom():
    return get_page().call('Page.getLayoutMetrics')['cssVisualViewport'].get('zoom', 1)

def input_point(point):
    # Viewports compensate for browser zoom, leaving screenshot and input
    # coordinates at the measured device-pixel ratio (approximately one).
    ratio = get_page().evaluate('devicePixelRatio')
    return {axis: point[axis] * ratio for axis in ['x', 'y']}

def viewport(width, height):
    zoom = browser_zoom()
    get_page().call('Emulation.setDeviceMetricsOverride', {'width': round(width * zoom), 'height': round(height * zoom), 'deviceScaleFactor': 1 / zoom, 'mobile': False})

def click(selector):
    # Replay the DOM handler deterministically; CDP supplies media activation.
    # This is not claimed as a physical mouse or keyboard test.
    get_page().evaluate(f'''(()=>{{const e=document.querySelector({json.dumps(selector)});if(!e||!e.checkVisibility())throw Error('Button is not visible');e.scrollIntoView({{block:'center'}});document.dispatchEvent(new KeyboardEvent('keydown',{{code:'Enter',key:'Enter',bubbles:true}}));e.click()}})()''')

def key(code, key, virtual, hold=0.05):
    payload = json.dumps({'code': code, 'key': key, 'bubbles': True})
    get_page().evaluate(f"window.dispatchEvent(new KeyboardEvent('keydown',{payload}))")
    time.sleep(hold)
    get_page().evaluate(f"window.dispatchEvent(new KeyboardEvent('keyup',{payload}))")

def voice(expected):
    result = wait_for(f'''(()=>{{const a=qa.app.storyAudio;return a.current?.line.id==={json.dumps(expected)}&&a.current.media.currentTime>0.02&&{{id:a.current.line.id,time:a.current.media.currentTime,source:a.current.media.src,caption:document.querySelector('.voice-caption:not([hidden])')?.dataset.voiceId,musicPlaying:!a.music.paused,musicVolume:a.music.volume}}}})()''')
    assert result['caption'] == expected
    assert parse_qs(urlsplit(result['source']).query).get('v') == [expected_cache_key], 'Voice playback did not use the approved voice revision'
    return result

def finish_current(next_id):
    wait_for('qa.app.storyAudio.current?.media.readyState>=2')
    get_page().evaluate('qa.app.storyAudio.current.media.currentTime=Math.max(0,qa.app.storyAudio.current.media.duration-0.08)')
    return voice(next_id)

def screenshot(name):
    data = get_page().call('Page.captureScreenshot', {'format': 'png', 'captureBeyondViewport': False})['data']
    path = OUT / name
    path.write_bytes(base64.b64decode(data))
    return str(path)

try:
    target = browser.call('Target.createTarget', {'url': os.environ.get('SYLVA_QA_URL', 'http://127.0.0.1:5174/'), 'background': False})['targetId']
    page = CDP(f'ws://127.0.0.1:9333/devtools/page/{target}')
    get_page().call('Runtime.enable')
    get_page().call('Log.enable')
    get_page().call('Page.enable')
    viewport(1440, 900)
    get_page().call('Page.bringToFront')
    wait_for("Boolean(document.querySelector('#btnPrologueMouse'))")
    original_save = get_page().evaluate("localStorage.getItem('sylva_labyrinth_save_v2')")
    storage_captured = True
    get_page().evaluate("localStorage.removeItem('sylva_labyrinth_save_v2')")
    get_page().call('Page.reload')
    time.sleep(1)
    wait_for("Boolean(document.querySelector('#btnPrologueMouse'))")
    viewport(1440, 900)
    get_page().evaluate("window.qa={};qa.app=await import(document.querySelector('script[type=module][src*=\"/src/main.js\"]').src)")
    assert get_page().evaluate('qa.app.storyAudio.unlocked') is False
    record('no_autoplay_before_interaction', True)
    click('#btnPrologueMouse')
    record('mouse_tutorial_voice', voice('tutorial_walk_mouse'))
    for code, char, virtual in [('KeyA','a',65),('KeyD','d',68),('KeyA','a',65),('KeyD','d',68)]:
        key(code, char, virtual)
    record('tutorial_pinch_voice', voice('tutorial_pinch_mouse'))
    box = input_point(get_page().evaluate("(()=>{const r=document.querySelector('.tut-stage-box').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+30}})()"))
    get_page().evaluate("window.dispatchEvent(new MouseEvent('mousedown',{button:0,bubbles:true}))")
    time.sleep(0.75)
    get_page().evaluate("window.dispatchEvent(new MouseEvent('mouseup',{button:0,bubbles:true}))")
    record('tutorial_fist_voice', voice('tutorial_fist_mouse'))
    key('Space', ' ', 32, 0.75)
    record('tutorial_turn_voice', voice('tutorial_turn_mouse'))
    key('KeyS', 's', 83)
    record('tutorial_ready_voice', voice('tutorial_ready'))
    click('#btnEnterLabyrinth')
    record('opening_voice', voice('enter_start'))
    time.sleep(0.45)
    require('qa.app.storyAudio.music.volume < qa.app.storyAudio.musicVolume', 'Music was not ducked')
    record('ducking_and_loop', get_page().evaluate('({loop:qa.app.storyAudio.music.loop,volume:qa.app.storyAudio.music.volume,playing:!qa.app.storyAudio.music.paused})'))
    click('#btnMute')
    require('qa.app.storyAudio.music.muted && qa.app.storyAudio.current.media.muted', 'Master mute failed')
    click('#btnMute')
    require('!qa.app.storyAudio.music.muted && !qa.app.storyAudio.current.media.muted', 'Unmute failed')
    record('master_mute_unmute', True)
    get_page().evaluate('qa.previous=qa.app.storyAudio.current.media')
    click('#btnReplayVoice')
    record('replay', voice('enter_start'))
    require('qa.app.storyAudio.current.media!==qa.previous&&qa.previous.paused', 'Replay overlapped the old voice')
    get_page().evaluate("await qa.app.enterStage('T5')")
    record('stage_entry', voice('enter_t5'))
    get_page().evaluate("qa.app.stageManager.stageState='stage-clear'")
    record('stage_clear', voice('clear_t5'))
    record('master_proverb_queue', finish_current('proverb_t5'))
    click('#btnReplayStage')
    replayed = voice('enter_t5')
    require("document.querySelector('#modalBackdrop').hidden && document.querySelector('#voiceCaptionHub').checkVisibility()", 'Replayed stage caption is hidden with the closed modal')
    record('replayed_stage_caption_visible', replayed)
    get_page().evaluate("await qa.app.enterStage('C0');qa.items=await import('/src/game/mazeGraph.js');qa.app.stageManager.lastAwardedItems=[qa.items.ITEMS['master-letter-1']];qa.app.stageManager.stageState='stage-clear'")
    record('chest_clear', voice('clear_c0'))
    click('#modalActions button:last-child')
    record('archive_master_reading', voice('lore_master_letter_1'))
    desktop = screenshot('desktop-archive.png')
    require("Number.parseFloat(getComputedStyle(document.querySelector('#voiceCaptionModal .voice-caption-zh')).fontSize)>=18", 'Subtitle is too small')
    viewport(390, 844)
    time.sleep(0.35)
    narrow = screenshot('narrow-archive.png')
    record('narrow_caption_layout', get_page().evaluate("({viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,captionWidth:document.querySelector('#voiceCaptionModal').getBoundingClientRect().width,minButtonHeight:Math.min(...[...document.querySelectorAll('#voiceCaptionModal button')].map(b=>b.getBoundingClientRect().height))})"))
    require('document.documentElement.scrollWidth<=innerWidth', 'Page has horizontal overflow')
    require("[...document.querySelectorAll('#voiceCaptionModal button')].every(b=>b.getBoundingClientRect().height>=44)", 'Caption buttons too small')
    click('#voiceCaptionModal .voice-caption-controls button:nth-child(2)')
    require('qa.app.storyAudio.current===null', 'Stop did not stop the reading')
    click('#btnReadLore')
    record('archive_replay', voice('lore_master_letter_1'))
    click('#btnCloseLore')
    require("!document.querySelector('#modalBackdrop').hidden&&document.querySelector('#modalTitle').textContent.includes('行囊箱')", 'Archive did not return to reward view')
    record('archive_close_returns_to_rewards', True)
    viewport(1440, 900)
    get_page().evaluate("await qa.app.enterStage('B3');qa.app.stageManager.inventory.add('old-watch');qa.app.stageManager.activeModuleIndex=2")
    record('watch_tuning', voice('tune_watch'))
    get_page().evaluate("qa.app.storyAudio.setScene('qa:tune-reset');qa.app.stageManager.inventory.delete('old-watch')")
    record('no_watch_tuning', voice('tune_no_watch'))
    for ending in ['A', 'B', 'C']:
        get_page().evaluate(f"qa.app.stageManager.chosenEnding='{ending}';qa.app.stageManager.stageState='all-clear';qa.app.showStageClearModal(true)")
        record(f'ending_{ending}_sylva', voice(f'ending_{ending.lower()}_sylva'))
        record(f'ending_{ending}_master', finish_current(f'ending_{ending.lower()}_master'))
    get_page().evaluate("qa.app.storyAudio.stop();qa.app.storyAudio.catalogue.qa_missing={...qa.app.storyAudio.catalogue.enter_t1,id:'qa_missing',file:'audio/voice/qa_missing_file.mp3'};qa.app.storyAudio.speak('qa_missing');qa.app.storyAudio.speak('enter_t2')")
    wait_for("document.querySelector('#voiceCaptionModal')?.textContent.includes('語音暫時無法播放')")
    record('missing_clip_fallback', voice('enter_t2'))
    get_page().evaluate("delete qa.app.storyAudio.catalogue.qa_missing;qa.app.storyAudio.stop()")
    time.sleep(0.5)
    require('Math.abs(qa.app.storyAudio.music.volume-qa.app.storyAudio.musicVolume)<0.001', 'Music did not recover')
    record('music_recovery_after_stop', True)
    errors = [event for event in page.events if event['method'] == 'Runtime.exceptionThrown']
    assert not errors, json.dumps(errors)
    report = {'passed_checks': len(checks), 'checks': checks, 'screenshots': [desktop, narrow], 'runtime_exceptions': errors, 'expected_network_failure': 'Only qa_missing_file.mp3 is intentionally absent.', 'verification_boundary': '獨立測試網址上的真實媒體播放測試（測試前後保存並還原存檔）；操作採DOM合成事件與CDP userGesture，過關／結局採狀態注入。非真人點擊、真人全程遊玩、真人攝影機驗證或人耳聽感驗收。'}
    (OUT / 'browser-report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
    print(json.dumps(report, ensure_ascii=True, indent=2), flush=True)
except Exception:
    if page:
        try:
            diagnostic = get_page().evaluate("({href:location.href,body:document.body.innerText.slice(-900),current:window.qa?.app?.storyAudio?.current&&{id:qa.app.storyAudio.current.line.id,paused:qa.app.storyAudio.current.media.paused,time:qa.app.storyAudio.current.media.currentTime,ready:qa.app.storyAudio.current.media.readyState,src:qa.app.storyAudio.current.media.src,error:qa.app.storyAudio.current.media.error?.code},unlocked:window.qa?.app?.storyAudio?.unlocked,scene:window.qa?.app?.storyAudio?.scene,queue:window.qa?.app?.storyAudio?.queue.map(x=>x.id)})")
            diagnostic['events'] = page.events
            (OUT / 'last-failure.json').write_text(json.dumps(diagnostic, ensure_ascii=False, indent=2), encoding='utf-8')
            print(json.dumps(diagnostic, ensure_ascii=True, indent=2), flush=True)
            screenshot('last-failure.png')
        except Exception as diagnostic_error:
            print('Diagnostic failed: ' + str(diagnostic_error), flush=True)
    raise
finally:
    if page:
        try:
            if storage_captured:
                get_page().evaluate("window.qa?.app?.storyAudio?.dispose()")
                if original_save is None:
                    get_page().evaluate("localStorage.removeItem('sylva_labyrinth_save_v2')")
                else:
                    get_page().evaluate("localStorage.setItem('sylva_labyrinth_save_v2'," + json.dumps(original_save) + ")")
        finally:
            page.close()
    if target:
        browser.call('Target.closeTarget', {'targetId': target})
    browser.close()
