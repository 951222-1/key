export const HOLO_THEME = {
  bgDeep: '#050c0a',
  emerald: '#4ade80',
  mint: '#5eead4',
  cyan: '#2dd4bf',
  amber: '#fbbf24',
  coral: '#fb7185',
  dimLine: 'rgba(94, 234, 212, 0.22)',
  midLine: 'rgba(94, 234, 212, 0.45)',
  textLight: '#ecfdf5',
  textMuted: 'rgba(209, 250, 229, 0.6)',
};

export function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

export function normToStage(pt, bounds) {
  return {
    x: bounds.left + pt.x * bounds.width,
    y: bounds.top + pt.y * bounds.height,
  };
}

export function drawGlowCircle(ctx, x, y, r, color, glow = 16, lineWidth = 2, fill = null) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = glow;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (lineWidth > 0) {
    ctx.lineWidth = lineWidth;
    ctx.strokeStyle = color;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawHoloLabel(ctx, text, x, y, color = HOLO_THEME.mint, size = 12) {
  ctx.save();
  ctx.font = `600 ${size}px "JetBrains Mono", "Consolas", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = color;
  ctx.shadowBlur = 10;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export class BaseLock {
  constructor(config = {}) {
    this.id = config.id ?? 'lock';
    this.type = config.type ?? 'base';
    this.title = config.title ?? 'UNKNOWN LOCK';
    this.requiredHands = config.requiredHands ?? 1;
    this.config = config;
    this.status = 'active'; // 'active' | 'unlocked' | 'failed'
    this.progress = 0;
    this.tension = 0;
    this.resonance = 0.2;
    this.hint = '';
    this.time = 0;
  }

  reset() {
    this.status = 'active';
    this.progress = 0;
    this.tension = 0;
    this.resonance = 0.2;
    this.time = 0;
  }

  // eslint-disable-next-line no-unused-vars
  update(dt, hands, context) {
    this.time += dt;
    return this.getTelemetry();
  }

  // eslint-disable-next-line no-unused-vars
  render(ctx, bounds, context) {}

  getTelemetry(events = []) {
    return {
      progress: clamp(this.progress, 0, 1),
      tension: clamp(this.tension, 0, 1),
      resonance: clamp(this.resonance, 0, 1),
      status: this.status,
      hint: this.hint,
      events,
    };
  }
}
