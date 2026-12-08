import { MAZE_NODES, NODE_MAP, getAllEdges } from '../game/mazeGraph.js';

/**
 * Unlockable Fog-of-War Forest Compass Mini-Map!
 * Hidden until player unlocks the Apprentice Chest (C0) and receives 'forest-compass'.
 * Centers smoothly on the adventurer, reveals only visited nodes & adjacent edges,
 * and marks unopened chests (🎁), broken bridge (🔧), boss gates (🏛️), and cleared paths.
 */
export class MiniMapRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.edges = getAllEdges();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(rect.width * dpr);
    this.canvas.height = Math.round(rect.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  render(stageManager, heroPos, facingDir, time) {
    const rect = this.canvas.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (w <= 0 || h <= 0) return;
    const ctx = this.ctx;

    ctx.clearRect(0, 0, w, h);

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.24, 0, Math.PI * 2);
    ctx.arc(w / 2, h / 2, w * 0.44, 0, Math.PI * 2);
    ctx.moveTo(w / 2, 4);
    ctx.lineTo(w / 2, h - 4);
    ctx.moveTo(4, h / 2);
    ctx.lineTo(w - 4, h / 2);
    ctx.stroke();

    // Scale world (x, z) centered on adventurer (north/-Z is UP on map!)
    const scale = 2.05;
    const toMap = (wx, wz) => ({
      x: w / 2 + (wx - heroPos.x) * scale,
      y: h / 2 + (wz - heroPos.z) * scale,
    });

    // Discoverable set = visited nodes + any immediate neighbor of a visited node (fog edge!)
    const visited = stageManager.visitedIds;
    const revealed = new Set(visited);
    for (const id of visited) {
      const n = NODE_MAP[id];
      if (!n) continue;
      if (n.next) revealed.add(n.next);
      if (n.left) revealed.add(n.left);
      if (n.right) revealed.add(n.right);
      if (n.back) revealed.add(n.back);
    }

    // Draw revealed edges
    for (const [uId, vId] of this.edges) {
      if (!visited.has(uId) && !visited.has(vId)) continue;
      const u = NODE_MAP[uId];
      const v = NODE_MAP[vId];
      const a = toMap(u.pos[0], u.pos[2]);
      const b = toMap(v.pos[0], v.pos[2]);

      const bothVisited = visited.has(uId) && visited.has(vId);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = bothVisited ? 'rgba(74, 222, 128, 0.72)' : 'rgba(94, 234, 212, 0.26)';
      ctx.lineWidth = bothVisited ? 2.4 : 1.5;
      if (!bothVisited) ctx.setLineDash([3, 3]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Draw revealed nodes
    for (const n of MAZE_NODES) {
      if (!revealed.has(n.id)) continue;
      const pt = toMap(n.pos[0], n.pos[2]);
      if (pt.x < -12 || pt.x > w + 12 || pt.y < -12 || pt.y > h + 12) continue;

      const isCleared = stageManager.clearedIds.has(n.id);
      const isVisited = visited.has(n.id);

      let col = 'rgba(148, 163, 184, 0.45)';
      let rad = 3.5;
      if (n.kind === 'junction') {
        col = isVisited ? '#5eead4' : 'rgba(94, 234, 212, 0.35)';
        rad = 4;
      } else if (n.kind === 'chest') {
        col = isCleared ? '#4ade80' : '#fbbf24';
        rad = isCleared ? 3.5 : 5;
      } else if (n.kind === 'repair') {
        col = isCleared ? '#4ade80' : '#fb7185';
        rad = 5;
      } else if (n.kind === 'boss') {
        col = isCleared ? '#4ade80' : '#2dd4bf';
        rad = 6;
      } else if (isCleared) {
        col = '#4ade80';
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
      ctx.fillStyle = isVisited || n.kind === 'chest' || n.kind === 'boss' ? col : '#0b1814';
      ctx.fill();
      ctx.lineWidth = 1.4;
      ctx.strokeStyle = col;
      if (!isCleared && (n.kind === 'chest' || n.kind === 'boss' || n.kind === 'repair')) {
        ctx.shadowColor = col;
        ctx.shadowBlur = 8;
      }
      ctx.stroke();
      ctx.restore();

      // Tiny crisp label for major maze landmarks
      if (n.kind === 'chest' || n.kind === 'boss' || n.kind === 'repair' || n.kind === 'junction') {
        ctx.font = '700 8px Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = isCleared ? 'rgba(187,247,208,0.75)' : '#f8fafc';
        ctx.fillText(n.id, pt.x, pt.y - rad - 3);
      }
    }

    // Adventurer pulsing directional arrow at center of radar
    const ang = Math.atan2(facingDir.z, facingDir.x);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(ang);
    const pulse = 1 + Math.sin(time * 5) * 0.12;
    ctx.scale(pulse, pulse);
    ctx.beginPath();
    ctx.moveTo(7, 0);
    ctx.lineTo(-5, -4.5);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-5, 4.5);
    ctx.closePath();
    ctx.fillStyle = '#fef3c7';
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 10;
    ctx.fill();
    ctx.restore();
  }
}
