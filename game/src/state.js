// Round state machine, Brass Shim wild-tenon lifecycle, dual keyboard/click drafting,
// undo stack (with full Shim refund), and itemized score breakdown.

import { buildRackTiles, computeStarGrade } from './blueprints.js';
import {
  findValidSeams,
  MAX_JOINTS,
  MAX_WORD_LEN,
  PURE_WOOD_SHIM_BONUS,
  SHIM_TILE_ID,
  SPARED_JOINT_BONUS,
  SPARED_TILE_BONUS,
  validateWordMove,
} from './joinery.js';

/** Create a clean initial round state for a given blueprint (includes 1× unspent Brass Shim). */
export function createWorkshopState(blueprint, lexicon) {
  const anchor = blueprint.anchor.toLowerCase();
  const initialSeam = defaultSeamFor(anchor, lexicon);
  return {
    blueprint,
    status: 'playing',
    modal: null,
    chain: [
      {
        word: anchor,
        colOffset: 0,
        overlapLen: 0,
        overlapText: '',
        spentTileIds: [],
        gildedTileIndices: [],
        shimTileIndex: -1,
        usesShim: false,
        points: 0,
        gildedBonus: 0,
        keystoneBonus: 0,
        totalPoints: 0,
        isAnchor: true,
        forgedAt: 0,
      },
    ],
    rack: buildRackTiles(blueprint),
    shimSpent: false,
    shimSpentAtJoint: null,
    draft: {
      seamLen: initialSeam,
      typedSeamCount: 0,
      slots: [],          // [{ letter, tileId, gilded, isShim }]
      missingChars: [],
      shimArmed: false,
    },
    jointsUsed: 0,
    score: 0,
    seamStreak: 0,
    bestSeam: 0,
    keystoneLockLen: 0,
    hintBanner: null,
    lastError: null,
    lastCommit: null,
    soundEnabled: true,
    shakeTime: 0,
  };
}

/** Forge the drafted word onto the chain, spend rack tiles / Brass Shim, and check Keystone lock. */
export function commitWordMove(state, lexicon, nowMs = performance.now()) {
  if (state.status !== 'playing') return { ok: false };
  if (state.draft.missingChars.length > 0) {
    const miss = state.draft.missingChars.map((c) => `[${c.toUpperCase()}]`).join('');
    state.lastError = !state.shimSpent && state.draft.missingChars.length === 1
      ? `MISSING RACK TILE ${miss} — CLICK [✦ SHIM] TO BRIDGE IT`
      : `MISSING RACK TILE ${miss} — TRY A DEEPER OVERLAP`;
    state.shakeTime = nowMs;
    return { ok: false, reason: state.lastError };
  }

  const prev = state.chain[state.chain.length - 1];
  const suffix = state.draft.slots.map((s) => s.letter).join('');
  const word = prev.word.slice(-state.draft.seamLen) + suffix;

  const check = validateWordMove(state, word, lexicon, state.draft.slots);
  if (!check.ok) {
    state.lastError = check.reason;
    state.shakeTime = nowMs;
    return { ok: false, reason: check.reason };
  }

  const jointIndex = state.jointsUsed + 1;
  const byId = new Map(state.rack.map((t) => [t.id, t]));
  const gildedTileIndices = [];
  let shimTileIndex = -1;

  for (let i = 0; i < check.usedIds.length; i += 1) {
    const id = check.usedIds[i];
    if (id === SHIM_TILE_ID) {
      state.shimSpent = true;
      state.shimSpentAtJoint = jointIndex;
      shimTileIndex = check.overlapLen + i;
      continue;
    }
    const tile = byId.get(id);
    if (tile) {
      tile.spent = true;
      tile.spentAtJoint = jointIndex;
      if (tile.gilded) {
        gildedTileIndices.push(check.overlapLen + i);
      }
    }
  }

  const colOffset = prev.colOffset + (prev.word.length - check.overlapLen);
  const entry = {
    word: check.word,
    colOffset,
    overlapLen: check.overlapLen,
    overlapText: check.overlapText,
    spentTileIds: check.usedIds,
    gildedTileIndices,
    shimTileIndex,
    usesShim: check.usesShim,
    points: check.scoring.seamTotal,
    gildedBonus: check.scoring.gildedBonus,
    keystoneBonus: check.scoring.keystoneBonus,
    totalPoints: check.scoring.total,
    isAnchor: false,
    forgedAt: nowMs,
  };

  state.chain.push(entry);
  state.jointsUsed = jointIndex;
  state.score += check.scoring.total;
  state.seamStreak = check.overlapLen >= 3 ? state.seamStreak + 1 : 0;
  state.bestSeam = Math.max(state.bestSeam, check.overlapLen);
  state.lastError = null;
  state.hintBanner = null;
  state.lastCommit = entry;

  if (check.locksKeystone) {
    state.status = 'won';
    state.keystoneLockLen = check.keystoneOverlap;
    const sparedJoints = MAX_JOINTS - state.jointsUsed;
    const sparedTiles = state.rack.filter((t) => !t.spent).length;
    const pureBonus = state.shimSpent ? 0 : PURE_WOOD_SHIM_BONUS;
    state.score += sparedJoints * SPARED_JOINT_BONUS + sparedTiles * SPARED_TILE_BONUS + pureBonus;
    state.modal = null; // Live Split Victory Showcase keeps completed board unblurred!
    clearDraft(state);
    const grade = computeStarGrade(state.score, state.blueprint.parScore, true);
    saveBestScore(state.blueprint.id, state.score, grade.stars);
    return { ok: true, won: true, entry, check };
  }

  clearDraft(state);
  if (state.jointsUsed >= MAX_JOINTS) {
    state.status = 'lost';
    state.modal = null; // Live Split Incomplete Drawer keeps board visible for review/undo!
    return { ok: true, won: false, lost: true, entry, check };
  }

  state.draft.seamLen = defaultSeamFor(check.word, lexicon);
  return { ok: true, won: false, lost: false, entry, check };
}

