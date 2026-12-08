import { BaseLock, HOLO_THEME, clamp, drawGlowCircle, drawHoloLabel } from './baseLock.js';
import { drawRivet, roundRectPath } from '../ui/metalArt.js';

/**
 * Final Sanctum (B3) Oscilloscope Ending Choice Lock!
 * Left hand height = Frequency (0..1), Right hand height = Amplitude (0..1).
 * Players physically tune the Emerald Clockwork Heart into one of 3 endings:
 * - Ending A (overload): Push BOTH hands HIGH (freq > 0.78 & amp > 0.78) -> Maximum Power Reboot
 * - Ending B (sleep):    Push BOTH hands LOW  (freq < 0.22 & amp < 0.22) -> Complete Hibernation
 * - Ending C (symbiosis, True Ending): ONLY available with 'old-watch' and 'resonance-wedge'!
 *   The wedge stabilizes the watch's hidden waveform for the final tuning.
 */
export class HeartFinaleLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'heart-finale',
      title: config.title ?? '翡翠齒輪心臟：最終頻率抉擇',
      requiredHands: 2,
      ...config,
    });
    this.targetFreq = 0.54;
    this.targetAmp = 0.58;
    this.holdRequired = 1.25;
    this.reset();
  }

  reset() {
    super.reset();
    this.curFreq = 0.45;
    this.curAmp = 0.45;
    this.holdTimer = 0;
    this.activeChoice = null; // 'A' | 'B' | 'C'
    this.chosenEnding = null;
    this.hasWatch = false;
    this.hasResonanceWedge = false;
    this.hint = '舉起雙手調整心臟輸出頻率與振幅，決定森林與村莊的命運！';
  }

  update(dt, hands, context = {}) {
    this.time += dt;
    const events = [];
    if (this.status === 'unlocked') return this.getTelemetry(events);

    this.hasWatch = Boolean(context.tools?.has('old-watch'));
    this.hasResonanceWedge = Boolean(context.tools?.has('resonance-wedge'));
    const { left, right } = hands;

    if (left.present) {
      const target = clamp(1 - (left.cursor.y - 0.14) / 0.72, 0.02, 0.98);
      this.curFreq += (target - this.curFreq) * Math.min(1, dt * 8);
    }
    if (right.present) {
      const target = clamp(1 - (right.cursor.y - 0.14) / 0.72, 0.02, 0.98);
      this.curAmp += (target - this.curAmp) * Math.min(1, dt * 8);
    }

    // Determine which ending zone the player is currently tuning into
    let zone = null;
    if (left.present && right.present) {
      const isSymbiosis =
        this.hasWatch &&
        this.hasResonanceWedge &&
        Math.abs(this.curFreq - this.targetFreq) < 0.11 &&
        Math.abs(this.curAmp - this.targetAmp) < 0.11;
      const isOverload = this.curFreq > 0.77 && this.curAmp > 0.77;
      const isSleep = this.curFreq < 0.23 && this.curAmp < 0.23;

      if (isSymbiosis) zone = 'C';
      else if (isOverload) zone = 'A';
      else if (isSleep) zone = 'B';
    }

    if (zone) {
      if (zone !== this.activeChoice) {
        this.activeChoice = zone;
        this.holdTimer = 0;
        events.push('tick');
      }
      this.holdTimer += dt;
      this.tension = clamp(this.holdTimer / this.holdRequired, 0, 1);
      this.resonance = zone === 'C' ? 0.96 : zone === 'B' ? 0.75 : 0.35;

      if (zone === 'C') {
        this.hint = '✨ 鎖定【隱藏共生波形】！穩住雙手，機械與森林即將達成完美共生…';
      } else if (zone === 'A') {
        this.hint = '🔥 鎖定【最大功率重啟（結局 A）】！穩住雙手將強行重啟核心供應村莊…';
      } else {
        this.hint = '🌿 鎖定【徹底歸零休眠（結局 B）】！穩住雙手將永久封存機械守護森林…';
      }

      if (this.holdTimer >= this.holdRequired) {
        this.chosenEnding = zone;
        this.status = 'unlocked';
        this.progress = 1;
        this.tension = 1;
        this.resonance = 1;
        events.push('unlock');
      }
    } else {
      this.activeChoice = null;
      this.holdTimer = Math.max(0, this.holdTimer - dt * 1.4);
      this.tension = clamp(this.holdTimer / this.holdRequired, 0, 1);
      this.resonance = 0.4;

      if (!left.present || !right.present) {
        this.hint = '請同時舉起雙手：左手高度＝頻率、右手高度＝振幅，決定心臟命運！';
      } else if (this.hasWatch && this.hasResonanceWedge) {
        this.hint = 'SYLVA 已投射懷錶【隱藏共生波形】！對齊中央翠金虛線＝真結局｜全高＝強行重啟｜全低＝徹底休眠';
      } else if (this.hasWatch) {
        this.hint = '懷錶拓印記錄了共生波形，但仍需要根系共鳴楔穩定訊號；回第三區暗廊死路尋找楔子。';
      } else {
        this.hint = '無法算出平衡點… 雙手舉高＝最大功率重啟（救村莊）｜雙手壓低＝徹底歸零休眠（護森林）';
      }
    }

    if (this.status !== 'unlocked') {
      this.progress = clamp(this.holdTimer / this.holdRequired, 0, 1);
    }

    return {
      ...this.getTelemetry(events),
      chosenEnding: this.chosenEnding,
    };
  }

  render(ctx, bounds) {
    const w = bounds.width * 0.64;
    const h = bounds.height * 0.42;
    const x0 = bounds.cx - w / 2;
    const y0 = bounds.cy - h / 2 - 6;

    ctx.save();

    // Heavy brass-framed vintage oscilloscope casing
    roundRectPath(ctx, x0 - 10, y0 - 10, w + 20, h + 20, 12);
    ctx.fillStyle = '#252f2b';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = this.activeChoice === 'A'
      ? HOLO_THEME.coral
      : this.activeChoice === 'C'
        ? HOLO_THEME.emerald
        : '#a88440';
    ctx.stroke();

    ctx.fillStyle = '#06120e';
    ctx.fillRect(x0, y0, w, h);

    // Top Overload Zone Band (Ending A) & Bottom Sleep Zone Band (Ending B)
    ctx.fillStyle = this.activeChoice === 'A' ? 'rgba(251, 113, 133, 0.22)' : 'rgba(251, 113, 133, 0.08)';
    ctx.fillRect(x0, y0, w, h * 0.22);
    drawHoloLabel(ctx, '▲ 過載重啟（村莊路線・高頻高幅）', bounds.cx, y0 + 14, '#fda4af', 10);

    ctx.fillStyle = this.activeChoice === 'B' ? 'rgba(94, 234, 212, 0.22)' : 'rgba(94, 234, 212, 0.08)';
    ctx.fillRect(x0, y0 + h * 0.78, w, h * 0.22);
    drawHoloLabel(ctx, '▼ 歸零休眠（森林路線・低頻低幅）', bounds.cx, y0 + h - 12, '#99f6e4', 10);

    const drawWave = (freq, amp, color, dashed, lineWidth) => {
      ctx.save();
      ctx.beginPath();
      const cycles = 1.2 + freq * 5.2;
      const ampPx = h * 0.36 * (0.08 + amp * 0.92);
      for (let i = 0; i <= 120; i += 1) {
        const t = i / 120;
        const px = x0 + t * w;
        const py = y0 + h * 0.5 + Math.sin(t * Math.PI * 2 * cycles + this.time * (1.8 + freq * 4)) * ampPx;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = color;
      ctx.shadowColor = color;
      ctx.shadowBlur = dashed ? 10 : 16;
      ctx.lineWidth = lineWidth;
      if (dashed) ctx.setLineDash([7, 6]);
      ctx.stroke();
      ctx.restore();
    };

    // If player found the Pocket Watch, SYLVA projects the Hidden Symbiosis Waveform!
    if (this.hasWatch && this.hasResonanceWedge) {
      drawWave(this.targetFreq, this.targetAmp, 'rgba(251, 191, 36, 0.85)', true, 2.5);
    }

    const liveColor = this.activeChoice === 'A'
      ? HOLO_THEME.coral
      : this.activeChoice === 'C'
        ? HOLO_THEME.emerald
        : this.activeChoice === 'B'
          ? '#6ee7b7'
          : HOLO_THEME.mint;
    drawWave(this.curFreq, this.curAmp, liveColor, false, 3.2);

    // Side vertical gauges (L: FREQ, R: AMP)
    const drawGauge = (gx, val, target, label, color) => {
      ctx.strokeStyle = 'rgba(200, 164, 92, 0.32)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(gx, y0);
      ctx.lineTo(gx, y0 + h);
      ctx.stroke();

      if (this.hasWatch && this.hasResonanceWedge) {
        const ty = y0 + (1 - target) * h;
        drawGlowCircle(ctx, gx, ty, 6, HOLO_THEME.amber, 10, 1.5);
      }
      const vy = y0 + (1 - val) * h;
      drawGlowCircle(ctx, gx, vy, 10, color, 14, 2, color);
      drawHoloLabel(ctx, label, gx, y0 + h + 22, color, 10);
    };

    drawGauge(x0 - 34, this.curFreq, this.targetFreq, 'L: FREQ', HOLO_THEME.mint);
    drawGauge(x0 + w + 34, this.curAmp, this.targetAmp, 'R: AMP', HOLO_THEME.amber);

    drawRivet(ctx, x0 - 4, y0 - 4, 4, true);
    drawRivet(ctx, x0 + w + 4, y0 - 4, 4, true);
    drawRivet(ctx, x0 - 4, y0 + h + 4, 4, true);
    drawRivet(ctx, x0 + w + 4, y0 + h + 4, 4, true);

    // Choice hold lock-in progress bar beneath oscilloscope
    const barY = y0 + h + 46;
    const barW = w * 0.72;
    const bx = bounds.cx - barW / 2;
    roundRectPath(ctx, bx, barY, barW, 10, 5);
    ctx.fillStyle = 'rgba(10, 24, 19, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    if (this.progress > 0) {
      roundRectPath(ctx, bx + 1, barY + 1, Math.max(8, (barW - 2) * this.progress), 8, 4);
      ctx.fillStyle = liveColor;
      ctx.fill();
    }

    const statusLabel = this.activeChoice === 'C'
      ? `✨ 翠綠共生鎖定中 ${Math.round(this.progress * 100)}%`
      : this.activeChoice === 'A'
        ? `🔥 過載重啟鎖定中 ${Math.round(this.progress * 100)}%`
        : this.activeChoice === 'B'
          ? `🌿 歸零休眠鎖定中 ${Math.round(this.progress * 100)}%`
          : this.hasWatch && this.hasResonanceWedge
            ? '懷錶共生波形已投射 — 自由選擇心臟命運'
            : this.hasWatch
              ? '懷錶刻紋已記錄 — 尚缺根系共鳴楔，無法投射真結局波形'
              : '雙手全高＝過載重啟 ｜ 雙手全低＝歸零休眠';
    drawHoloLabel(ctx, statusLabel, bounds.cx, barY + 26, liveColor, 11);

    ctx.restore();
  }
}
