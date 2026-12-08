import { BaseLock, HOLO_THEME, clamp, drawHoloLabel } from './baseLock.js';
import { drawBrassGear, drawMetallicKnob, drawRivet, roundRectPath } from '../ui/metalArt.js';

export class PinTumblerLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'pin-tumbler',
      title: config.title ?? '古樹彈子鎖芯',
      requiredHands: 2,
      ...config,
    });
    // Array of target heights (0.25..0.75, higher = closer to top)
    this.pinTargets = config.pinTargets ?? [0.68, 0.48, 0.72];
    this.tolerance = config.tolerance ?? 0.09;
    this.reset();
  }

  reset() {
    super.reset();
    this.pins = this.pinTargets.map((target) => ({
      target,
      value: 0.14,
      hold: 0,
      locked: false,
    }));
    this.activePin = -1;
    this.tensionCharge = 0;
    this.lostTensionTimer = 0;
    this.hint = '左手握拳按住左側樹心維持張力，右手捏合依序把光珠推到發光剪切線！';
  }

  _getPinX(index) {
    const count = this.pins.length;
    const startX = 0.44;
    const endX = 0.78;
    if (count === 1) return (startX + endX) / 2;
    return startX + (index / (count - 1)) * (endX - startX);
  }

  update(dt, hands) {
    this.time += dt;
    const events = [];
    if (this.status === 'unlocked') return this.getTelemetry(events);

    const { left, right } = hands;

    // Left hand maintains tension via FIST (or pinch near left core)
    const leftNearCore = left.present && Math.hypot(left.cursor.x - 0.23, left.cursor.y - 0.5) < 0.28;
    const leftHolding = left.present && (left.fist || (leftNearCore && left.pinch));

    if (leftHolding) {
      this.tensionCharge = Math.min(1, this.tensionCharge + dt * 2.4);
      this.lostTensionTimer = 0;
    } else {
      this.tensionCharge = Math.max(0, this.tensionCharge - dt * 1.4);
      this.lostTensionTimer += dt;
      // Grace period 0.65s so minor camera flicker doesn't reset progress immediately
      if (this.lostTensionTimer > 0.65) {
        let slipped = false;
        for (const pin of this.pins) {
          if (pin.locked || pin.value > 0.15) {
            pin.locked = false;
            pin.hold = 0;
            pin.value = Math.max(0.14, pin.value - dt * 0.9);
            slipped = true;
          }
        }
        if (slipped && this.lostTensionTimer < 0.75) {
          events.push('warn');
        }
      }
    }

    const tensionReady = this.tensionCharge >= 0.55;
    this.tension = this.tensionCharge;

    // Right hand lifts pins
    if (right.present && right.pinch) {
      if (this.activePin === -1) {
        // Pick closest unlocked pin
        let bestIdx = -1;
        let bestDist = 0.12;
        this.pins.forEach((pin, idx) => {
          if (pin.locked) return;
          const px = this._getPinX(idx);
          const py = 0.74 - pin.value * 0.48;
          const d = Math.hypot(right.cursor.x - px, right.cursor.y - py);
          if (d < bestDist) {
            bestDist = d;
            bestIdx = idx;
          }
        });
        if (bestIdx !== -1) {
          this.activePin = bestIdx;
          events.push('tick');
        }
      }

      if (this.activePin !== -1) {
        const pin = this.pins[this.activePin];
        if (!pin.locked) {
          // Map cursor y (0.74 bottom -> 0.26 top) to pin value (0..1)
          const rawVal = clamp((0.74 - right.cursor.y) / 0.48, 0.12, 0.95);
          pin.value += (rawVal - pin.value) * Math.min(1, dt * 14);
          const diff = Math.abs(pin.value - pin.target);
          this.resonance = clamp(1 - diff * 3.5, 0.15, 1);

          if (tensionReady && diff <= this.tolerance) {
            pin.hold += dt;
            if (pin.hold >= 0.35) {
              pin.locked = true;
              pin.value = pin.target;
              this.activePin = -1;
              events.push('snap');
            }
          } else {
            pin.hold = Math.max(0, pin.hold - dt);
          }
        }
      }
    } else {
      if (this.activePin !== -1) {
        const pin = this.pins[this.activePin];
        if (!pin.locked) pin.hold = 0;
        this.activePin = -1;
      }
      // Unlocked pins drift down when not held
      for (const pin of this.pins) {
        if (!pin.locked) {
          pin.value = Math.max(0.14, pin.value - dt * 0.55);
        }
      }
      this.resonance = tensionReady ? 0.4 : 0.15;
    }

    const lockedCount = this.pins.filter((p) => p.locked).length;
    this.progress = lockedCount / this.pins.length;

    if (lockedCount === this.pins.length) {
      this.status = 'unlocked';
      this.progress = 1;
      this.resonance = 1;
      this.hint = '所有彈子鎖珠已卡入剪切線，古樹鎖芯開啟！';
      events.push('unlock');
    } else if (!left.present) {
      this.hint = '請舉起「左手握拳」啟動左側張力核心。';
    } else if (!tensionReady) {
      this.hint = '左手保持握拳不放，等左側張力核心亮起綠光！';
    } else if (!right.present) {
      this.hint = '張力已就緒！請舉起「右手捏合」推動右側光珠。';
    } else {
      this.hint = `張力穩定！用右手捏住光珠向上推至金色剪切線（已完成 ${lockedCount}/${this.pins.length}）。`;
    }

    return this.getTelemetry(events);
  }

  render(ctx, bounds, context) {
    const toPx = (nx, ny) => ({
      x: bounds.left + nx * bounds.width,
      y: bounds.top + ny * bounds.height,
    });

    const core = toPx(0.23, 0.5);
    const tensionReady = this.tensionCharge >= 0.55;
    const coreColor = tensionReady ? HOLO_THEME.emerald : HOLO_THEME.amber;

    ctx.save();

    // Left Mechanical Tension Wrench Rotor (rotates slightly as tension builds)
    drawBrassGear(ctx, core.x, core.y, 48, 16, this.tensionCharge * 0.65, 'brass');
    drawMetallicKnob(ctx, core.x, core.y, 32, {
      active: tensionReady,
      unlocked: this.status === 'unlocked',
      brass: false,
    });

    // Tension fill arc around wrench hub
    ctx.beginPath();
    ctx.arc(core.x, core.y, 38, -Math.PI / 2, -Math.PI / 2 + this.tensionCharge * Math.PI * 2);
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = 4;
    ctx.stroke();

    drawHoloLabel(ctx, tensionReady ? 'TENSION ON' : 'L: FIST', core.x, core.y - 56, coreColor, 11);
    drawHoloLabel(ctx, '左手握拳施力', core.x, core.y + 62, '#c8d5cf', 11);

    // Steel torque shaft connecting tension wrench to pin cylinder housing
    ctx.beginPath();
    ctx.moveTo(core.x + 42, core.y);
    ctx.lineTo(toPx(0.39, 0.5).x, core.y);
    ctx.strokeStyle = tensionReady ? '#d4af5e' : '#4a5752';
    ctx.lineWidth = 8;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Cutaway brass pin-tumbler cylinder block
    const topY = toPx(0, 0.24).y;
    const botY = toPx(0, 0.76).y;
    const chamberH = botY - topY;
    const blockLeft = toPx(this._getPinX(0), 0).x - 32;
    const blockRight = toPx(this._getPinX(this.pins.length - 1), 0).x + 32;
    roundRectPath(ctx, blockLeft, topY - 12, blockRight - blockLeft, chamberH + 24, 10);
    const cylGrad = ctx.createLinearGradient(blockLeft, topY, blockRight, botY);
    cylGrad.addColorStop(0, '#4f3f21');
    cylGrad.addColorStop(0.5, '#2b2416');
    cylGrad.addColorStop(1, '#3d3019');
    ctx.fillStyle = cylGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#a88440';
    ctx.stroke();

    drawRivet(ctx, blockLeft + 10, topY - 2, 4, false);
    drawRivet(ctx, blockRight - 10, topY - 2, 4, false);

    this.pins.forEach((pin, idx) => {
      const px = toPx(this._getPinX(idx), 0).x;
      const pinY = toPx(0, 0.74 - pin.value * 0.48).y;
      const targetY = toPx(0, 0.74 - pin.target * 0.48).y;

      // Dark machined vertical bore chamber
      ctx.fillStyle = '#090e0c';
      ctx.fillRect(px - 15, topY, 30, chamberH);
      ctx.strokeStyle = pin.locked ? HOLO_THEME.emerald : 'rgba(200, 164, 92, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(px - 15, topY, 30, chamberH);

      // Shear line notch
      const near = Math.abs(pin.value - pin.target) <= this.tolerance;
      const shearColor = pin.locked
        ? HOLO_THEME.emerald
        : near || context.pulseActive
          ? HOLO_THEME.amber
          : 'rgba(243, 215, 150, 0.58)';
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px - 22, targetY);
      ctx.lineTo(px + 22, targetY);
      ctx.strokeStyle = shearColor;
      ctx.shadowColor = shearColor;
      ctx.shadowBlur = near ? 12 : 4;
      ctx.lineWidth = near ? 3 : 2;
      ctx.stroke();
      ctx.restore();

      // Coiled steel spring below the brass pin
      ctx.beginPath();
      const springTop = pinY + 14;
      const springBot = botY - 4;
      const coils = 7;
      for (let c = 0; c <= coils; c += 1) {
        const sy = springTop + ((springBot - springTop) * c) / coils;
        const sx = px + (c === 0 || c === coils ? 0 : c % 2 === 0 ? -8 : 8);
        if (c === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = '#8fa19a';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Machined brass tumbler pin cylinder
      const pinGrad = ctx.createLinearGradient(px - 12, pinY - 14, px + 12, pinY + 14);
      if (pin.locked) {
        pinGrad.addColorStop(0, '#bbf7d0');
        pinGrad.addColorStop(0.5, '#4ade80');
        pinGrad.addColorStop(1, '#166534');
      } else {
        pinGrad.addColorStop(0, '#f5de9f');
        pinGrad.addColorStop(0.5, '#b68e42');
        pinGrad.addColorStop(1, '#584118');
      }
      roundRectPath(ctx, px - 12, pinY - 14, 24, 28, 5);
      ctx.fillStyle = pinGrad;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = this.activePin === idx ? HOLO_THEME.mint : 'rgba(0,0,0,0.6)';
      ctx.stroke();

      drawHoloLabel(ctx, pin.locked ? 'SET' : `P${idx + 1}`, px, botY + 26, pin.locked ? HOLO_THEME.emerald : '#d9c38c', 11);
    });

    ctx.restore();
  }
}