/** Undo the most recently forged joint and refund its rack tiles, Brass Shim, and points. */
export function undoLastJoint(state, lexicon) {
  if (state.chain.length <= 1) return { changed: false };
  const removed = state.chain.pop();
  const byId = new Map(state.rack.map((t) => [t.id, t]));
  for (const id of removed.spentTileIds) {
    if (id === SHIM_TILE_ID) {
      state.shimSpent = false;
      state.shimSpentAtJoint = null;
      continue;
    }
    const tile = byId.get(id);
    if (tile) {
      tile.spent = false;
      tile.spentAtJoint = null;
    }
  }
  state.status = 'playing';
  state.modal = null;
  state.keystoneLockLen = 0;
  state.jointsUsed = state.chain.length - 1;
  state.score = state.chain.reduce((sum, e) => sum + (e.totalPoints || 0), 0);
  state.bestSeam = state.chain.reduce((m, e) => Math.max(m, e.overlapLen || 0), 0);
  let streak = 0;
  for (let i = state.chain.length - 1; i >= 1; i -= 1) {
    if (state.chain[i].overlapLen >= 3) streak += 1;
    else break;
  }
  state.seamStreak = streak;
  state.lastError = null;
  state.hintBanner = null;
  clearDraft(state);
  const topWord = state.chain[state.chain.length - 1].word;
  state.draft.seamLen = defaultSeamFor(topWord, lexicon);
  return { changed: true, action: 'undo', removed };
}

/** Arm the Brass Shim wild tenon (or instantly convert a missing red draft letter into a Shim!). */
export function toggleBrassShim(state) {
  if (state.status !== 'playing' || state.shimSpent) return { changed: false };
  state.lastError = null;
  state.hintBanner = null;

  // If the Shim is already staged inside the current draft, remove it back to its holster.
  const existingIdx = state.draft.slots.findIndex((s) => s.isShim);
  if (existingIdx !== -1) {
    state.draft.slots.splice(existingIdx, 1);
    state.draft.shimArmed = false;
    return { changed: true, action: 'shim-remove' };
  }

  // If the player has 1 red missing letter typed, convert it directly into a riveted Brass Shim!
  if (state.draft.missingChars.length === 1) {
    const ch = state.draft.missingChars.pop();
    state.draft.typedSeamCount = state.draft.seamLen;
    state.draft.slots.push({ letter: ch, tileId: SHIM_TILE_ID, gilded: false, isShim: true });
    state.draft.shimArmed = false;
    return { changed: true, action: 'shim-stamp', letter: ch };
  }

  state.draft.shimArmed = !state.draft.shimArmed;
  return { changed: true, action: state.draft.shimArmed ? 'shim-arm' : 'shim-disarm' };
}

