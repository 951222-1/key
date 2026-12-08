import { BaseLock, HOLO_THEME, clamp, drawGlowCircle, drawHoloLabel } from './baseLock.js';
import { drawMachinedTrack, drawMetallicKnob, drawBrassGear, drawRivet, roundRectPath } from '../ui/metalArt.js';

export class DualSyncLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'dual-sync',
      title: config.title ?? '雙生同步鎖',
      requiredHands: 2,
      ...config,
    });
    // mode: 'pull' (both hands pinch & pull outward simultaneously)
    //    or 'frequency' (left hand height = freq, right hand height = amp)
    this.mode = config.mode ?? 'pull';
    this.syncTolerance = config.syncTolerance ?? 0.22;
    this.targetFreq = config.targetFreq ?? 0.62;
    this.targetAmp = config.targetAmp ?? 0.58;
    this.holdRequired = config.holdRequired ?? 1.0;
    this.reset();
  }

  reset() {
    super.reset();
    this.leftVal = 0;
    this.rightVal = 0;
    this.leftGrab = false;
    this.rightGrab = false;
    this.holdTimer = 0;
    this.curFreq = 0.25;
    this.curAmp = 0.25;
    this.hint = this.mode === 'pull'
      ? '雙手同時舉起：左手捏左核、右手捏右核，同步向外拉開至外環！'
      : '雙手同時舉起：左手上下調「頻率」、右手上下調「振幅」，讓波形完全重合！';
  }

  update(dt, hands) {
    this.time += dt;
    const events = [];
    if (this.status === 'unlocked') return this.getTelemetry(events);

    const { left, right } = hands;

    if (this.mode === 'pull') {
      return this._updatePull(dt, left, right, events);
    }
    return this._updateFrequency(dt, left, right, events);
  }

  _updatePull(dt, left, right, events) {
    // Left track: x from 0.42 -> 0.16 at y = 0.5
    // Right track: x from 0.58 -> 0.84 at y = 0.5
    const leftX = 0.42 - this.leftVal * 0.26;
    const rightX = 0.58 + this.rightVal * 0.26;

    if (left.present) {
      const d = Math.hypot(left.cursor.x - leftX, left.cursor.y - 0.5);
      if (!this.leftGrab && left.pinch && d < 0.12) {
        this.leftGrab = true;
        events.push('snap');
      } else if (this.leftGrab && !left.pinch) {
        this.leftGrab = false;
      }
      if (this.leftGrab) {
        this.leftVal = clamp((0.42 - left.cursor.x) / 0.26, 0, 1);
      } else {
        this.leftVal = Math.max(0, this.leftVal - dt * 0.45);
      }
    } else {
      this.leftGrab = false;
      this.leftVal = Math.max(0, this.leftVal - dt * 0.45);
    }

    if (right.present) {
      const d = Math.hypot(right.cursor.x - rightX, right.cursor.y - 0.5);
      if (!this.rightGrab && right.pinch && d < 0.12) {
        this.rightGrab = true;
        events.push('snap');
      } else if (this.rightGrab && !right.pinch) {
        this.rightGrab = false;
      }
      if (this.rightGrab) {
        this.rightVal = clamp((right.cursor.x - 0.58) / 0.26, 0, 1);
      } else {
        this.rightVal = Math.max(0, this.rightVal - dt * 0.45);
      }
    } else {
      this.rightGrab = false;
      this.rightVal = Math.max(0, this.rightVal - dt * 0.45);
    }

    const syncDiff = Math.abs(this.leftVal - this.rightVal);
    const inSync = syncDiff <= this.syncTolerance;
    const minPull = Math.min(this.leftVal, this.rightVal);

    this.progress = minPull;
    this.resonance = clamp(1 - syncDiff * 2.2, 0.15, 1);
    this.tension = clamp((this.leftVal + this.rightVal) * 0.5, 0, 1);

    if (!left.present || !right.present) {
      this.hint = '此關需要雙手！請讓「左手」與「右手」同時進入鏡頭畫面。';
    } else if (!this.leftGrab || !this.rightGrab) {
      this.hint = '左右手分別對準兩顆核心「同時捏合」並往兩側拉開。';
    } else if (!inSync) {
      this.hint = '雙手速度不一致！請保持左右拉動幅度同步。';
      events.push('warn');
    } else if (minPull >= 0.92) {
      this.status = 'unlocked';
      this.progress = 1;
      this.leftVal = 1;
      this.rightVal = 1;
      this.resonance = 1;
      this.tension = 1;
      this.hint = '雙生核心已同步解鎖！';
      events.push('unlock');
    } else {
      this.hint = '同步良好！繼續穩定往兩側拉開至外圈光門。';
    }

    return this.getTelemetry(events);
  }

  _updateFrequency(dt, left, right, events) {
    if (left.present) {
      const target = clamp(1 - (left.cursor.y - 0.15) / 0.7, 0.05, 1);
      this.curFreq += (target - this.curFreq) * Math.min(1, dt * 8);
    }
    if (right.present) {
      const target = clamp(1 - (right.cursor.y - 0.15) / 0.7, 0.05, 1);
      this.curAmp += (target - this.curAmp) * Math.min(1, dt * 8);
    }

    const errF = Math.abs(this.curFreq - this.targetFreq);
    const errA = Math.abs(this.curAmp - this.targetAmp);
    const matched = left.present && right.present && errF < 0.11 && errA < 0.11;

    this.resonance = clamp(1 - (errF + errA) * 1.4, 0.1, 1);

    if (matched) {
      this.holdTimer += dt;
      this.tension = clamp(this.holdTimer / this.holdRequired, 0, 1);
      this.hint = '雙頻波形完全共振！保持雙手高度穩定…';
      if (this.holdTimer >= this.holdRequired) {
        this.status = 'unlocked';
        this.progress = 1;
        this.resonance = 1;
        this.tension = 1;
        this.hint = '雙頻共振鎖已解除！';
        events.push('unlock');
      }
    } else {
      this.holdTimer = Math.max(0, this.holdTimer - dt * 1.2);
      this.tension = clamp(this.holdTimer / this.holdRequired, 0, 1);
      this.hint = !left.present || !right.present
        ? '請同時舉起雙手：左手上下控制頻率、右手上下控制振幅。'
        : '微調左右手高低，讓亮綠波形與虛線目標波完全重疊。';
    }

    if (this.status !== 'unlocked') {
      this.progress = clamp(this.holdTimer / this.holdRequired, 0, 1);
    }
    return this.getTelemetry(events);
  }

  render(ctx, bounds, context) {
    if (this.mode === 'pull') {
      this._renderPull(ctx, bounds);
    } else {
      this._renderFrequency(ctx, bounds, context);
    }
  }

  _renderPull(ctx, bounds) {
    const toPx = (nx, ny) => ({
      x: bounds.left + nx * bounds.width,
      y: bounds.top + ny * bounds.height,
    });

    const lStart = toPx(0.42, 0.5);
    const lEnd = toPx(0.16, 0.5);
    const rStart = toPx(0.58, 0.5);
    const rEnd = toPx(0.84, 0.5);
    const lPos = toPx(0.42 - this.leftVal * 0.26, 0.5);
    const rPos = toPx(0.58 + this.rightVal * 0.26, 0.5);

    const syncDiff = Math.abs(this.leftVal - this.rightVal);
    const inSync = syncDiff <= this.syncTolerance;

    ctx.save();
    // Center interlocking brass gear mechanism between both bolts
    drawBrassGear(ctx, bounds.cx, bounds.cy, 44, 16, (this.leftVal + this.rightVal) * 2.2, 'brass');

    const coreColor = this.status === 'unlocked'
      ? HOLO_THEME.emerald
      : inSync
        ? '#d4af5e'
        : HOLO_THEME.coral;

    // Tension linkage rod connecting left & right pistons
    ctx.beginPath();
    ctx.moveTo(lPos.x, lPos.y);
    ctx.lineTo(rPos.x, rPos.y);
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = 6;
    ctx.stroke();

    // Machined steel tracks
    drawMachinedTrack(ctx, [lStart, lEnd], 26);
    drawMachinedTrack(ctx, [rStart, rEnd], 26);

    // Steel end-stop latches
    drawGlowCircle(ctx, lEnd.x, lEnd.y, 22, '#9db2a9', 6, 2, 'rgba(10,16,14,0.92)');
    drawGlowCircle(ctx, rEnd.x, rEnd.y, 22, '#d4af5e', 6, 2, 'rgba(10,16,14,0.92)');
    drawHoloLabel(ctx, 'L-CLAMP', lEnd.x, lEnd.y + 38, '#a6bfb5', 11);
    drawHoloLabel(ctx, 'R-CLAMP', rEnd.x, rEnd.y + 38, '#e2c278', 11);

    // Heavy knurled twin metallic handles (Left = brushed steel, Right = aged brass)
    drawMetallicKnob(ctx, lPos.x, lPos.y, 24, {
      active: this.leftGrab,
      unlocked: this.status === 'unlocked',
      brass: false,
    });
    drawHoloLabel(ctx, this.leftGrab ? '← PULL' : 'L PINCH', lPos.x, lPos.y - 36, this.leftGrab ? HOLO_THEME.emerald : '#c8d5cf', 11);

    drawMetallicKnob(ctx, rPos.x, rPos.y, 24, {
      active: this.rightGrab,
      unlocked: this.status === 'unlocked',
      brass: true,
    });
    drawHoloLabel(ctx, this.rightGrab ? 'PULL →' : 'R PINCH', rPos.x, rPos.y - 36, this.rightGrab ? HOLO_THEME.emerald : '#f3d796', 11);

    // Center sync status plate
    drawHoloLabel(
      ctx,
      this.status === 'unlocked' ? 'CLAMPS RELEASED' : inSync ? 'SYNC BALANCED' : 'SYNC DRIFT!',
      bounds.cx,
      bounds.cy - 68,
      coreColor,
      12,
    );
    ctx.restore();
  }

  _renderFrequency(ctx, bounds) {
    const w = bounds.width * 0.62;
    const h = bounds.height * 0.36;
    const x0 = bounds.cx - w / 2;
    const y0 = bounds.cy - h / 2;

    ctx.save();
    // Recessed brass-framed vintage oscilloscope glass
    roundRectPath(ctx, x0 - 8, y0 - 8, w + 16, h + 16, 10);
    ctx.fillStyle = '#252f2b';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#9d7939';
    ctx.stroke();

    ctx.fillStyle = '#071410';
    ctx.fillRect(x0, y0, w, h);
    ctx.strokeStyle = 'rgba(200, 164, 92, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x0, y0, w, h);

    drawRivet(ctx, x0 - 3, y0 - 3, 4, true);
    drawRivet(ctx, x0 + w + 3, y0 - 3, 4, true);
    drawRivet(ctx, x0 - 3, y0 + h + 3, 4, true);
    drawRivet(ctx, x0 + w + 3, y0 + h + 3, 4, true);

    // Target wave (dashed amber/mint)
    const drawWave = (freq, amp, color, dashed, lineWidth) => {
      ctx.save();
      ctx.beginPath();
      const cycles = 1.5 + freq * 4.5;
      const ampPx = (h * 0.42) * (0.2 + amp * 0.8);
      for (let i = 0; i <= 120; i += 1) {
        const t = i / 120;
        const px = x0 + t * w;
        const py = bounds.cy + Math.sin(t * Math.PI * 2 * cycles + this.time * 2.5) * ampPx;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = dashed ? 8 : 16;
      ctx.lineWidth = lineWidth;
      if (dashed) ctx.setLineDash([7, 6]);
      ctx.stroke();
      ctx.restore();
    };

    drawWave(this.targetFreq, this.targetAmp, 'rgba(251, 191, 36, 0.7)', true, 2);
    drawWave(
      this.curFreq,
      this.curAmp,
      this.resonance > 0.82 ? HOLO_THEME.emerald : HOLO_THEME.mint,
      false,
      3,
    );

    // Left (Freq) & Right (Amp) vertical gauges
    const drawGauge = (gx, val, target, label, color) => {
      ctx.strokeStyle = 'rgba(94, 234, 212, 0.25)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(gx, y0);
      ctx.lineTo(gx, y0 + h);
      ctx.stroke();

      const ty = y0 + (1 - target) * h;
      drawGlowCircle(ctx, gx, ty, 6, HOLO_THEME.amber, 8, 1.5);

      const vy = y0 + (1 - val) * h;
      drawGlowCircle(ctx, gx, vy, 10, color, 14, 2, color);
      drawHoloLabel(ctx, label, gx, y0 + h + 22, color, 11);
    };

    drawGauge(x0 - 38, this.curFreq, this.targetFreq, 'L: FREQ', HOLO_THEME.mint);
    drawGauge(x0 + w + 38, this.curAmp, this.targetAmp, 'R: AMP', HOLO_THEME.amber);

    drawHoloLabel(
      ctx,
      this.status === 'unlocked' ? 'RESONANCE LOCKED' : `MATCH ${Math.round(this.progress * 100)}%`,
      bounds.cx,
      y0 - 20,
      this.resonance > 0.82 ? HOLO_THEME.emerald : HOLO_THEME.mint,
      12,
    );
    ctx.restore();
  }
}
