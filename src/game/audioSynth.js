export class AudioSynth {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.ducked = false;
    this.muted = false;
    this.lastWarnTime = 0;
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this._updateVolume();
  }

  setDucked(ducked) {
    this.ducked = Boolean(ducked);
    this._updateVolume();
  }

  _updateVolume() {
    if (this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : this.ducked ? 0.4 : 1, this.ctx.currentTime, 0.025);
    }
  }

  _ensure() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.ducked ? 0.4 : 1;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  play(event) {
    const ctx = this._ensure();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (event === 'tick') {
      this._tone(ctx, 640, 820, 0.045, 'triangle', 0.05, now);
    } else if (event === 'step') {
      // Soft mossy stone footstep thud + subtle leaf rustle
      this._tone(ctx, 135, 62, 0.085, 'triangle', 0.11, now);
      this._tone(ctx, 420, 260, 0.035, 'sine', 0.035, now + 0.01);
    } else if (event === 'snap') {
      this._tone(ctx, 520, 980, 0.11, 'sine', 0.09, now);
      this._tone(ctx, 1040, 1320, 0.09, 'triangle', 0.05, now + 0.04);
    } else if (event === 'pulse') {
      this._tone(ctx, 240, 620, 0.35, 'sine', 0.09, now);
      this._tone(ctx, 480, 960, 0.4, 'sine', 0.05, now + 0.06);
    } else if (event === 'warn') {
      if (now - this.lastWarnTime < 0.45) return;
      this.lastWarnTime = now;
      this._tone(ctx, 190, 145, 0.16, 'sawtooth', 0.05, now);
    } else if (event === 'unlock') {
      // Luminous pentatonic forest chime chord
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        this._tone(ctx, freq, freq * 1.01, 0.42, 'sine', 0.08, now + i * 0.075);
      });
    }
  }

  _tone(ctx, freqStart, freqEnd, duration, type, volume, startTime) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), startTime + duration);

    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}