/** Handle keyboard A–Z typing with automatic full-word seam recognition and Brass Shim stamping. */
export function handleTypedLetter(state, rawChar, lexicon) {
  if (state.status !== 'playing') return { changed: false };
  const ch = String(rawChar || '').toLowerCase();
  if (!/^[a-z]$/.test(ch)) return { changed: false };

  state.lastError = null;
  state.hintBanner = null;

  const totalLen = state.draft.seamLen + state.draft.slots.length + state.draft.missingChars.length;

  // Armed Brass Shim immediately stamps ANY A–Z letter onto the active draft!
  if (state.draft.shimArmed && !state.shimSpent && !state.draft.slots.some((s) => s.isShim)) {
    if (totalLen >= MAX_WORD_LEN) return { changed: false };
    state.draft.typedSeamCount = state.draft.seamLen;
    state.draft.missingChars = [];
    state.draft.slots.push({ letter: ch, tileId: SHIM_TILE_ID, gilded: false, isShim: true });
    state.draft.shimArmed = false;
    return { changed: true, action: 'shim-stamp', letter: ch };
  }

  const prevWord = state.chain[state.chain.length - 1].word;
  const seams = findValidSeams(prevWord, lexicon);
  const curSeam = prevWord.slice(-state.draft.seamLen);

  if (state.draft.slots.length === 0 && state.draft.missingChars.length === 0) {
    if (state.draft.typedSeamCount === 0) {
      if (ch === curSeam[0]) {
        state.draft.typedSeamCount = 1;
        return { changed: true, action: 'seam' };
      }
      const alt = [...seams].sort((a, b) => b.len - a.len).find((s) => s.text[0] === ch);
      if (alt) {
        state.draft.seamLen = alt.len;
        state.draft.typedSeamCount = 1;
        return { changed: true, action: 'seam' };
      }
      state.draft.typedSeamCount = state.draft.seamLen;
    } else if (state.draft.typedSeamCount < state.draft.seamLen) {
      if (ch === curSeam[state.draft.typedSeamCount]) {
        state.draft.typedSeamCount += 1;
        return { changed: true, action: 'seam' };
      }
      const echoed = curSeam.slice(0, state.draft.typedSeamCount) + ch;
      const alt = [...seams].sort((a, b) => b.len - a.len).find((s) => s.text.startsWith(echoed));
      if (alt) {
        state.draft.seamLen = alt.len;
        state.draft.typedSeamCount = echoed.length;
        return { changed: true, action: 'seam' };
      }
      const recovered = curSeam.slice(0, state.draft.typedSeamCount);
      state.draft.typedSeamCount = state.draft.seamLen;
      for (const rc of recovered) {
        const t = pickAvailableTile(state, rc);
        if (t) state.draft.slots.push({ letter: t.letter, tileId: t.id, gilded: t.gilded, isShim: false });
        else state.draft.missingChars.push(rc);
      }
    }
  }

  if (state.draft.seamLen + state.draft.slots.length + state.draft.missingChars.length >= MAX_WORD_LEN) {
    return { changed: false };
  }

  const tile = pickAvailableTile(state, ch);
  if (tile) {
    state.draft.slots.push({ letter: tile.letter, tileId: tile.id, gilded: tile.gilded, isShim: false });
    return { changed: true, action: 'add', tile };
  }
  state.draft.missingChars.push(ch);
  return { changed: true, action: 'missing' };
}

/** Append or remove a specific rack tile when the player clicks it directly. */
export function toggleRackTileInDraft(state, tileId) {
  if (state.status !== 'playing') return { changed: false };
  state.lastError = null;
  state.hintBanner = null;
  state.draft.shimArmed = false;

  const tile = state.rack.find((t) => t.id === tileId);
  if (!tile || tile.spent) return { changed: false };

  const existingIdx = state.draft.slots.findIndex((s) => !s.isShim && s.tileId === tileId);
  if (existingIdx !== -1) {
    state.draft.slots.splice(existingIdx, 1);
    return { changed: true, action: 'remove', tile };
  }

  const totalLen = state.draft.seamLen + state.draft.slots.length + state.draft.missingChars.length;
  if (totalLen >= MAX_WORD_LEN) return { changed: false };

  state.draft.typedSeamCount = state.draft.seamLen;
  state.draft.missingChars = [];
  state.draft.slots.push({ letter: tile.letter, tileId: tile.id, gilded: tile.gilded, isShim: false });
  return { changed: true, action: 'add', tile };
}

/** Change the active brass dovetail clamp length (2, 3, or 4 letters) and clear typed echo. */
export function selectSeamLength(state, seamLen, lexicon) {
  if (state.status !== 'playing') return false;
  const prevWord = state.chain[state.chain.length - 1].word;
  const seams = findValidSeams(prevWord, lexicon);
  if (!seams.some((s) => s.len === seamLen)) return false;
  state.draft.seamLen = seamLen;
  state.draft.typedSeamCount = 0;
  state.draft.missingChars = [];
  state.draft.shimArmed = false;
  state.lastError = null;
  return true;
}

