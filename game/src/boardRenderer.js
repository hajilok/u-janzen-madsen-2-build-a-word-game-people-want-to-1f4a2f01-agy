// High-DPI workbench canvas renderer: 3D carved wood tiles, physical brass dovetail tenons,
// inlaid gilded rack frames, blueprint cartouche, Keystone lock beam, and sawdust/brass sparks.

import { BOARD_H, BOARD_W, computeBoardLayout } from './boardLayout.js';
import {
  evaluateDraftFeedback,
  findKeystoneOverlap,
  findValidSeams,
  MAX_JOINTS,
  MIN_OVERLAP,
} from './joinery.js';

/** Create a stateful board renderer with cached paper-grain texture, sparks, and hit zones. */
export function createBoardRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = BOARD_W * dpr;
  canvas.height = BOARD_H * dpr;
  ctx.scale(dpr, dpr);

  return {
    canvas,
    ctx,
    dpr,
    grainPattern: createParchmentGrain(ctx),
    particles: [],
    seamHitBoxes: [],
    hoveredSeamLen: null,
    lastLayout: null,
  };
}

/** Main per-frame canvas render pass for the DOVETAIL workbench. */
export function renderJoineryBoard(renderer, state, lexicon, nowMs = performance.now()) {
  const { ctx } = renderer;
  ctx.save();

  drawWorkbenchBackdrop(ctx, renderer.grainPattern);

  const byId = new Map(state.rack.map((t) => [t.id, t]));
  const lastEntry = state.chain[state.chain.length - 1];
  const seamText = lastEntry.word.slice(-state.draft.seamLen);
  const suffixTiles = state.draft.tileIds.map((id) => byId.get(id)).filter(Boolean);
  const suffixStr = suffixTiles.map((t) => t.letter).join('') + state.draft.missingChars.join('');
  const draftWord = seamText + suffixStr;

  const feedback = evaluateDraftFeedback(state, lexicon);
  const draftValid = Boolean(feedback.preview && feedback.preview.ok);
  const draftLocksKeystone = Boolean(draftValid && feedback.preview.locksKeystone);
  const draftKeystoneOv = draftLocksKeystone
    ? feedback.preview.keystoneOverlap
    : findKeystoneOverlap(draftWord, state.blueprint.keystone);

  const layout = computeBoardLayout(state, draftWord, draftLocksKeystone, draftKeystoneOv);
  renderer.lastLayout = layout;
  renderer.seamHitBoxes = [];

  let shakeX = 0;
  if (state.shakeTime > 0 && nowMs - state.shakeTime < 280) {
    const p = (nowMs - state.shakeTime) / 280;
    shakeX = Math.sin(p * Math.PI * 5) * (1 - p) * 7;
  }

  drawBlueprintCartouche(ctx, state, layout);
  drawMaterialLegend(ctx, layout, state);

  // 1. Dovetail brass bridges between consecutive forged rows.
  for (let i = 1; i < state.chain.length; i += 1) {
    const row = state.chain[i];
    const yPrevBottom = layout.originY + (i - 1) * layout.rowPitch + layout.tileH;
    const yCurTop = layout.originY + i * layout.rowPitch;
    drawDovetailPins(ctx, layout, row.colOffset, row.overlapLen, yPrevBottom, yCurTop, false, 1);
  }

  // 2. Active dovetail bridge from top forged word to live draft row.
  const activeRowIdx = state.chain.length;
  if (layout.showActiveRow) {
    const yPrevBottom = layout.originY + (activeRowIdx - 1) * layout.rowPitch + layout.tileH;
    const yCurTop = layout.originY + activeRowIdx * layout.rowPitch;
    const pulse = 0.8 + 0.2 * Math.sin(nowMs * 0.005);
    drawDovetailPins(ctx, layout, layout.activeColOffset, state.draft.seamLen, yPrevBottom, yCurTop, true, pulse);
  }

  // 3. Keystone lock bridge when won OR when live draft locks into Keystone.
  const keystoneRowIdx = layout.totalRows - 1;
  const keystoneTopY = layout.originY + keystoneRowIdx * layout.rowPitch;
  if (state.status === 'won') {
    const prevBottom = layout.originY + (state.chain.length - 1) * layout.rowPitch + layout.tileH;
    drawDovetailPins(ctx, layout, layout.keystoneCol, state.keystoneLockLen, prevBottom, keystoneTopY, true, 1, true);
  } else if (layout.showActiveRow && draftLocksKeystone) {
    const activeBottom = layout.originY + activeRowIdx * layout.rowPitch + layout.tileH;
    const pulse = 0.85 + 0.15 * Math.sin(nowMs * 0.007);
    drawDovetailPins(ctx, layout, layout.keystoneCol, draftKeystoneOv, activeBottom, keystoneTopY, true, pulse, true);
  }

  // 4. Forged chain rows (free seam tiles = gold; spent rack tiles = maple, with brass double-frame if gilded ★).
  const validSeams = state.status === 'playing' ? findValidSeams(lastEntry.word, lexicon) : [];
  const validSeamLengths = new Set(validSeams.map((s) => s.len));

  for (let i = 0; i < state.chain.length; i += 1) {
    const entry = state.chain[i];
    const rowY = layout.originY + i * layout.rowPitch;
    const isTopWord = i === state.chain.length - 1 && layout.showActiveRow;
    const nextRow = i + 1 < state.chain.length ? state.chain[i + 1] : null;
    const tailOverlapLen = nextRow
      ? nextRow.overlapLen
      : isTopWord
        ? state.draft.seamLen
        : state.status === 'won' && i === state.chain.length - 1
          ? state.keystoneLockLen
          : 0;

    let popOffsetY = 0;
    if (entry.forgedAt > 0 && nowMs - entry.forgedAt < 260) {
      const t = (nowMs - entry.forgedAt) / 260;
      popOffsetY = (1 - t) * (1 - t) * 12;
    }

    for (let c = 0; c < entry.word.length; c += 1) {
      const tx = layout.originX + (entry.colOffset + c) * layout.colPitch;
      const ty = rowY + popOffsetY;
      const inLeftSeam = !entry.isAnchor && c < entry.overlapLen;
      const inRightTail = tailOverlapLen > 0 && c >= entry.word.length - tailOverlapLen;
      const isGilded = Boolean(entry.gildedTileIndices && entry.gildedTileIndices.includes(c));

      let kind = 'maple';
      if (entry.isAnchor) kind = inRightTail ? 'anchor-seam' : 'anchor';
      else if (inLeftSeam) kind = 'seam';
      else if (isGilded) kind = 'maple-gilded';

      drawCarvedTile(ctx, tx, ty, layout.tileW, layout.tileH, entry.word[c], kind, {
        gildedStar: isGilded,
        tailConnector: !entry.isAnchor && !inLeftSeam && inRightTail,
        hovered: isTopWord && renderer.hoveredSeamLen === entry.word.length - c,
      });

      if (isTopWord) {
        const lenFromHere = entry.word.length - c;
        if (validSeamLengths.has(lenFromHere)) {
          renderer.seamHitBoxes.push({ x: tx, y: ty, w: layout.tileW, h: layout.tileH, seamLen: lenFromHere });
        }
      }
    }

    if (entry.isAnchor) {
      const endX = layout.originX + (entry.colOffset + entry.word.length) * layout.colPitch + 10;
      drawPillBadge(ctx, endX, rowY + layout.tileH / 2, 'ANCHOR', '#3B281C', '#FFF7E8', '#B8894A', 'left');
    } else {
      const starMark = entry.gildedTileIndices.length > 0 ? ' ★' : '';
      const label = `${entry.overlapText.toUpperCase()} ×${entry.overlapLen}${starMark}  +${entry.totalPoints}`;
      drawRowCallout(ctx, layout, entry.colOffset, entry.word.length, rowY, label, '#FFF9EE', '#2C1F15', '#C78A26', 18);
    }
  }

  // 5. Live Active Draft Row.
  if (layout.showActiveRow) {
    const activeY = layout.originY + activeRowIdx * layout.rowPitch;
    const totalSlots = Math.min(8, Math.max(draftWord.length, state.draft.seamLen + 2));

    const railX = layout.originX + layout.activeColOffset * layout.colPitch - 7 + shakeX;
    const railW = totalSlots * layout.colPitch + 10;
    ctx.save();
    roundRectPath(ctx, railX, activeY - 6, railW, layout.tileH + 12, 11);
    ctx.fillStyle = draftLocksKeystone
      ? 'rgba(28, 110, 74, 0.13)'
      : draftValid
        ? 'rgba(28, 110, 74, 0.08)'
        : 'rgba(201, 123, 22, 0.08)';
    ctx.fill();
    ctx.lineWidth = draftLocksKeystone ? 2.2 : 1.6;
    ctx.setLineDash(draftValid ? [] : [6, 4]);
    ctx.strokeStyle = draftLocksKeystone ? '#1C6E4A' : draftValid ? '#2A855C' : '#C78A26';
    ctx.stroke();
    ctx.restore();

    for (let c = 0; c < totalSlots; c += 1) {
      const tx = layout.originX + (layout.activeColOffset + c) * layout.colPitch + shakeX;
      if (c < state.draft.seamLen) {
        drawCarvedTile(ctx, tx, activeY, layout.tileW, layout.tileH, seamText[c], 'seam', {});
      } else if (c < state.draft.seamLen + suffixTiles.length) {
        const tile = suffixTiles[c - state.draft.seamLen];
        drawCarvedTile(ctx, tx, activeY, layout.tileW, layout.tileH, tile.letter, tile.gilded ? 'draft-gilded' : 'draft', {
          gildedStar: tile.gilded,
          lockGlow: draftLocksKeystone && c >= draftWord.length - draftKeystoneOv,
        });
      } else if (c < draftWord.length) {
        const mChar = state.draft.missingChars[c - state.draft.seamLen - suffixTiles.length];
        drawCarvedTile(ctx, tx, activeY, layout.tileW, layout.tileH, mChar, 'error', {});
      } else {
        drawEmptyMortiseSlot(ctx, tx, activeY, layout.tileW, layout.tileH, c === draftWord.length, nowMs);
      }
    }

    const activeBadgeText = draftLocksKeystone
      ? `${seamText.toUpperCase()} ×${state.draft.seamLen} · LOCKS ${state.blueprint.keystone.slice(0, draftKeystoneOv).toUpperCase()}!`
      : draftValid
        ? `${seamText.toUpperCase()} ×${state.draft.seamLen} · +${feedback.preview.scoring.total} READY`
        : `JOINT ${state.jointsUsed + 1}/${MAX_JOINTS} · ${seamText.toUpperCase()} FREE`;
    const activeBg = draftLocksKeystone ? '#1B6846' : draftValid ? '#237A53' : '#FFF4DC';
    const activeFg = draftLocksKeystone || draftValid ? '#FFFDF8' : '#7A4C0C';
    const activeStroke = draftLocksKeystone || draftValid ? '#E8B048' : '#C98924';
    // Extra 26px clearance from the dashed active border rail so pill never crowds tiles.
    drawRowCallout(ctx, layout, layout.activeColOffset, totalSlots, activeY, activeBadgeText, activeBg, activeFg, activeStroke, 26);
  }

  // 6. Keystone Goal Row.
  const keyWord = state.blueprint.keystone;
  const highlightKeyPrefix = state.status === 'won'
    ? state.keystoneLockLen
    : draftLocksKeystone
      ? draftKeystoneOv
      : 2;

  for (let c = 0; c < keyWord.length; c += 1) {
    const tx = layout.originX + (layout.keystoneCol + c) * layout.colPitch;
    const isPrefix = c < highlightKeyPrefix;
    drawCarvedTile(ctx, tx, keystoneTopY, layout.tileW, layout.tileH, keyWord[c], isPrefix ? 'keystone-lock' : 'keystone', {
      lockedPulse: state.status === 'won' || draftLocksKeystone,
    });
  }

  const keyLabel = state.status === 'won'
    ? `KEYSTONE LOCKED · +${state.keystoneLockLen * 100}`
    : draftLocksKeystone
      ? `KEYSTONE · READY TO LOCK!`
      : `KEYSTONE · MATCH ${keyWord.slice(0, 2).toUpperCase()}+`;
  drawRowCallout(
    ctx,
    layout,
    layout.keystoneCol,
    keyWord.length,
    keystoneTopY,
    keyLabel,
    state.status === 'won' || draftLocksKeystone ? '#1C4B42' : '#213B37',
    '#F8DF9D',
    '#D99D32',
    18,
  );

  // 7. Ambient lock glints & live sawdust/brass sparks.
  if (draftLocksKeystone || state.status === 'won') {
    drawKeystoneGlints(ctx, layout, keystoneTopY, highlightKeyPrefix);
  }
  updateAndDrawParticles(ctx, renderer.particles);

  ctx.restore();
}

