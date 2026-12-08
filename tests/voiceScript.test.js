import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { ENDINGS, ITEMS, MAZE_NODES, SYLVA_CHATTER } from '../src/game/mazeGraph.js';

const scriptUrl = new URL('../src/game/voiceScript.js', import.meta.url);
const loadScript = () => import(scriptUrl.href);

test('approved Ava guide and unchanged British mentor preserve the original Chinese opening subtitle', async () => {
  assert.ok(existsSync(scriptUrl), 'The English voice catalogue must exist');
  const { VOICE_PROFILES, VOICE_LINES, VOICE_BY_ID } = await loadScript();
  assert.deepEqual(VOICE_PROFILES, {
    sylva: { voice: 'en-US-AvaNeural', rate: '+0%', pitch: '+0Hz', label: 'SYLVA' },
    master: { voice: 'en-GB-RyanNeural', rate: '-10%', pitch: '-4Hz', label: '師父' },
  });
  assert.ok(Array.isArray(VOICE_LINES));
  const opening = VOICE_BY_ID.enter_start;
  assert.ok(VOICE_LINES.includes(opening));
  assert.deepEqual(opening, {
    id: 'enter_start',
    speaker: 'sylva',
    zh: MAZE_NODES.find((node) => node.id === 'START').storyEnter,
    en: 'Signal steady. Sylva online. All nine locks are sealed. Looks like the old man wanted to keep the work crews out.',
    trigger: 'storyEnter',
    priority: 2,
    file: 'audio/voice/enter_start.mp3',
  });
});

function assertLine(line, { id, speaker = 'sylva', zh, trigger, priority = 2 }) {
  assert.ok(line, `Missing voice line: ${id}`);
  assert.deepEqual(Object.keys(line).sort(), ['id', 'speaker', 'zh', 'en', 'trigger', 'priority', 'file'].sort());
  assert.equal(line.id, id);
  assert.match(line.id, /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/);
  assert.equal(line.speaker, speaker, id);
  assert.equal(line.zh, zh, `${id}: preserve canonical Chinese, including prefixes and punctuation`);
  assert.equal(line.trigger, trigger, id);
  assert.equal(line.priority, priority, id);
  assert.equal(line.file, `audio/voice/${id}.mp3`);
  assert.match(line.file, /^[\x20-\x7e]+$/);
  assert.equal(typeof line.en, 'string', id);
  assert.ok(line.en.trim().length > 10, `${id}: supply a complete English performance`);
  assert.doesNotMatch(line.en, /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u, id);
  assert.doesNotMatch(line.en, /\b(?:TODO|TBD|FIXME|undefined|null)\b|\[object Object\]/i, id);
}

test('every runtime node has its canonical arrival and non-final completion voiced by SYLVA', async () => {
  const { VOICE_LINES, VOICE_BY_ID } = await loadScript();
  const expectedIds = [];
  for (const node of MAZE_NODES) {
    for (const [field, prefix] of [['storyEnter', 'enter'], ['storyClear', 'clear']]) {
      if (!node[field] || (node.id === 'B3' && field === 'storyClear')) continue;
      const id = `${prefix}_${node.id.toLowerCase()}`;
      expectedIds.push(id);
      assertLine(VOICE_BY_ID[id], { id, zh: node[field], trigger: field });
    }
  }
  assert.deepEqual(
    VOICE_LINES.filter((line) => ['storyEnter', 'storyClear'].includes(line.trigger)).map((line) => line.id).sort(),
    expectedIds.sort(),
    'No legacy-stage story lines or generic B3 ending',
  );
  assert.equal(VOICE_BY_ID.clear_b3, undefined);
});

