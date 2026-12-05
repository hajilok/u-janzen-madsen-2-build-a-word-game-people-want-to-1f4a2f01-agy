// Core dovetail word-overlap rules, rack+Brass Shim matching, scoring math, and live diagnostics.

/** Longest legal dovetail overlap (2–4 letters) where prevWord's tail equals nextWord's prefix. */
export function findBestOverlap(prevWord, nextWord) {
  const a = String(prevWord || '').toLowerCase();
  const b = String(nextWord || '').toLowerCase();
  const limit = Math.min(MAX_OVERLAP, a.length - 1, b.length - 1);
  for (let len = limit; len >= MIN_OVERLAP; len -= 1) {
    if (a.slice(-len) === b.slice(0, len)) return len;
  }
  return 0;
}

/** Valid overlap lengths (2–4) from `prevWord`'s tail that start at least one word in `lexicon`. */
export function findValidSeams(prevWord, lexicon) {
  const word = String(prevWord || '').toLowerCase();
  const seams = [];
  const limit = Math.min(MAX_OVERLAP, word.length - 1);
  for (let len = MIN_OVERLAP; len <= limit; len += 1) {
    const text = word.slice(-len);
    if (!lexicon || lexicon.prefixes.has(text)) {
      seams.push({ len, text });
    }
  }
  if (seams.length === 0 && word.length > MIN_OVERLAP) {
    seams.push({ len: MIN_OVERLAP, text: word.slice(-MIN_OVERLAP) });
  }
  return seams;
}

/** Overlap length (2–4) when `word`'s tail dovetails directly into `keystone`'s opening letters. */
export function findKeystoneOverlap(word, keystone) {
  return findBestOverlap(word, keystone);
}

/** Match trailing suffix letters against available rack tiles (optionally allowing 1 Brass Shim). */
export function matchRackTiles(suffix, rack, preferGilded = true, allowShim = false) {
  const usedIds = [];
  const missing = [];
  const taken = new Set();
  let shimChar = null;
  let shimSuffixIndex = -1;

  const chars = String(suffix || '').toLowerCase();
  for (let i = 0; i < chars.length; i += 1) {
    const rawCh = chars[i];
    const candidates = rack.filter((t) => !t.spent && !taken.has(t.id) && t.letter === rawCh);
    if (candidates.length === 0) {
      if (allowShim && shimChar === null) {
        shimChar = rawCh;
        shimSuffixIndex = i;
        usedIds.push(SHIM_TILE_ID);
      } else {
        missing.push(rawCh);
      }
      continue;
    }
    candidates.sort((a, b) => (preferGilded ? Number(b.gilded) - Number(a.gilded) : Number(a.gilded) - Number(b.gilded)));
    const pick = candidates[0];
    taken.add(pick.id);
    usedIds.push(pick.id);
  }
  return {
    ok: missing.length === 0,
    usedIds,
    missing,
    usesShim: shimChar !== null,
    shimChar,
    shimSuffixIndex,
  };
}

/** Compute deterministic breakdown for a single dovetail joint move. */
export function scoreJoineryMove({ word, overlapLen, gildedCount = 0, keystoneOverlap = 0 }) {
  const baseCraft = word.length * BASE_LETTER_PTS;
  const seamTotal = baseCraft * overlapLen;
  const gildedBonus = gildedCount * GILDED_TILE_BONUS;
  const keystoneBonus = keystoneOverlap >= MIN_OVERLAP ? keystoneOverlap * KEYSTONE_SEAM_BONUS : 0;
  return {
    baseCraft,
    multiplier: overlapLen,
    seamTotal,
    gildedBonus,
    keystoneBonus,
    total: seamTotal + gildedBonus + keystoneBonus,
  };
}