/** Draw physical interlocking trapezoidal brass dovetail pins bridging overlapping letters. */
export function drawDovetailPins(ctx, layout, startCol, overlapLen, yTop, yBot, active, pulse = 1, isKeystone = false) {
  if (overlapLen < MIN_OVERLAP) return;
  const xStart = layout.originX + startCol * layout.colPitch;
  const totalW = overlapLen * layout.colPitch - 4;

  ctx.save();
  ctx.fillStyle = isKeystone
    ? `rgba(28, 128, 86, ${0.22 * pulse})`
    : active
      ? `rgba(222, 152, 36, ${0.22 * pulse})`
      : 'rgba(202, 138, 36, 0.14)';
  roundRectPath(ctx, xStart - 3, yTop - 2, totalW + 6, yBot - yTop + 4, 6);
  ctx.fill();

  const midY = (yTop + yBot) / 2;
  for (let i = 0; i < overlapLen; i += 1) {
    const cx = layout.originX + (startCol + i) * layout.colPitch + layout.tileW / 2;
    const topHalf = 8.5;
    const botHalf = 13.5;

    ctx.beginPath();
    ctx.moveTo(cx - topHalf, yTop - 1);
    ctx.lineTo(cx + topHalf, yTop - 1);
    ctx.lineTo(cx + botHalf, yBot + 1);
    ctx.lineTo(cx - botHalf, yBot + 1);
    ctx.closePath();

    const grad = ctx.createLinearGradient(cx - botHalf, yTop, cx + botHalf, yBot);
    if (isKeystone) {
      grad.addColorStop(0, '#5AD29D');
      grad.addColorStop(0.5, '#F5CB67');
      grad.addColorStop(1, '#D38B1B');
    } else {
      grad.addColorStop(0, '#F8DC88');
      grad.addColorStop(0.55, '#DF9F32');
      grad.addColorStop(1, '#AE7114');
    }
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = isKeystone ? '#17573B' : '#7C4D0A';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, midY, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = '#FFF6DC';
    ctx.fill();
  }
  ctx.restore();
}