test('the master speaks all nine proverbs in runtime trial order, including the original T5 wording', async () => {
  const { VOICE_LINES, VOICE_BY_ID } = await loadScript();
  const nodes = MAZE_NODES.filter((node) => node.proverb);
  assert.equal(nodes.length, 9);
  for (const node of nodes) {
    const id = `proverb_${node.id.toLowerCase()}`;
    assertLine(VOICE_BY_ID[id], { id, speaker: 'master', zh: node.proverb, trigger: 'proverb' });
  }
  assert.deepEqual(VOICE_LINES.filter((line) => line.trigger === 'proverb').map((line) => line.id), nodes.map((node) => `proverb_${node.id.toLowerCase()}`));
  assert.match(VOICE_BY_ID.proverb_t2.en, /groove/i, 'T2 is the sliding bolt, not the old document\'s vine trial');
  assert.match(VOICE_BY_ID.proverb_t5.en, /both hands/i, 'Preserve the canonical proverb despite the one-hand mechanism');
  assert.equal(MAZE_NODES.find((node) => node.id === 'T5').requiredHands, 1);
});

test('SYLVA supplies every missing-item hint using the actual maze routes', async () => {
  const { VOICE_LINES, VOICE_BY_ID } = await loadScript();
  const nodes = MAZE_NODES.filter((node) => node.missingHint);
  for (const node of nodes) {
    const id = `missing_${node.id.toLowerCase()}`;
    assertLine(VOICE_BY_ID[id], { id, zh: node.missingHint, trigger: 'missingHint' });
  }
  assert.deepEqual(VOICE_LINES.filter((line) => line.trigger === 'missingHint').map((line) => line.id), nodes.map((node) => `missing_${node.id.toLowerCase()}`));
  assert.match(VOICE_BY_ID.missing_r1.en, /junction two.*left/is);
  assert.match(VOICE_BY_ID.missing_b2.en, /junction four.*left/is);
  assert.match(VOICE_BY_ID.missing_b3.en, /Sacred Tree Key.*Emerald Resonance Crystal/s);
});

test('all readable items have complete master performances, not excerpts of letters or diaries', async () => {
  const { VOICE_LINES, VOICE_BY_ID } = await loadScript();
  const items = Object.values(ITEMS).filter((item) => item.fullText);
  const paragraphChecks = {
    'master-letter-1': [
      /only one.*village.*nine gates/i,
      /lockdown.*compass.*left.*twice.*right.*twice.*both.*twice.*back/is,
      /council.*lamp.*underground.*heart/is,
    ],
    'diary-1': [
      /thieves.*ancient.*outer.*buffer.*heart/is,
      /months.*vibrations.*energy.*surface.*drain.*deeper/is,
    ],
    'diary-2': [
      /cause.*council/is,
      /warnings.*surface.*overdraw valve.*three times.*factories.*drive gear.*torn/is,
      /ten days.*ancient forest.*dead/is,
    ],
    'old-watch': [
      /brass.*worn.*hands.*seven days.*heart.*stopped/is,
      /back cover.*dual-wave.*future.*forest locksmith.*machines.*forest.*breath/is,
      /Sylva.*scanned.*saved.*symbiosis waveform.*automatically.*final.*tuning/is,
    ],
    'diary-3': [
      /truth.*overdraw valve.*draining.*crystal.*stop.*nine trials.*work crews/is,
      /vines.*escape.*Root Shelter.*temple.*energy.*strength/is,
      /restart.*village.*forest.*die.*forest.*village.*winter.*save both.*choice.*yours/is,
    ],
  };
  assert.deepEqual(VOICE_LINES.filter((line) => line.trigger === 'lore').map((line) => line.id).sort(), items.map((item) => `lore_${item.id.replaceAll('-', '_')}`).sort());
  for (const item of items) {
    const id = `lore_${item.id.replaceAll('-', '_')}`;
    const line = VOICE_BY_ID[id];
    assertLine(line, { id, speaker: 'master', zh: item.fullText, trigger: 'lore' });
    const paragraphs = line.en.split(/\n\s*\n/);
    assert.equal(paragraphs.length, item.fullText.split(/\n\s*\n/).length, `${id}: translate every paragraph`);
    assert.equal(paragraphs.length, paragraphChecks[item.id].length);
    paragraphs.forEach((paragraph, index) => assert.match(paragraph, paragraphChecks[item.id][index], `${id}: paragraph ${index + 1} must remain complete`));
  }
});

