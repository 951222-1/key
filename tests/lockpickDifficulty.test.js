import test from 'node:test';
import assert from 'node:assert/strict';
import { MAZE_NODES } from '../src/game/mazeGraph.js';
import { DualLockpickLock } from '../src/locks/dualLockpickLock.js';

const entrance = MAZE_NODES.find((node) => node.id === 'T9');
const createEntranceLock = () => new DualLockpickLock(entrance.modules[0]);

function handsAtAngle(angleDeg, leftFist = false) {
  const angle = (angleDeg * Math.PI) / 180;
  return {
    left: { present: true, fist: leftFist },
    right: {
      present: true,
      cursor: { x: 0.5 + Math.cos(angle) * 0.3, y: 0.54 + Math.sin(angle) * 0.3 },
    },
  };
}

test('T9 entrance lock has wider angle tolerance and gentler strain', () => {
  const lock = createEntranceLock();
  assert.equal(lock.sweetTolerance, 28);
  assert.equal(lock.strainRate, 0.36);
});

test('T9 gives clear search and hold-steady guidance', () => {
  const lock = createEntranceLock();
  const search = lock.update(0.1, handsAtAngle(-90)).hint;
  assert.match(search, /上方弧線/);
  assert.match(search, /震動.*鬆開/);

  const hold = lock.update(0.1, handsAtAngle(-58)).hint;
  assert.match(hold, /保持.*不動/);
  assert.match(hold, /慢慢轉/);
});

test('T9 gives players more time to correct a poor pick angle', () => {
  const lock = createEntranceLock();
  let telemetry;
  for (let i = 0; i < 20; i += 1) {
    telemetry = lock.update(0.1, handsAtAngle(-110, true));
  }
  assert.notEqual(telemetry.status, 'unlocked');
  assert.ok(lock.strain < 0.5, `expected strain below 0.5, got ${lock.strain}`);
  assert.equal(lock.slippedTimer, 0);
});
