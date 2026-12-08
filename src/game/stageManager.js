import { SlideBoltLock } from '../locks/slideBoltLock.js';
import { RotaryDialLock } from '../locks/rotaryDialLock.js';
import { DualSyncLock } from '../locks/dualSyncLock.js';
import { PinTumblerLock } from '../locks/pinTumblerLock.js';
import { RuneKeypadLock } from '../locks/runeKeypadLock.js';
import { GearAlignLock } from '../locks/gearAlignLock.js';
import { DualLockpickLock } from '../locks/dualLockpickLock.js';
import { VineClearLock } from '../locks/vineClearLock.js';
import { KeyInsertLock } from '../locks/keyInsertLock.js';
import { STAGES, KEYS } from './stages.js';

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
    default:
      return new SlideBoltLock(cfg);
  }
}

export class StageManager {
  constructor() {
    this.stages = STAGES;
    this.stageIndex = 0;
    this.modules = [];
    this.activeModuleIndex = 0;
    this.stageState = 'playing'; // 'playing' | 'layer-clear' | 'stage-clear' | 'all-clear'
    this.transitionTimer = 0;
    this.stageElapsed = 0;
    this.clearedIds = this._loadProgress();
    this.collectedKeys = this._loadKeys();
    this.lastAwardedKey = null;
    this.pulseTimer = 0;
    this.pulseCooldown = 0;
    this.loadStage(this.getNextPlayableIndex());
  }

  _loadProgress() {
    try {
      const raw = localStorage.getItem('sylva_cleared_stages');
      if (raw) return new Set(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }
    return new Set();
  }

  _loadKeys() {
    try {
      const raw = localStorage.getItem('sylva_collected_keys');
      if (raw) return new Set(JSON.parse(raw));
    } catch {
      // ignore storage errors
    }
    // Derive keys automatically from already-cleared chests if storage was migrated
    const derived = new Set();
    for (const st of this.stages) {
      if (st.rewardKey && this.clearedIds.has(st.id)) derived.add(st.rewardKey);
    }
    return derived;
  }

  _saveProgress() {
    try {
      localStorage.setItem('sylva_cleared_stages', JSON.stringify([...this.clearedIds]));
      localStorage.setItem('sylva_collected_keys', JSON.stringify([...this.collectedKeys]));
    } catch {
      // ignore storage errors
    }
  }

  resetAllProgress() {
    this.clearedIds.clear();
    this.collectedKeys.clear();
    this.lastAwardedKey = null;
    this._saveProgress();
    this.loadStage(0);
  }

  hasKey(keyId) {
    return !keyId || this.collectedKeys.has(keyId);
  }

  getKeyInfo(keyId) {
    return KEYS[keyId] ?? null;
  }

  isStageUnlocked(index) {
    if (index === 0) return true;
    const st = this.stages[index];
    const prev = this.stages[index - 1];
    if (!prev || !this.clearedIds.has(prev.id)) return false;
    if (st?.requiresKey && !this.collectedKeys.has(st.requiresKey)) return false;
    return true;
  }

  getNextPlayableIndex() {
    for (let i = 0; i < this.stages.length; i += 1) {
      if (!this.clearedIds.has(this.stages[i].id)) return i;
    }
    return this.stages.length - 1;
  }

  get currentStage() {
    return this.stages[this.stageIndex];
  }

  get activeLock() {
    return this.modules[this.activeModuleIndex] ?? null;
  }

  get pulseActive() {
    return this.pulseTimer > 0;
  }

  loadStage(index) {
    this.stageIndex = Math.max(0, Math.min(this.stages.length - 1, index));
    const stage = this.currentStage;
    this.modules = stage.modules.map((m, i) => instantiateModule(m, i));
    this.activeModuleIndex = 0;
    this.stageState = 'playing';
    this.transitionTimer = 0;
    this.stageElapsed = 0;
    this.pulseTimer = 0;
    this.pulseCooldown = 0;
  }

  resetCurrentStage() {
    this.loadStage(this.stageIndex);
  }

  nextStage() {
    if (this.stageIndex + 1 < this.stages.length) {
      this.loadStage(this.stageIndex + 1);
      return true;
    }
    this.stageState = 'all-clear';
    return false;
  }

  triggerPulse() {
    if (this.pulseCooldown > 0 || this.stageState !== 'playing') return false;
    this.pulseTimer = 2.6;
    this.pulseCooldown = 5.5;
    return true;
  }

  update(dt, hands) {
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
        hint: `第 ${this.activeModuleIndex} 層已破解！正在展開下一層鎖具機關…`,
        events: [],
      };
    }

    if (this.stageState === 'stage-clear' || this.stageState === 'all-clear') {
      return {
        progress: 1,
        tension: 1,
        resonance: 1,
        status: this.stageState,
        hint: this.stageState === 'all-clear'
          ? '所有森林全息古鎖均已破解！可從上方自由重玩任意關卡。'
          : `${this.currentStage.name} 破解完成！點擊「下一關」繼續深入。`,
        events: [],
      };
    }

    this.stageElapsed += dt;
    const lock = this.activeLock;
    if (!lock) {
      return { progress: 1, tension: 0, resonance: 0.5, status: 'stage-clear', hint: '', events: [] };
    }

    const telemetry = lock.update(dt, hands, { pulseActive: this.pulseActive });

    if (telemetry.status === 'unlocked') {
      if (this.activeModuleIndex + 1 < this.modules.length) {
        this.stageState = 'layer-clear';
        this.transitionTimer = 1.05;
      } else {
        this.clearedIds.add(this.currentStage.id);
        this.lastAwardedKey = null;
        if (this.currentStage.rewardKey && !this.collectedKeys.has(this.currentStage.rewardKey)) {
          this.collectedKeys.add(this.currentStage.rewardKey);
          this.lastAwardedKey = KEYS[this.currentStage.rewardKey] ?? null;
        }
        this._saveProgress();
        this.stageState = this.stageIndex + 1 >= this.stages.length ? 'all-clear' : 'stage-clear';
      }
    }

    const totalProgress = (this.activeModuleIndex + telemetry.progress) / this.modules.length;
    return {
      ...telemetry,
      overallProgress: totalProgress,
      layerIndex: this.activeModuleIndex + 1,
      layerCount: this.modules.length,
    };
  }
}