test('each ending is a two-character conversation and the master reads only his quoted dialogue', async () => {
  const { VOICE_LINES, VOICE_BY_ID } = await loadScript();
  const masterDialogue = {
    A: "You saved the village. But, my child, at this speed, the forest... it won't last another seven days.",
    B: "Perhaps this is for the best. The village must learn it cannot keep taking from the forest forever. Still... this won't be an easy road.",
    C: "I knew you'd find that watch. Well done, my apprentice. From this day on... you are the forest's locksmith.",
  };
  const expectedIds = [];
  for (const [key, ending] of Object.entries(ENDINGS)) {
    const dialogue = ending.epilogue.match(/「[^「」]*」$/)?.[0];
    assert.ok(dialogue, `${key}: canonical epilogue must end in the master's dialogue`);
    for (const speaker of ['sylva', 'master']) {
      const id = `ending_${key.toLowerCase()}_${speaker}`;
      expectedIds.push(id);
      const line = VOICE_BY_ID[id];
      assertLine(line, { id, speaker, zh: speaker === 'sylva' ? ending.sylvaLine : dialogue, trigger: 'ending', priority: 3 });
      if (speaker === 'master') {
        assert.notEqual(line.zh, ending.epilogue, 'Do not read the epilogue narration');
        assert.equal(line.en, masterDialogue[key], 'Only translate the quoted speech, not actions or scenery');
        assert.doesNotMatch(line.en, /he (?:said|sighed|walked)|your master|gears|stone door|\[[^\]]+\]/i);
      }
    }
  }
  assert.deepEqual(VOICE_LINES.filter((line) => line.trigger === 'ending').map((line) => line.id).sort(), expectedIds.sort());
});

test('all companion chatter uses stable snake-case IDs and lower playback priority', async () => {
  const { VOICE_LINES, VOICE_BY_ID } = await loadScript();
  const ids = [];
  for (const [key, zh] of Object.entries(SYLVA_CHATTER)) {
    const id = `chatter_${key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`;
    ids.push(id);
    assertLine(VOICE_BY_ID[id], { id, zh, trigger: 'chatter', priority: 1 });
  }
  assert.deepEqual(VOICE_LINES.filter((line) => line.trigger === 'chatter').map((line) => line.id).sort(), ids.sort());
  assert.deepEqual(ids, ['chatter_flare', 'chatter_idle_junction', 'chatter_lockpick_fail', 'chatter_turn_back']);
});

