import { BaseLock, HOLO_THEME, clamp, drawGlowCircle, drawHoloLabel } from './baseLock.js';
import { drawBrassGear, drawRivet, roundRectPath } from '../ui/metalArt.js';

function shortestAngleDiffDeg(a, b) {
  let diff = ((a - b + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return diff;
}

/**
 * Tactile Repair Mechanism Lock!
 * Used for installing recovered key repair parts (e.g., Master Brass Gear into Broken Bridge Gearbox,
 * or Emerald Resonator Crystal into the Heartwood Core).
 * Phase 1: Pinch the recovered part on the left and fit it into the empty socket.
 * Phase 2: Crank/calibrate clockwise 180° until the restored machinery powers up!
 */
export class RepairPartLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'repair-part',
      title: config.title ?? '機械修復機關',
      requiredHands: 1,
      ...config,
    });
    this.partKind = config.partKind ?? 'gear'; // 'gear' | 'crystal'
    this.partName = config.partName ?? (this.partKind === 'crystal' ? '翠綠共鳴水晶' : '主動黃銅齒輪');
    this.partColor = config.partColor ?? (this.partKind === 'crystal' ? '#4ade80' : '#fbbf24');
    this.reset();
  }

  reset() {
    super.reset();
    this.phase = 'place'; // 'place' | 'crank'
    this.partPos = { x: 0.22, y: 0.52 };
    this.grabbed = false;
    this.crankDeg = 0; // 0 -> 180 powers up machinery
    this.lastHandAngle = null;
    this.lastTickBucket = 0;
    this.hint = `單手「捏合」抓起左側的【${this.partName}】，拖曳裝入中央損壞缺口！`;
  }

  update(dt, hands) {
    this.time += dt;
    const events = [];
    if (this.status === 'unlocked') return this.getTelemetry(events);

    const hand = hands.primary;
    const socket = { x: 0.56, y: 0.52 };

    if (this.phase === 'place') {
      if (hand && hand.present) {
        const dPart = Math.hypot(hand.cursor.x - this.partPos.x, hand.cursor.y - this.partPos.y);
        if (!this.grabbed && hand.pinch && dPart < 0.14) {
          this.grabbed = true;
          events.push('tick');
        } else if (this.grabbed && !hand.pinch) {
          this.grabbed = false;
        }

        if (this.grabbed) {
          this.partPos.x += (clamp(hand.cursor.x, 0.12, 0.88) - this.partPos.x) * Math.min(1, dt * 16);
          this.partPos.y += (clamp(hand.cursor.y, 0.18, 0.85) - this.partPos.y) * Math.min(1, dt * 16);

          const dSock = Math.hypot(this.partPos.x - socket.x, this.partPos.y - socket.y);
          this.resonance = clamp(1 - dSock * 2.1, 0.2, 1);
          this.progress = clamp((1 - dSock / 0.35) * 0.45, 0, 0.45);
          this.tension = this.progress;
          this.hint = `將【${this.partName}】對準中央發光凹槽裝上！`;

          if (dSock < 0.09) {
            this.partPos = { ...socket };
            this.phase = 'crank';
            this.grabbed = false;
            this.lastHandAngle = null;
            this.progress = 0.45;
            this.hint = `已裝入【${this.partName}】！捏合並順時針旋轉半圈（180°）鎖緊並啟動傳動！`;
            events.push('snap');
          }
        } else {
          this.hint = `移動食指對準【${this.partName}】並「捏合」拿起零件。`;
        }
      } else {
        this.grabbed = false;
        this.hint = `請舉起任一隻手拿起【${this.partName}】進行修復。`;
      }
      return this.getTelemetry(events);
    }

    // Phase 2: Crank clockwise 180 deg to calibrate & power up
    if (hand && hand.present) {
      const dx = hand.cursor.x - socket.x;
      const dy = hand.cursor.y - socket.y;
      const dist = Math.hypot(dx, dy);
      const handDeg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;

      if (!this.grabbed && hand.pinch && dist < 0.3) {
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
        this.crankDeg = clamp(this.crankDeg + Math.max(0, delta), 0, 185);
        const bucket = Math.floor(this.crankDeg / 20);
        if (bucket !== this.lastTickBucket) {
          this.lastTickBucket = bucket;
          events.push('tick');
        }
      }
    } else {
      this.grabbed = false;
      this.lastHandAngle = null;
    }

    const frac = clamp(this.crankDeg / 180, 0, 1);
    this.progress = 0.45 + frac * 0.55;
    this.tension = this.progress;
    this.resonance = clamp(0.45 + frac * 0.55, 0.45, 1);

    if (this.crankDeg >= 172) {
      this.crankDeg = 180;
      this.status = 'unlocked';
      this.progress = 1;
      this.tension = 1;
      this.resonance = 1;
      this.hint = `【${this.partName}】修復完成，古老機械重新啟動！`;
      events.push('unlock');
    } else {
      this.hint = this.grabbed
        ? `鎖緊校準中（${Math.round(this.crankDeg)}° / 180°）…`
        : `捏住剛裝上的【${this.partName}】，順時針旋轉 180° 啟動傳動！`;
    }

    return this.getTelemetry(events);
  }

  _drawCrystal(ctx, x, y, r, rotRad, glow) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotRad);
    ctx.shadowColor = this.partColor;
    ctx.shadowBlur = glow;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.62, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.62, 0);
    ctx.closePath();
    const g = ctx.createLinearGradient(-r * 0.5, -r, r * 0.5, r);
    g.addColorStop(0, '#d1fae5');
    g.addColorStop(0.5, '#4ade80');
    g.addColorStop(1, '#065f46');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ecfdf5';
    ctx.stroke();
    ctx.restore();
  }

  render(ctx, bounds) {
    const toPx = (nx, ny) => ({
      x: bounds.left + nx * bounds.width,
      y: bounds.top + ny * bounds.height,
    });

    const sock = toPx(0.56, 0.52);
    const partPt = toPx(this.partPos.x, this.partPos.y);
    const rotRad = (this.crankDeg * Math.PI) / 180;

    ctx.save();

    // Adjacent driven gears that start meshing & turning once repaired!
    drawBrassGear(ctx, sock.x + 88, sock.y - 44, 42, 14, -rotRad * 1.1, 'steel');
    drawBrassGear(ctx, sock.x + 86, sock.y + 52, 38, 12, -rotRad * 1.3, 'brass');

    // Damaged empty gearbox socket
    roundRectPath(ctx, sock.x - 66, sock.y - 66, 132, 132, 16);
    ctx.fillStyle = 'rgba(7, 13, 11, 0.9)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = this.status === 'unlocked'
      ? HOLO_THEME.emerald
      : this.phase === 'place'
        ? HOLO_THEME.coral
        : this.partColor;
    ctx.stroke();

    drawRivet(ctx, sock.x - 54, sock.y - 54, 4.5, true);
    drawRivet(ctx, sock.x + 54, sock.y - 54, 4.5, true);
    drawRivet(ctx, sock.x - 54, sock.y + 54, 4.5, true);
    drawRivet(ctx, sock.x + 54, sock.y + 54, 4.5, true);

    // Center mounting axle / crystal cradle
    drawGlowCircle(
      ctx,
      sock.x,
      sock.y,
      46,
      this.phase === 'place' ? 'rgba(251, 113, 133, 0.55)' : HOLO_THEME.emerald,
      10,
      2,
      '#050a08',
    );

    if (this.phase === 'place') {
      // Dashed guide line from part to damaged socket
      ctx.beginPath();
      ctx.moveTo(partPt.x + 42, partPt.y);
      ctx.lineTo(sock.x - 56, sock.y);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);

      if (this.partKind === 'crystal') {
        this._drawCrystal(ctx, partPt.x, partPt.y, 34, 0, this.grabbed ? 22 : 12);
      } else {
        drawBrassGear(ctx, partPt.x, partPt.y, 40, 14, this.time * 0.4, 'brass');
      }

      drawHoloLabel(ctx, this.partName, partPt.x, partPt.y + 54, this.partColor, 11);
      drawHoloLabel(ctx, 'DAMAGED SOCKET', sock.x, sock.y + 84, HOLO_THEME.coral, 10);
    } else {
      // Installed part turning smoothly inside the socket!
      const frac = clamp(this.crankDeg / 180, 0, 1);
      ctx.save();
      ctx.beginPath();
      ctx.arc(sock.x, sock.y, 56, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI);
      ctx.strokeStyle = HOLO_THEME.emerald;
      ctx.shadowColor = HOLO_THEME.emerald;
      ctx.shadowBlur = 14;
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.restore();

      if (this.partKind === 'crystal') {
        this._drawCrystal(ctx, sock.x, sock.y, 36, rotRad, 22);
      } else {
        drawBrassGear(ctx, sock.x, sock.y, 44, 14, rotRad, 'brass');
      }

      drawHoloLabel(
        ctx,
        this.status === 'unlocked' ? 'RESTORED!' : `↻ 旋轉啟動 ${Math.round(this.crankDeg)}° / 180°`,
        sock.x,
        sock.y + 84,
        this.status === 'unlocked' ? HOLO_THEME.emerald : '#f3d796',
        11,
      );
    }

    ctx.restore();
  }
}
