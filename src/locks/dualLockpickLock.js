import { BaseLock, HOLO_THEME, clamp, drawGlowCircle, drawHoloLabel } from './baseLock.js';
import { drawBrassGear, drawMetallicKnob, drawRivet, roundRectPath } from '../ui/metalArt.js';

/**
 * Classic Two-Handed Mechanical Lockpicking (Skyrim / Fallout style)!
 * - Right hand controls the steel lockpick angle (-160° to -20° top arc) to find the hidden sweet spot.
 * - Left hand holds FIST (tension wrench) to rotate the brass cylinder toward 90° (OPEN).
 * - Closer pick angle -> cylinder rotates further smoothly; applying tension far off-spot
 *   vibrates the lock and builds pick strain!
 */
export class DualLockpickLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'lockpick',
      title: config.title ?? '經典雙手機械撬鎖',
      requiredHands: 2,
      ...config,
    });
    this.sweetSpotDeg = config.sweetSpotDeg ?? -62; // range [-155 .. -25]
    this.sweetTolerance = config.sweetTolerance ?? 14;
    this.strainRate = config.strainRate ?? 0.72;
    this.reset();
  }

  reset() {
    super.reset();
    this.pickAngleDeg = -90; // straight up
    this.cylinderRotDeg = 0; // 0 -> 90 unlocks!
    this.strain = 0; // 0..1, reaches 1 -> pick slips/resets
    this.shake = 0;
    this.slippedTimer = 0;
    this.hint = '右手移動食指調整「鋼撬針」角度尋找甜蜜點，左手「握拳」施力轉動鎖芯！';
  }

  update(dt, hands, context = {}) {
    this.time += dt;
    const events = [];
    if (this.status === 'unlocked') return this.getTelemetry(events);

    if (this.slippedTimer > 0) {
      this.slippedTimer -= dt;
      this.cylinderRotDeg = Math.max(0, this.cylinderRotDeg - dt * 160);
      this.strain = Math.max(0, this.strain - dt * 1.4);
      this.shake = 0;
      this.hint = '鎖針受力過大滑脫了！鬆開左手並重新調整右手撬針角度。';
      return this.getTelemetry(events);
    }

    const { left, right } = hands;
    const hasMithril = Boolean(context.tools?.has('mithril-pick'));
    const effectiveTol = this.sweetTolerance + (hasMithril ? 7 : 0);
    const strainRate = hasMithril ? 0.42 : this.strainRate;

    // Left hand applies tension with FIST
    const applyingTension = Boolean(left.present && left.fist);

    // Right hand adjusts lockpick angle (only smoothly movable when not under heavy binding!)
    if (right.present && !applyingTension) {
      const dx = right.cursor.x - 0.5;
      const dy = right.cursor.y - 0.54;
      let rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      // Map upper arc cleanly into [-158 .. -22]
      if (rawDeg > 0) rawDeg = rawDeg > 90 ? -158 : -22;
      const targetDeg = clamp(rawDeg, -158, -22);
      this.pickAngleDeg += (targetDeg - this.pickAngleDeg) * Math.min(1, dt * 11);
    }

    const angleErr = Math.abs(this.pickAngleDeg - this.sweetSpotDeg);
    // Max rotation allowed by current pick precision
    let maxAllowedRot = 90;
    if (angleErr > effectiveTol) {
      const excess = clamp((angleErr - effectiveTol) / 65, 0, 1);
      maxAllowedRot = Math.max(8, 82 * (1 - excess));
    }

    const proximity = clamp(1 - angleErr / 70, 0, 1);
    this.resonance = clamp(0.15 + proximity * 0.85, 0.15, 1);

    if (applyingTension) {
      if (this.cylinderRotDeg < maxAllowedRot) {
        const prevBucket = Math.floor(this.cylinderRotDeg / 15);
        this.cylinderRotDeg = Math.min(maxAllowedRot, this.cylinderRotDeg + dt * 62);
        if (Math.floor(this.cylinderRotDeg / 15) > prevBucket) events.push('tick');
        this.strain = Math.max(0, this.strain - dt * 0.6);
        this.shake = 0;
      } else if (maxAllowedRot < 88) {
        // Bound against pins! Vibrates & builds strain
        this.strain = Math.min(1, this.strain + dt * strainRate);
        this.shake = 3.5 + this.strain * 4;
        events.push('warn');
        if (this.strain >= 1) {
          this.slippedTimer = 0.85;
          events.push('warn');
        }
      }
    } else {
      // Spring returns cylinder smoothly when left hand releases tension
      this.cylinderRotDeg = Math.max(0, this.cylinderRotDeg - dt * 125);
      this.strain = Math.max(0, this.strain - dt * 1.4);
      this.shake = 0;
    }

    this.progress = clamp(this.cylinderRotDeg / 90, 0, 1);
    this.tension = applyingTension ? clamp(0.3 + this.progress * 0.7, 0, 1) : 0.1;

    if (this.cylinderRotDeg >= 87) {
      this.cylinderRotDeg = 90;
      this.status = 'unlocked';
      this.progress = 1;
      this.tension = 1;
      this.resonance = 1;
      this.shake = 0;
      this.hint = '喀噠！鎖芯旋轉 90°，完美撬開！';
      events.push('unlock');
    } else if (!right.present && !left.present) {
      this.hint = '需要雙手：右手調整上方撬針角度，左手握拳試轉鎖芯。';
    } else if (applyingTension && this.shake > 0) {
      this.hint = '鎖芯卡住震動中！請先「鬆開左手」，再微微移動右手換個角度試探！';
    } else if (applyingTension && angleErr > effectiveTol) {
      this.hint = '撬針還沒對準共鳴區！先鬆開左手，沿上方弧線微調右手；鎖芯震動時也要立刻放開。';
    } else if (applyingTension) {
      this.hint = '角度已進入共鳴區！保持右手不動，左手握拳慢慢轉到 90°。';
    } else if (angleErr <= effectiveTol) {
      this.hint = '找到共鳴區了！右手先保持不動，再用左手握拳慢慢轉到 90°。';
    } else {
      this.hint = '右手沿上方弧線移動，找甜蜜點（右下角聲波最平穩處）；找到前先別握拳，震動就鬆開微調。';
    }

    return this.getTelemetry(events);
  }

  render(ctx, bounds, context) {
    const cx = bounds.cx + (this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0);
    const cy = bounds.cy + bounds.height * 0.04 + (this.shake > 0 ? (Math.random() - 0.5) * this.shake : 0);
    const outerR = Math.min(bounds.width, bounds.height) * 0.25;
    const rotRad = (this.cylinderRotDeg * Math.PI) / 180;
    const pickRad = (this.pickAngleDeg * Math.PI) / 180;
    const sweetRad = (this.sweetSpotDeg * Math.PI) / 180;

    ctx.save();

    // Background brass mechanism gear rotating with cylinder
    drawBrassGear(ctx, cx, cy, outerR + 24, 24, rotRad, 'brass');

    // Outer recessed steel housing ring
    const housingGrad = ctx.createRadialGradient(cx - 24, cy - 24, 12, cx, cy, outerR + 12);
    housingGrad.addColorStop(0, '#3a4641');
    housingGrad.addColorStop(0.7, '#19211e');
    housingGrad.addColorStop(1, '#0b0f0e');
    ctx.beginPath();
    ctx.arc(cx, cy, outerR + 10, 0, Math.PI * 2);
    ctx.fillStyle = housingGrad;
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = this.strain > 0.45 ? HOLO_THEME.coral : '#a88440';
    ctx.stroke();

    // Upper pick-angle guide arc (-160° to -20°)
    ctx.beginPath();
    ctx.arc(cx, cy, outerR + 36, (-160 * Math.PI) / 180, (-20 * Math.PI) / 180);
    ctx.strokeStyle = 'rgba(210, 225, 215, 0.25)';
    ctx.lineWidth = 3;
    ctx.stroke();

    // PULSE scan reveals approximate sweet-spot zone on upper arc
    if (context.pulseActive && this.status !== 'unlocked') {
      const tolRad = ((this.sweetTolerance + 8) * Math.PI) / 180;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerR + 36, sweetRad - tolRad, sweetRad + tolRad);
      ctx.strokeStyle = HOLO_THEME.emerald;
      ctx.shadowColor = HOLO_THEME.emerald;
      ctx.shadowBlur = 16;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.restore();
    }

    // Rotating brass keyhole plug
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rotRad);

    const plugGrad = ctx.createRadialGradient(-outerR * 0.25, -outerR * 0.25, 6, 0, 0, outerR * 0.72);
    plugGrad.addColorStop(0, '#e8ca84');
    plugGrad.addColorStop(0.55, '#967434');
    plugGrad.addColorStop(1, '#413012');
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = plugGrad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = this.status === 'unlocked' ? HOLO_THEME.emerald : '#f3d796';
    ctx.stroke();

    // Keyhole slot (vertical at 0°, horizontal at 90° unlocked!)
    roundRectPath(ctx, -7, -outerR * 0.46, 14, outerR * 0.92, 6);
    ctx.fillStyle = '#070c0a';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 240, 195, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Bottom Steel Tension Wrench sticking out of bottom of keyhole (controlled by Left hand)
    ctx.beginPath();
    ctx.moveTo(0, outerR * 0.36);
    ctx.lineTo(0, outerR * 1.12);
    ctx.lineTo(-42, outerR * 1.18);
    ctx.strokeStyle = this.strain > 0.5 ? HOLO_THEME.coral : '#b8c9c2';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.strokeStyle = '#e2efe9';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();

    // Right-hand Steel Lockpick Probe extending along pickRad
    const pickLen = outerR + 58;
    const tipX = cx + Math.cos(pickRad) * pickLen;
    const tipY = cy + Math.sin(pickRad) * pickLen;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(pickRad) * 10, cy + Math.sin(pickRad) * 10);
    ctx.lineTo(tipX, tipY);
    ctx.strokeStyle = this.strain > 0.5 ? HOLO_THEME.coral : '#d4e2dc';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();

    drawMetallicKnob(ctx, tipX, tipY, 12, {
      active: true,
      unlocked: this.status === 'unlocked',
      brass: true,
    });

    // Strain warning arc if binding
    if (this.strain > 0.05) {
      ctx.beginPath();
      ctx.arc(cx, cy, outerR + 18, Math.PI * 0.65, Math.PI * 0.65 + this.strain * Math.PI * 0.7);
      ctx.strokeStyle = this.strain > 0.6 ? HOLO_THEME.coral : HOLO_THEME.amber;
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    // 4 housing rivets
    for (let i = 0; i < 4; i += 1) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      drawRivet(ctx, cx + Math.cos(a) * (outerR - 3), cy + Math.sin(a) * (outerR - 3), 4.5, false);
    }

    drawHoloLabel(
      ctx,
      this.status === 'unlocked' ? '90° UNLOCKED' : `ROT ${Math.round(this.cylinderRotDeg)}° / 90°`,
      cx,
      cy + outerR + 52,
      this.status === 'unlocked' ? HOLO_THEME.emerald : '#f3d796',
      12,
    );
    drawHoloLabel(ctx, 'L: 握拳轉鎖芯  ｜  R: 調整撬針角', cx, cy - outerR - 54, '#a6bfb5', 11);

    ctx.restore();
  }
}