/** Validate a candidate word against current chain, lexicon, remaining rack, and optional Brass Shim. */
export function validateWordMove(state, rawWord, lexicon, explicitSlots = null) {
  const word = String(rawWord || '').toLowerCase().trim();
  const prevWord = state.chain[state.chain.length - 1].word;
  const keystone = state.blueprint.keystone;

  if (state.status !== 'playing') {
    return { ok: false, reason: 'ROUND FINISHED — START NEXT BLUEPRINT OR REPLAY' };
  }
  if (state.jointsUsed >= MAX_JOINTS) {
    return { ok: false, reason: 'ALL 5 JOINTS USED — UNDO OR RETRY BLUEPRINT' };
  }
  if (word.length < MIN_WORD_LEN || word.length > MAX_WORD_LEN) {
    return { ok: false, reason: `WORD MUST BE ${MIN_WORD_LEN}–${MAX_WORD_LEN} LETTERS` };
  }
  const overlapLen = findBestOverlap(prevWord, word);
  if (overlapLen < MIN_OVERLAP) {
    const validTails = findValidSeams(prevWord, lexicon).map((s) => s.text.toUpperCase()).join(' / ');
    return { ok: false, reason: `MUST START WITH TAIL OF "${prevWord.toUpperCase()}" (${validTails})` };
  }
  const suffix = word.slice(overlapLen);
  if (suffix.length < 1) {
    return { ok: false, reason: 'ADD AT LEAST 1 NEW TILE FROM YOUR RACK' };
  }
  if (word === keystone) {
    return { ok: false, reason: `LOCK INTO "${keystone.toUpperCase()}" BY ENDING WITH "${keystone.slice(0, 2).toUpperCase()}+"` };
  }
  if (state.chain.some((entry) => entry.word === word)) {
    return { ok: false, reason: `"${word.toUpperCase()}" WAS ALREADY FORGED IN THIS CHAIN` };
  }

  const byId = new Map(state.rack.map((t) => [t.id, t]));
  let usedIds = [];
  let usesShim = false;
  let shimChar = null;
  let shimWordIndex = -1;

  if (explicitSlots && explicitSlots.length === suffix.length) {
    let validExplicit = true;
    const seen = new Set();
    let localShimCount = 0;
    const resolvedIds = [];

    for (let i = 0; i < suffix.length; i += 1) {
      const slot = explicitSlots[i];
      if (slot.isShim) {
        if (state.shimSpent || localShimCount > 0 || slot.letter !== suffix[i]) {
          validExplicit = false;
          break;
        }
        localShimCount += 1;
        usesShim = true;
        shimChar = slot.letter;
        shimWordIndex = overlapLen + i;
        resolvedIds.push(SHIM_TILE_ID);
      } else {
        const tile = byId.get(slot.tileId);
        if (!tile || tile.spent || seen.has(tile.id) || tile.letter !== suffix[i]) {
          validExplicit = false;
          break;
        }
        seen.add(tile.id);
        resolvedIds.push(tile.id);
      }
    }
    if (validExplicit) usedIds = resolvedIds;
    else {
      usesShim = false;
      shimChar = null;
      shimWordIndex = -1;
    }
  }

  if (usedIds.length === 0) {
    const matched = matchRackTiles(suffix, state.rack, true, !state.shimSpent);
    if (!matched.ok) {
      const missStr = matched.missing.map((c) => `[${c.toUpperCase()}]`).join('');
      const shimTip = !state.shimSpent ? ' OR CLICK [✦ SHIM]' : '';
      return { ok: false, reason: `MISSING RACK TILE ${missStr}${shimTip}` };
    }
    usedIds = matched.usedIds;
    usesShim = matched.usesShim;
    shimChar = matched.shimChar;
    shimWordIndex = matched.shimSuffixIndex >= 0 ? overlapLen + matched.shimSuffixIndex : -1;
  }

  if (!lexicon.validWords.has(word)) {
    return { ok: false, reason: `"${word.toUpperCase()}" IS NOT IN THE WORKSHOP LEXICON` };
  }

  const gildedCount = usedIds.reduce((sum, id) => sum + (byId.get(id)?.gilded ? 1 : 0), 0);
  const keystoneOverlap = findKeystoneOverlap(word, keystone);
  const scoring = scoreJoineryMove({ word, overlapLen, gildedCount, keystoneOverlap });

  return {
    ok: true,
    word,
    overlapLen,
    overlapText: word.slice(0, overlapLen),
    suffix,
    usedIds,
    gildedCount,
    usesShim,
    shimChar,
    shimWordIndex,
    keystoneOverlap,
    locksKeystone: keystoneOverlap >= MIN_OVERLAP,
    scoring,
  };
}

