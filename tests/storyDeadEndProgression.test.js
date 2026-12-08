import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ITEMS, MAZE_NODES, NODE_MAP } from '../src/game/mazeGraph.js';
import { HeartFinaleLock } from '../src/locks/heartFinaleLock.js';
import { StageManager } from '../src/game/stageManager.js';
import { ForestExpeditionScene } from '../src/scene/forestExpedition.js';

const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const mazeGraphSource = readFileSync(new URL('../src/game/mazeGraph.js', import.meta.url), 'utf8');
const voiceScriptSource = readFileSync(new URL('../src/game/voiceScript.js', import.meta.url), 'utf8');

const tuneHands = (frequency, amplitude) => ({
  left: { present: true, cursor: { x: 0.4, y: 0.14 + (1 - frequency) * 0.72 } },
  right: { present: true, cursor: { x: 0.6, y: 0.14 + (1 - amplitude) * 0.72 } },
});

function endingAt(frequency, amplitude, inventory = []) {
  const lock = new HeartFinaleLock();
  for (let i = 0; i < 35; i += 1) {
    lock.update(0.1, tuneHands(frequency, amplitude), { tools: new Set(inventory) });
  }
  return lock.chosenEnding;
}

test('the mid-maze dead end gives the watch rubbing, not the true-ending watch', () => {
  const middleCache = NODE_MAP.C3;
  assert.ok(middleCache.rewardItems.includes('mithril-pick'));
  assert.ok(middleCache.rewardItems.includes('watch-rubbing'));
  assert.ok(!middleCache.rewardItems.includes('old-watch'));
  assert.match(ITEMS['watch-rubbing'].desc, /C3|荊棘秘箱|拓印/);
  assert.match(ITEMS['watch-rubbing'].desc, /外輪廓.*不足以直接校準/);
  assert.match(middleCache.storyClear, /拓印/);
  assert.doesNotMatch(middleCache.storyClear, /懷錶背蓋刻著一組/);
  const routeSummary = mazeGraphSource.match(/\/\/ 第二區：[^\n]+/)?.[0] ?? '';
  assert.match(routeSummary, /C3 秘銀撬針.*懷錶拓印/);
  assert.match(routeSummary, /C3S.*真懷錶/);
  const c3VoiceStart = voiceScriptSource.indexOf('  C3: {');
  const c4VoiceStart = voiceScriptSource.indexOf('  J4: {', c3VoiceStart);
  const c3Voice = voiceScriptSource.slice(c3VoiceStart, c4VoiceStart);
  assert.match(c3Voice, /rubbing/i);
  assert.doesNotMatch(c3Voice, /diagram engraved inside the watch/i);
  assert.match(main, /'watch-rubbing',[\s\S]*?'resonance-wedge'/);
});

test('the added late fork is clearly distinguished from the numbered temple junction', () => {
  assert.equal(NODE_MAP.J5R.name, '隱藏岔路：根系暗廊');
  assert.equal(NODE_MAP.J6.name, '岔路口六：神殿前庭');
});

test('the late dead end requires the rubbing and rewards the resonator for backtracking', () => {
  const lateJunction = NODE_MAP.J5R;
  const lateDeadEnd = NODE_MAP.C7;
  assert.equal(NODE_MAP.J5.right, 'J5R');
  assert.equal(lateJunction.left, 'C7');
  assert.equal(lateJunction.right, 'J6');
  assert.equal(lateDeadEnd.back, 'J5R');
  assert.deepEqual(lateDeadEnd.requiresItems, ['watch-rubbing']);
  assert.ok(lateDeadEnd.rewardItems.includes('resonance-wedge'));
  assert.match(ITEMS['resonance-wedge'].desc, /拓印|暗格|共鳴/);
});

test('the sealed cache requires both discoveries and shortcuts back into the late main route', () => {
  const clueCache = NODE_MAP.C3;
  const sealedCache = NODE_MAP.C3S;
  assert.equal(clueCache.next, 'C3S');
  assert.deepEqual(sealedCache.requiresItems, ['watch-rubbing', 'resonance-wedge']);
  assert.ok(sealedCache.rewardItems.includes('old-watch'));
  assert.equal(sealedCache.next, 'J5R');
  assert.deepEqual(NODE_MAP.B3.requiresItems, ['sanctum-key', 'emerald-crystal']);
  assert.ok(MAZE_NODES.find((node) => node.id === 'C5').rewardItems.includes('emerald-crystal'));
  assert.ok(MAZE_NODES.find((node) => node.id === 'C6').rewardItems.includes('sanctum-key'));
});

