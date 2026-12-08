import { BaseLock, HOLO_THEME, clamp, drawGlowCircle, drawHoloLabel } from './baseLock.js';
import { drawBrassGear, drawRivet, roundRectPath } from '../ui/metalArt.js';

function shortestAngleDiffDeg(a, b) {
  let diff = ((a - b + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

/**
 * Tactile Boss-Gate Key Insertion & Turn Lock!
 * Phase 1: Pinch the collected ornate key on the left and drag it into the center brass keyhole.
 * Phase 2: Twist the inserted key clockwise 90° to disengage the boss vault seal!
 */
export class KeyInsertLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'key-insert',
      title: config.title ?? '大關鑰匙封印',
      requiredHands: 1,
      ...config,
    });
    this.keyName = config.keyName ?? '古樹秘鑰';
    this.keyColor = config.keyColor ?? '#fbbf24';
    this.reset();
  }

  reset() {
    super.reset();
    this.phase = 'drag'; // 'drag' | 'turn'
    this.keyPos = { x: 0.23, y: 0.52 };
    this.grabbed = false;
    this.turnDeg = 0; // 0 -> 90 unlocks!
    this.lastHandAngle = null;
    this.lastTickBucket = 0;
    this.hint = `單手「捏合」抓住左側的【${this.keyName}】，拖曳插入中央黃銅鎖孔！`;
  }

  update(dt, hands) {
    this.time += dt;
    const events = [];
    if (this.status === 'unlocked') return this.getTelemetry(events);

    const hand = hands.primary;
    const hole = { x: 0.56, y: 0.52 };

    if (this.phase === 'drag') {
      if (hand && hand.present) {
        const dKey = Math.hypot(hand.cursor.x - this.keyPos.x, hand.cursor.y - this.keyPos.y);
        if (!this.grabbed && hand.pinch && dKey < 0.13) {
          this.grabbed = true;
          events.push('tick');
        } else if (this.grabbed && !hand.pinch) {
          this.grabbed = false;
        }

        if (this.grabbed) {
          this.keyPos.x += (clamp(hand.cursor.x, 0.12, 0.88) - this.keyPos.x) * Math.min(1, dt * 16);
          this.keyPos.y += (clamp(hand.cursor.y, 0.18, 0.85) - this.keyPos.y) * Math.min(1, dt * 16);

          const dHole = Math.hypot(this.keyPos.x - hole.x, this.keyPos.y - hole.y);
          this.resonance = clamp(1 - dHole * 2.2, 0.2, 1);
          this.progress = clamp((1 - dHole / 0.35) * 0.5, 0, 0.5);
          this.tension = this.progress;
          this.hint = `把【${this.keyName}】對準中央發光鎖孔插入！`;

          if (dHole < 0.08) {
            this.keyPos = { ...hole };
            this.phase = 'turn';
            this.grabbed = false;
            this.lastHandAngle = null;
            this.progress = 0.5;
            this.hint = `已插入【${this.keyName}】！捏合鑰匙柄「順時針旋轉 90°」解除大關外封！`;
            events.push('snap');
          }
        } else {
          this.hint = `單手移動食指對準【${this.keyName}】並「捏合」抓起。`;
        }
      } else {
        this.grabbed = false;
        this.hint = `請舉起任一隻手拿起【${this.keyName}】插入大關鎖孔。`;
      }
      return this.getTelemetry(events);
    }

    // Phase 2: Turn key clockwise 90 degrees
    if (hand && hand.present) {
      const dx = hand.cursor.x - hole.x;
      const dy = hand.cursor.y - hole.y;
      const dist = Math.hypot(dx, dy);
      const handDeg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;

      if (!this.grabbed && hand.pinch && dist < 0.28) {
        this.grabbed = true;
        this.lastHandAngle = handDeg;
        events.push('tick');
      } else if (this.grabbed && !hand.pinch) {
        this.grabbed = false;
        this.lastHandAngle = null;
      }

      if (this.grabbed && this.lastHandAngle !== null) {
        const delta = shortestAngleDiffDeg(handDeg, this.lastHandAngle);
        this.lastHandAngle = handDeg;
        // Also allow simple rightward/downward drag twist if cursor is very close to center
        const effectiveDelta = dist < 0.04 ? Math.max(0, dx * 45) : delta;
        this.turnDeg = clamp(this.turnDeg + effectiveDelta, 0, 95);
        const bucket = Math.floor(this.turnDeg / 18);
        if (bucket !== this.lastTickBucket) {
          this.lastTickBucket = bucket;
          events.push('tick');
        }
      }
    } else {
      this.grabbed = false;
      this.lastHandAngle = null;
    }

    const frac = clamp(this.turnDeg / 90, 0, 1);
    this.progress = 0.5 + frac * 0.5;
    this.tension = this.progress;
    this.resonance = clamp(0.55 + frac * 0.45, 0.55, 1);

    if (this.turnDeg >= 84) {
      this.turnDeg = 90;
      this.status = 'unlocked';
      this.progress = 1;
      this.tension = 1;
      this.resonance = 1;
      this.hint = `【${this.keyName}】轉動完畢！大關石門外封已打開！`;
      events.push('unlock');
    } else {
      this.hint = this.grabbed
        ? `順時針轉動中（${Math.round(this.turnDeg)}° / 90°）…`
        : `捏住鎖孔旁的鑰匙柄，順時針繞圓轉動 90°！`;
    }

    return this.getTelemetry(events);
  }

  _drawOrnateKey(ctx, x, y, angleRad, scale = 1, active = false) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angleRad);
    ctx.scale(scale, scale);

    ctx.shadowColor = this.keyColor;
    ctx.shadowBlur = active ? 22 : 12;

    // Ornate key bow (circular ring handle with emerald gem)
    ctx.beginPath();
    ctx.arc(-34, 0, 19, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = this.keyColor;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-34, 0, 7, 0, Math.PI * 2);
    ctx.fillStyle = HOLO_THEME.emerald;
    ctx.fill();

    // Key shaft
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(42, 0);
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#f3d796';
    ctx.stroke();

    // Key bit teeth
    ctx.beginPath();
    ctx.moveTo(24, 2);
    ctx.lineTo(24, 15);
    ctx.moveTo(35, 2);
    ctx.lineTo(35, 18);
    ctx.lineWidth = 5;
    ctx.strokeStyle = this.keyColor;
    ctx.stroke();

    ctx.restore();
  }

  render(ctx, bounds, context) {
    const toPx = (nx, ny) => ({
      x: bounds.left + nx * bounds.width,
      y: bounds.top + ny * bounds.height,
    });

    const hole = toPx(0.56, 0.52);
    const keyPt = toPx(this.keyPos.x, this.keyPos.y);
    const rotRad = (this.turnDeg * Math.PI) / 180;

    ctx.save();

    // Heavy Boss Vault Keyhole Plate
    drawBrassGear(ctx, hole.x, hole.y, 74, 20, rotRad, 'brass');

    const grad = ctx.createRadialGradient(hole.x - 16, hole.y - 16, 8, hole.x, hole.y, 58);
    grad.addColorStop(0, '#3e4b45');
    grad.addColorStop(0.65, '#1d2522');
    grad.addColorStop(1, '#0c110f');
    ctx.beginPath();
    ctx.arc(hole.x, hole.y, 56, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = this.status === 'unlocked' ? HOLO_THEME.emerald : this.keyColor;
    ctx.stroke();

    // Rotating inner keyhole cylinder
    ctx.save();
    ctx.translate(hole.x, hole.y);
    ctx.rotate(rotRad);
    ctx.beginPath();
    ctx.arc(0, -10, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#060a08';
    ctx.fill();
    roundRectPath(ctx, -6, -6, 12, 34, 4);
    ctx.fillStyle = '#060a08';
    ctx.fill();
    ctx.strokeStyle = this.phase === 'turn' || context.pulseActive ? HOLO_THEME.emerald : 'rgba(243, 215, 150, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      drawRivet(ctx, hole.x + Math.cos(a) * 44, hole.y + Math.sin(a) * 44, 4.5, true);
    }

    if (this.phase === 'drag') {
      // Guide dashed arrow from key to keyhole
      ctx.beginPath();
      ctx.moveTo(keyPt.x + 48, keyPt.y);
      ctx.lineTo(hole.x - 62, hole.y);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      this._drawOrnateKey(ctx, keyPt.x, keyPt.y, 0, 1.05, this.grabbed);
      drawHoloLabel(ctx, this.keyName, keyPt.x - 10, keyPt.y + 42, this.keyColor, 11);
      drawHoloLabel(ctx, 'INSERT KEY', hole.x, hole.y + 84, HOLO_THEME.mint, 11);
    } else {
      // Turn phase: progress arc + inserted key handle rotating clockwise!
      const frac = clamp(this.turnDeg / 90, 0, 1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(hole.x, hole.y, 68, -Math.PI / 2, -Math.PI / 2 + frac * (Math.PI / 2));
      ctx.strokeStyle = HOLO_THEME.emerald;
      ctx.shadowColor = HOLO_THEME.emerald;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();

      // Inserted key bow sticking outward for twisting
      this._drawOrnateKey(ctx, hole.x, hole.y, rotRad - Math.PI / 2, 0.95, this.grabbed);
      drawGlowCircle(
        ctx,
        hole.x + Math.cos(rotRad - Math.PI / 2) * 58,
        hole.y + Math.sin(rotRad - Math.PI / 2) * 58,
        10,
        HOLO_THEME.emerald,
        12,
        2,
      );
      drawHoloLabel(
        ctx,
        this.status === 'unlocked' ? 'SEAL BROKEN' : `↻ 順時針旋轉 ${Math.round(this.turnDeg)}° / 90°`,
        hole.x,
        hole.y + 88,
        this.status === 'unlocked' ? HOLO_THEME.emerald : '#f3d796',
        12,
      );
    }

    ctx.restore();
  }
}
