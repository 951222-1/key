import { BaseLock, HOLO_THEME, clamp, drawGlowCircle, drawHoloLabel } from './baseLock.js';
import { drawBrassGear, drawMetallicKnob, drawRivet } from '../ui/metalArt.js';

function shortestAngleDiffDeg(a, b) {
  let diff = ((a - b + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

/**
 * Mechanical interlocking brass gear alignment lock!
 * - clutch: false (1-hand): Two independent brass gears; rotate each so its golden keyway
 *   notch aligns straight along the horizontal locking axis (0° / 180°).
 * - clutch: true (2-hand): Two meshed brass gears (1 : -1 coupled). Turning Gear 2 also rotates
 *   Gear 1 unless Left hand holds FIST on the Steel Clutch Brake to lock Gear 1 in place!
 */
export class GearAlignLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'gear-align',
      title: config.title ?? (config.clutch ? '離合聯動齒輪鎖' : '機械齒輪校準鎖'),
      requiredHands: config.clutch ? 2 : 1,
      ...config,
    });
    this.clutch = Boolean(config.clutch);
    this.initialAngles = config.initialAngles ?? [125, 230]; // degrees; target for all gears is 0° (3 o'clock -> horizontal channel)
    this.tolerance = config.tolerance ?? 16;
    this.reset();
  }

  reset() {
    super.reset();
    this.angles = [...this.initialAngles];
    this.activeGear = -1;
    this.lastHandAngle = null;
    this.clutchEngaged = false;
    this.holdTimer = 0;
    this.lastTickBucket = [0, 0];
    this.hint = this.clutch
      ? '雙齒輪互相咬合！先調整左齒輪對準水平槽，再「左手握拳」煞車固定左齒輪，右手單獨對準右齒輪！'
      : '單手捏合左右兩顆黃銅齒輪並旋轉，讓兩顆齒輪的金色凹槽都對準中央水平紅銅線！';
  }

  _getGearCenters() {
    return this.clutch
      ? [
          { x: 0.36, y: 0.5, rNorm: 0.165 },
          { x: 0.68, y: 0.5, rNorm: 0.165 },
        ]
      : [
          { x: 0.33, y: 0.5, rNorm: 0.17 },
          { x: 0.67, y: 0.5, rNorm: 0.17 },
        ];
  }

  _isGearAligned(angleDeg) {
    // Target is 0 deg (pointing horizontally right along the keyway bar)
    return Math.abs(shortestAngleDiffDeg(angleDeg, 0)) <= this.tolerance;
  }

  update(dt, hands) {
    this.time += dt;
    const events = [];
    if (this.status === 'unlocked') return this.getTelemetry(events);

    const gears = this._getGearCenters();
    const { left, right, primary } = hands;

    // Clutch mode: Left hand FIST engages mechanical steel brake on Gear 0
    if (this.clutch) {
      this.clutchEngaged = Boolean(left.present && left.fist);
    } else {
      this.clutchEngaged = false;
    }

    // Active turning hand: in clutch mode prefer right hand (unless left isn't fisting and is pinching)
    const turnHand = this.clutch
      ? (right.present ? right : !left.fist && left.present ? left : null)
      : primary;

    if (turnHand && turnHand.present) {
      if (this.activeGear === -1 && turnHand.pinch) {
        let best = -1;
        let bestDist = 0.22;
        gears.forEach((g, idx) => {
          const d = Math.hypot(turnHand.cursor.x - g.x, turnHand.cursor.y - g.y);
          if (d < bestDist) {
            bestDist = d;
            best = idx;
          }
        });
        if (best !== -1) {
          // If clutch is engaged, Gear 0 is physically braked!
          if (this.clutch && this.clutchEngaged && best === 0) {
            events.push('warn');
            this.hint = '左齒輪目前被煞車固定住了，請用右手轉動右側齒輪！';
          } else {
            this.activeGear = best;
            const g = gears[best];
            this.lastHandAngle = ((Math.atan2(turnHand.cursor.y - g.y, turnHand.cursor.x - g.x) * 180) / Math.PI + 360) % 360;
            events.push('snap');
          }
        }
      } else if (this.activeGear !== -1 && !turnHand.pinch) {
        this.activeGear = -1;
        this.lastHandAngle = null;
      }

      if (this.activeGear !== -1 && this.lastHandAngle !== null) {
        const g = gears[this.activeGear];
        const curAng = ((Math.atan2(turnHand.cursor.y - g.y, turnHand.cursor.x - g.x) * 180) / Math.PI + 360) % 360;
        const delta = shortestAngleDiffDeg(curAng, this.lastHandAngle);
        this.lastHandAngle = curAng;

        if (this.clutch && this.activeGear === 0 && this.clutchEngaged) {
          // Braked — cannot move Gear 0
        } else {
          this.angles[this.activeGear] = (this.angles[this.activeGear] + delta + 360) % 360;
          // Coupled meshing: turning either gear rotates the other in opposite direction UNLESS clutch brake is held!
          if (this.clutch && !this.clutchEngaged) {
            const other = this.activeGear === 0 ? 1 : 0;
            this.angles[other] = (this.angles[other] - delta + 360) % 360;
          }
        }

        const bucket = Math.floor(this.angles[this.activeGear] / 18);
        if (bucket !== this.lastTickBucket[this.activeGear]) {
          this.lastTickBucket[this.activeGear] = bucket;
          events.push('tick');
        }
      }
    } else {
      this.activeGear = -1;
      this.lastHandAngle = null;
    }

    const diff0 = Math.abs(shortestAngleDiffDeg(this.angles[0], 0));
    const diff1 = Math.abs(shortestAngleDiffDeg(this.angles[1], 0));
    const aligned0 = diff0 <= this.tolerance;
    const aligned1 = diff1 <= this.tolerance;

    const avgProx = clamp(1 - (diff0 + diff1) / 180, 0, 1);
    this.resonance = clamp(0.18 + avgProx * 0.82, 0.18, 1);

    if (aligned0 && aligned1) {
      this.holdTimer += dt;
      this.tension = clamp(this.holdTimer / 0.55, 0, 1);
      this.progress = clamp(0.6 + this.tension * 0.4, 0, 1);
      this.hint = '兩顆齒輪槽口已完全貫通！保持片刻鎖定…';
      if (this.holdTimer >= 0.55) {
        this.angles = [0, 0];
        this.status = 'unlocked';
        this.progress = 1;
        this.tension = 1;
        this.resonance = 1;
        this.hint = '聯動齒輪鍵槽貫通，門栓彈開！';
        events.push('unlock');
      }
    } else {
      this.holdTimer = Math.max(0, this.holdTimer - dt * 2);
      this.progress = ((aligned0 ? 0.5 : 0) + (aligned1 ? 0.5 : 0)) * 0.85;
      this.tension = this.clutchEngaged ? 0.65 : this.progress * 0.5;
      if (this.clutch) {
        if (!aligned0) {
          this.hint = '步驟 1：先用右手捏合轉動齒輪，將「左齒輪」金色指針轉到水平向右對準中央線！';
        } else if (!this.clutchEngaged) {
          this.hint = '左齒輪已對準！現在請「左手握拳」煞住左齒輪，再用右手單獨轉動右齒輪！';
        } else {
          this.hint = '左齒輪已煞車鎖死！保持左手握拳，右手將「右齒輪」金色指針轉到水平向右！';
        }
      } else {
        this.hint = aligned0
          ? '左齒輪已對準！請繼續捏合旋轉「右齒輪」對準水平金線。'
          : aligned1
            ? '右齒輪已對準！請繼續捏合旋轉「左齒輪」對準水平金線。'
            : '捏合任一顆黃銅齒輪旋轉，讓兩顆齒輪的金色指針都水平向右對準中心槽！';
      }
    }

    return this.getTelemetry(events);
  }

  render(ctx, bounds, context) {
    const toPx = (nx, ny) => ({
      x: bounds.left + nx * bounds.width,
      y: bounds.top + ny * bounds.height,
    });

    const gears = this._getGearCenters();
    const aligned = this.angles.map((a) => this._isGearAligned(a));

    ctx.save();

    // Horizontal recessed keyway target alignment rail across both gears
    const railL = toPx(0.15, 0.5);
    const railR = toPx(0.86, 0.5);
    ctx.beginPath();
    ctx.moveTo(railL.x, railL.y);
    ctx.lineTo(railR.x, railR.y);
    ctx.strokeStyle = aligned[0] && aligned[1] ? HOLO_THEME.emerald : 'rgba(243, 215, 150, 0.42)';
    ctx.lineWidth = aligned[0] && aligned[1] ? 4 : 2;
    ctx.setLineDash([8, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Draw the 2 heavy mechanical gears
    gears.forEach((g, idx) => {
      const p = toPx(g.x, g.y);
      const radius = bounds.width * g.rNorm;
      const rad = (this.angles[idx] * Math.PI) / 180;
      const isOk = aligned[idx] || this.status === 'unlocked';

      drawBrassGear(ctx, p.x, p.y, radius, 16, rad, idx === 0 ? 'brass' : 'steel');

      // Engraved golden target pointer bar on gear face
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(rad);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(radius * 0.86, 0);
      ctx.strokeStyle = isOk ? HOLO_THEME.emerald : '#fbbf24';
      ctx.shadowColor = isOk ? HOLO_THEME.emerald : '#fbbf24';
      ctx.shadowBlur = isOk || context.pulseActive ? 14 : 6;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Arrowhead tip on rim
      drawGlowCircle(ctx, radius * 0.82, 0, 6.5, isOk ? HOLO_THEME.emerald : '#fef3c7', 10, 1.5, isOk ? HOLO_THEME.emerald : '#fbbf24');
      ctx.restore();

      // Target marker on the horizontal right rim (0°)
      drawGlowCircle(
        ctx,
        p.x + radius + 10,
        p.y,
        5,
        isOk ? HOLO_THEME.emerald : HOLO_THEME.amber,
        isOk ? 12 : 6,
        1.5,
        isOk ? HOLO_THEME.emerald : null,
      );

      // Center grab knob
      drawMetallicKnob(ctx, p.x, p.y, 17, {
        active: this.activeGear === idx,
        unlocked: isOk,
        brass: idx === 0,
      });

      drawHoloLabel(
        ctx,
        isOk ? 'ALIGNED' : idx === 0 ? 'GEAR A' : 'GEAR B',
        p.x,
        p.y + radius + 24,
        isOk ? HOLO_THEME.emerald : '#d9c38c',
        11,
      );
    });

    // Steel Clutch Brake Clamp visual for 2-hand clutch mode
    if (this.clutch) {
      const g0 = toPx(gears[0].x, gears[0].y);
      const r0 = bounds.width * gears[0].rNorm;
      const clampX = g0.x - r0 - 26;
      const clampY = g0.y;
      const engagedOffset = this.clutchEngaged ? 14 : 0;

      ctx.beginPath();
      ctx.moveTo(clampX - 18, clampY);
      ctx.lineTo(clampX + engagedOffset + 12, clampY);
      ctx.strokeStyle = this.clutchEngaged ? HOLO_THEME.emerald : '#7c8c85';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.stroke();

      drawRivet(ctx, clampX + engagedOffset + 10, clampY, 8, false);
      drawHoloLabel(
        ctx,
        this.clutchEngaged ? 'BRAKE ON' : 'L: FIST BRAKE',
        clampX + 6,
        clampY - 30,
        this.clutchEngaged ? HOLO_THEME.emerald : HOLO_THEME.amber,
        10,
      );
    }

    ctx.restore();
  }
}
