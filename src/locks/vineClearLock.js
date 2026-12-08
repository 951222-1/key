import { BaseLock, HOLO_THEME, clamp, drawGlowCircle, drawHoloLabel } from './baseLock.js';
import { drawOrganicVine, drawLeaf, drawBrassGear } from '../ui/metalArt.js';

/**
 * Interactive Overgrown Forest Vine Obstacle Module!
 * - mode: 'brush' (1-hand): Swipe/wave your hand across hanging leafy vines to push them aside.
 * - mode: 'tear'  (2-hand): Pinch both sides of thick binding vines with Left & Right hands and pull outward to snap them!
 */
export class VineClearLock extends BaseLock {
  constructor(config = {}) {
    super({
      type: 'vine-clear',
      title: config.title ?? (config.mode === 'tear' ? '纏繞古藤封印' : '垂落藤蔓覆蓋'),
      requiredHands: config.mode === 'tear' ? 2 : 1,
      ...config,
    });
    this.mode = config.mode ?? 'brush'; // 'brush' | 'tear'
    this.vineCount = config.vineCount ?? (this.mode === 'tear' ? 2 : 5);
    this.reset();
  }

  reset() {
    super.reset();
    this.leafParticles = [];
    this.prevCursor = null;

    if (this.mode === 'brush') {
      // Vertical/diagonal draping vines across the lock chassis
      this.vines = Array.from({ length: this.vineCount }, (_, i) => {
        const baseX = 0.24 + (i / Math.max(1, this.vineCount - 1)) * 0.52;
        return {
          baseX,
          offset: 0, // horizontal displacement when brushed aside
          vel: 0,
          cleared: false,
          dir: i < this.vineCount / 2 ? -1 : 1,
          phase: i * 1.3,
        };
      });
      this.hint = '揮動任一隻手左右「撥開」垂落在鎖具上的藤蔓！';
    } else {
      // Thick horizontal binding vines to be pinched and torn apart with both hands
      this.vines = Array.from({ length: this.vineCount }, (_, i) => {
        const y = this.vineCount === 1
          ? 0.5
          : 0.36 + (i / (this.vineCount - 1)) * 0.28;
        return {
          y,
          strain: 0, // 0..1 tension before snapping
          snapped: false,
          retract: 0, // 0..1 after snap
          leftGrab: false,
          rightGrab: false,
          startSpan: 0.22,
          phase: i * 1.7,
        };
      });
      this.activeTearIdx = 0;
      this.hint = '雙手同時「捏合」抓住粗藤蔓的左右兩側，往外用力拉扯直到扯斷！';
    }
  }

