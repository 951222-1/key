import { BaseLock, HOLO_THEME, clamp, drawGlowCircle, drawHoloLabel } from './baseLock.js';
import { drawRivet, roundRectPath } from '../ui/metalArt.js';

const RUNE_GLYPHS = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ', 'Ⅶ', 'Ⅷ', 'Ⅸ'];

export class RuneKeypadLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'rune-keypad',
      title: config.title ?? '黃銅符文密碼盤',
      requiredHands: 1,
      ...config,
    });
    // Sequence of key indices 0..8
    this.sequence = config.sequence ?? [0, 4, 8];
    this.reset();
  }

  reset() {
    super.reset();
    this.inputIndex = 0;
    this.mode = 'showing'; // 'showing' | 'input' | 'error'
    this.showTimer = 0;
    this.errorTimer = 0;
    this.pressedKey = -1;
    this.hoverKey = -1;
    this.wasPinching = false;
    this.hint = '請記住依序亮起綠光的黃銅符文按鍵…';
  }

  _getKeyCenter(index) {
    const col = index % 3;
    const row = Math.floor(index / 3);
    return {
      x: 0.30 + col * 0.20,
      y: 0.32 + row * 0.19,
    };
  }

  _triggerReplay() {
    if (this.status === 'unlocked') return;
    this.mode = 'showing';
    this.showTimer = 0;
    this.inputIndex = 0;
    this.hint = '重播密碼順序中，請仔細記憶亮燈按鍵…';
  }

  update(dt, hands, context = {}) {
    this.time += dt;
    const events = [];
    if (this.status === 'unlocked') return this.getTelemetry(events);

    // Clicking PULSE replays the cipher light sequence!
    if (context.pulseActive && this.mode === 'input' && this.inputIndex === 0) {
      this._triggerReplay();
    }

    if (this.mode === 'showing') {
      const stepDur = 0.72;
      const prevStep = Math.floor(this.showTimer / stepDur);
      this.showTimer += dt;
      const curStep = Math.floor(this.showTimer / stepDur);
      if (curStep !== prevStep && curStep < this.sequence.length) {
        events.push('tick');
      }
      this.resonance = 0.55;
      this.tension = clamp(this.showTimer / (this.sequence.length * stepDur), 0, 1);
      if (this.showTimer >= this.sequence.length * stepDur + 0.35) {
        this.mode = 'input';
        this.hint = `輪到你了！移動食指對準黃銅按鍵並「捏合」按下（進度 0/${this.sequence.length}）。`;
      }
      return this.getTelemetry(events);
    }

    if (this.mode === 'error') {
      this.errorTimer -= dt;
      this.resonance = 0.12;
      if (this.errorTimer <= 0) {
        this._triggerReplay();
      }
      return this.getTelemetry(events);
    }

    // Input mode
    const hand = hands.primary;
    this.hoverKey = -1;
    let hoverReplay = false;

    if (hand && hand.present) {
      // Check 9 keys
      for (let i = 0; i < 9; i += 1) {
        const c = this._getKeyCenter(i);
        if (Math.hypot(hand.cursor.x - c.x, hand.cursor.y - c.y) < 0.082) {
          this.hoverKey = i;
          break;
        }
      }
      // Check bottom REPLAY brass button at (0.5, 0.85)
      if (Math.hypot(hand.cursor.x - 0.5, hand.cursor.y - 0.85) < 0.085) {
        hoverReplay = true;
      }

      const justPressed = hand.pinch && !this.wasPinching;
      this.wasPinching = hand.pinch;

      if (justPressed) {
        if (hoverReplay) {
          events.push('tick');
          this._triggerReplay();
          return this.getTelemetry(events);
        }
        if (this.hoverKey !== -1) {
          this.pressedKey = this.hoverKey;
          const expected = this.sequence[this.inputIndex];
          if (this.hoverKey === expected) {
            this.inputIndex += 1;
            this.progress = this.inputIndex / this.sequence.length;
            this.tension = this.progress;
            this.resonance = clamp(0.45 + this.progress * 0.55, 0, 1);
            if (this.inputIndex >= this.sequence.length) {
              this.status = 'unlocked';
              this.progress = 1;
              this.tension = 1;
              this.resonance = 1;
              this.hint = '黃銅符文密碼全數驗證通過！';
              events.push('unlock');
            } else {
              events.push('snap');
              this.hint = `正確！請繼續按下第 ${this.inputIndex + 1} 枚符文鍵（${this.inputIndex}/${this.sequence.length}）。`;
            }
          } else {
            this.mode = 'error';
            this.errorTimer = 0.85;
            this.inputIndex = 0;
            this.progress = 0;
            this.tension = 0;
            this.hint = '密碼錯誤！繼電器重置中，即將重新顯示順序…';
            events.push('warn');
          }
        }
      }
      if (!hand.pinch) this.pressedKey = -1;
    } else {
      this.wasPinching = false;
      this.pressedKey = -1;
      this.hint = '請將任一隻手舉入畫面，移動食指並捏合按下對應的黃銅鍵。';
    }

    return this.getTelemetry(events);
  }

  render(ctx, bounds, context) {
    const toPx = (nx, ny) => ({
      x: bounds.left + nx * bounds.width,
      y: bounds.top + ny * bounds.height,
    });

    const stepDur = 0.72;
    let showingKey = -1;
    if (this.mode === 'showing') {
      const idx = Math.floor(this.showTimer / stepDur);
      const localT = (this.showTimer % stepDur) / stepDur;
      if (idx < this.sequence.length && localT < 0.76) {
        showingKey = this.sequence[idx];
      }
    }

    // Pulse scan briefly hints the next expected key
    const pulseHintKey =
      context.pulseActive && this.mode === 'input' ? this.sequence[this.inputIndex] : -1;

    ctx.save();

    // Recessed dark iron keypad frame
    const tl = toPx(0.18, 0.21);
    const br = toPx(0.82, 0.78);
    roundRectPath(ctx, tl.x, tl.y, br.x - tl.x, br.y - tl.y, 12);
    ctx.fillStyle = 'rgba(7, 13, 11, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(180, 148, 86, 0.45)';
    ctx.stroke();

    // Sequence progress lamps along top of keypad frame
    for (let i = 0; i < this.sequence.length; i += 1) {
      const lx = bounds.cx + (i - (this.sequence.length - 1) / 2) * 24;
      const ly = tl.y - 12;
      const done = i < this.inputIndex || this.status === 'unlocked';
      const activeShow = this.mode === 'showing' && Math.floor(this.showTimer / stepDur) === i;
      const color = this.mode === 'error'
        ? HOLO_THEME.coral
        : done
          ? HOLO_THEME.emerald
          : activeShow
            ? HOLO_THEME.amber
            : 'rgba(180, 155, 100, 0.35)';
      drawGlowCircle(ctx, lx, ly, 5.5, color, done || activeShow ? 12 : 0, 1.5, done || activeShow ? color : '#121a17');
    }

    // 3x3 heavy riveted brass keys
    const keyW = bounds.width * 0.145;
    const keyH = bounds.height * 0.135;

    for (let i = 0; i < 9; i += 1) {
      const c = this._getKeyCenter(i);
      const p = toPx(c.x, c.y);
      const isLit = i === showingKey || i === pulseHintKey;
      const isHover = i === this.hoverKey && this.mode === 'input';
      const isPressed = i === this.pressedKey;
      const isDone = this.status === 'unlocked' && this.sequence.includes(i);
      const isErr = this.mode === 'error';

      const yOff = isPressed ? 3 : 0;
      const kx = p.x - keyW / 2;
      const ky = p.y - keyH / 2 + yOff;

      // Cast shadow
      if (!isPressed) {
        roundRectPath(ctx, kx, ky + 4, keyW, keyH, 8);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fill();
      }

      // Metallic brass keycap
      roundRectPath(ctx, kx, ky, keyW, keyH, 8);
      const grad = ctx.createLinearGradient(kx, ky, kx + keyW, ky + keyH);
      if (isErr) {
        grad.addColorStop(0, '#5a1f28');
        grad.addColorStop(1, '#2a0e13');
      } else if (isLit || isDone) {
        grad.addColorStop(0, '#1e5b3a');
        grad.addColorStop(1, '#0e2d1d');
      } else {
        grad.addColorStop(0, '#4a4332');
        grad.addColorStop(0.5, '#2b281f');
        grad.addColorStop(1, '#1a1914');
      }
      ctx.fillStyle = grad;
      ctx.fill();

      const borderColor = isErr
        ? HOLO_THEME.coral
        : isLit || isDone
          ? HOLO_THEME.emerald
          : isHover
            ? HOLO_THEME.amber
            : 'rgba(195, 160, 92, 0.52)';
      ctx.lineWidth = isLit || isHover ? 2.5 : 1.5;
      ctx.strokeStyle = borderColor;
      if (isLit || isDone) {
        ctx.shadowColor = HOLO_THEME.emerald;
        ctx.shadowBlur = 18;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Tiny corner rivets
      drawRivet(ctx, kx + 7, ky + 7, 2.5, true);
      drawRivet(ctx, kx + keyW - 7, ky + keyH - 7, 2.5, true);

      // Engraved Roman numeral glyph
      drawHoloLabel(
        ctx,
        RUNE_GLYPHS[i],
        p.x,
        p.y + yOff,
        isLit || isDone ? '#bbf7d0' : isHover ? '#fef3c7' : '#d8c394',
        16,
      );
    }

    // Bottom REPLAY mechanical toggle button
    const rep = toPx(0.5, 0.85);
    roundRectPath(ctx, rep.x - 58, rep.y - 15, 116, 30, 15);
    ctx.fillStyle = 'rgba(20, 32, 26, 0.9)';
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = this.mode === 'showing' ? HOLO_THEME.emerald : '#a88440';
    ctx.stroke();
    drawHoloLabel(
      ctx,
      this.mode === 'showing' ? 'PLAYING…' : '↻ REPLAY',
      rep.x,
      rep.y,
      this.mode === 'showing' ? HOLO_THEME.emerald : '#f3d796',
      11,
    );

    ctx.restore();
  }
}
