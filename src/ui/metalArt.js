// Procedural realistic mechanical metal (brushed steel, aged brass, rivets, gears)
// & organic forest vines / leaves / moss rendering helpers.

export function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

export function drawRivet(ctx, x, y, r = 6, brass = true) {
  ctx.save();
  // Recessed socket shadow
  ctx.beginPath();
  ctx.arc(x, y, r + 1.5, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
  ctx.fill();

  // Metallic dome gradient
  const grad = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.1, x, y, r);
  if (brass) {
    grad.addColorStop(0, '#f3d796');
    grad.addColorStop(0.45, '#a88440');
    grad.addColorStop(0.85, '#59421d');
    grad.addColorStop(1, '#2d200d');
  } else {
    grad.addColorStop(0, '#c8d5cf');
    grad.addColorStop(0.45, '#6a7a74');
    grad.addColorStop(0.85, '#333d39');
    grad.addColorStop(1, '#1a201e');
  }
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  // Screw slot
  ctx.strokeStyle = 'rgba(10, 12, 10, 0.75)';
  ctx.lineWidth = Math.max(1.2, r * 0.24);
  ctx.beginPath();
  ctx.moveTo(x - r * 0.55, y - r * 0.32);
  ctx.lineTo(x + r * 0.55, y + r * 0.32);
  ctx.stroke();
  ctx.restore();
}

export function drawMetalPlate(ctx, x, y, w, h, r = 16) {
  ctx.save();
  // Deep cast shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, x, y, w, h, r);
  const baseGrad = ctx.createLinearGradient(x, y, x + w, y + h);
  baseGrad.addColorStop(0, '#2e3834');
  baseGrad.addColorStop(0.32, '#1f2824');
  baseGrad.addColorStop(0.68, '#161d1a');
  baseGrad.addColorStop(1, '#26302b');
  ctx.fillStyle = baseGrad;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Clip inside plate for brushed metal texture & moss patina
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.clip();

  // Brushed horizontal grain lines
  ctx.strokeStyle = 'rgba(210, 235, 225, 0.03)';
  ctx.lineWidth = 1;
  for (let py = y + 2; py < y + h; py += 3) {
    ctx.beginPath();
    ctx.moveTo(x, py);
    ctx.lineTo(x + w, py);
    ctx.stroke();
  }

  // Subtle moss patina patches near corners
  const mossSpots = [
    [x + w * 0.06, y + h * 0.08, w * 0.22],
    [x + w * 0.92, y + h * 0.88, w * 0.24],
    [x + w * 0.88, y + h * 0.12, w * 0.16],
  ];
  for (const [mx, my, mr] of mossSpots) {
    const mg = ctx.createRadialGradient(mx, my, 2, mx, my, mr);
    mg.addColorStop(0, 'rgba(54, 108, 62, 0.24)');
    mg.addColorStop(0.6, 'rgba(32, 74, 44, 0.1)');
    mg.addColorStop(1, 'rgba(15, 35, 22, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Outer machined bevel
  roundRectPath(ctx, x, y, w, h, r);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(165, 190, 178, 0.28)';
  ctx.stroke();

  roundRectPath(ctx, x + 5, y + 5, w - 10, h - 10, Math.max(4, r - 4));
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
  ctx.stroke();

  // Corner brass rivets
  const inset = 18;
  drawRivet(ctx, x + inset, y + inset, 6.5, true);
  drawRivet(ctx, x + w - inset, y + inset, 6.5, true);
  drawRivet(ctx, x + inset, y + h - inset, 6.5, true);
  drawRivet(ctx, x + w - inset, y + h - inset, 6.5, true);

  ctx.restore();
}

export function drawBrassGear(ctx, cx, cy, outerR, teeth = 16, rotation = 0, tone = 'brass') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  const innerR = outerR * 0.84;
  const toothAngle = (Math.PI * 2) / teeth;

  ctx.beginPath();
  for (let i = 0; i < teeth; i += 1) {
    const a0 = i * toothAngle;
    const a1 = a0 + toothAngle * 0.22;
    const a2 = a0 + toothAngle * 0.48;
    const a3 = a0 + toothAngle * 0.72;
    if (i === 0) ctx.moveTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    else ctx.lineTo(Math.cos(a0) * innerR, Math.sin(a0) * innerR);
    ctx.lineTo(Math.cos(a1) * outerR, Math.sin(a1) * outerR);
    ctx.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    ctx.lineTo(Math.cos(a3) * innerR, Math.sin(a3) * innerR);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(-outerR * 0.25, -outerR * 0.25, outerR * 0.1, 0, 0, outerR);
  if (tone === 'brass') {
    grad.addColorStop(0, '#c8a45c');
    grad.addColorStop(0.55, '#7e612d');
    grad.addColorStop(1, '#3d2c12');
  } else {
    grad.addColorStop(0, '#8ea19a');
    grad.addColorStop(0.55, '#4b5954');
    grad.addColorStop(1, '#202825');
  }
  ctx.fillStyle = grad;
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 10;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.22)';
  ctx.stroke();

  // Inner cutout spokes
  ctx.globalCompositeOperation = 'destination-out';
  const holeR = innerR * 0.26;
  for (let i = 0; i < 5; i += 1) {
    const a = (i * Math.PI * 2) / 5;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * innerR * 0.54, Math.sin(a) * innerR * 0.54, holeR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  // Center hub
  ctx.beginPath();
  ctx.arc(0, 0, innerR * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = tone === 'brass' ? '#5e4620' : '#323c38';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  drawRivet(ctx, 0, 0, Math.max(4, innerR * 0.12), tone !== 'brass');

  ctx.restore();
}

export function drawMetallicKnob(ctx, x, y, r, { active = false, unlocked = false, brass = true } = {}) {
  ctx.save();
  // Drop shadow
  ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 5;

  // Knurled outer ring
  const outerGrad = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  if (brass) {
    outerGrad.addColorStop(0, '#f0d592');
    outerGrad.addColorStop(0.5, '#9d7939');
    outerGrad.addColorStop(0.88, '#513c18');
    outerGrad.addColorStop(1, '#261b0a');
  } else {
    outerGrad.addColorStop(0, '#cad6d1');
    outerGrad.addColorStop(0.5, '#687872');
    outerGrad.addColorStop(0.88, '#303936');
    outerGrad.addColorStop(1, '#161b19');
  }

  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = outerGrad;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Knurling notches around rim
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI * 2) / 16;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(a) * (r * 0.78), y + Math.sin(a) * (r * 0.78));
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    ctx.stroke();
  }

  // Inner machined cap
  const capGrad = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, 1, x, y, r * 0.72);
  capGrad.addColorStop(0, '#3a4641');
  capGrad.addColorStop(1, '#141a18');
  ctx.beginPath();
  ctx.arc(x, y, r * 0.68, 0, Math.PI * 2);
  ctx.fillStyle = capGrad;
  ctx.fill();

  // Subtle bioluminescent status jewel in center
  const jewelColor = unlocked ? '#4ade80' : active ? '#5eead4' : '#fbbf24';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.28, 0, Math.PI * 2);
  ctx.fillStyle = jewelColor;
  ctx.shadowColor = jewelColor;
  ctx.shadowBlur = active || unlocked ? 14 : 6;
  ctx.fill();
  ctx.restore();
}