/** Burst warm sawdust and brass glint particles when a dovetail joint snaps shut. */
export function spawnSeamSparks(renderer, x, y, count = 24, golden = true) {
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const speed = 1.4 + Math.random() * 3.8;
    renderer.particles.push({
      x: x + (Math.random() - 0.5) * 44,
      y: y + (Math.random() - 0.5) * 10,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.2,
      size: 2 + Math.random() * 3.5,
      life: 1,
      decay: 0.02 + Math.random() * 0.018,
      color: golden && i % 2 === 0 ? '#F2BE4A' : i % 3 === 0 ? '#27845A' : '#D9B98B',
    });
  }
}

const PALETTE = {
  oakFrameOuter: '#7A5438',
  oakFrameInner: '#B4885F',
  matLight: '#FCF8F0',
  matWarm: '#F3EADB',
  gridLine: 'rgba(128, 98, 66, 0.085)',
  rulerTick: 'rgba(110, 80, 50, 0.28)',
  walnutTop: '#4A3325',
  walnutBot: '#342218',
  walnutLip: '#22150E',
  mapleTop: '#FFFDF8',
  mapleBot: '#F2E7D3',
  mapleLip: '#C7B090',
  mapleStroke: '#B79C79',
  seamTop: '#FCE09B',
  seamBot: '#E6AE44',
  seamLip: '#AF7517',
  seamStroke: '#B47B1B',
  draftTop: '#E5F7EE',
  draftBot: '#C7ECDA',
  draftLip: '#1E714C',
  draftStroke: '#1E714C',
  errorTop: '#FCEAE6',
  errorBot: '#F6CFC6',
  errorLip: '#B53825',
  keystoneTop: '#244F48',
  keystoneBot: '#183833',
  keystoneLip: '#0F2521',
  keystoneGold: '#E8B048',
  inkDark: '#1E1813',
  inkLight: '#FFF8EC',
  inkMuted: '#685848',
  brassLight: '#F4CE74',
  brassDark: '#8F5D12',
  emerald: '#1C6E4A',
  vermilion: '#C2412D',
};

