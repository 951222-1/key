import { SlideBoltLock } from '../locks/slideBoltLock.js';
import { RotaryDialLock } from '../locks/rotaryDialLock.js';
import { DualSyncLock } from '../locks/dualSyncLock.js';
import { PinTumblerLock } from '../locks/pinTumblerLock.js';
import { RuneKeypadLock } from '../locks/runeKeypadLock.js';
import { GearAlignLock } from '../locks/gearAlignLock.js';
import { DualLockpickLock } from '../locks/dualLockpickLock.js';
import { VineClearLock } from '../locks/vineClearLock.js';
import { KeyInsertLock } from '../locks/keyInsertLock.js';
import { RepairPartLock } from '../locks/repairPartLock.js';
import { HeartFinaleLock } from '../locks/heartFinaleLock.js';
import { MAZE_NODES, NODE_MAP, ITEMS, ENDINGS } from './mazeGraph.js';

function instantiateModule(modConfig, index) {
  const cfg = { id: `mod-${index}`, ...modConfig };
  switch (cfg.type) {
    case 'slide-bolt':
      return new SlideBoltLock(cfg);
    case 'rotary-dial':
      return new RotaryDialLock(cfg);
    case 'dual-sync':
      return new DualSyncLock(cfg);
    case 'pin-tumbler':
      return new PinTumblerLock(cfg);
    case 'rune-keypad':
      return new RuneKeypadLock(cfg);
    case 'gear-align':
      return new GearAlignLock(cfg);
    case 'lockpick':
      return new DualLockpickLock(cfg);
    case 'vine-clear':
      return new VineClearLock(cfg);
    case 'key-insert':
      return new KeyInsertLock(cfg);
    case 'repair-part':
      return new RepairPartLock(cfg);
    case 'heart-finale':
      return new HeartFinaleLock(cfg);
    default:
      return new SlideBoltLock(cfg);
  }
}

const STORAGE_KEY = 'sylva_labyrinth_save_v2';

export class StageManager {
  constructor() {
    this.nodes = MAZE_NODES;
    this.nodeMap = NODE_MAP;
    this.itemsCatalog = ITEMS;

    this.clearedIds = new Set();
    this.visitedIds = new Set(['START']);
    this.inventory = new Set();
    this.currentNodeId = 'START';
    this.totalElapsed = 0;
    this.chosenEnding = null; // 'A' | 'B' | 'C'
    this.introCompleted = false;
    this.lockpickWarnCount = 0;

    // Active lock puzzle state
    this.activePuzzleNodeId = null;
    this.modules = [];
    this.activeModuleIndex = 0;
    this.stageState = 'playing'; // 'playing' | 'layer-clear' | 'stage-clear' | 'all-clear'
    this.transitionTimer = 0;
    this.stageElapsed = 0;
    this.lastAwardedItems = [];
    this.pulseTimer = 0;
    this.pulseCooldown = 0;

    this._loadSave();
    this._applyUrlJumpIfPresent();
  }