/** Produce real-time human-readable feedback for the player's current in-progress draft. */
export function evaluateDraftFeedback(state, lexicon) {
  if (state.lastError) {
    return { kind: 'error', text: `✗ ${state.lastError}`, preview: null };
  }
  const prevWord = state.chain[state.chain.length - 1].word;
  const seamText = prevWord.slice(-state.draft.seamLen);
  const suffixChars = state.draft.slots.map((s) => s.letter).join('');
  const missingChars = state.draft.missingChars;

  if (state.draft.shimArmed) {
    return {
      kind: 'shim',
      text: `✦ BRASS SHIM ARMED — TYPE ANY LETTER A–Z TO STAMP A WILD TENON (OR PRESS ESC)`,
      preview: null,
    };
  }

  if (missingChars.length > 0) {
    const missStr = missingChars.map((c) => `[${c.toUpperCase()}]`).join('');
    const shimHint = !state.shimSpent && missingChars.length === 1 && !state.draft.slots.some((s) => s.isShim)
      ? ' · PRESS [1] OR CLICK [✦ SHIM] TO BRIDGE IT!'
      : ' · PRESS BACKSPACE OR TRY ANOTHER SEAM';
    return {
      kind: 'error',
      text: `✗ MISSING RACK TILE ${missStr}${shimHint}`,
      preview: null,
    };
  }

  if (suffixChars.length === 0) {
    const keyHint = state.blueprint.keystone.slice(0, 2).toUpperCase();
    return {
      kind: 'idle',
      text: `SEAM "${seamText.toUpperCase()}" (FREE ×${state.draft.seamLen}) · TYPE WORD OR CLICK TILES · LOCK "${keyHint}+"`,
      preview: null,
    };
  }

  const candidate = seamText + suffixChars;
  const check = validateWordMove(state, candidate, lexicon, state.draft.slots);
  if (check.ok) {
    const byId = new Map(state.rack.map((t) => [t.id, t]));
    const tileLabels = state.draft.slots.map((slot) => {
      if (slot.isShim) return `[${slot.letter.toUpperCase()}✦]`;
      const t = byId.get(slot.tileId);
      return `[${slot.letter.toUpperCase()}${t?.gilded ? '★' : ''}]`;
    }).join('');
    const seamBadge = `${check.overlapLen}-TILE SEAM "${check.overlapText.toUpperCase()}" (FREE)`;
    if (check.locksKeystone) {
      const kText = state.blueprint.keystone.slice(0, check.keystoneOverlap).toUpperCase();
      return {
        kind: 'keystone',
        text: `✓ ${seamBadge} · SPENDS ${tileLabels} · LOCKS KEYSTONE "${kText}" (×${check.keystoneOverlap}) · +${check.scoring.total} PTS`,
        preview: check,
      };
    }
    return {
      kind: 'valid',
      text: `✓ ${seamBadge} · SPENDS ${tileLabels} · +${check.scoring.total} PTS`,
      preview: check,
    };
  }

  if (candidate.length < MIN_WORD_LEN) {
    return {
      kind: 'draft',
      text: `SEAM "${seamText.toUpperCase()}" (FREE ×${state.draft.seamLen}) · "${candidate.toUpperCase()}…" — ADD ${MIN_WORD_LEN - candidate.length}+ MORE TILE`,
      preview: null,
    };
  }

  return {
    kind: 'draft',
    text: `BUILDING "${candidate.toUpperCase()}" · ${check.reason}`,
    preview: null,
  };
}

export const SHIM_TILE_ID = '__BRASS_SHIM__';
export const MIN_OVERLAP = 2;
export const MAX_OVERLAP = 4;
export const MIN_WORD_LEN = 4;
export const MAX_WORD_LEN = 8;
export const MAX_JOINTS = 5;
export const BASE_LETTER_PTS = 15;
export const GILDED_TILE_BONUS = 75;
export const KEYSTONE_SEAM_BONUS = 100;
export const SPARED_TILE_BONUS = 25;
export const SPARED_JOINT_BONUS = 60;
export const PURE_WOOD_SHIM_BONUS = 100;