/** Cycle through available valid seam lengths on Tab press. */
export function cycleSeamLength(state, lexicon) {
  const prevWord = state.chain[state.chain.length - 1].word;
  const seams = findValidSeams(prevWord, lexicon);
  if (seams.length <= 1) return false;
  const idx = seams.findIndex((s) => s.len === state.draft.seamLen);
  const next = seams[(idx + 1) % seams.length];
  return selectSeamLength(state, next.len, lexicon);
}

/** Delete last drafted letter, disarm Shim, or undo last joint when draft is empty. */
export function backspaceDraft(state, lexicon) {
  if (state.status !== 'playing') return { changed: false };
  state.lastError = null;
  if (state.draft.shimArmed) {
    state.draft.shimArmed = false;
    return { changed: true, action: 'shim-disarm' };
  }
  if (state.draft.missingChars.length > 0) {
    state.draft.missingChars.pop();
    return { changed: true, action: 'pop' };
  }
  if (state.draft.slots.length > 0) {
    state.draft.slots.pop();
    return { changed: true, action: 'pop' };
  }
  if (state.draft.typedSeamCount > 0) {
    state.draft.typedSeamCount = 0;
    return { changed: true, action: 'seamReset' };
  }
  if (state.chain.length > 1) {
    return undoLastJoint(state, lexicon);
  }
  return { changed: false };
}

/** Clear all staged suffix tiles and disarm Brass Shim without undoing locked joints. */
export function clearDraft(state) {
  state.draft.slots = [];
  state.draft.missingChars = [];
  state.draft.typedSeamCount = 0;
  state.draft.shimArmed = false;
  state.lastError = null;
}

/** Compute itemized round-end score breakdown with transparent tile, par, and Pure Wood bonuses. */
export function computeEndBreakdown(state) {
  const seamWords = state.chain.reduce((sum, e) => sum + (e.points || 0), 0);
  const gilded = state.chain.reduce((sum, e) => sum + (e.gildedBonus || 0), 0);
  const keystone = state.chain.reduce((sum, e) => sum + (e.keystoneBonus || 0), 0);
  const sparedTilesCount = state.rack.filter((t) => !t.spent).length;
  const sparedJointsCount = MAX_JOINTS - state.jointsUsed;
  const won = state.status === 'won';
  const sparedTilesBonus = won ? sparedTilesCount * SPARED_TILE_BONUS : 0;
  const sparedJointsBonus = won ? sparedJointsCount * SPARED_JOINT_BONUS : 0;
  const pureWoodBonus = won && !state.shimSpent ? PURE_WOOD_SHIM_BONUS : 0;
  const grade = computeStarGrade(state.score, state.blueprint.parScore, won);
  return {
    seamWords,
    gilded,
    keystone,
    sparedTilesCount,
    sparedJointsCount,
    sparedTilesBonus,
    sparedJointsBonus,
    pureWoodBonus,
    sparedBonus: sparedTilesBonus + sparedJointsBonus,
    total: state.score,
    grade,
  };
}

/** Safely load best scores per blueprint from localStorage. */
export function loadBestScores() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/** Safely persist a blueprint's best score and star grade. */
export function saveBestScore(blueprintId, score, stars) {
  try {
    const map = loadBestScores();
    const prev = map[blueprintId];
    if (!prev || score > prev.score) {
      map[blueprintId] = { score, stars };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // Ignore storage quota or iframe restrictions silently.
  }
}

const STORAGE_KEY = 'dovetail_workshop_best_v2';

function defaultSeamFor(prevWord, lexicon) {
  const seams = findValidSeams(prevWord, lexicon);
  const pref4 = seams.find((s) => s.len === 4);
  if (pref4) return pref4.len;
  const pref3 = seams.find((s) => s.len === 3);
  if (pref3) return pref3.len;
  return seams[0]?.len ?? 2;
}

function pickAvailableTile(state, ch) {
  const inDraft = new Set(state.draft.slots.filter((s) => !s.isShim).map((s) => s.tileId));
  const candidates = state.rack.filter((t) => !t.spent && !inDraft.has(t.id) && t.letter === ch);
  if (candidates.length === 0) return null;
  candidates.sort((a, b) => Number(b.gilded) - Number(a.gilded));
  return candidates[0];
}
