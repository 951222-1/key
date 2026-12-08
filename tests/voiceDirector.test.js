import test from 'node:test';
import assert from 'node:assert/strict';

test('completion queues story then proverb, while an ending replaces both with two distinct speakers', async () => {
  const { director, calls } = await make();
  director.clearNode({ id: 'T5', proverb: '箴言' });
  assert.deepEqual(calls.filter((c) => c[0] === 'speak').map((c) => c[1]), ['clear_t5', 'proverb_t5']);
  calls.length = 0;
  director.clearNode({ id: 'B3' }, 'C');
  assert.deepEqual(calls.filter((c) => c[0] === 'speak').map((c) => c[1]), ['ending_c_sylva', 'ending_c_master']);
});

test('tutorial, tuning and optional archive reading use separate deduplicated scenes', async () => {
  const { director, calls } = await make();
  director.tutorial(0, 'mouse');
  director.tutorial(0, 'mouse');
  director.tutorial(4, 'camera');
  director.tune(true);
  director.tune(true);
  director.lore('master-letter-1');
  assert.deepEqual(calls.filter((c) => c[0] === 'speak').map((c) => c[1]), ['tutorial_walk_mouse', 'tutorial_ready', 'tune_watch', 'lore_master_letter_1']);
});

test('revisiting the final node with a different ending selects the new conversation', async () => {
  const { director, calls } = await make();
  director.clearNode({ id: 'B3' }, 'A');
  director.clearNode({ id: 'B3' }, 'B');
  assert.deepEqual(calls.filter((c) => c[0] === 'speak').map((c) => c[1]), ['ending_a_sylva', 'ending_a_master', 'ending_b_sylva', 'ending_b_master']);
});

const make = async () => {
  const { VoiceDirector } = await import('../src/game/voiceDirector.js');
  const calls = [];
  const player = {
    scene: null,
    setScene(scene) { if (this.scene === scene) return false; this.scene = scene; calls.push(['scene', scene]); return true; },
    speak(id) { calls.push(['speak', id]); return true; },
    stop() { calls.push(['stop']); },
  };
  return { director: new VoiceDirector(player), calls };
};

test('arrival and auto-entry share one voice trigger; missing items replace the normal entrance line', async () => {
  const { director, calls } = await make();
  director.enterNode({ id: 'T1' });
  director.enterNode({ id: 'T1' });
  assert.deepEqual(calls.filter((c) => c[0] === 'speak'), [['speak', 'enter_t1']]);
  director.enterNode({ id: 'B1' }, { missing: true });
  assert.equal(calls.at(-1)[1], 'missing_b1');
});
