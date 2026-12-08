import { HOLO_THEME, drawGlowCircle, drawHoloLabel } from '../locks/baseLock.js';
import { HAND_CONNECTIONS } from '../vision/handTracker.js';
import { drawMetalPlate, drawBrassGear, drawOrganicVine } from './metalArt.js';

export class StageRenderer {
  constructor(mainCanvas, camCanvas, waveCanvas) {
    this.mainCanvas = mainCanvas;
    this.mainCtx = mainCanvas.getContext('2d');
    this.camCanvas = camCanvas;
    this.camCtx = camCanvas.getContext('2d');
    this.waveCanvas = waveCanvas;
    this.waveCtx = waveCanvas.getContext('2d');

    this.time = 0;
    this.pulseWaveRadius = 0;
    this.spores = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 1 + Math.random() * 2.2,
      vx: (Math.random() - 0.5) * 0.012,
      vy: -0.006 - Math.random() * 0.014,
      phase: Math.random() * Math.PI * 2,
      gold: Math.random() > 0.72,
    }));
    this.bursts = [];
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.mainCanvas.width = Math.round(w * dpr);
    this.mainCanvas.height = Math.round(h * dpr);
    this.mainCanvas.style.width = `${w}px`;
    this.mainCanvas.style.height = `${h}px`;
    this.mainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const camRect = this.camCanvas.getBoundingClientRect();
    if (camRect.width > 0 && camRect.height > 0) {
      this.camCanvas.width = Math.round(camRect.width * dpr);
      this.camCanvas.height = Math.round(camRect.height * dpr);
      this.camCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    const waveRect = this.waveCanvas.getBoundingClientRect();
    if (waveRect.width > 0 && waveRect.height > 0) {
      this.waveCanvas.width = Math.round(waveRect.width * dpr);
      this.waveCanvas.height = Math.round(waveRect.height * dpr);
      this.waveCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  getLockBounds() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Leave comfortable margin for top terminal and bottom-right Hand Cam widget
    const compact = w < 900;
    const size = compact
      ? Math.min(w * 0.66, h * 0.52, 460)
      : Math.min(w * 0.58, h * 0.66, 580);
    const cy = compact ? h * 0.44 : h * 0.5;
    const cx = compact ? w * 0.46 : w * 0.5;
    return {
      cx,
      cy,
      width: size,
      height: size,
      left: cx - size * 0.5,
      top: cy - size * 0.5,
    };
  }

  triggerBurst(color = HOLO_THEME.emerald) {
    const bounds = this.getLockBounds();
    for (let i = 0; i < 36; i += 1) {
      const ang = (Math.PI * 2 * i) / 36 + Math.random() * 0.2;
      const speed = 90 + Math.random() * 210;
      this.bursts.push({
        x: bounds.cx,
        y: bounds.cy,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        life: 1,
        color: i % 3 === 0 ? HOLO_THEME.amber : color,
      });
    }
  }

  triggerPulseWave() {
    this.pulseWaveRadius = 1;
  }

  renderMain(dt, stageManager, hands) {
    this.time += dt;
    const ctx = this.mainCtx;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const bounds = this.getLockBounds();

    ctx.clearRect(0, 0, w, h);

    // 1. Translucent dark misty forest backdrop so the 3D scene softly bleeds behind the metal lock
    const bgGrad = ctx.createRadialGradient(bounds.cx, bounds.cy, 40, bounds.cx, bounds.cy, Math.max(w, h) * 0.72);
    bgGrad.addColorStop(0, 'rgba(12, 26, 20, 0.80)');
    bgGrad.addColorStop(0.5, 'rgba(6, 14, 11, 0.88)');
    bgGrad.addColorStop(1, 'rgba(2, 6, 5, 0.94)');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // 2. Heavy weathered mechanical lock chassis plate + background gears
    const platePadX = bounds.width * 0.04;
    const platePadY = bounds.height * 0.08;
    const px = bounds.left + platePadX;
    const py = bounds.top + platePadY;
    const pw = bounds.width - platePadX * 2;
    const ph = bounds.height - platePadY * 2;

    // Subtle slowly meshing gears peeking from behind the lock chassis
    drawBrassGear(ctx, px + 16, py + ph - 12, 46, 14, this.time * 0.18, 'steel');
    drawBrassGear(ctx, px + pw - 14, py + 18, 52, 16, -this.time * 0.14, 'brass');

    // Main brushed gunmetal & brass-riveted mechanical lock housing
    drawMetalPlate(ctx, px, py, pw, ph, 18);

    // 3. Drifting forest fireflies / spores
    for (const s of this.spores) {
      s.x = (s.x + s.vx * dt + 1) % 1;
      s.y = (s.y + s.vy * dt + 1) % 1;
      const alpha = 0.22 + 0.45 * (0.5 + 0.5 * Math.sin(this.time * 2.1 + s.phase));
      ctx.save();
      ctx.fillStyle = s.gold
        ? `rgba(251, 191, 36, ${alpha})`
        : `rgba(134, 239, 172, ${alpha})`;
      ctx.shadowColor = s.gold ? HOLO_THEME.amber : HOLO_THEME.emerald;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 4. Expanding PULSE scan ring
    if (this.pulseWaveRadius > 0) {
      this.pulseWaveRadius += dt * 420;
      const maxR = Math.max(w, h) * 0.55;
      const alpha = Math.max(0, 1 - this.pulseWaveRadius / maxR);
      if (alpha <= 0) {
        this.pulseWaveRadius = 0;
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.arc(bounds.cx, bounds.cy, this.pulseWaveRadius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(74, 222, 128, ${alpha * 0.7})`;
        ctx.shadowColor = HOLO_THEME.emerald;
        ctx.shadowBlur = 20;
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
    }

    // 5. Render active mechanical lock mechanism
    const lock = stageManager.activeLock;
    if (lock) {
      const layerCount = stageManager.modules.length;
      const layerIdx = stageManager.activeModuleIndex + 1;
      const headerY = py + 24;
      drawHoloLabel(
        ctx,
        layerCount > 1 ? `LAYER ${layerIdx}/${layerCount} · ${lock.title}` : lock.title,
        bounds.cx,
        headerY,
        '#d9c38c',
        13,
      );

      lock.render(ctx, bounds, {
        pulseActive: stageManager.pulseActive,
        time: this.time,
      });
    }

    // 5b. Overgrown creeping forest vines framing the metal chassis corners
    const sway = this.time * 1.1;
    drawOrganicVine(
      ctx,
      [
        { x: px - 22, y: py + ph * 0.28 },
        { x: px + 14, y: py + ph * 0.16 },
        { x: px + pw * 0.16, y: py + 12 },
        { x: px + pw * 0.28, y: py - 8 },
      ],
      { thickness: 5.5, leafSize: 12, sway },
    );
    drawOrganicVine(
      ctx,
      [
        { x: px + pw + 24, y: py + ph * 0.72 },
        { x: px + pw - 18, y: py + ph * 0.84 },
        { x: px + pw * 0.82, y: py + ph - 10 },
        { x: px + pw * 0.68, y: py + ph + 12 },
      ],
      { thickness: 5, leafSize: 11, sway: sway + 1.7 },
    );
    drawOrganicVine(
      ctx,
      [
        { x: px - 14, y: py + ph * 0.88 },
        { x: px + pw * 0.08, y: py + ph - 8 },
        { x: px + pw * 0.19, y: py + ph + 10 },
      ],
      { thickness: 4, leafSize: 9, sway: sway + 3.1 },
    );

    // 6. Render holographic hand cursors mapped onto lock bounds
    this._renderHandCursor(ctx, hands.left, bounds, HOLO_THEME.mint, 'L');
    this._renderHandCursor(ctx, hands.right, bounds, HOLO_THEME.amber, 'R');

    // 7. Celebration particle bursts
    for (let i = this.bursts.length - 1; i >= 0; i -= 1) {
      const p = this.bursts[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy *= 0.96;
      p.life -= dt * 1.1;
      if (p.life <= 0) {
        this.bursts.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.globalAlpha = p.life;
      drawGlowCircle(ctx, p.x, p.y, 3.5, p.color, 12, 0, p.color);
      ctx.restore();
    }
  }

  _renderHandCursor(ctx, hand, bounds, color, tag) {
    if (!hand || !hand.present) return;
    const x = bounds.left + hand.cursor.x * bounds.width;
    const y = bounds.top + hand.cursor.y * bounds.height;

    const r = hand.pinch ? 13 : hand.fist ? 18 : 16;
    const activeColor = hand.pinch || hand.fist ? HOLO_THEME.emerald : color;

    drawGlowCircle(
      ctx,
      x,
      y,
      r,
      activeColor,
      18,
      2,
      hand.pinch ? 'rgba(74, 222, 128, 0.25)' : 'rgba(5, 16, 12, 0.35)',
    );
    drawGlowCircle(ctx, x, y, 3.5, activeColor, 8, 0, activeColor);
    drawHoloLabel(ctx, `${tag}·${hand.gestureLabel}`, x, y - r - 12, activeColor, 10);
  }

  renderHandCam(hands, highlightIndexFingers = false) {
    const ctx = this.camCtx;
    const rect = this.camCanvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w <= 0 || h <= 0) return;

    ctx.clearRect(0, 0, w, h);

    const drawSkeleton = (hand, color) => {
      if (!hand?.present || !hand.landmarks) return;
      const pts = hand.landmarks.map((lm) => ({ x: lm.x * w, y: lm.y * h }));

      ctx.save();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = highlightIndexFingers ? 'rgba(251, 191, 36, 0.32)' : color;
      ctx.shadowColor = color;
      ctx.shadowBlur = highlightIndexFingers ? 4 : 10;
      for (const [a, b] of HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(pts[a].x, pts[a].y);
        ctx.lineTo(pts[b].x, pts[b].y);
        ctx.stroke();
      }

      if (highlightIndexFingers) {
        // Warm glowing golden aura along index finger (matching screenshot's glowing fingers!)
        ctx.lineCap = 'round';
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.moveTo(pts[5].x, pts[5].y);
        ctx.lineTo(pts[6].x, pts[6].y);
        ctx.lineTo(pts[7].x, pts[7].y);
        ctx.lineTo(pts[8].x, pts[8].y);
        ctx.stroke();

        ctx.beginPath();
        ctx.fillStyle = '#fef3c7';
        ctx.shadowColor = '#fbbf24';
        ctx.shadowBlur = 20;
        ctx.arc(pts[8].x, pts[8].y, 6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const tips = [4, 8, 12, 16, 20];
        for (let i = 0; i < pts.length; i += 1) {
          const isTip = tips.includes(i);
          ctx.beginPath();
          ctx.fillStyle = isTip ? '#fef3c7' : color;
          ctx.shadowColor = isTip ? HOLO_THEME.amber : color;
          ctx.shadowBlur = isTip ? 14 : 4;
          ctx.arc(pts[i].x, pts[i].y, isTip ? 4 : 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    drawSkeleton(hands.left, HOLO_THEME.mint);
    drawSkeleton(hands.right, HOLO_THEME.amber);
  }

  renderWaveform(resonance, tension) {
    const ctx = this.waveCtx;
    const rect = this.waveCanvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w <= 0 || h <= 0) return;

    ctx.clearRect(0, 0, w, h);

    // Centerline
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Resonance waveform: smoother & brighter when resonance is high, jittery when low
    const color = resonance > 0.78 ? HOLO_THEME.emerald : HOLO_THEME.mint;
    const noiseAmp = (1 - resonance) * (h * 0.34);
    const smoothAmp = (0.18 + resonance * 0.28) * h;

    ctx.save();
    ctx.beginPath();
    for (let x = 0; x <= w; x += 2) {
      const t = x / w;
      const base = Math.sin(t * Math.PI * (3 + tension * 3) + this.time * 5.2) * smoothAmp;
      const jitter = Math.sin(t * 29 + this.time * 18) * noiseAmp * 0.55;
      const y = h / 2 + base + jitter;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = resonance > 0.78 ? 10 : 5;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }
}
