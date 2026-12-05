// Dynamic stepped-staircase geometry for both active workbench (920×516) and
// full-width Live Victory Showcase (1252×404), plus canvas hit-testing.

import { MAX_JOINTS } from './joinery.js';

/** Compute balanced tile geometry so 12–18 columns and 4–7 rows frame cleanly inside boardW×boardH. */
export function computeBoardLayout(
  state,
  draftWord,
  draftLocksKeystone,
  keystoneOv,
  boardW = BOARD_W,
  boardH = BOARD_H,
) {
  const chain = state.chain;
  const showActiveRow = state.status === 'playing' && state.jointsUsed < MAX_JOINTS;
  const lastEntry = chain[chain.length - 1];
  const activeColOffset = showActiveRow
    ? lastEntry.colOffset + (lastEntry.word.length - state.draft.seamLen)
    : lastEntry.colOffset;

  const activeLen = showActiveRow ? Math.max(draftWord.length, state.draft.seamLen + 2) : 0;

  let keystoneCol;
  if (state.status === 'won') {
    keystoneCol = lastEntry.colOffset + (lastEntry.word.length - state.keystoneLockLen);
  } else if (showActiveRow && draftLocksKeystone) {
    keystoneCol = activeColOffset + (draftWord.length - keystoneOv);
  } else if (showActiveRow) {
    const projectedEnd = activeColOffset + Math.max(draftWord.length, 5);
    keystoneCol = Math.max(projectedEnd - 2, lastEntry.colOffset + 3);
  } else {
    keystoneCol = lastEntry.colOffset + 2;
  }

  let maxCol = 0;
  for (const row of chain) maxCol = Math.max(maxCol, row.colOffset + row.word.length);
  if (showActiveRow) maxCol = Math.max(maxCol, activeColOffset + activeLen);
  maxCol = Math.max(maxCol, keystoneCol + state.blueprint.keystone.length);

  const totalRows = chain.length + (showActiveRow ? 1 : 0) + 1;
  const compact = boardH < 450;
  const padX = compact ? 52 : 28;
  const usableW = boardW - padX * 2;
  const maxPitch = compact ? 56 : 54;
  const colPitch = Math.min(maxPitch, Math.max(40, Math.floor(usableW / Math.max(maxCol, 10))));
  const tileW = colPitch - 4;

  let tileH;
  let gapY;
  if (compact) {
    tileH = totalRows <= 6 ? 44 : 38;
    gapY = totalRows <= 6 ? 17 : 13;
  } else {
    tileH = totalRows <= 6 ? 52 : 45;
    gapY = totalRows <= 6 ? 24 : 18;
  }
  const rowPitch = tileH + gapY;

  const gridW = maxCol * colPitch - 4;
  const gridH = totalRows * rowPitch - gapY;
  const originX = Math.round((boardW - gridW) / 2);
  const originY = Math.round((boardH - gridH) / 2) + (compact ? 6 : 6);

  return {
    boardW,
    boardH,
    compact,
    maxCol,
    totalRows,
    colPitch,
    tileW,
    tileH,
    gapY,
    rowPitch,
    originX,
    originY,
    showActiveRow,
    activeColOffset,
    keystoneCol,
  };
}

/** Hit-test whether a pointer coordinate sits on a clickable tail seam tile of the top word. */
export function hitTestBoardSeam(seamHitBoxes, x, y) {
  for (const box of seamHitBoxes) {
    if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) {
      return box.seamLen;
    }
  }
  return null;
}

/** Compute canvas anchor point for spawning sparks along a newly interlocked seam. */
export function getJointSparkOrigin(layout, rowIndex, colOffset, overlapLen) {
  return {
    x: layout.originX + (colOffset + overlapLen / 2) * layout.colPitch,
    y: layout.originY + rowIndex * layout.rowPitch,
  };
}

export const BOARD_W = 920;
export const BOARD_H = 516;
export const VICTORY_BOARD_W = 1252;
export const VICTORY_BOARD_H = 404;
