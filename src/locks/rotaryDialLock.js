import { BaseLock, HOLO_THEME, clamp, drawGlowCircle, drawHoloLabel } from './baseLock.js';
import { drawBrassGear, drawMetallicKnob, drawRivet } from '../ui/metalArt.js';

function shortestAngleDiffDeg(a, b) {
  let diff = ((a - b + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

export class RotaryDialLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'rotary-dial',
      title: config.title ?? '年輪共鳴轉盤',
      requiredHands: 1,
      ...config,
    });
    this.targets = config.targets ?? [135]; // array of target angles in degrees (0..360)
    this.tolerance = config.tolerance ?? 18;
    this.holdRequired = config.holdRequired ?? 0.85;
    this.reset();
  }

  reset() {
    super.reset();
    this.currentAngle = 0; // degrees 0..360
    this.stepIndex = 0;
    this.holdTimer = 0;
    this.grabbed = false;
    this.lastHandAngle = null;
    this.lastTickBucket = 0;
    this.hint = '捏合轉盤外環並畫圓旋轉，觀察右下角聲波找出共鳴角度並穩住。';
  }

  update(dt, hands) {
    this.time += dt;
    const events = [];
    if (this.status === 'unlocked') return this.getTelemetry(events);

    const hand = hands.primary;
    const cx = 0.5;
    const cy = 0.5;

    if (hand && hand.present) {
      const dx = hand.cursor.x - cx;
      const dy = hand.cursor.y - cy;
      const dist = Math.hypot(dx, dy);
      const handAngleDeg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;

      if (!this.grabbed && hand.pinch && dist > 0.04 && dist < 0.42) {
        this.grabbed = true;
        this.lastHandAngle = handAngleDeg;
        events.push('snap');
      } else if (this.grabbed && !hand.pinch) {
        this.grabbed = false;
        this.lastHandAngle = null;
      }

      if (this.grabbed && this.lastHandAngle !== null) {
        const delta = shortestAngleDiffDeg(handAngleDeg, this.lastHandAngle);
        this.currentAngle = (this.currentAngle + delta + 360) % 360;
        this.lastHandAngle = handAngleDeg;

        const bucket = Math.floor(this.currentAngle / 15);
        if (bucket !== this.lastTickBucket) {
          this.lastTickBucket = bucket;
          events.push('tick');
        }
      }
    } else {
      this.grabbed = false;
      this.lastHandAngle = null;
    }

    const targetDeg = this.targets[this.stepIndex];
    const diff = Math.abs(shortestAngleDiffDeg(this.currentAngle, targetDeg));
    const proximity = clamp(1 - diff / 90, 0, 1);
    this.resonance = clamp(0.15 + proximity * 0.85, 0.15, 1);

    if (diff <= this.tolerance) {
      this.holdTimer += dt;
      this.tension = clamp(this.holdTimer / this.holdRequired, 0, 1);
      this.hint = '偵測到共鳴點！穩住角度不要移動…';
      if (this.holdTimer >= this.holdRequired) {
        this.stepIndex += 1;
        this.holdTimer = 0;
        if (this.stepIndex >= this.targets.length) {
          this.status = 'unlocked';
          this.progress = 1;
          this.tension = 1;
          this.resonance = 1;
          this.hint = '年輪共鳴密碼已全數吻合！';
          events.push('unlock');
        } else {
          events.push('snap');
          this.hint = `第 ${this.stepIndex} 段共鳴鎖定！繼續旋轉尋找下一段共鳴點。`;
        }
      }
    } else {
      this.holdTimer = Math.max(0, this.holdTimer - dt * 1.5);
      this.tension = clamp(this.holdTimer / this.holdRequired, 0, 1);
      this.hint = this.grabbed
        ? `旋轉中（${Math.round(this.currentAngle)}°）— 留意波形平穩發光的位置`
        : '捏合轉盤任意處並繞圓心旋轉，尋找發光共鳴點。';
    }

    if (this.status !== 'unlocked') {
      this.progress = (this.stepIndex + clamp(this.holdTimer / this.holdRequired, 0, 1)) / this.targets.length;
    }

    return this.getTelemetry(events);
  }

  render(ctx, bounds, context) {
    const cx = bounds.cx;
    const cy = bounds.cy;
    const radius = Math.min(bounds.width, bounds.height) * 0.34;
    const rad = (this.currentAngle * Math.PI) / 180;
    const targetDeg = this.targets[Math.min(this.stepIndex, this.targets.length - 1)];
    const targetRad = (targetDeg * Math.PI) / 180;
    const diff = Math.abs(shortestAngleDiffDeg(this.currentAngle, targetDeg));
    const inZone = diff <= this.tolerance;

    ctx.save();

    // Heavy toothed brass gear behind the dial that turns with the dial!
    drawBrassGear(ctx, cx, cy, radius + 20, 28, rad, 'brass');

    // Outer recessed steel housing ring
    const housingGrad = ctx.createRadialGradient(cx - radius * 0.25, cy - radius * 0.25, radius * 0.2, cx, cy, radius + 8);
    housingGrad.addColorStop(0, '#3a4641');
    housingGrad.addColorStop(0.65, '#1d2522');
    housingGrad.addColorStop(1, '#0d1210');
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
    ctx.fillStyle = housingGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(220, 190, 125, 0.45)';
    ctx.stroke();

    // 36 engraved brass degree ticks
    for (let i = 0; i < 36; i += 1) {
      const a = (i * 10 * Math.PI) / 180;
      const major = i % 3 === 0;
      const r1 = radius - (major ? 16 : 9);
      const r2 = radius + 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      ctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      ctx.strokeStyle = major ? 'rgba(243, 215, 150, 0.72)' : 'rgba(210, 225, 215, 0.28)';
      ctx.lineWidth = major ? 2 : 1;
      ctx.stroke();
    }

    // Pulse scan or sweet spot indicator arc
    if ((context.pulseActive || inZone) && this.status !== 'unlocked') {
      const tolRad = (this.tolerance * Math.PI) / 180;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 12, targetRad - tolRad, targetRad + tolRad);
      ctx.strokeStyle = inZone ? HOLO_THEME.emerald : HOLO_THEME.amber;
      ctx.shadowColor = inZone ? HOLO_THEME.emerald : HOLO_THEME.amber;
      ctx.shadowBlur = 18;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();
    }

    // Inner machined steel rotor drum
    const rotorGrad = ctx.createRadialGradient(cx - radius * 0.2, cy - radius * 0.2, 10, cx, cy, radius * 0.72);
    rotorGrad.addColorStop(0, '#46544e');
    rotorGrad.addColorStop(0.55, '#222b28');
    rotorGrad.addColorStop(1, '#121715');
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = rotorGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = inZone || this.status === 'unlocked' ? HOLO_THEME.emerald : '#a88440';
    ctx.stroke();

    // 4 rotating rivets on the drum face
    for (let i = 0; i < 4; i += 1) {
      const ra = rad + (i * Math.PI) / 2;
      drawRivet(ctx, cx + Math.cos(ra) * (radius * 0.56), cy + Math.sin(ra) * (radius * 0.56), 5, true);
    }

    // Center brass dial plate
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.36, 0, Math.PI * 2);
    ctx.fillStyle = '#131b18';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#c8a45c';
    ctx.stroke();

    // Hold lock-in arc
    if (this.holdTimer > 0 && this.status !== 'unlocked') {
      const holdFrac = clamp(this.holdTimer / this.holdRequired, 0, 1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.44, -Math.PI / 2, -Math.PI / 2 + holdFrac * Math.PI * 2);
      ctx.strokeStyle = HOLO_THEME.emerald;
      ctx.shadowColor = HOLO_THEME.emerald;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();
    }

    // Metallic brass pointer arm + knurled grip handle
    const px = cx + Math.cos(rad) * (radius * 0.86);
    const py = cy + Math.sin(rad) * (radius * 0.86);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * (radius * 0.36), cy + Math.sin(rad) * (radius * 0.36));
    ctx.lineTo(px, py);
    ctx.strokeStyle = inZone ? HOLO_THEME.emerald : '#e2c278';
    ctx.lineWidth = 4;
    ctx.stroke();

    drawMetallicKnob(ctx, px, py, 14, {
      active: this.grabbed,
      unlocked: this.status === 'unlocked' || inZone,
      brass: true,
    });

    // Step indicator lamps inside center
    const total = this.targets.length;
    for (let i = 0; i < total; i += 1) {
      const ox = cx + (i - (total - 1) / 2) * 18;
      const oy = cy + 20;
      const done = i < this.stepIndex || this.status === 'unlocked';
      drawGlowCircle(
        ctx,
        ox,
        oy,
        4.5,
        done ? HOLO_THEME.emerald : 'rgba(200, 164, 92, 0.4)',
        done ? 10 : 0,
        1.5,
        done ? HOLO_THEME.emerald : '#19221f',
      );
    }

    drawHoloLabel(
      ctx,
      this.status === 'unlocked' ? 'OPEN' : `${Math.round(this.currentAngle)}°`,
      cx,
      cy - 6,
      inZone ? HOLO_THEME.emerald : '#f3e5c0',
      16,
    );
    drawHoloLabel(
      ctx,
      this.grabbed ? 'TURNING DIAL' : 'PINCH & TURN',
      cx,
      cy + radius + 42,
      this.grabbed ? HOLO_THEME.emerald : '#d9c38c',
      11,
    );

    ctx.restore();
  }
}
