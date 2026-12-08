import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioSynth } from '../src/game/audioSynth.js';

test('master mute immediately silences existing effects and ducking survives unmute', () => {
  const synth = new AudioSynth();
  synth.ctx = { currentTime: 1 };
  const changes = [];
  synth.masterGain = { gain: { setTargetAtTime(value) { changes.push(value); } } };
  synth.setDucked(true);
  assert.equal(changes.at(-1), 0.4);
  synth.setMuted(true);
  assert.equal(changes.at(-1), 0);
  assert.equal(synth._ensure(), null);
  synth.setMuted(false);
  assert.equal(changes.at(-1), 0.4);
  synth.setDucked(false);
  assert.equal(changes.at(-1), 1);
});
