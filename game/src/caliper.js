// Live rack-aware Seam Caliper: counts valid English continuations craftable right now
// for every available overlap length (2, 3, or 4), distinguishing Pure Wood vs Brass Shim routes.

import {
  findBestOverlap,
  findValidSeams,
  MAX_WORD_LEN,
  MIN_WORD_LEN,
} from './joinery.js';
import { findSeamExtensions } from './lexicon.js';

/** Measure exact craftable word counts for every legal tail seam of the active chain word. */
export function measureSeamCraftability(state, lexicon) {
  if (!state || !lexicon || state.status !== 'playing') return [];
  const prevWord = state.chain[state.chain.length - 1].word;
  const seams = findValidSeams(prevWord, lexicon);
  const usedWords = new Set(state.chain.map((e) => e.word));
  usedWords.add(state.blueprint.keystone);

  const rackFreq = buildRackFrequency(state.rack);
  const shimAvailable = !state.shimSpent;

  return seams.map((seam) => {
    const counts = countCraftableWordsForSeam(
      prevWord,
      seam.len,
      rackFreq,
      shimAvailable,
      lexicon,
      usedWords,
    );
    return {
      len: seam.len,
      text: seam.text,
      directCount: counts.direct,
      shimOnlyCount: counts.shimOnly,
      totalCraftable: counts.direct + (shimAvailable ? counts.shimOnly : 0),
    };
  });
}

/** Count valid words starting with `prevWord`'s tail of `seamLen` craftable from `rackFreq`. */
export function countCraftableWordsForSeam(prevWord, seamLen, rackFreq, shimAvailable, lexicon, usedWords) {
  const seamText = prevWord.slice(-seamLen);
  const candidates = findSeamExtensions(lexicon, seamText, false);
  let direct = 0;
  let shimOnly = 0;

  for (let i = 0; i < candidates.length; i += 1) {
    const w = candidates[i];
    if (w.length < MIN_WORD_LEN || w.length > MAX_WORD_LEN) continue;
    if (w.length <= seamLen || usedWords.has(w)) continue;
    // Attribute each word cleanly to its deepest legal overlap so counts never double-count.
    if (findBestOverlap(prevWord, w) !== seamLen) continue;

    const deficit = countSuffixDeficit(w, seamLen, rackFreq);
    if (deficit === 0) direct += 1;
    else if (shimAvailable && deficit === 1) shimOnly += 1;
  }

  return { direct, shimOnly };
}

/** Test whether `suffix` needs at most 1 missing letter (bridgeable via Brass Shim). */
export function canBridgeWithShim(suffix, rack) {
  const freq = buildRackFrequency(rack);
  return countSuffixDeficit(suffix, 0, freq) <= 1;
}

function buildRackFrequency(rack) {
  const freq = new Uint8Array(26);
  for (let i = 0; i < rack.length; i += 1) {
    const t = rack[i];
    if (!t.spent) {
      const code = t.letter.charCodeAt(0) - 97;
      if (code >= 0 && code < 26) freq[code] += 1;
    }
  }
  return freq;
}

function countSuffixDeficit(word, startIdx, rackFreq) {
  const used = new Uint8Array(26);
  let deficit = 0;
  for (let i = startIdx; i < word.length; i += 1) {
    const code = word.charCodeAt(i) - 97;
    if (code < 0 || code >= 26) return 99;
    used[code] += 1;
    if (used[code] > rackFreq[code]) {
      deficit += 1;
      if (deficit > 1) return deficit;
    }
  }
  return deficit;
}