function createParchmentGrain(ctx) {
  const tile = document.createElement('canvas');
  tile.width = 96;
  tile.height = 96;
  const g = tile.getContext('2d');
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i += 1) {
    const x = Math.floor(rand() * 96);
    const y = Math.floor(rand() * 96);
    const alpha = 0.015 + rand() * 0.025;
    g.fillStyle = rand() > 0.5 ? `rgba(115, 82, 46, ${alpha})` : `rgba(255, 252, 245, ${alpha * 1.4})`;
    g.fillRect(x, y, rand() > 0.7 ? 2 : 1, 1);
  }
  return ctx.createPattern(tile, 'repeat');
}

function drawWorkbenchBackdrop(ctx, grainPattern) {
  ctx.fillStyle = PALETTE.oakFrameOuter;
  roundRectPath(ctx, 0, 0, BOARD_W, BOARD_H, 14);
  ctx.fill();

  ctx.fillStyle = PALETTE.oakFrameInner;
  roundRectPath(ctx, 4, 4, BOARD_W - 8, BOARD_H - 8, 11);
  ctx.fill();

  const grad = ctx.createRadialGradient(BOARD_W * 0.45, BOARD_H * 0.35, 40, BOARD_W * 0.5, BOARD_H * 0.5, BOARD_W * 0.7);
  grad.addColorStop(0, PALETTE.matLight);
  grad.addColorStop(1, PALETTE.matWarm);
  ctx.fillStyle = grad;
  roundRectPath(ctx, 9, 9, BOARD_W - 18, BOARD_H - 18, 8);
  ctx.fill();

  if (grainPattern) {
    ctx.save();
    roundRectPath(ctx, 9, 9, BOARD_W - 18, BOARD_H - 18, 8);
    ctx.clip();
    ctx.fillStyle = grainPattern;
    ctx.fillRect(9, 9, BOARD_W - 18, BOARD_H - 18);

    ctx.strokeStyle = PALETTE.gridLine;
    ctx.lineWidth = 1;
    for (let x = 36; x < BOARD_W - 14; x += 36) {
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 14);
      ctx.lineTo(x + 0.5, BOARD_H - 14);
      ctx.stroke();
    }
    for (let y = 36; y < BOARD_H - 14; y += 36) {
      ctx.beginPath();
      ctx.moveTo(14, y + 0.5);
      ctx.lineTo(BOARD_W - 14, y + 0.5);
      ctx.stroke();
    }

    ctx.strokeStyle = PALETTE.rulerTick;
    for (let x = 28; x < BOARD_W - 28; x += 12) {
      const tall = (x - 28) % 60 === 0;
      ctx.beginPath();
      ctx.moveTo(x + 0.5, 9);
      ctx.lineTo(x + 0.5, tall ? 18 : 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const [rx, ry] of [[22, 22], [BOARD_W - 22, 22], [22, BOARD_H - 22], [BOARD_W - 22, BOARD_H - 22]]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 5.2, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.brassDark;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(rx - 0.6, ry - 0.6, 4.1, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.brassLight;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(rx - 2.6, ry - 1.5);
    ctx.lineTo(rx + 2.2, ry + 1.8);
    ctx.strokeStyle = 'rgba(92, 56, 10, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
}

function drawBlueprintCartouche(ctx, state, layout) {
  const row0Right = layout.originX + state.chain[0].word.length * layout.colPitch + 95;
  const row1Right = state.chain.length > 1
    ? layout.originX + (state.chain[1].colOffset + state.chain[1].word.length) * layout.colPitch + 18
    : row0Right;
  const cardW = 286;
  const cardX = BOARD_W - cardW - 24;
  if (cardX < Math.max(row0Right, row1Right) - 8) return;

  const cardY = 24;
  const cardH = 104;

  ctx.save();
  ctx.shadowColor = 'rgba(46, 30, 14, 0.12)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 10);
  ctx.fillStyle = '#FFFDF7';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#CFA052';
  ctx.stroke();

  roundRectPath(ctx, cardX + 1, cardY + 1, cardW - 2, 27, 9);
  ctx.fillStyle = '#3B281C';
  ctx.fill();
  ctx.fillRect(cardX + 1, cardY + 18, cardW - 2, 10);

  ctx.fillStyle = '#F7DA8C';
  ctx.font = '700 11.5px "Georgia", "Times New Roman", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const bpNum = state.blueprint.number > 0 ? `BLUEPRINT #${state.blueprint.number}` : `SEED #${state.blueprint.seed}`;
  ctx.fillText(`${bpNum} · ${state.blueprint.title.toUpperCase()}`, cardX + 12, cardY + 15);

  ctx.fillStyle = PALETTE.inkDark;
  ctx.font = '700 14px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${state.blueprint.anchor.toUpperCase()}  ▸  ${state.blueprint.keystone.toUpperCase()}`, cardX + 12, cardY + 46);

  const k = state.blueprint.keystone.toUpperCase();
  ctx.fillStyle = PALETTE.emerald;
  ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(`KEYSTONE LOCK: ${k.slice(0, 2)} / ${k.slice(0, 3)} / ${k.slice(0, 4)}`, cardX + 12, cardY + 67);

  ctx.fillStyle = PALETTE.inkMuted;
  ctx.font = '600 12px system-ui, -apple-system, sans-serif';
  ctx.fillText(`PAR 4 JOINTS · ★★★ ${state.blueprint.parScore.toLocaleString('en-US')}+ PTS`, cardX + 12, cardY + 87);
  ctx.restore();
}

function drawMaterialLegend(ctx, layout, state) {
  const keystoneLeft = layout.originX + layout.keystoneCol * layout.colPitch;
  if (keystoneLeft < 340 || state.chain.length < 3) return;

  const lx = 24;
  const ly = BOARD_H - 132;
  const lw = 264;
  const lh = 108;

  ctx.save();
  roundRectPath(ctx, lx, ly, lw, lh, 10);
  ctx.fillStyle = 'rgba(255, 253, 247, 0.94)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#CFB38A';
  ctx.stroke();

  ctx.fillStyle = '#8B5910';
  ctx.font = '800 11.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('JOINERY TILE KEY', lx + 12, ly + 16);

  const items = [
    { fill: '#EBB74F', stroke: '#9E6812', label: 'GOLD · Free Seam Overlap' },
    { fill: '#FAF2E3', stroke: '#B39874', label: 'MAPLE · Spent Rack Tile' },
    { fill: '#FFFDF5', stroke: '#D48C17', star: true, label: '★ RIM · Gilded Rack (+75)' },
    { fill: '#D0F0DF', stroke: '#1B6B47', label: 'MINT · Live Draft Tile' },
  ];
  for (let i = 0; i < items.length; i += 1) {
    const iy = ly + 37 + i * 20;
    roundRectPath(ctx, lx + 12, iy - 6.5, 16, 13, 3);
    ctx.fillStyle = items[i].fill;
    ctx.fill();
    ctx.lineWidth = items[i].star ? 2 : 1.3;
    ctx.strokeStyle = items[i].stroke;
    ctx.stroke();

    if (items[i].star) {
      ctx.fillStyle = '#B56E06';
      ctx.font = '900 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('★', lx + 20, iy + 0.5);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = '#241B13';
    ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
    ctx.fillText(items[i].label, lx + 36, iy + 0.5);
  }
  ctx.restore();
}

function drawCarvedTile(ctx, x, y, w, h, letter, kind, opts = {}) {
  ctx.save();
  const r = 8;

  ctx.shadowColor = opts.lockedPulse ? 'rgba(222, 152, 36, 0.38)' : 'rgba(38, 22, 10, 0.2)';
  ctx.shadowBlur = opts.lockedPulse ? 12 : 6;
  ctx.shadowOffsetY = 3;

  let topC = PALETTE.mapleTop;
  let botC = PALETTE.mapleBot;
  let lipC = PALETTE.mapleLip;
  let strokeC = PALETTE.mapleStroke;
  let textC = PALETTE.inkDark;

  if (kind === 'anchor') {
    topC = PALETTE.walnutTop;
    botC = PALETTE.walnutBot;
    lipC = PALETTE.walnutLip;
    strokeC = '#6B4E3B';
    textC = PALETTE.inkLight;
  } else if (kind === 'anchor-seam') {
    topC = '#634329';
    botC = '#452D1A';
    lipC = '#25170C';
    strokeC = '#E4AE43';
    textC = '#FFE394';
  } else if (kind === 'seam') {
    topC = PALETTE.seamTop;
    botC = PALETTE.seamBot;
    lipC = PALETTE.seamLip;
    strokeC = PALETTE.seamStroke;
    textC = '#261706';
  } else if (kind === 'maple-gilded') {
    // Distinct warm maple body (matches spent rack tiles!) with inlaid gleaming brass double-rim!
    topC = '#FFFDF7';
    botC = '#F5EBD6';
    lipC = '#C78A1F';
    strokeC = '#D48F1A';
    textC = '#241504';
  } else if (kind === 'draft') {
    topC = PALETTE.draftTop;
    botC = PALETTE.draftBot;
    lipC = PALETTE.draftLip;
    strokeC = PALETTE.draftStroke;
    textC = '#0F3E28';
  } else if (kind === 'draft-gilded') {
    topC = '#EAF9F0';
    botC = '#C6EDD9';
    lipC = '#1A6845';
    strokeC = '#D48F1A';
    textC = '#0F3A25';
  } else if (kind === 'error') {
    topC = PALETTE.errorTop;
    botC = PALETTE.errorBot;
    lipC = PALETTE.errorLip;
    strokeC = PALETTE.vermilion;
    textC = '#8E2314';
  } else if (kind === 'keystone') {
    topC = PALETTE.keystoneTop;
    botC = PALETTE.keystoneBot;
    lipC = PALETTE.keystoneLip;
    strokeC = '#5E8A81';
    textC = PALETTE.inkLight;
  } else if (kind === 'keystone-lock') {
    topC = '#245B51';
    botC = '#183F38';
    lipC = '#0F2A25';
    strokeC = PALETTE.keystoneGold;
    textC = '#FFE396';
  }

  roundRectPath(ctx, x, y + 3, w, h - 1, r);
  ctx.fillStyle = lipC;
  ctx.fill();
  ctx.shadowColor = 'transparent';

  const faceH = h - 4;
  const grad = ctx.createLinearGradient(x, y, x, y + faceH);
  grad.addColorStop(0, topC);
  grad.addColorStop(1, botC);
  roundRectPath(ctx, x, y, w, faceH, r);
  ctx.fillStyle = grad;
  ctx.fill();

  const boldBorder = opts.hovered || opts.lockGlow || kind === 'keystone-lock' || kind === 'anchor-seam' || kind === 'maple-gilded' || kind === 'draft-gilded';
  ctx.lineWidth = kind === 'maple-gilded' || kind === 'draft-gilded' ? 2.6 : boldBorder ? 2.2 : 1.4;
  ctx.strokeStyle = opts.hovered ? '#1C6E4A' : opts.lockGlow && kind !== 'draft-gilded' ? '#F5C451' : strokeC;
  ctx.stroke();

  // Inlaid golden inner hairline frame for committed or drafted gilded ★ rack tiles
  if (kind === 'maple-gilded' || kind === 'draft-gilded') {
    roundRectPath(ctx, x + 3.5, y + 3.5, w - 7, faceH - 7, 5);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = 'rgba(218, 146, 26, 0.55)';
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(x + 7, y + 2);
  ctx.lineTo(x + w - 7, y + 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  if (opts.tailConnector) {
    ctx.fillStyle = '#D99B2B';
    ctx.fillRect(x + 8, y + faceH - 3.5, w - 16, 3.2);
  }

  const fontSize = Math.round(h * 0.56);
  ctx.fillStyle = textC;
  ctx.font = `800 ${fontSize}px "Georgia", "Palatino Linotype", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(letter || '').toUpperCase(), x + w / 2, y + faceH / 2 + 1);

  if (opts.gildedStar) {
    ctx.fillStyle = '#B87206';
    ctx.font = '900 13px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText('★', x + w - 4, y + 2);
  }

  ctx.restore();
}

function drawEmptyMortiseSlot(ctx, x, y, w, h, isCursor, nowMs) {
  ctx.save();
  roundRectPath(ctx, x + 1, y + 1, w - 2, h - 4, 8);
  ctx.fillStyle = 'rgba(130, 96, 62, 0.09)';
  ctx.fill();
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = isCursor ? '#1C6E4A' : 'rgba(128, 95, 62, 0.35)';
  ctx.stroke();

  if (isCursor && Math.floor(nowMs / 480) % 2 === 0) {
    ctx.setLineDash([]);
    ctx.fillStyle = '#1C6E4A';
    ctx.fillRect(x + w / 2 - 1.5, y + 12, 3, h - 28);
  }
  ctx.restore();
}

function drawRowCallout(ctx, layout, colOffset, wordLen, rowY, label, bg, fg, stroke, gap = 18) {
  ctx.save();
  ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
  const pillW = Math.ceil(ctx.measureText(label).width) + 20;
  const rowLeftX = layout.originX + colOffset * layout.colPitch;
  const rowRightX = layout.originX + (colOffset + wordLen) * layout.colPitch;
  const cy = rowY + layout.tileH / 2 - 1;

  if (rowLeftX - pillW - gap - 6 >= 18) {
    const pillRight = rowLeftX - gap;
    ctx.beginPath();
    ctx.moveTo(pillRight, cy);
    ctx.lineTo(rowLeftX - 4, cy);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(rowLeftX - 4, cy, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.fill();

    drawPillBadge(ctx, pillRight, cy, label, bg, fg, stroke, 'right');
  } else if (rowRightX + pillW + gap + 6 <= BOARD_W - 18) {
    const pillLeft = rowRightX + gap;
    ctx.beginPath();
    ctx.moveTo(rowRightX, cy);
    ctx.lineTo(pillLeft, cy);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    drawPillBadge(ctx, pillLeft, cy, label, bg, fg, stroke, 'left');
  }
  ctx.restore();
}

function drawPillBadge(ctx, x, cy, label, bg, fg, stroke, align = 'left') {
  ctx.save();
  ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
  const w = Math.ceil(ctx.measureText(label).width) + 20;
  const h = 25;
  const rx = align === 'right' ? x - w : x;
  const ry = cy - h / 2;

  ctx.shadowColor = 'rgba(34, 22, 10, 0.12)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;
  roundRectPath(ctx, rx, ry, w, h, 12);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = stroke;
  ctx.stroke();

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, rx + w / 2, cy + 0.5);
  ctx.restore();
}

function drawKeystoneGlints(ctx, layout, keystoneTopY, lockLen) {
  const cx = layout.originX + (layout.keystoneCol + lockLen / 2) * layout.colPitch;
  const cy = keystoneTopY - layout.gapY / 2;
  ctx.save();
  for (const [dx, dy] of [[-48, -6], [-28, 10], [34, -9], [52, 8], [0, -14]]) {
    const px = cx + dx;
    const py = cy + dy;
    ctx.fillStyle = '#F7C948';
    ctx.beginPath();
    ctx.moveTo(px, py - 5);
    ctx.lineTo(px + 1.8, py - 1.8);
    ctx.lineTo(px + 5, py);
    ctx.lineTo(px + 1.8, py + 1.8);
    ctx.lineTo(px, py + 5);
    ctx.lineTo(px - 1.8, py + 1.8);
    ctx.lineTo(px - 5, py);
    ctx.lineTo(px - 1.8, py - 1.8);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function updateAndDrawParticles(ctx, particles) {
  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.14;
    p.life -= p.decay;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.life * 4);
    ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
    ctx.restore();
  }
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}
