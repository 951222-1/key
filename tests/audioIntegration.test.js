import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

test('final-tuning narration cannot interrupt a completion or ending dialog', () => {
  assert.ok(main.includes("stageManager.stageState === 'playing' && modalBackdrop.hidden && stageManager.activeLock?.type === 'heart-finale'"), 'Only a live, visible tuning puzzle may trigger its cue');
});

test('replaying a cleared stage hides the completion dialog before entry narration', () => {
  const replayHandler = main.match(/document\.querySelector\('#btnReplayStage'\)\?\.addEventListener\('click', \(\) => \{([\s\S]*?)\n  \}\);/);
  assert.ok(replayHandler, 'The actual replay-stage click handler must exist');
  const modalBackdrop = { hidden: false };
  const node = { id: 'T1' };
  let entryCalls = 0;

  // Execute only the fixed local source callback, never user-supplied code.
  runInNewContext(`(() => {${replayHandler[1]}\n})()`, {
    modalBackdrop,
    node,
    storyAudio: { setScene() {} },
    voiceDirector: {
      enterNode(enteredNode) {
        entryCalls += 1;
        assert.equal(enteredNode, node);
        assert.equal(modalBackdrop.hidden, true, 'Entry captions must not target the completion dialog that replay hides');
      },
    },
    stageManager: { resetCurrentPuzzle() {} },
    lastStageState: 'cleared',
    syncPuzzleUI() {},
  });

  assert.equal(entryCalls, 1, 'Replay must still trigger entry narration');
});

test('game wires story voices to semantic transitions instead of every HUD refresh', () => {
  for (const hook of ['voiceDirector.enterNode(', 'voiceDirector.clearNode(', 'voiceDirector.lore(', 'voiceDirector.tutorial(', 'voiceDirector.tune(']) {
    assert.ok(main.includes(hook), `Missing actual game hook: ${hook}`);
  }
  const hubRefresh = main.slice(main.indexOf('function updateHubUI()'), main.indexOf('function attemptEnterPuzzle('));
  assert.equal(hubRefresh.includes('voiceDirector.enterNode('), false, 'HUD refresh must not repeat speech');
  assert.ok(main.includes('storyAudio.setMuted(audio.muted)'));
  assert.ok(main.includes('audio.setMuted('));
  assert.ok(main.includes('baseUrl: import.meta.env.BASE_URL'));
  assert.ok(main.includes('cacheKey: Object.values(VOICE_PROFILES)'));
});