export function drawMachinedTrack(ctx, pts, width = 26) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer chamfered steel lip
  ctx.beginPath();
  pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.lineWidth = width + 6;
  ctx.strokeStyle = 'rgba(170, 195, 185, 0.22)';
  ctx.stroke();

  // Deep dark recessed channel
  ctx.lineWidth = width;
  ctx.strokeStyle = '#090e0c';
  ctx.stroke();

  // Inner metallic rail grooves
  ctx.lineWidth = width - 8;
  ctx.strokeStyle = '#121a17';
  ctx.stroke();

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(180, 150, 90, 0.32)';
  ctx.stroke();
  ctx.restore();
}

export function drawLeaf(ctx, x, y, angle, size = 12, tone = '#2f6a3c') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  const grad = ctx.createLinearGradient(0, 0, size * 1.4, 0);
  grad.addColorStop(0, '#1e4728');
  grad.addColorStop(0.65, tone);
  grad.addColorStop(1, '#5ca864');

  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(size * 0.65, -size * 0.55, size * 1.45, 0);
  ctx.quadraticCurveTo(size * 0.65, size * 0.55, 0, 0);
  ctx.fillStyle = grad;
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 4;
  ctx.fill();

  // Center leaf vein
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(167, 243, 208, 0.32)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(2, 0);
  ctx.lineTo(size * 1.25, 0);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws an organic woody forest vine with alternating leaves & subtle dew glow.
 * pts: array of { x, y }
 */
export function drawOrganicVine(ctx, pts, { thickness = 5, leafSize = 11, sway = 0 } = {}) {
  if (pts.length < 2) return;
  ctx.save();

  // Apply gentle ambient sway to middle/end points
  const swayed = pts.map((p, i) => {
    const factor = i / (pts.length - 1);
    return {
      x: p.x + Math.sin(sway + i * 1.1) * 2.5 * factor,
      y: p.y + Math.cos(sway * 0.8 + i * 0.9) * 2.0 * factor,
    };
  });

  // Cast shadow on metal
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(swayed[0].x, swayed[0].y + 4);
  for (let i = 1; i < swayed.length - 1; i += 1) {
    const mx = (swayed[i].x + swayed[i + 1].x) * 0.5;
    const my = (swayed[i].y + swayed[i + 1].y) * 0.5 + 4;
    ctx.quadraticCurveTo(swayed[i].x, swayed[i].y + 4, mx, my);
  }
  const last = swayed[swayed.length - 1];
  ctx.lineTo(last.x, last.y + 4);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.65)';
  ctx.lineWidth = thickness + 2;
  ctx.stroke();

  // Main woody vine stem
  ctx.beginPath();
  ctx.moveTo(swayed[0].x, swayed[0].y);
  for (let i = 1; i < swayed.length - 1; i += 1) {
    const mx = (swayed[i].x + swayed[i + 1].x) * 0.5;
    const my = (swayed[i].y + swayed[i + 1].y) * 0.5;
    ctx.quadraticCurveTo(swayed[i].x, swayed[i].y, mx, my);
  }
  ctx.lineTo(last.x, last.y);
  ctx.strokeStyle = '#24452b';
  ctx.lineWidth = thickness;
  ctx.stroke();

  // Top highlight ridge on vine
  ctx.strokeStyle = 'rgba(116, 186, 118, 0.45)';
  ctx.lineWidth = Math.max(1, thickness * 0.32);
  ctx.stroke();

  // Alternating leaves along segments
  for (let i = 1; i < swayed.length; i += 1) {
    const a = swayed[i - 1];
    const b = swayed[i];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const side = i % 2 === 0 ? 1 : -1;
    const lx = a.x + (b.x - a.x) * 0.55;
    const ly = a.y + (b.y - a.y) * 0.55;
    drawLeaf(ctx, lx, ly, ang + side * 0.68, leafSize * (0.85 + (i % 3) * 0.12));

    // Occasional tiny glowing forest bud
    if (i % 2 === 1) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.2, 0, Math.PI * 2);
      ctx.fillStyle = '#86efac';
      ctx.shadowColor = '#4ade80';
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}