  _spawnLeaves(nx, ny, count = 8) {
    for (let i = 0; i < count; i += 1) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.14 + Math.random() * 0.28;
      this.leafParticles.push({
        x: nx,
        y: ny,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.08,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 6,
        life: 1,
        glow: i % 3 === 0,
      });
    }
  }

  update(dt, hands) {
    this.time += dt;
    const events = [];

    // Update flying leaf particles
    for (let i = this.leafParticles.length - 1; i >= 0; i -= 1) {
      const p = this.leafParticles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 0.22 * dt;
      p.rot += p.vrot * dt;
      p.life -= dt * 1.25;
      if (p.life <= 0) this.leafParticles.splice(i, 1);
    }

    if (this.status === 'unlocked') return this.getTelemetry(events);

    if (this.mode === 'brush') {
      return this._updateBrush(dt, hands, events);
    }
    return this._updateTear(dt, hands, events);
  }

  _updateBrush(dt, hands, events) {
    const activeHands = [hands.left, hands.right].filter((h) => h && h.present);

    // Compute hand sweep velocity
    const primary = hands.primary;
    let vx = 0;
    if (primary && primary.present) {
      if (this.prevCursor) {
        vx = (primary.cursor.x - this.prevCursor.x) / Math.max(0.016, dt);
      }
      this.prevCursor = { x: primary.cursor.x, y: primary.cursor.y };
    } else {
      this.prevCursor = null;
    }

    for (const v of this.vines) {
      if (v.cleared) {
        // Stay tucked cleanly toward the left/right edges
        const target = v.dir * 0.44;
        v.offset += (target - v.offset) * Math.min(1, dt * 6);
        continue;
      }

      const vineX = v.baseX + v.offset;
      let pushed = false;

      for (const h of activeHands) {
        if (h.cursor.y > 0.16 && h.cursor.y < 0.86 && Math.abs(h.cursor.x - vineX) < 0.095) {
          const pushDir = Math.abs(vx) > 0.25 ? Math.sign(vx) : h.cursor.x < vineX ? 1 : -1;
          const force = Math.max(1.2, Math.min(3.5, Math.abs(vx) * 0.9));
          v.vel += pushDir * force * dt * 4.5;
          v.dir = pushDir;
          pushed = true;
        }
      }

      // Spring resistance + damping
      v.vel -= v.offset * 3.2 * dt;
      v.vel *= Math.pow(0.08, dt);
      v.offset += v.vel * dt;

      if (pushed && Math.abs(v.offset) > 0.06 && Math.random() < 0.25) {
        this._spawnLeaves(vineX, 0.48, 2);
      }

      if (Math.abs(v.offset) >= 0.21) {
        v.cleared = true;
        this._spawnLeaves(vineX, 0.5, 9);
        events.push('snap');
      }
    }

    const clearedCount = this.vines.filter((v) => v.cleared).length;
    this.progress = clearedCount / this.vines.length;
    this.tension = this.progress;
    this.resonance = clamp(0.25 + this.progress * 0.75, 0.25, 1);

    if (clearedCount === this.vines.length) {
      this.status = 'unlocked';
      this.progress = 1;
      this.tension = 1;
      this.resonance = 1;
      this.hint = '垂落藤蔓已全部撥開，露出底下的機械鎖具！';
      events.push('unlock');
    } else if (activeHands.length === 0) {
      this.hint = '請舉起任一隻手，在畫面中左右揮動撥開垂落的藤蔓！';
    } else {
      this.hint = `繼續左右揮手撥開剩餘的藤蔓（已撥開 ${clearedCount}/${this.vines.length} 條）`;
    }

    return this.getTelemetry(events);
  }

  _updateTear(dt, hands, events) {
    const { left, right } = hands;

    // Find first non-snapped vine
    let curIdx = this.vines.findIndex((v) => !v.snapped);
    if (curIdx === -1) curIdx = this.vines.length - 1;
    this.activeTearIdx = curIdx;

    for (const v of this.vines) {
      if (v.snapped) {
        v.retract = Math.min(1, v.retract + dt * 3.8);
      }
    }

    const vine = this.vines[curIdx];
    if (vine && !vine.snapped) {
      // Grab zones on left (0.36, vine.y) and right (0.64, vine.y)
      const leftZone = { x: 0.36 - vine.strain * 0.14, y: vine.y };
      const rightZone = { x: 0.64 + vine.strain * 0.14, y: vine.y };

      if (left.present) {
        const dL = Math.hypot(left.cursor.x - leftZone.x, left.cursor.y - leftZone.y);
        if (!vine.leftGrab && left.pinch && dL < 0.14) {
          vine.leftGrab = true;
          events.push('tick');
        } else if (vine.leftGrab && !left.pinch) {
          vine.leftGrab = false;
        }
      } else {
        vine.leftGrab = false;
      }

      if (right.present) {
        const dR = Math.hypot(right.cursor.x - rightZone.x, right.cursor.y - rightZone.y);
        if (!vine.rightGrab && right.pinch && dR < 0.14) {
          vine.rightGrab = true;
          events.push('tick');
        } else if (vine.rightGrab && !right.pinch) {
          vine.rightGrab = false;
        }
      } else {
        vine.rightGrab = false;
      }

      if (vine.leftGrab && vine.rightGrab) {
        const span = Math.abs(right.cursor.x - left.cursor.x);
        // Pulling hands further apart builds tear strain from 0 -> 1
        const targetStrain = clamp((span - 0.24) / 0.34, 0, 1);
        vine.strain += (targetStrain - vine.strain) * Math.min(1, dt * 10);
        if (vine.strain > 0.45 && Math.random() < 0.25) {
          this._spawnLeaves(0.5, vine.y, 1);
        }
        if (vine.strain >= 0.92) {
          vine.snapped = true;
          vine.strain = 1;
          this._spawnLeaves(0.5, vine.y, 16);
          events.push('snap');
        }
      } else {
        vine.strain = Math.max(0, vine.strain - dt * 1.4);
      }
    }

    const snappedCount = this.vines.filter((v) => v.snapped).length;
    const curStrain = vine && !vine.snapped ? vine.strain : 0;
    this.progress = (snappedCount + curStrain * 0.8) / this.vines.length;
    this.tension = curStrain;
    this.resonance = clamp(0.2 + this.progress * 0.8, 0.2, 1);

    if (snappedCount === this.vines.length) {
      this.status = 'unlocked';
      this.progress = 1;
      this.tension = 1;
      this.resonance = 1;
      this.hint = '所有粗藤蔓已被扯斷，封印解除！';
      events.push('unlock');
    } else if (!left.present || !right.present) {
      this.hint = '此處需要雙手！請同時舉起「左手」與「右手」抓住藤蔓兩端。';
    } else if (!vine.leftGrab || !vine.rightGrab) {
      this.hint = `雙手同時「捏合」抓住第 ${curIdx + 1} 條粗藤蔓的左右亮點（已扯斷 ${snappedCount}/${this.vines.length}）。`;
    } else {
      this.hint = '抓住了！雙手用力「向左右兩側拉開」直到把藤蔓扯斷！';
    }

    return this.getTelemetry(events);
  }

  render(ctx, bounds, context) {
    const toPx = (nx, ny) => ({
      x: bounds.left + nx * bounds.width,
      y: bounds.top + ny * bounds.height,
    });

    ctx.save();

    // Faint mechanical lock gear visible underneath the overgrown vines!
    ctx.save();
    ctx.globalAlpha = 0.28 + this.progress * 0.5;
    drawBrassGear(ctx, bounds.cx, bounds.cy, Math.min(bounds.width, bounds.height) * 0.22, 16, this.time * 0.2, 'brass');
    ctx.restore();

    if (this.mode === 'brush') {
      for (const v of this.vines) {
        const top = toPx(v.baseX, 0.10);
        const midX = v.baseX + v.offset;
        const p1 = toPx(v.baseX + v.offset * 0.45, 0.34);
        const p2 = toPx(midX, 0.56);
        const bot = toPx(v.baseX + v.offset * 1.15, 0.88);
        drawOrganicVine(ctx, [top, p1, p2, bot], {
          thickness: v.cleared ? 4.5 : 7,
          leafSize: 13,
          sway: this.time * 1.6 + v.phase,
        });
      }
      if (this.status !== 'unlocked') {
        drawHoloLabel(ctx, '⇄ 揮手撥開藤蔓', bounds.cx, toPx(0, 0.86).y, context.pulseActive ? HOLO_THEME.emerald : '#86efac', 12);
      }
    } else {
      // Tear mode: thick horizontal binding vines
      this.vines.forEach((v, idx) => {
        const isCurrent = idx === this.activeTearIdx && !v.snapped;
        const shake = isCurrent && v.strain > 0.2 ? (Math.random() - 0.5) * v.strain * 8 : 0;
        const yPx = toPx(0, v.y).y + shake;
        const leftAnchor = toPx(0.10, v.y);
        const rightAnchor = toPx(0.90, v.y);

        if (!v.snapped) {
          const mid1 = toPx(0.35, v.y);
          const midC = toPx(0.50, v.y);
          const mid2 = toPx(0.65, v.y);
          mid1.y = yPx;
          midC.y = yPx - v.strain * 6;
          mid2.y = yPx;

          drawOrganicVine(ctx, [leftAnchor, mid1, midC, mid2, rightAnchor], {
            thickness: 9 - v.strain * 2.5,
            leafSize: 13,
            sway: this.time * 1.2 + v.phase,
          });

          // Glowing stress crack at center when straining
          if (v.strain > 0.08 || isCurrent) {
            const stressColor = v.strain > 0.6 ? HOLO_THEME.coral : HOLO_THEME.amber;
            drawGlowCircle(ctx, midC.x, midC.y, 8 + v.strain * 10, stressColor, 16, 2, 'rgba(251,191,36,0.2)');
          }

          // Grab handles for active vine
          if (isCurrent) {
            const lg = toPx(0.36 - v.strain * 0.14, v.y);
            const rg = toPx(0.64 + v.strain * 0.14, v.y);
            const lCol = v.leftGrab ? HOLO_THEME.emerald : HOLO_THEME.mint;
            const rCol = v.rightGrab ? HOLO_THEME.emerald : HOLO_THEME.amber;
            drawGlowCircle(ctx, lg.x, lg.y, 18, lCol, 14, 2, 'rgba(8,26,20,0.85)');
            drawGlowCircle(ctx, rg.x, rg.y, 18, rCol, 14, 2, 'rgba(8,26,20,0.85)');
            drawHoloLabel(ctx, v.leftGrab ? '← PULL' : 'L PINCH', lg.x, lg.y - 28, lCol, 10);
            drawHoloLabel(ctx, v.rightGrab ? 'PULL →' : 'R PINCH', rg.x, rg.y - 28, rCol, 10);
          }
        } else {
          // Snapped vine halves retracting smoothly to left & right edges!
          const gap = 0.04 + v.retract * 0.28;
          const lTip = toPx(0.5 - gap, v.y + v.retract * 0.06);
          const rTip = toPx(0.5 + gap, v.y + v.retract * 0.06);
          drawOrganicVine(ctx, [leftAnchor, lTip], { thickness: 6.5, leafSize: 11, sway: this.time * 2 });
          drawOrganicVine(ctx, [rightAnchor, rTip], { thickness: 6.5, leafSize: 11, sway: this.time * 2 + 1 });
        }
      });

      if (this.status !== 'unlocked') {
        drawHoloLabel(ctx, '← 雙手捏合向兩側扯斷藤蔓 →', bounds.cx, toPx(0, 0.85).y, '#f3d796', 11);
      }
    }

    // Flying leaf & spore particles
    for (const p of this.leafParticles) {
      const px = toPx(p.x, p.y);
      ctx.save();
      ctx.globalAlpha = p.life;
      if (p.glow) {
        drawGlowCircle(ctx, px.x, px.y, 3.5, HOLO_THEME.emerald, 10, 0, '#bbf7d0');
      } else {
        drawLeaf(ctx, px.x, px.y, p.rot, 11);
      }
      ctx.restore();
    }

    ctx.restore();
  }
}