test('all nine tutorial cues describe the real camera and mouse controls', async () => {
  const { VOICE_LINES, VOICE_BY_ID } = await loadScript();
  const tutorials = {
    tutorial_walk_camera: ['舉起雙手對準右下角鏡頭，用「左手食指 → 右手食指」輪流對空氣輕點 4 下！', /camera.*left index finger.*right.*four/is],
    tutorial_walk_mouse: ['用滑鼠「左鍵 → 右鍵」輪流點擊畫面 4 下，練習往前踏步！', /left mouse button.*right.*four.*walk/is],
    tutorial_pinch_camera: ['用任一隻手將「拇指與食指捏合」並維持半秒，這是抓住滑軌、轉盤與鑰匙的核心手勢！', /either hand.*thumb.*index finger.*half a second.*bolts.*dials.*keys/is],
    tutorial_pinch_mouse: ['按住「滑鼠左鍵」維持半秒，這是抓住滑軌、轉盤與鑰匙的操作！', /hold.*left mouse button.*half a second/is],
    tutorial_fist_camera: ['舉起「左手」並握緊拳頭維持半秒！後面撬鎖、彈子鎖與煞車齒輪都會用到左手握拳。', /left hand.*fist.*half a second.*tension/is],
    tutorial_fist_mouse: ['按住鍵盤「空白鍵（Space）」維持半秒！後面雙手鎖會用空白鍵模擬左手握拳。', /hold.*space.*half a second.*left.*fist/is],
    tutorial_turn_camera: ['在迷宮岔路口：左食指連敲 2 下＝往左轉、右食指連敲 2 下＝往右轉。現在請試著「雙手食指同時敲 2 下」練習原地折返！', /left index finger twice.*left.*right twice.*right.*both index fingers together twice.*back/is],
    tutorial_turn_mouse: ['在迷宮岔路口：左鍵連點 2 下＝往左轉、右鍵連點 2 下＝往右轉。現在請按一下鍵盤「S 鍵」（或滑鼠中鍵）練習折返！', /double-click.*left.*left.*right.*right.*press S.*middle mouse button.*back/is],
    tutorial_ready: ['你已經掌握了踏步、捏合、握拳與迷宮轉向折返。提好油燈，踏進翡翠齒輪迷宮吧！', /calibration complete.*walk.*pinch.*tension.*junctions.*lamp/is],
  };
  for (const [id, [zh, englishControls]] of Object.entries(tutorials)) {
    const line = VOICE_BY_ID[id];
    assertLine(line, { id, zh, trigger: 'tutorial' });
    assert.match(line.en, englishControls, id);
  }
  assert.deepEqual(VOICE_LINES.filter((line) => line.trigger === 'tutorial').map((line) => line.id).sort(), Object.keys(tutorials).sort());

  // Keep these expectations grounded in the executable input handlers, not in
  // the older design document or assumptions about common mouse bindings.
  const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
  assert.match(main, /e\.button === 0\) handleTutorialTap\('left'/);
  assert.match(main, /e\.button === 2\)\s*\{[\s\S]*?handleTutorialTap\('right'/);
  assert.match(main, /hands\.left\.pinch \|\| hands\.right\.pinch/);
  assert.match(main, /hands\.left\.present && hands\.left\.fist/);
  assert.match(main, /e\.code === 'Space'\)\s*\{[\s\S]*?mouseState\.leftFist = true/);
  assert.match(main, /tutStep === 3 && \(e\.code === 'KeyS'/);
  assert.match(main, /tutStep === 3 && e\.button === 1/);
});

test('both final-tuning cues preserve the documented Chinese without inventing a skip-crystal option', async () => {
  const { VOICE_LINES, VOICE_BY_ID } = await loadScript();
  const ui = readFileSync(new URL('../ui_sylva.md', import.meta.url), 'utf8');
  const cues = [
    ['tune_no_watch', '未找到懷錶', /balance point.*full power.*restart.*zero.*lock.*choice/is],
    ['tune_watch', '已找到懷錶', /watch.*symbiosis waveform.*oscilloscope.*both curves.*frequency.*save.*both/is],
  ];
  for (const [id, condition, performance] of cues) {
    const zh = ui.match(new RegExp(`準備調諧（${condition}）：\\*\\*(「[^」]+」)`))?.[1];
    assert.ok(zh, `${id}: original cue must be present in ui_sylva.md`);
    const line = VOICE_BY_ID[id];
    assertLine(line, { id, zh, trigger: 'tune' });
    assert.match(line.en, performance, id);
    assert.doesNotMatch(line.en, /(?:skip|without|leave out|do not install|don't install|not install|remove).*crystal/i);
  }
  assert.deepEqual(VOICE_LINES.filter((line) => line.trigger === 'tune').map((line) => line.id).sort(), ['tune_no_watch', 'tune_watch']);
  const finale = MAZE_NODES.find((node) => node.id === 'B3');
  assert.ok(finale.requiresItems.includes('emerald-crystal'));
  const crystalIndex = finale.modules.findIndex((module) => module.type === 'repair-part' && module.partKind === 'crystal');
  assert.ok(crystalIndex >= 0 && crystalIndex < finale.modules.findIndex((module) => module.type === 'heart-finale'));
});

// Cross-cutting contract audit supplements the feature-by-feature RED/GREEN
// tests above: no hidden extras, duplicate IDs, or accidental legacy imports.
test('the complete catalogue is unique, indexed, English-only and based solely on the runtime maze', async () => {
  const { VOICE_PROFILES, VOICE_LINES, VOICE_BY_ID } = await loadScript();
  const expectedIds = [];
  for (const node of MAZE_NODES) {
    const suffix = node.id.toLowerCase();
    if (node.storyEnter) expectedIds.push(`enter_${suffix}`);
    if (node.storyClear && node.id !== 'B3') expectedIds.push(`clear_${suffix}`);
    if (node.proverb) expectedIds.push(`proverb_${suffix}`);
    if (node.missingHint) expectedIds.push(`missing_${suffix}`);
  }
  for (const item of Object.values(ITEMS).filter((item) => item.fullText)) {
    expectedIds.push(`lore_${item.id.replaceAll('-', '_')}`);
  }
  for (const key of Object.keys(ENDINGS)) {
    expectedIds.push(`ending_${key.toLowerCase()}_sylva`, `ending_${key.toLowerCase()}_master`);
  }
  for (const key of Object.keys(SYLVA_CHATTER)) {
    expectedIds.push(`chatter_${key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`)}`);
  }
  expectedIds.push(
    'tutorial_walk_camera', 'tutorial_walk_mouse',
    'tutorial_pinch_camera', 'tutorial_pinch_mouse',
    'tutorial_fist_camera', 'tutorial_fist_mouse',
    'tutorial_turn_camera', 'tutorial_turn_mouse', 'tutorial_ready',
    'tune_watch', 'tune_no_watch',
  );
  assert.equal(VOICE_LINES.length, expectedIds.length);
  assert.equal(new Set(VOICE_LINES.map((line) => line.id)).size, VOICE_LINES.length, 'IDs must be unique before indexing');
  assert.equal(new Set(VOICE_LINES.map((line) => line.file)).size, VOICE_LINES.length, 'Audio paths must be unique');
  assert.deepEqual(VOICE_LINES.map((line) => line.id).sort(), expectedIds.sort(), 'Exactly the current maze plus explicit tutorial/tuning cues');
  assert.deepEqual(Object.keys(VOICE_BY_ID).sort(), expectedIds);
  const priorities = { storyEnter: 2, storyClear: 2, proverb: 2, missingHint: 2, lore: 2, ending: 3, chatter: 1, tutorial: 2, tune: 2 };
  for (const line of VOICE_LINES) {
    assert.equal(VOICE_BY_ID[line.id], line, 'Index entries reference the array records');
    assert.ok(Object.hasOwn(VOICE_PROFILES, line.speaker), `${line.id}: no third voice`);
    assert.ok(Object.hasOwn(priorities, line.trigger), `${line.id}: known trigger`);
    assertLine(line, { ...line, priority: priorities[line.trigger] });
    assert.ok(line.zh.trim(), `${line.id}: nonempty Chinese subtitle`);
    assert.doesNotMatch(line.en, /[\u3000-\u303f\uff00-\uffef]/u, `${line.id}: no CJK punctuation`);
  }
  const script = readFileSync(scriptUrl, 'utf8');
  const dependencies = [...script.matchAll(/^import\s+[^;]+?\sfrom\s+['"]([^'"]+)['"];?$/gm)].map((match) => match[1]);
  assert.deepEqual(dependencies, ['./mazeGraph.js'], 'No legacy-stage or browser-only dependencies');
  assert.doesNotMatch(script, /stages\.js|\bSTAGES\b|\bSTAGE_MAP\b/);
  const manager = readFileSync(new URL('../src/game/stageManager.js', import.meta.url), 'utf8');
  assert.match(manager, /import\s*\{[^}]*MAZE_NODES[^}]*\}\s*from\s*['"]\.\/mazeGraph\.js['"]/);
});
