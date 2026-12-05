// Procedural artisanal woodworking & machined-brass rendering primitives:
// cached walnut/maple woodgrain sheets, mitered brass-bracket workbench frame,
// 1:7 hardwood dovetail tenons, carved woodblock tiles, and 5-notch brass caliper gauge.

import { MIN_OVERLAP } from './joinery.js';

/** Pre-render cached offscreen walnut woodgrain, maple tile grain, and warm vellum textures. */
export function createWorkshopTextures(ctx) {
  return {
    walnutPattern: ctx.createPattern(buildWoodCanvas(160, 160, [56, 35, 22], [35, 21, 13], 0.09), 'repeat'),
    mapleCanvas: buildWoodCanvas(256, 256, [252, 245, 232], [233, 218, 192], 0.14),
    vellumPattern: ctx.createPattern(buildVellumCanvas(128, 128), 'repeat'),
  };
}

/** Render carved walnut woodgrain frame, 6-stop brass L-brackets, drafting vellum, rulers & lighting. */
export function drawAtelierFrame(ctx, w, h, textures) {
  ctx.save();

  // Outer mitered walnut surround with procedural woodgrain
  roundRectPath(ctx, 0, 0, w, h, 14);
  ctx.fillStyle = textures?.walnutPattern || '#3C2618';
  ctx.fill();

  // Subtle top-left bevel sheen & bottom-right wood depth on frame
  const frameLight = ctx.createLinearGradient(0, 0, w, h);
  frameLight.addColorStop(0, 'rgba(255, 225, 175, 0.16)');
  frameLight.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
  frameLight.addColorStop(1, 'rgba(12, 6, 2, 0.35)');
  roundRectPath(ctx, 0, 0, w, h, 14);
  ctx.fillStyle = frameLight;
  ctx.fill();

  // Recessed anisotropic brass inner inlay fillet
  const brassBorder = createBrassGradient(ctx, 0, 0, w, h);
  roundRectPath(ctx, 7, 7, w - 14, h - 14, 10);
  ctx.fillStyle = brassBorder;
  ctx.fill();

  // Warm sunlit drafting vellum mat
  const matGrad = ctx.createRadialGradient(w * 0.34, h * 0.28, 30, w * 0.5, h * 0.5, w * 0.72);
  matGrad.addColorStop(0, '#FFFDF7');
  matGrad.addColorStop(0.58, '#F8F1E3');
  matGrad.addColorStop(1, '#EDE1CA');
  roundRectPath(ctx, 10, 10, w - 20, h - 20, 8);
  ctx.fillStyle = matGrad;
  ctx.fill();

  // Clipped drafting surface details: vellum fiber, faint grid, compass arcs, brass rulers
  ctx.save();
  roundRectPath(ctx, 10, 10, w - 20, h - 20, 8);
  ctx.clip();

  if (textures?.vellumPattern) {
    ctx.fillStyle = textures.vellumPattern;
    ctx.fillRect(10, 10, w - 20, h - 20);
  }

  // Subtle architectural drafting grid
  ctx.strokeStyle = 'rgba(130, 96, 58, 0.08)';
  ctx.lineWidth = 1;
  for (let x = 36; x < w - 14; x += 36) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 14);
    ctx.lineTo(x + 0.5, h - 14);
    ctx.stroke();
  }
  for (let y = 36; y < h - 14; y += 36) {
    ctx.beginPath();
    ctx.moveTo(14, y + 0.5);
    ctx.lineTo(w - 14, y + 0.5);
    ctx.stroke();
  }

  // Delicate joiner's drafting compass arcs & 45-degree bevel watermarks in corners
  ctx.strokeStyle = 'rgba(164, 118, 56, 0.14)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(w - 140, 95, 128, Math.PI * 0.52, Math.PI * 1.06);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w - 140, 95, 96, Math.PI * 0.56, Math.PI * 1.02);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(140, h - 70, 145, -Math.PI * 0.52, -Math.PI * 0.04);
  ctx.stroke();

  // Top & left engraved brass ruler graduations
  ctx.strokeStyle = 'rgba(122, 84, 38, 0.34)';
  ctx.lineWidth = 1;
  for (let x = 36; x < w - 36; x += 12) {
    const major = (x - 36) % 60 === 0;
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 10);
    ctx.lineTo(x + 0.5, major ? 20 : 15);
    ctx.stroke();
  }
  for (let y = 36; y < h - 36; y += 12) {
    const major = (y - 36) % 60 === 0;
    ctx.beginPath();
    ctx.moveTo(10, y + 0.5);
    ctx.lineTo(major ? 20 : 15, y + 0.5);
    ctx.stroke();
  }

  // Soft overhead workshop lamp bloom + subtle inner ambient-occlusion edge
  const lamp = ctx.createRadialGradient(w * 0.25, h * 0.16, 10, w * 0.35, h * 0.25, w * 0.62);
  lamp.addColorStop(0, 'rgba(255, 240, 198, 0.22)');
  lamp.addColorStop(1, 'rgba(255, 240, 198, 0)');
  ctx.fillStyle = lamp;
  ctx.fillRect(10, 10, w - 20, h - 20);

  ctx.strokeStyle = 'rgba(62, 36, 14, 0.18)';
  ctx.lineWidth = 3;
  roundRectPath(ctx, 11, 11, w - 22, h - 22, 7);
  ctx.stroke();
  ctx.restore();

  // 4 Machined brass L-brackets & countersunk slotted screws at workbench corners
  drawCornerBracket(ctx, 6, 6, 1, 1);
  drawCornerBracket(ctx, w - 6, 6, -1, 1);
  drawCornerBracket(ctx, 6, h - 6, 1, -1);
  drawCornerBracket(ctx, w - 6, h - 6, -1, -1);

  ctx.restore();
}

