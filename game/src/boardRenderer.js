// Workbench scene compositor: manages active 920×516 board and full-width 1252×404 Live Victory
// Showcase, blueprint cartouche, material legend, active draft rail, callouts, and seam sparks.

import {
  BOARD_H,
  BOARD_W,
  computeBoardLayout,
  VICTORY_BOARD_H,
  VICTORY_BOARD_W,
} from './boardLayout.js';
import {
  evaluateDraftFeedback,
  findKeystoneOverlap,
  findValidSeams,
  MAX_JOINTS,
} from './joinery.js';
import {
  createWorkshopTextures,
  drawAtelierFrame,
  drawCaliperJointGauge,
  drawCarvedTile,
  drawDovetailBridge,
  roundRectPath,
} from './woodcraft.js';

/** Create a stateful board renderer with cached woodcraft textures, sparks, and hit zones. */
export function createBoardRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const renderer = {
    canvas,
    ctx,
    dpr,
    width: BOARD_W,
    height: BOARD_H,
    textures: createWorkshopTextures(ctx),
    particles: [],
    seamHitBoxes: [],
    hoveredSeamLen: null,
    lastLayout: null,
  };
  resizeCanvasBuffer(renderer, BOARD_W, BOARD_H);
  return renderer;
}

/** Main per-frame canvas render pass (auto-expands to 1252×404 in Live Victory Showcase!). */
export function renderJoineryBoard(renderer, state, lexicon, nowMs = performance.now()) {
  const isEndShowcase = state.status !== 'playing';
  const targetW = isEndShowcase ? VICTORY_BOARD_W : BOARD_W;
  const targetH = isEndShowcase ? VICTORY_BOARD_H : BOARD_H;
  if (renderer.width !== targetW || renderer.height !== targetH) {
    resizeCanvasBuffer(renderer, targetW, targetH);
  }

  const { ctx } = renderer;
  ctx.save();
  drawAtelierFrame(ctx, targetW, targetH, renderer.textures);

  const lastEntry = state.chain[state.chain.length - 1];
  const seamText = lastEntry.word.slice(-state.draft.seamLen);
  const suffixStr = state.draft.slots.map((s) => s.letter).join('') + state.draft.missingChars.join('');
  const draftWord = seamText + suffixStr;

  const feedback = evaluateDraftFeedback(state, lexicon);
  const draftValid = Boolean(feedback.preview && feedback.preview.ok);
  const draftLocksKeystone = Boolean(draftValid && feedback.preview.locksKeystone);
  const draftKeystoneOv = draftLocksKeystone
    ? feedback.preview.keystoneOverlap
    : findKeystoneOverlap(draftWord, state.blueprint.keystone);

  const layout = computeBoardLayout(state, draftWord, draftLocksKeystone, draftKeystoneOv, targetW, targetH);
  renderer.lastLayout = layout;
  renderer.seamHitBoxes = [];

  let shakeX = 0;
  if (state.shakeTime > 0 && nowMs - state.shakeTime < 280) {
    const p = (nowMs - state.shakeTime) / 280;
    shakeX = Math.sin(p * Math.PI * 5) * (1 - p) * 7;
  }

  // Diegetic 5-notch brass caliper gauge nested cleanly beneath top-right cartouche/stamp (zero tile overlap!).
  if (isEndShowcase) {
    drawVictoryStamp(ctx, state, targetW);
    drawCaliperJointGauge(ctx, targetW - 192, 122, state.jointsUsed, MAX_JOINTS);
  } else {
    drawBlueprintCartouche(ctx, state, layout);
    drawCaliperJointGauge(ctx, targetW - 190, 136, state.jointsUsed, MAX_JOINTS);
    drawMaterialLegend(ctx, layout, state);
  }

  // 1. Dovetail bridges between consecutive forged rows.
  for (let i = 1; i < state.chain.length; i += 1) {
    const row = state.chain[i];
    const yPrevBottom = layout.originY + (i - 1) * layout.rowPitch + layout.tileH;
    const yCurTop = layout.originY + i * layout.rowPitch;
    drawDovetailBridge(ctx, layout, row.colOffset, row.overlapLen, yPrevBottom, yCurTop, {
      isMaster: row.overlapLen >= 4,
    });
  }

  // 2. Active dovetail bridge from top word to live draft row.
  const activeRowIdx = state.chain.length;
  if (layout.showActiveRow) {
    const yPrevBottom = layout.originY + (activeRowIdx - 1) * layout.rowPitch + layout.tileH;
    const yCurTop = layout.originY + activeRowIdx * layout.rowPitch;
    const pulse = 0.82 + 0.18 * Math.sin(nowMs * 0.005);
    drawDovetailBridge(ctx, layout, layout.activeColOffset, state.draft.seamLen, yPrevBottom, yCurTop, {
      active: true,
      pulse,
      isMaster: state.draft.seamLen >= 4,
    });
  }

  // 3. Keystone lock bridge when won OR when active draft locks into Keystone.
  const keystoneRowIdx = layout.totalRows - 1;
  const keystoneTopY = layout.originY + keystoneRowIdx * layout.rowPitch;
  if (state.status === 'won') {
    const prevBottom = layout.originY + (state.chain.length - 1) * layout.rowPitch + layout.tileH;
    drawDovetailBridge(ctx, layout, layout.keystoneCol, state.keystoneLockLen, prevBottom, keystoneTopY, {
      active: true,
      pulse: 1,
      isKeystone: true,
      isMaster: state.keystoneLockLen >= 4,
    });
  } else if (layout.showActiveRow && draftLocksKeystone) {
    const activeBottom = layout.originY + activeRowIdx * layout.rowPitch + layout.tileH;
    const pulse = 0.86 + 0.14 * Math.sin(nowMs * 0.007);
    drawDovetailBridge(ctx, layout, layout.keystoneCol, draftKeystoneOv, activeBottom, keystoneTopY, {
      active: true,
      pulse,
      isKeystone: true,
      isMaster: draftKeystoneOv >= 4,
    });
  }

  // 4. Forged chain rows.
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
      const isShim = entry.shimTileIndex === c;

      let kind = 'maple';
      if (entry.isAnchor) kind = inRightTail ? 'anchor-seam' : 'anchor';
      else if (inLeftSeam) kind = entry.overlapLen >= 4 ? 'seam-master' : 'seam';
      else if (isShim) kind = 'shim';
      else if (isGilded) kind = 'maple-gilded';

      drawCarvedTile(ctx, tx, ty, layout.tileW, layout.tileH, entry.word[c], kind, {
        gildedStar: isGilded,
        hasTopMortise: inLeftSeam,
        tailConnector: !entry.isAnchor && !inLeftSeam && inRightTail,
        hovered: isTopWord && renderer.hoveredSeamLen === entry.word.length - c,
      }, renderer.textures);

      if (isTopWord) {
        const lenFromHere = entry.word.length - c;
        if (validSeamLengths.has(lenFromHere)) {
          renderer.seamHitBoxes.push({ x: tx, y: ty, w: layout.tileW, h: layout.tileH, seamLen: lenFromHere });
        }
      }
    }

    if (entry.isAnchor) {
      const endX = layout.originX + (entry.colOffset + entry.word.length) * layout.colPitch + 12;
      drawPillBadge(ctx, endX, rowY + layout.tileH / 2, 'ANCHOR', '#3B281C', '#FFF7E8', '#B8894A', 'left');
    } else {
      const isMaster = entry.overlapLen >= 4;
      const mark = `${entry.gildedTileIndices.length > 0 ? ' ★' : ''}${entry.usesShim ? ' ✦' : ''}`;
      const label = isMaster
        ? `${entry.overlapText.toUpperCase()} ×4 MASTER${mark}  +${entry.totalPoints}`
        : `${entry.overlapText.toUpperCase()} ×${entry.overlapLen}${mark}  +${entry.totalPoints}`;
      const bg = isMaster ? '#3A2312' : '#FFF9EE';
      const fg = isMaster ? '#FFE496' : '#2C1F15';
      const stroke = isMaster ? '#E6A02E' : '#C78A26';
      drawRowCallout(ctx, layout, entry.colOffset, entry.word.length, rowY, label, bg, fg, stroke, 18);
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
      ? 'rgba(26, 112, 74, 0.14)'
      : draftValid
        ? 'rgba(26, 112, 74, 0.08)'
        : 'rgba(201, 123, 22, 0.08)';
    ctx.fill();
    ctx.lineWidth = draftLocksKeystone ? 2.3 : 1.6;
    ctx.setLineDash(draftValid ? [] : [6, 4]);
    ctx.strokeStyle = draftLocksKeystone ? '#1B6E4A' : draftValid ? '#2A855C' : '#C78A26';
    ctx.stroke();
    ctx.restore();

    for (let c = 0; c < totalSlots; c += 1) {
      const tx = layout.originX + (layout.activeColOffset + c) * layout.colPitch + shakeX;
      if (c < state.draft.seamLen) {
        drawCarvedTile(ctx, tx, activeY, layout.tileW, layout.tileH, seamText[c], state.draft.seamLen >= 4 ? 'seam-master' : 'seam', {
          hasTopMortise: true,
        }, renderer.textures);
      } else if (c < state.draft.seamLen + state.draft.slots.length) {
        const slot = state.draft.slots[c - state.draft.seamLen];
        const kind = slot.isShim ? 'draft-shim' : slot.gilded ? 'draft-gilded' : 'draft';
        drawCarvedTile(ctx, tx, activeY, layout.tileW, layout.tileH, slot.letter, kind, {
          gildedStar: slot.gilded,
          lockGlow: draftLocksKeystone && c >= draftWord.length - draftKeystoneOv,
        }, renderer.textures);
      } else if (c < draftWord.length) {
        const mChar = state.draft.missingChars[c - state.draft.seamLen - state.draft.slots.length];
        drawCarvedTile(ctx, tx, activeY, layout.tileW, layout.tileH, mChar, 'error', {}, renderer.textures);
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
    drawRowCallout(ctx, layout, layout.activeColOffset, totalSlots, activeY, activeBadgeText, activeBg, activeFg, activeStroke, 24);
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
      hasTopMortise: isPrefix && (state.status === 'won' || draftLocksKeystone),
      lockedPulse: state.status === 'won' || draftLocksKeystone,
    }, renderer.textures);
  }

  const keyLabel = state.status === 'won'
    ? `KEYSTONE LOCKED · ${keyWord.slice(0, state.keystoneLockLen).toUpperCase()} ×${state.keystoneLockLen} (+${state.keystoneLockLen * 100})`
    : draftLocksKeystone
      ? `KEYSTONE · LOCK ${keyWord.slice(0, draftKeystoneOv).toUpperCase()} ×${draftKeystoneOv}!`
      : `KEYSTONE · MATCH ${keyWord.slice(0, 2).toUpperCase()}+`;
  drawRowCallout(
    ctx,
    layout,
    layout.keystoneCol,
    keyWord.length,
    keystoneTopY,
    keyLabel,
    state.status === 'won' || draftLocksKeystone ? '#1A4B42' : '#213B37',
    '#F8DF9D',
    '#E0A437',
    18,
  );

  // 7. Ambient lock glints & sawdust/brass sparks.
  if (draftLocksKeystone || state.status === 'won') {
    drawKeystoneGlints(ctx, layout, keystoneTopY, highlightKeyPrefix);
  }
  updateAndDrawParticles(ctx, renderer.particles);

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