  _applyUrlJumpIfPresent() {
    try {
      const params = new URLSearchParams(window.location.search);
      const jump = params.get('jump');
      if (!jump || !this.nodeMap[jump]) return;
      // Preview preset: unlock Trials + Apprentice Chest + Compass so forks & mini-map can be tested directly
      const trialIds = ['START', 'T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'C0'];
      trialIds.forEach((id) => {
        this.visitedIds.add(id);
        if (id !== 'START') this.clearedIds.add(id);
      });
      this.inventory.add('forest-compass');
      this.inventory.add('master-letter-1');
      if (jump === 'B3') {
        // Convenience test preset for testing all 3 endings directly with `?jump=B3` (or `?jump=B3&watch=1`)
        ['J1', 'C1', 'B1', 'J2', 'C2', 'R1', 'J3', 'C3', 'J4', 'C4', 'B2', 'J5', 'C5', 'J6', 'C6'].forEach((id) => {
          this.visitedIds.add(id);
          this.clearedIds.add(id);
        });
        this.inventory.add('sanctum-key');
        this.inventory.add('emerald-crystal');
        this.inventory.add('firefly-wick');
        this.inventory.add('mithril-pick');
        this.inventory.add('resonance-wedge');
        if (params.get('watch') !== '0') this.inventory.add('old-watch');
      }
      this.visitedIds.add(jump);
      this.currentNodeId = jump;
      this.introCompleted = true;
    } catch {
      // ignore URL errors
    }
  }

  _loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (Array.isArray(data.clearedIds)) this.clearedIds = new Set(data.clearedIds);
      if (Array.isArray(data.visitedIds)) this.visitedIds = new Set(data.visitedIds);
      if (Array.isArray(data.inventory)) this.inventory = new Set(data.inventory);
      if (data.currentNodeId && this.nodeMap[data.currentNodeId]) {
        this.currentNodeId = data.currentNodeId;
      }
      if (typeof data.totalElapsed === 'number') this.totalElapsed = data.totalElapsed;
      if (data.chosenEnding) this.chosenEnding = data.chosenEnding;
      if (typeof data.introCompleted === 'boolean') this.introCompleted = data.introCompleted;
    } catch {
      // ignore storage errors
    }
  }

  _save() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          clearedIds: [...this.clearedIds],
          visitedIds: [...this.visitedIds],
          inventory: [...this.inventory],
          currentNodeId: this.currentNodeId,
          totalElapsed: Math.round(this.totalElapsed),
          chosenEnding: this.chosenEnding,
          introCompleted: this.introCompleted,
        }),
      );
    } catch {
      // ignore storage errors
    }
  }

  resetAllProgress() {
    this.clearedIds.clear();
    this.visitedIds = new Set(['START']);
    this.inventory.clear();
    this.currentNodeId = 'START';
    this.totalElapsed = 0;
    this.chosenEnding = null;
    this.introCompleted = false;
    this.activePuzzleNodeId = null;
    this.lastAwardedItems = [];
    this._save();
  }

  get currentNode() {
    return this.nodeMap[this.currentNodeId] ?? this.nodes[0];
  }

  get activePuzzleNode() {
    return this.nodeMap[this.activePuzzleNodeId] ?? null;
  }

  get activeLock() {
    return this.modules[this.activeModuleIndex] ?? null;
  }

  get pulseActive() {
    return this.pulseTimer > 0;
  }

  hasItem(id) {
    return this.inventory.has(id);
  }

  getMissingItems(nodeId) {
    const node = this.nodeMap[nodeId];
    if (!node?.requiresItems?.length) return [];
    // Existing saves may own the watch already; its engraving is equivalent to the rubbing.
    const hasRequirement = (id) =>
      this.inventory.has(id) || (id === 'watch-rubbing' && this.inventory.has('old-watch'));
    return node.requiresItems.filter((id) => !hasRequirement(id)).map((id) => ITEMS[id]);
  }

  markVisited(nodeId) {
    if (!this.nodeMap[nodeId]) return;
    this.visitedIds.add(nodeId);
    this.currentNodeId = nodeId;
    this._save();
  }

  canPassNode(nodeId) {
    const node = this.nodeMap[nodeId];
    if (!node) return false;
    if (node.kind === 'start' || node.kind === 'junction') return true;
    return this.clearedIds.has(nodeId);
  }

  getForwardTarget(nodeId) {
    const node = this.nodeMap[nodeId];
    if (!node?.next) return null;
    const nextNode = this.nodeMap[node.next];
    const fallback = node.nextFallback && this.nodeMap[node.nextFallback];
    if (
      fallback &&
      nextNode &&
      !this.clearedIds.has(nextNode.id) &&
      this.getMissingItems(nextNode.id).length > 0
    ) {
      return fallback.id;
    }
    return node.next;
  }

  isPlayablePuzzleNode(nodeId) {
    const node = this.nodeMap[nodeId];
    return Boolean(node && node.modules && node.modules.length > 0);
  }

  getTotalPuzzleCount() {
    return this.nodes.filter((n) => n.modules && n.modules.length > 0).length;
  }

  getTotalChestCount() {
    return this.nodes.filter((n) => n.kind === 'chest').length;
  }

  getOpenedChestCount() {
    return this.nodes.filter((n) => n.kind === 'chest' && this.clearedIds.has(n.id)).length;
  }

  getEndingData() {
    return ENDINGS[this.chosenEnding ?? 'C'] ?? ENDINGS.C;
  }

  getGameCompleted() {
    return this.clearedIds.has('B3');
  }

  /**
   * Returns true if any unopened chest exists somewhere deeper down a given branch root.
   * Used by the 3D scene to spawn subtle golden firefly breadcrumb clues at junctions!
   */
  branchHasUnopenedChest(startNodeId) {
    const seen = new Set();
    const stack = [startNodeId];
    while (stack.length > 0) {
      const id = stack.pop();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const n = this.nodeMap[id];
      if (!n) continue;
      if (n.kind === 'chest' && !this.clearedIds.has(n.id)) return true;
      if (n.next) stack.push(n.next);
      if (n.left) stack.push(n.left);
      if (n.right) stack.push(n.right);
    }
    return false;
  }

  loadPuzzle(nodeId) {
    const node = this.nodeMap[nodeId];
    if (!node || !node.modules) return false;
    this.activePuzzleNodeId = nodeId;
    this.modules = node.modules.map((m, i) => instantiateModule(m, i));
    this.activeModuleIndex = 0;
    this.stageState = 'playing';
    this.transitionTimer = 0;
    this.stageElapsed = 0;
    this.pulseTimer = 0;
    this.pulseCooldown = 0;
    this.lastAwardedItems = [];
    return true;
  }

  resetCurrentPuzzle() {
    if (this.activePuzzleNodeId) this.loadPuzzle(this.activePuzzleNodeId);
  }

  triggerPulse() {
    if (this.pulseCooldown > 0 || this.stageState !== 'playing') return false;
    this.pulseTimer = 2.8;
    // Upgraded Firefly Wick cuts cooldown in half!
    this.pulseCooldown = this.hasItem('firefly-wick') ? 3.0 : 5.5;
    return true;
  }

  update(dt, hands) {
    this.totalElapsed += dt;
    if (this.pulseTimer > 0) this.pulseTimer = Math.max(0, this.pulseTimer - dt);
    if (this.pulseCooldown > 0) this.pulseCooldown = Math.max(0, this.pulseCooldown - dt);

    if (this.stageState === 'layer-clear') {
      this.transitionTimer -= dt;
      if (this.transitionTimer <= 0) {
        this.activeModuleIndex += 1;
        this.stageState = 'playing';
      }
      return {
        progress: this.activeModuleIndex / this.modules.length,
        tension: 1,
        resonance: 1,
        status: 'layer-clear',
        hint: `第 ${this.activeModuleIndex} 層機關已解除！正在展開下一層…`,
        events: [],
      };
    }

    if (this.stageState === 'stage-clear' || this.stageState === 'all-clear') {
      return {
        progress: 1,
        tension: 1,
        resonance: 1,
        status: this.stageState,
        hint: '解鎖完成！',
        events: [],
      };
    }

    this.stageElapsed += dt;
    const lock = this.activeLock;
    if (!lock) {
      return { progress: 1, tension: 0, resonance: 0.5, status: 'stage-clear', hint: '', events: [] };
    }

    const telemetry = lock.update(dt, hands, {
      pulseActive: this.pulseActive,
      tools: this.inventory,
    });

    if (telemetry.chosenEnding) {
      this.chosenEnding = telemetry.chosenEnding;
    }

    if (lock.type === 'lockpick' && telemetry.events?.includes('warn')) {
      this.lockpickWarnCount += 1;
    }

    if (telemetry.status === 'unlocked') {
      if (this.activeModuleIndex + 1 < this.modules.length) {
        this.stageState = 'layer-clear';
        this.transitionTimer = 1.0;
      } else {
        const node = this.activePuzzleNode;
        if (node) {
          this.clearedIds.add(node.id);
          this.visitedIds.add(node.id);
          this.currentNodeId = node.id;
          this.lastAwardedItems = [];
          for (const itemId of node.rewardItems ?? []) {
            if (!this.inventory.has(itemId)) {
              this.inventory.add(itemId);
              if (ITEMS[itemId]) this.lastAwardedItems.push(ITEMS[itemId]);
            }
          }
          if (node.isFinal && !this.chosenEnding) {
            this.chosenEnding = this.hasItem('old-watch') ? 'C' : 'A';
          }
          this._save();
          this.stageState = node.isFinal ? 'all-clear' : 'stage-clear';
        } else {
          this.stageState = 'stage-clear';
        }
      }
    }

    return {
      ...telemetry,
      overallProgress: (this.activeModuleIndex + telemetry.progress) / this.modules.length,
      layerIndex: this.activeModuleIndex + 1,
      layerCount: this.modules.length,
    };
  }
}