/** Draw physical 1:7 hardwood dovetail tenons bridging overlapping letters (×4 Master gets royal copper-gold!). */
export function drawDovetailBridge(ctx, layout, startCol, overlapLen, yTop, yBot, opts = {}) {
  if (overlapLen < MIN_OVERLAP) return;
  const { active = false, pulse = 1, isKeystone = false, isMaster = overlapLen >= 4 } = opts;
  const xStart = layout.originX + startCol * layout.colPitch;
  const totalW = overlapLen * layout.colPitch - 4;

  ctx.save();
  // Recessed brass-pinned saddle wash uniting the overlapped span
  ctx.fillStyle = isKeystone
    ? `rgba(26, 134, 88, ${0.26 * pulse})`
    : isMaster
      ? `rgba(218, 128, 22, ${0.24 * pulse})`
      : active
        ? `rgba(222, 152, 36, ${0.22 * pulse})`
        : 'rgba(198, 136, 36, 0.14)';
  roundRectPath(ctx, xStart - 4, yTop - 3, totalW + 8, yBot - yTop + 6, 6);
  ctx.fill();

  if (isMaster || isKeystone) {
    ctx.strokeStyle = isKeystone ? 'rgba(25, 118, 76, 0.45)' : 'rgba(196, 112, 18, 0.42)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  const midY = (yTop + yBot) / 2;
  for (let i = 0; i < overlapLen; i += 1) {
    const cx = layout.originX + (startCol + i) * layout.colPitch + layout.tileW / 2;
    const topHalf = isMaster ? 9.5 : 8.2;
    const botHalf = isMaster ? 14.5 : 13.0;

    // 1:7 trapezoidal hardwood dovetail tenon
    ctx.beginPath();
    ctx.moveTo(cx - topHalf, yTop - 2);
    ctx.lineTo(cx + topHalf, yTop - 2);
    ctx.lineTo(cx + botHalf, yBot + 2);
    ctx.lineTo(cx - botHalf, yBot + 2);
    ctx.closePath();

    const grad = ctx.createLinearGradient(cx - botHalf, yTop, cx + botHalf, yBot);
    if (isKeystone) {
      grad.addColorStop(0, '#5AD8A0');
      grad.addColorStop(0.5, '#F6CE66');
      grad.addColorStop(1, '#CC8418');
    } else if (isMaster) {
      grad.addColorStop(0, '#FFE48E');
      grad.addColorStop(0.42, '#EC9E28');
      grad.addColorStop(0.75, '#C46818');
      grad.addColorStop(1, '#984B0D');
    } else {
      grad.addColorStop(0, '#F8DC88');
      grad.addColorStop(0.55, '#DE9D2F');
      grad.addColorStop(1, '#A76B12');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Crisp 0.9px dark glue-line kerf
    ctx.strokeStyle = isKeystone ? '#124D33' : isMaster ? '#663106' : '#744709';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Left chamfer specular highlight inside the tenon
    ctx.beginPath();
    ctx.moveTo(cx - topHalf + 2.2, yTop + 1);
    ctx.lineTo(cx - botHalf + 3.2, yBot - 1);
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Double brass rivet pins on ×4 Master Seams, single countersunk pin on ×2/×3 seams
    if (isMaster) {
      for (const rx of [cx - 4.2, cx + 4.2]) {
        ctx.beginPath();
        ctx.arc(rx, midY, 2.1, 0, Math.PI * 2);
        ctx.fillStyle = '#FFF5D1';
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(cx, midY, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = '#FFF7DE';
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Draw a 3D carved woodgrain letter tile with mortise notches, debossed serif glyph, and material trim. */
export function drawCarvedTile(ctx, x, y, w, h, letter, kind, opts = {}, textures = null) {
  ctx.save();
  const r = 8;

  ctx.shadowColor = opts.lockedPulse
    ? 'rgba(222, 152, 36, 0.42)'
    : kind === 'seam-master'
      ? 'rgba(186, 102, 18, 0.34)'
      : 'rgba(34, 18, 8, 0.24)';
  ctx.shadowBlur = opts.lockedPulse || kind === 'seam-master' ? 11 : 6;
  ctx.shadowOffsetX = 1.2;
  ctx.shadowOffsetY = 3.2;

  const mat = resolveTileMaterial(kind);

  // Lower 3D beveled timber lip
  roundRectPath(ctx, x, y + 3.5, w, h - 1.5, r);
  ctx.fillStyle = mat.lip;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  const faceH = h - 4;
  const grad = ctx.createLinearGradient(x, y, x, y + faceH);
  grad.addColorStop(0, mat.top);
  grad.addColorStop(1, mat.bot);
  roundRectPath(ctx, x, y, w, faceH, r);
  ctx.fillStyle = grad;
  ctx.fill();

  // Subtle unique wood-fiber grain overlay clipped to tile face (zero flat plastic look!)
  if (textures?.mapleCanvas && kind !== 'error') {
    ctx.save();
    roundRectPath(ctx, x, y, w, faceH, r);
    ctx.clip();
    const uvX = Math.abs(Math.round(x * 3 + y * 5)) % 180;
    const uvY = Math.abs(Math.round(y * 7 + x * 2)) % 180;
    ctx.globalAlpha = kind === 'anchor' || kind === 'keystone' || kind === 'keystone-lock' ? 0.1 : 0.24;
    ctx.drawImage(textures.mapleCanvas, uvX, uvY, 64, 64, x, y, w, faceH);
    ctx.restore();
  }

  // Carved border stroke
  const boldBorder = opts.hovered || opts.lockGlow || kind === 'keystone-lock' || kind === 'anchor-seam'
    || kind === 'maple-gilded' || kind === 'draft-gilded' || kind === 'seam-master' || kind === 'shim' || kind === 'draft-shim';
  ctx.lineWidth = kind === 'maple-gilded' || kind === 'draft-gilded' || kind === 'shim' ? 2.5 : boldBorder ? 2.1 : 1.4;
  ctx.strokeStyle = opts.hovered ? '#1C6E4A' : opts.lockGlow && kind !== 'draft-gilded' ? '#F5C451' : mat.stroke;
  roundRectPath(ctx, x, y, w, faceH, r);
  ctx.stroke();

  // Inlaid inner hairline frame for Gilded ★ or Machined Brass ✦ Shim tiles
  if (kind === 'maple-gilded' || kind === 'draft-gilded' || kind === 'shim' || kind === 'draft-shim') {
    roundRectPath(ctx, x + 3.5, y + 3.5, w - 7, faceH - 7, 5);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = kind === 'shim' || kind === 'draft-shim'
      ? 'rgba(116, 70, 8, 0.55)'
      : 'rgba(214, 142, 22, 0.6)';
    ctx.stroke();
  }

  // Top chamfer highlight line
  ctx.beginPath();
  ctx.moveTo(x + 7, y + 2);
  ctx.lineTo(x + w - 7, y + 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.48)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Physical carved mortise sockets where brass tenons lock into top/bottom edges
  if (opts.hasTopMortise) {
    ctx.fillStyle = 'rgba(90, 52, 10, 0.34)';
    ctx.fillRect(x + w / 2 - 9, y + 0.5, 18, 3);
  }
  if (opts.tailConnector) {
    ctx.fillStyle = '#D69422';
    ctx.fillRect(x + 8, y + faceH - 3.5, w - 16, 3.2);
  }

  // Corner micro-rivets on Brass Shim tiles
  if (kind === 'shim' || kind === 'draft-shim') {
    for (const [rx, ry] of [[x + 6, y + 6], [x + w - 6, y + faceH - 6], [x + 6, y + faceH - 6]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 1.7, 0, Math.PI * 2);
      ctx.fillStyle = '#73460A';
      ctx.fill();
    }
  }

  // Engraved woodblock letterform (subtle catchlight + crisp dark/ivory ink)
  const fontSize = Math.round(h * 0.55);
  const glyph = String(letter || '').toUpperCase();
  ctx.font = `800 ${fontSize}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const gx = x + w / 2;
  const gy = y + faceH / 2 + 1;

  if (mat.lightText) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillText(glyph, gx, gy + 1.2);
  } else {
    ctx.fillStyle = 'rgba(255, 252, 242, 0.65)';
    ctx.fillText(glyph, gx, gy + 1);
  }
  ctx.fillStyle = mat.text;
  ctx.fillText(glyph, gx, gy);

  // Corner hallmark stamp (★ for Gilded +75, ✦ for Brass Shim wild)
  if (opts.gildedStar) {
    ctx.fillStyle = '#B56E06';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('★', x + w - 4, y + 2);
  } else if (kind === 'shim' || kind === 'draft-shim') {
    ctx.fillStyle = '#5E3404';
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('✦', x + w - 4, y + 2);
  }

  ctx.restore();
}

/** Draw diegetic 5-notch brass caliper joint gauge (I · II · III · IV · V) inlaid in the top bezel. */
export function drawCaliperJointGauge(ctx, x, y, jointsUsed, maxJoints = 5) {
  const numerals = ['I', 'II', 'III', 'IV', 'V'];
  const pillW = 166;
  const pillH = 26;

  ctx.save();
  roundRectPath(ctx, x, y, pillW, pillH, 8);
  ctx.fillStyle = 'rgba(54, 34, 21, 0.92)';
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = '#C9953B';
  ctx.stroke();

  ctx.fillStyle = '#E6C995';
  ctx.font = '800 9.5px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('JOINTS', x + 9, y + pillH / 2 + 0.5);

  for (let i = 0; i < maxJoints; i += 1) {
    const nx = x + 56 + i * 21;
    const ny = y + pillH / 2;
    const filled = i < jointsUsed;
    roundRectPath(ctx, nx - 8, ny - 8, 17, 16, 4);
    ctx.fillStyle = filled ? '#EBB548' : 'rgba(255, 245, 224, 0.1)';
    ctx.fill();
    ctx.strokeStyle = filled ? '#FFF1BA' : 'rgba(214, 176, 114, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = filled ? '#281706' : '#BFA889';
    ctx.font = '800 9.5px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(numerals[i] || String(i + 1), nx + 0.5, ny + 0.5);
  }
  ctx.restore();
}

/** Rounded rectangle path helper exported for shared canvas overlays. */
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

function resolveTileMaterial(kind) {
  if (kind === 'anchor') {
    return { top: '#4B3324', bot: '#312015', lip: '#1E120B', stroke: '#74543E', text: '#FFF7E8', lightText: true };
  }
  if (kind === 'anchor-seam') {
    return { top: '#634329', bot: '#432B18', lip: '#23150B', stroke: '#E7B146', text: '#FFE496', lightText: true };
  }
  if (kind === 'seam') {
    return { top: '#FDE19A', bot: '#E5AA3E', lip: '#AA6E14', stroke: '#AE7417', text: '#261706', lightText: false };
  }
  if (kind === 'seam-master') {
    return { top: '#FFE9A3', bot: '#DE8F22', lip: '#8F480B', stroke: '#9E5310', text: '#241103', lightText: false };
  }
  if (kind === 'maple-gilded') {
    return { top: '#FFFDF7', bot: '#F4E9D4', lip: '#C6881C', stroke: '#D48F1A', text: '#22160A', lightText: false };
  }
  if (kind === 'shim') {
    return { top: '#F6E2A4', bot: '#C59238', lip: '#7D5410', stroke: '#8E5E12', text: '#211304', lightText: false };
  }
  if (kind === 'draft') {
    return { top: '#E5F8EE', bot: '#C4ECD8', lip: '#1C6D49', stroke: '#1C6D49', text: '#0F3E28', lightText: false };
  }
  if (kind === 'draft-gilded') {
    return { top: '#EAF9F0', bot: '#C5EED8', lip: '#1A6845', stroke: '#D48F1A', text: '#0F3A25', lightText: false };
  }
  if (kind === 'draft-shim') {
    return { top: '#FBF0C4', bot: '#D7B056', lip: '#1A6845', stroke: '#1A6845', text: '#1D290E', lightText: false };
  }
  if (kind === 'error') {
    return { top: '#FCEAE6', bot: '#F6CFC6', lip: '#B53825', stroke: '#C2412D', text: '#8E2314', lightText: false };
  }
  if (kind === 'keystone') {
    return { top: '#244F48', bot: '#173732', lip: '#0E2420', stroke: '#5F8C83', text: '#FFF8EC', lightText: true };
  }
  if (kind === 'keystone-lock') {
    return { top: '#255D52', bot: '#173E37', lip: '#0E2823', stroke: '#E9B147', text: '#FFE598', lightText: true };
  }
  return { top: '#FFFDF8', bot: '#F1E5CF', lip: '#C4AB89', stroke: '#B49874', text: '#1E1813', lightText: false };
}

function createBrassGradient(ctx, x0, y0, x1, y1) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  g.addColorStop(0.0, '#C59038');
  g.addColorStop(0.22, '#F3DB86');
  g.addColorStop(0.45, '#9C6B1D');
  g.addColorStop(0.68, '#EAC560');
  g.addColorStop(0.86, '#7C5414');
  g.addColorStop(1.0, '#C7943A');
  return g;
}

function drawCornerBracket(ctx, cx, cy, sx, sy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(sx, sy);

  // Machined L-plate bracket
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(28, 0);
  ctx.lineTo(28, 7);
  ctx.lineTo(7, 7);
  ctx.lineTo(7, 28);
  ctx.lineTo(0, 28);
  ctx.closePath();
  ctx.fillStyle = createBrassGradient(ctx, 0, 0, 28, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(72, 42, 6, 0.72)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Slotted brass corner screw
  const rx = 14;
  const ry = 14;
  ctx.beginPath();
  ctx.arc(rx, ry, 4.4, 0, Math.PI * 2);
  ctx.fillStyle = '#7D5210';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(rx - 0.5, ry - 0.5, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = '#F6DB85';
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(rx - 2.2, ry - 1.3);
  ctx.lineTo(rx + 2.0, ry + 1.5);
  ctx.strokeStyle = 'rgba(78, 46, 8, 0.72)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  ctx.restore();
}

function buildWoodCanvas(w, h, lightRgb, darkRgb, grainAmp) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const wave = Math.sin(y * 0.24 + Math.sin(x * 0.045) * 3.1 + Math.sin((x + y) * 0.025) * 1.4);
      const fiber = Math.sin(y * 0.85 + Math.cos(x * 0.09) * 1.8) * 0.25;
      const t = Math.max(0, Math.min(1, 0.5 + (wave * 0.42 + fiber) * (0.6 + grainAmp)));
      const idx = (y * w + x) * 4;
      d[idx] = Math.round(darkRgb[0] + (lightRgb[0] - darkRgb[0]) * t);
      d[idx + 1] = Math.round(darkRgb[1] + (lightRgb[1] - darkRgb[1]) * t);
      d[idx + 2] = Math.round(darkRgb[2] + (lightRgb[2] - darkRgb[2]) * t);
      d[idx + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function buildVellumCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 640; i += 1) {
    const x = Math.floor(rand() * w);
    const y = Math.floor(rand() * h);
    const alpha = 0.015 + rand() * 0.026;
    g.fillStyle = rand() > 0.45 ? `rgba(118, 84, 46, ${alpha})` : `rgba(255, 253, 246, ${alpha * 1.5})`;
    g.fillRect(x, y, rand() > 0.65 ? 2 : 1, 1);
  }
  return c;
}