function resizeCanvasBuffer(renderer, w, h) {
  renderer.width = w;
  renderer.height = h;
  renderer.canvas.width = w * renderer.dpr;
  renderer.canvas.height = h * renderer.dpr;
  renderer.canvas.style.width = `${w}px`;
  renderer.canvas.style.height = `${h}px`;
  renderer.ctx.setTransform(renderer.dpr, 0, 0, renderer.dpr, 0, 0);
}

function drawVictoryStamp(ctx, state, boardW) {
  const won = state.status === 'won';
  const cardW = 310;
  const cardX = boardW - cardW - 26;
  const cardY = 22;
  const cardH = 92;

  ctx.save();
  ctx.shadowColor = 'rgba(34, 18, 8, 0.16)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 10);
  ctx.fillStyle = won ? '#1B4940' : '#43271D';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#E5AB3D';
  ctx.stroke();

  const kLock = state.blueprint.keystone.slice(0, state.keystoneLockLen || 2).toUpperCase();
  ctx.fillStyle = '#FFE496';
  ctx.font = '800 13px "Georgia", serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    won ? `KEYSTONE LOCKED · ${kLock} ×${state.keystoneLockLen}` : 'WORKSHOP INCOMPLETE',
    cardX + 16,
    cardY + 25,
  );

  ctx.fillStyle = '#FFF9EE';
  ctx.font = '800 18px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `${state.blueprint.anchor.toUpperCase()}  ▸  ${state.blueprint.keystone.toUpperCase()}`,
    cardX + 16,
    cardY + 51,
  );

  ctx.fillStyle = '#D2E7DE';
  ctx.font = '700 12.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    won
      ? (state.shimSpent ? 'FORGED WITH BRASS SHIM ✦' : '✦ PURE WOOD JOINERY (+100 BONUS)')
      : `PAR: ${state.blueprint.parChain.map((w) => w.toUpperCase()).join(' ▸ ')}`,
    cardX + 16,
    cardY + 74,
  );
  ctx.restore();
}

