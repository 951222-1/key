import { BaseLock, HOLO_THEME, clamp, drawGlowCircle, drawHoloLabel } from './baseLock.js';
import { drawMachinedTrack, drawMetallicKnob, drawRivet, drawBrassGear } from '../ui/metalArt.js';

export class SlideBoltLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'slide-bolt',
      title: config.title ?? '螢光滑軌鎖',
      requiredHands: 1,
      ...config,
    });
    // Waypoints in normalized [0..1] lock-box coordinates
    this.waypoints = config.waypoints ?? [
      [0.2, 0.5],
      [0.8, 0.5],
    ];
    this.grabRadius = config.grabRadius ?? 0.11;
    this.reset();
  }

  reset() {
    super.reset();
    this.segIndex = 0;
    this.segT = 0;
    this.grabbed = false;
    this.handlePos = { x: this.waypoints[0][0], y: this.waypoints[0][1] };
    this.hint = '單手捏合（拇指＋食指）抓住左側光核，沿發光軌道拖曳至終點。';
  }

  _projectOntoSegment(p, a, b) {
    const abx = b[0] - a[0];
    const aby = b[1] - a[1];
    const lenSq = abx * abx + aby * aby || 1e-6;
    const t = clamp(((p.x - a[0]) * abx + (p.y - a[1]) * aby) / lenSq, 0, 1);
    const px = a[0] + abx * t;
    const py = a[1] + aby * t;
    const d = Math.hypot(p.x - px, p.y - py);
    return { t, x: px, y: py, dist: d };
  }

  update(dt, hands) {
    this.time += dt;
    const events = [];
    if (this.status === 'unlocked') return this.getTelemetry(events);

    const hand = hands.primary;
    const totalSegs = this.waypoints.length - 1;

    if (hand && hand.present) {
      const distToHandle = Math.hypot(
        hand.cursor.x - this.handlePos.x,
        hand.cursor.y - this.handlePos.y,
      );

      if (!this.grabbed && hand.pinch && distToHandle <= this.grabRadius) {
        this.grabbed = true;
        events.push('snap');
      } else if (this.grabbed && !hand.pinch) {
        this.grabbed = false;
      }

      if (this.grabbed) {
        const curA = this.waypoints[this.segIndex];
        const curB = this.waypoints[this.segIndex + 1];
        const projCur = this._projectOntoSegment(hand.cursor, curA, curB);

        // Allow smooth corner transition to next segment when near end of current segment
        if (this.segIndex < totalSegs - 1 && projCur.t > 0.85) {
          const nextA = this.waypoints[this.segIndex + 1];
          const nextB = this.waypoints[this.segIndex + 2];
          const projNext = this._projectOntoSegment(hand.cursor, nextA, nextB);
          if (projNext.dist < projCur.dist + 0.03 && projNext.t > 0.05) {
            this.segIndex += 1;
            this.segT = projNext.t;
            events.push('tick');
          } else {
            this.segT = projCur.t;
          }
        } else if (this.segIndex > 0 && projCur.t < 0.15) {
          const prevA = this.waypoints[this.segIndex - 1];
          const prevB = this.waypoints[this.segIndex];
          const projPrev = this._projectOntoSegment(hand.cursor, prevA, prevB);
          if (projPrev.dist < projCur.dist + 0.02 && projPrev.t < 0.95) {
            this.segIndex -= 1;
            this.segT = projPrev.t;
          } else {
            this.segT = projCur.t;
          }
        } else {
          this.segT = projCur.t;
        }

        const a = this.waypoints[this.segIndex];
        const b = this.waypoints[this.segIndex + 1];
        this.handlePos.x = a[0] + (b[0] - a[0]) * this.segT;
        this.handlePos.y = a[1] + (b[1] - a[1]) * this.segT;

        const prevProgress = this.progress;
        this.progress = (this.segIndex + this.segT) / totalSegs;
        if (Math.floor(this.progress * 8) > Math.floor(prevProgress * 8)) {
          events.push('tick');
        }
        this.tension = clamp(0.25 + this.progress * 0.65, 0, 1);
        this.resonance = clamp(0.35 + this.progress * 0.65, 0, 1);
        this.hint = '保持捏合，沿著全息藤脈滑至終點光環。';

        if (this.progress >= 0.96) {
          this.progress = 1;
          this.segIndex = totalSegs - 1;
          this.segT = 1;
          const end = this.waypoints[this.waypoints.length - 1];
          this.handlePos = { x: end[0], y: end[1] };
          this.status = 'unlocked';
          this.resonance = 1;
          this.tension = 1;
          this.hint = '滑軌門栓已解除！';
          events.push('unlock');
        }
      } else {
        this.tension = Math.max(0.08, this.tension - dt * 0.8);
        this.resonance = clamp(0.2 + (1 - clamp(distToHandle * 2.2, 0, 1)) * 0.45, 0.2, 0.65);
        this.hint = distToHandle <= this.grabRadius
          ? '已對準光核！請捏合拇指與食指開始拖曳。'
          : '將食指移至發光琥珀核心處並捏合。';
      }
    } else {
      this.grabbed = false;
      this.tension = Math.max(0, this.tension - dt);
      this.resonance = 0.15;
      this.hint = '請將任一隻手舉入畫面中。';
    }

    return this.getTelemetry(events);
  }

  render(ctx, bounds, context) {
    const toPx = (nx, ny) => ({
      x: bounds.left + nx * bounds.width,
      y: bounds.top + ny * bounds.height,
    });

    const pts = this.waypoints.map(([x, y]) => toPx(x, y));
    const handle = toPx(this.handlePos.x, this.handlePos.y);
    const endPt = pts[pts.length - 1];

    ctx.save();
    // Background interlocking mechanical gear that rotates as you slide the bolt!
    drawBrassGear(ctx, endPt.x, endPt.y, 44, 14, this.progress * Math.PI * 1.4, 'brass');

    // Deep machined steel slide groove
    drawMachinedTrack(ctx, pts, 28);

    // Brushed brass bolt bar extending from start to handle
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i <= this.segIndex; i += 1) {
      ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.lineTo(handle.x, handle.y);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 10;
    ctx.strokeStyle = this.status === 'unlocked' ? '#4ade80' : '#a88440';
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = this.status === 'unlocked' ? '#bbf7d0' : '#f3d796';
    ctx.stroke();

    // Corner pivot rivets
    for (let i = 1; i < pts.length - 1; i += 1) {
      drawRivet(ctx, pts[i].x, pts[i].y, 7, false);
    }

    // Target brass socket latch
    const endColor = this.status === 'unlocked' ? HOLO_THEME.emerald : '#d4af5e';
    drawGlowCircle(ctx, endPt.x, endPt.y, 24, endColor, this.status === 'unlocked' ? 18 : 6, 2.5, 'rgba(12, 18, 15, 0.92)');
    drawGlowCircle(ctx, endPt.x, endPt.y, 10, endColor, 8, 1.5);
    drawHoloLabel(ctx, this.status === 'unlocked' ? 'OPEN' : 'LATCH', endPt.x, endPt.y + 42, endColor, 11);

    // Direction guide arrow when pulseActive or idle
    if (this.status !== 'unlocked' && (context.pulseActive || !this.grabbed)) {
      const nextCorner = pts[Math.min(this.segIndex + 1, pts.length - 1)];
      const ang = Math.atan2(nextCorner.y - handle.y, nextCorner.x - handle.x);
      const gx = handle.x + Math.cos(ang) * 46;
      const gy = handle.y + Math.sin(ang) * 46;
      drawHoloLabel(ctx, '→', gx, gy, HOLO_THEME.amber, 16);
    }

    // Heavy knurled brass bolt handle
    drawMetallicKnob(ctx, handle.x, handle.y, 26, {
      active: this.grabbed,
      unlocked: this.status === 'unlocked',
      brass: true,
    });
    if (this.status !== 'unlocked') {
      drawHoloLabel(
        ctx,
        this.grabbed ? 'SLIDE' : 'PINCH',
        handle.x,
        handle.y - 38,
        this.grabbed ? HOLO_THEME.emerald : '#f3d796',
        11,
      );
    }

    ctx.restore();
  }
}