test('backing out of a gated C3S cache lets the player resume the J3 main route', () => {
  const manager = Object.create(StageManager.prototype);
  manager.nodeMap = NODE_MAP;
  manager.clearedIds = new Set(['C3']);
  manager.inventory = new Set(['watch-rubbing']);
  manager.markVisited = () => {};

  const expedition = Object.create(ForestExpeditionScene.prototype);
  expedition.nodeMap = NODE_MAP;
  expedition.atNodeId = 'C3S';
  expedition.fromNodeId = 'C3S';
  expedition.toNodeId = 'C3S';
  expedition._beginEdgeWalk = (from, to) => {
    expedition.fromNodeId = from;
    expedition.toNodeId = to;
  };

  assert.equal(expedition.turnBack(), 'C3');
  expedition.atNodeId = 'C3';
  expedition.fromNodeId = 'C3';
  expedition.toNodeId = 'C3';
  assert.equal(expedition.stepForward('left', manager).targetNodeId, 'J3');

  expedition.atNodeId = 'J3';
  expedition.fromNodeId = 'J3';
  expedition.toNodeId = 'J3';
  assert.equal(expedition.chooseBranch('right', manager), 'J4');

  manager.inventory.add('resonance-wedge');
  expedition.atNodeId = 'C3';
  expedition.fromNodeId = 'C3';
  expedition.toNodeId = 'C3';
  assert.equal(expedition.stepForward('right', manager).targetNodeId, 'C3S');
});

test('re-entering C3 faces the available route rather than its locked cache', () => {
  const manager = Object.create(StageManager.prototype);
  manager.nodeMap = NODE_MAP;
  manager.clearedIds = new Set(['C3']);
  manager.inventory = new Set(['watch-rubbing']);

  const expedition = Object.create(ForestExpeditionScene.prototype);
  expedition.nodeMap = NODE_MAP;
  expedition.heroPos = { copy: () => {} };
  expedition.facingDir = { copy: () => direction };
  expedition.camFocus = { copy: () => {} };
  expedition._getStandPosition = () => ({});
  expedition._syncAdventurerTransform = () => {};
  let facedNodeId = null;
  const direction = { sub() { return this; }, setY() { return this; }, normalize() { return this; } };
  expedition._vec = (position) => {
    facedNodeId = Object.values(NODE_MAP).find((node) => node.pos === position)?.id ?? null;
    return direction;
  };

  expedition.placeAtNode('C3', manager);
  assert.equal(facedNodeId, 'J3');
  manager.inventory.add('resonance-wedge');
  expedition.placeAtNode('C3', manager);
  assert.equal(facedNodeId, 'C3S');
});

test('StageManager gate checks the optional items before opening the watch cache, including legacy saves', () => {
  const manager = Object.create(StageManager.prototype);
  manager.nodeMap = NODE_MAP;
  manager.inventory = new Set(['watch-rubbing']);
  assert.deepEqual(manager.getMissingItems('C7').map((item) => item.id), []);
  assert.deepEqual(manager.getMissingItems('C3S').map((item) => item.id), ['resonance-wedge']);

  const legacy = Object.create(StageManager.prototype);
  legacy.nodeMap = NODE_MAP;
  legacy.inventory = new Set(['old-watch']);
  assert.deepEqual(legacy.getMissingItems('C7').map((item) => item.id), []);
  assert.deepEqual(legacy.getMissingItems('C3S').map((item) => item.id), ['resonance-wedge']);

  manager.inventory.add('resonance-wedge');
  assert.deepEqual(manager.getMissingItems('C3S').map((item) => item.id), []);
  assert.equal(manager.loadPuzzle('C3S'), true);
  assert.equal(manager.activeLock.type, 'key-insert');
});

test('a blocked secret cache explains where the missing story item can be found', () => {
  assert.match(main, /missing\.map\(\(m\) => `\$\{m\.name\}：\$\{m\.desc\}`\)/);
});

test('cleared clue nodes tell the player when to inspect, backtrack, or take the shortcut', () => {
  for (const id of ['C3', 'C7', 'C3S']) {
    assert.ok(NODE_MAP[id].afterClearHint, `${id} needs return/shortcut guidance`);
  }
  assert.match(main, /curNode\.afterClearHint/);
});

test('revisited cleared gates show completion copy instead of entry narration', () => {
  const hubStart = main.indexOf('function updateHubUI()');
  const hubEnd = main.indexOf('function attemptEnterPuzzle(', hubStart);
  const hub = main.slice(hubStart, hubEnd);
  const clearedGate = hub.indexOf('stageManager.clearedIds.has(curNode.id) && forwardTargetId');
  const entryCopy = hub.lastIndexOf('setHubBriefing(curNode.storyEnter, true)');
  assert.ok(clearedGate >= 0 && clearedGate < entryCopy);
  assert.match(hub.slice(clearedGate, entryCopy), /curNode\.storyClear/);
});

test('the B3 preview preset includes the late-game requirement for testing ending C', () => {
  const manager = Object.create(StageManager.prototype);
  manager.nodeMap = NODE_MAP;
  manager.clearedIds = new Set();
  manager.visitedIds = new Set(['START']);
  manager.inventory = new Set();
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: { location: { search: '?jump=B3' } },
  });
  try {
    manager._applyUrlJumpIfPresent();
  } finally {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else delete globalThis.window;
  }
  assert.equal(manager.hasItem('old-watch'), true);
  assert.equal(manager.hasItem('resonance-wedge'), true);
});

test('the watch plus late-game resonator unlock ending C; endings A and B stay reachable', () => {
  assert.notEqual(endingAt(0.54, 0.58), 'C');
  assert.notEqual(endingAt(0.54, 0.58, ['old-watch']), 'C');
  assert.equal(endingAt(0.54, 0.58, ['old-watch', 'resonance-wedge']), 'C');
  assert.equal(endingAt(0.9, 0.9), 'A');
  assert.equal(endingAt(0.1, 0.1), 'B');
});