function drawBlueprintCartouche(ctx, state, layout) {
  const row0Right = layout.originX + state.chain[0].word.length * layout.colPitch + 95;
  const cardW = 286;
  const cardX = layout.boardW - cardW - 24;
  if (cardX < row0Right - 10) return;

  const cardY = 24;
  const cardH = 104;

  ctx.save();
  ctx.shadowColor = 'rgba(46, 30, 14, 0.14)';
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

  ctx.fillStyle = '#1E1813';
  ctx.font = '800 14.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(`${state.blueprint.anchor.toUpperCase()}  ▸  ${state.blueprint.keystone.toUpperCase()}`, cardX + 12, cardY + 46);

  const k = state.blueprint.keystone.toUpperCase();
  ctx.fillStyle = '#1A6E4A';
  ctx.font = '800 12.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(`KEYSTONE LOCK: ${k.slice(0, 2)} / ${k.slice(0, 3)} / ${k.slice(0, 4)}`, cardX + 12, cardY + 67);

  ctx.fillStyle = '#685848';
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  ctx.fillText(`PAR 4 JOINTS · ★★★ ${state.blueprint.parScore.toLocaleString('en-US')}+ PTS`, cardX + 12, cardY + 87);
  ctx.restore();
}

function drawMaterialLegend(ctx, layout, state) {
  const keystoneLeft = layout.originX + layout.keystoneCol * layout.colPitch;
  if (keystoneLeft < 340 || state.chain.length < 3) return;

  const lx = 20;
  const ly = layout.boardH - 124;
  const lw = 198;
  const lh = 104;

  ctx.save();
  roundRectPath(ctx, lx, ly, lw, lh, 9);
  ctx.fillStyle = 'rgba(255, 253, 247, 0.96)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#C9A875';
  ctx.stroke();

  ctx.fillStyle = '#8B5910';
  ctx.font = '800 10.5px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('JOINERY TILE KEY', lx + 10, ly + 13);

  const items = [
    { fill: '#EBB74F', stroke: '#9E6812', label: 'GOLD · Free Seam (×2–×4)' },
    { fill: '#FAF2E3', stroke: '#B39874', label: 'MAPLE · Spent Rack Tile' },
    { fill: '#FFFDF5', stroke: '#D48C17', sym: '★', label: '★ RIM · Gilded (+75)' },
    { fill: '#E3B963', stroke: '#82540F', sym: '✦', label: '✦ SHIM · 1× Wild Tenon' },
    { fill: '#D0F0DF', stroke: '#1B6B47', label: 'MINT · Live Draft Tile' },
  ];
  for (let i = 0; i < items.length; i += 1) {
    const iy = ly + 29 + i * 16.5;
    roundRectPath(ctx, lx + 10, iy - 5.5, 14, 11, 3);
    ctx.fillStyle = items[i].fill;
    ctx.fill();
    ctx.lineWidth = items[i].sym ? 1.8 : 1.2;
    ctx.strokeStyle = items[i].stroke;
    ctx.stroke();

    if (items[i].sym) {
      ctx.fillStyle = items[i].sym === '✦' ? '#5E3404' : '#B56E06';
      ctx.font = '900 8px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(items[i].sym, lx + 17, iy + 0.5);
      ctx.textAlign = 'left';
    }

    ctx.fillStyle = '#241B13';
    ctx.font = '700 11px system-ui, -apple-system, sans-serif';
    ctx.fillText(items[i].label, lx + 30, iy + 0.5);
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
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  const pillW = Math.ceil(ctx.measureText(label).width) + 20;
  const rowLeftX = layout.originX + colOffset * layout.colPitch;
  const rowRightX = layout.originX + (colOffset + wordLen) * layout.colPitch;
  const cy = rowY + layout.tileH / 2 - 1;

  // Prefer left side in lower-left open diagonal unless too close to left edge (then place cleanly right!).
  if (rowLeftX - pillW - gap - 6 >= 20) {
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
  } else if (rowRightX + pillW + gap + 6 <= layout.boardW - 22) {
    const pillLeft = rowRightX + gap;
    ctx.beginPath();
    ctx.moveTo(rowRightX, cy);
    ctx.lineTo(pillLeft, cy);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(rowRightX, cy, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = stroke;
    ctx.fill();

    drawPillBadge(ctx, pillLeft, cy, label, bg, fg, stroke, 'left');
  }
  ctx.restore();
}

function drawPillBadge(ctx, x, cy, label, bg, fg, stroke, align = 'left') {
  ctx.save();
  ctx.font = '700 12px system-ui, -apple-system, sans-serif';
  const w = Math.ceil(ctx.measureText(label).width) + 20;
  const h = 25;
  const rx = align === 'right' ? x - w : x;
  const ry = cy - h / 2;

  ctx.shadowColor = 'rgba(34, 22, 10, 0.14)';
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
  for (const [dx, dy] of [[-56, -6], [-28, 9], [36, -9], [58, 7], [0, -13]]) {
    const px = cx + dx;
    const py = cy + dy;
    ctx.fillStyle = '#F7C948';
    ctx.beginPath();
    ctx.moveTo(px, py - 5.2);
    ctx.lineTo(px + 1.9, py - 1.9);
    ctx.lineTo(px + 5.2, py);
    ctx.lineTo(px + 1.9, py + 1.9);
    ctx.lineTo(px, py + 5.2);
    ctx.lineTo(px - 1.9, py + 1.9);
    ctx.lineTo(px - 5.2, py);
    ctx.lineTo(px - 1.9, py - 1.9);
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
