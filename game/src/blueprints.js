// Solver-verified handcrafted blueprints (led by flagship 4-tile Master Seam showcase),
// deterministic seeded generator, and BFS hint solver.

import {
  findBestOverlap,
  findKeystoneOverlap,
  matchRackTiles,
  MAX_JOINTS,
  MIN_OVERLAP,
  PURE_WOOD_SHIM_BONUS,
  scoreJoineryMove,
  SPARED_JOINT_BONUS,
  SPARED_TILE_BONUS,
} from './joinery.js';
import { findSeamExtensions } from './lexicon.js';

/** Return the ordered list of 8 handcrafted, multi-path blueprints. */
export function getCuratedBlueprints() {
  return BLUEPRINTS;
}

/** Build the 16 carved tile objects for a blueprint's rack, marking 2 gilded ★ tiles. */
export function buildRackTiles(blueprint) {
  const gildedPool = [...blueprint.gildedLetters];
  const letters = blueprint.rackLetters.toLowerCase().split('');
  return letters.map((letter, index) => {
    const gIdx = gildedPool.indexOf(letter);
    let gilded = false;
    if (gIdx !== -1) {
      gilded = true;
      gildedPool.splice(gIdx, 1);
    }
    return {
      id: `t-${index}`,
      index,
      letter,
      gilded,
      spent: false,
      spentAtJoint: null,
    };
  });
}

/** Generate a fresh, guaranteed-solvable seeded blueprint directly from the offline lexicon. */
export function createSeededBlueprint(lexicon, seed) {
  const rng = mulberry32(seed);
  const pool = lexicon.commonWords.filter(
    (w) => w.length >= 5 && w.length <= 6 && !w.endsWith('s') && !w.endsWith('ed') && !w.endsWith('ing'),
  );
  const fillers = 'aeiorstnlcdmpuhg';

  for (let attempt = 0; attempt < 240; attempt += 1) {
    const anchor = pool[Math.floor(rng() * pool.length)];
    const path = [anchor];
    const used = new Set([anchor]);
    let failed = false;

    for (let step = 0; step < 5; step += 1) {
      const cur = path[path.length - 1];
      const candidates = [];
      for (const k of [4, 3, 2]) {
        if (cur.length <= k) continue;
        const ext = findSeamExtensions(lexicon, cur.slice(-k), true);
        for (const w of ext) {
          if (w.length >= 4 && w.length <= 7 && !used.has(w) && !w.endsWith('s')) {
            const ov = findBestOverlap(cur, w);
            if (ov >= (step < 3 ? 3 : 2)) candidates.push({ w, ov });
          }
        }
        if (candidates.length >= 12) break;
      }
      if (candidates.length === 0) {
        failed = true;
        break;
      }
      const pick = candidates[Math.floor(rng() * Math.min(candidates.length, 16))];
      path.push(pick.w);
      used.add(pick.w);
    }

    if (failed) continue;

    const spent = [];
    let score = 0;
    for (let i = 1; i < path.length - 1; i += 1) {
      const ov = findBestOverlap(path[i - 1], path[i]);
      const suf = path[i].slice(ov);
      spent.push(...suf.split(''));
      score += scoreJoineryMove({ word: path[i], overlapLen: ov }).total;
    }
    if (spent.length < 6 || spent.length > 12) continue;

    const keyOv = findKeystoneOverlap(path[path.length - 2], path[path.length - 1]);
    if (keyOv < 2) continue;
    const earlyLock = path.slice(1, -2).some((w) => findKeystoneOverlap(w, path[path.length - 1]) >= 2);
    if (earlyLock) continue;

    const gildedLetters = [spent[Math.floor(spent.length / 2)], spent[spent.length - 1]];
    const rack = [...spent];
    while (rack.length < 16) {
      rack.push(fillers[Math.floor(rng() * fillers.length)]);
    }
    rack.sort();
    const parScore = score + 150 + keyOv * 100 + SPARED_JOINT_BONUS
      + (16 - spent.length) * SPARED_TILE_BONUS + PURE_WOOD_SHIM_BONUS - 80;

    return {
      id: `seed-${seed}`,
      number: 0,
      seed,
      title: `Seeded Workshop #${seed}`,
      anchor: path[0],
      keystone: path[path.length - 1],
      parChain: path,
      rackLetters: rack.join(''),
      gildedLetters,
      parScore: Math.round(parScore / 10) * 10,
      note: 'Procedurally drafted from the offline lexicon.',
    };
  }

  return BLUEPRINTS[0];
}

/** Find a smart playable next word from the current board state (prefers par/winning routes). */
export function computeBlueprintHint(state, lexicon) {
  if (state.status !== 'playing' || state.jointsUsed >= MAX_JOINTS) return null;
  const curWord = state.chain[state.chain.length - 1].word;
  const keystone = state.blueprint.keystone;
  const usedSet = new Set(state.chain.map((c) => c.word));
  const remJoints = MAX_JOINTS - state.jointsUsed;
  const allowShim = !state.shimSpent;

  // 1. Check if the Blueprint's parChain directly applies from the current word.
  const par = state.blueprint.parChain || [];
  const parIdx = par.indexOf(curWord);
  if (parIdx >= 0 && parIdx < par.length - 2) {
    const nextPar = par[parIdx + 1];
    const ov = findBestOverlap(curWord, nextPar);
    if (ov >= MIN_OVERLAP && !usedSet.has(nextPar)) {
      const m = matchRackTiles(nextPar.slice(ov), state.rack, true, false);
      if (m.ok) {
        return {
          word: nextPar,
          overlapLen: ov,
          suffix: nextPar.slice(ov),
          usesShim: false,
          locksKeystone: findKeystoneOverlap(nextPar, keystone) >= MIN_OVERLAP,
        };
      }
    }
  }

  // 2. Bounded lookahead for immediate Keystone lock or 2-step route (Pure Wood first, then Shim).
  const immediateCandidates = [];
  for (const useShimPass of [false, allowShim]) {
    if (useShimPass && immediateCandidates.length > 0) break;
    for (const k of [4, 3, 2]) {
      if (curWord.length <= k) continue;
      const words = findSeamExtensions(lexicon, curWord.slice(-k), true);
      for (const w of words) {
        if (usedSet.has(w) || w === keystone || w.length < 4 || w.length > 8) continue;
        const ov = findBestOverlap(curWord, w);
        if (ov !== k) continue;
        const suf = w.slice(ov);
        const match = matchRackTiles(suf, state.rack, true, useShimPass);
        if (!match.ok) continue;
        const kOv = findKeystoneOverlap(w, keystone);
        if (kOv >= MIN_OVERLAP) {
          return { word: w, overlapLen: ov, suffix: suf, usesShim: match.usesShim, locksKeystone: true };
        }
        immediateCandidates.push({
          word: w,
          overlapLen: ov,
          suffix: suf,
          usedIds: match.usedIds,
          usesShim: match.usesShim,
        });
      }
    }
  }

  if (remJoints >= 2) {
    immediateCandidates.sort((a, b) => b.overlapLen - a.overlapLen || a.suffix.length - b.suffix.length);
    const spentSet = new Set(state.rack.filter((t) => t.spent).map((t) => t.id));
    for (const first of immediateCandidates.slice(0, 45)) {
      const tempRack = state.rack.map((t) => ({
        ...t,
        spent: spentSet.has(t.id) || first.usedIds.includes(t.id),
      }));
      for (const k of [4, 3, 2]) {
        if (first.word.length <= k) continue;
        const nexts = findSeamExtensions(lexicon, first.word.slice(-k), true);
        for (const w2 of nexts) {
          if (w2 === keystone || usedSet.has(w2) || w2 === first.word) continue;
          if (findKeystoneOverlap(w2, keystone) < MIN_OVERLAP) continue;
          const ov2 = findBestOverlap(first.word, w2);
          if (matchRackTiles(w2.slice(ov2), tempRack, true, allowShim && !first.usesShim).ok) {
            return {
              word: first.word,
              overlapLen: first.overlapLen,
              suffix: first.suffix,
              usesShim: first.usesShim,
              locksKeystone: false,
            };
          }
        }
      }
    }
  }

  if (immediateCandidates.length > 0) {
    const best = immediateCandidates[0];
    return {
      word: best.word,
      overlapLen: best.overlapLen,
      suffix: best.suffix,
      usesShim: best.usesShim,
      locksKeystone: false,
    };
  }
  return null;
}

/** Star rating & joiner title based on total score vs blueprint par. */
export function computeStarGrade(score, parScore, locked) {
  if (!locked) return { stars: 0, title: 'UNFINISHED JOINT' };
  if (score >= parScore) return { stars: 3, title: 'MASTER JOINER' };
  if (score >= Math.round(parScore * 0.78)) return { stars: 2, title: 'JOURNEYMAN' };
  return { stars: 1, title: 'APPRENTICE' };
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const BLUEPRINTS = [
  {
    id: 'bp-1',
    number: 1,
    title: 'The Brass Compass',
    anchor: 'guide',
    keystone: 'rainbow',
    parChain: ['guide', 'ideal', 'dealt', 'alter', 'terrain', 'rainbow'],
    rackLetters: 'aaceeillnnorrstt',
    gildedLetters: ['l', 'n'],
    parScore: 1850,
    note: 'Carve a 4-tile DEAL Master Seam and 4-tile RAIN Keystone lock.',
  },
  {
    id: 'bp-2',
    number: 2,
    title: 'The Lantern Chain',
    anchor: 'share',
    keystone: 'chain',
    parChain: ['share', 'arena', 'enact', 'actor', 'torch', 'chain'],
    rackLetters: 'accdehilmnorrstt',
    gildedLetters: ['o', 'h'],
    parScore: 1550,
    note: 'Pure 3-tile seams bridge Share to Chain.',
  },
  {
    id: 'bp-3',
    number: 3,
    title: 'The Timber Mill',
    anchor: 'maple',
    keystone: 'eternal',
    parChain: ['maple', 'plead', 'leader', 'derive', 'rivet', 'eternal'],
    rackLetters: 'aacdeeilmnorsttv',
    gildedLetters: ['d', 'v'],
    parScore: 1780,
    note: 'Twin 4-tile master joints rivet Maple into Eternal.',
  },
  {
    id: 'bp-4',
    number: 4,
    title: 'The Hearth Kiln',
    anchor: 'flame',
    keystone: 'estate',
    parChain: ['flame', 'lament', 'mentor', 'torque', 'quest', 'estate'],
    rackLetters: 'adeilnnoqrrssttu',
    gildedLetters: ['q', 's'],
    parScore: 1900,
    note: 'Double 4-tile seams fire the rare gilded Q.',
  },
  {
    id: 'bp-5',
    number: 5,
    title: 'The Silver Crown',
    anchor: 'crown',
    keystone: 'renew',
    parChain: ['crown', 'owner', 'nerve', 'verse', 'serene', 'renew'],
    rackLetters: 'aeeeeeilnrrrsstv',
    gildedLetters: ['v', 'n'],
    parScore: 1550,
    note: 'Weave through tight vowels into a 4-tile RENE lock.',
  },
  {
    id: 'bp-6',
    number: 6,
    title: 'The Cedar Loom',
    anchor: 'cedar',
    keystone: 'endow',
    parChain: ['cedar', 'daring', 'ringed', 'edible', 'blend', 'endow'],
    rackLetters: 'abddeegiillnnost',
    gildedLetters: ['b', 'd'],
    parScore: 1680,
    note: 'Weave 6-letter joinery down into Endow.',
  },
  {
    id: 'bp-7',
    number: 7,
    title: 'The Marble Arch',
    anchor: 'pearl',
    keystone: 'anchor',
    parChain: ['pearl', 'early', 'lyric', 'icicle', 'clean', 'anchor'],
    rackLetters: 'accdeeiilnnorsty',
    gildedLetters: ['y', 'c'],
    parScore: 1450,
    note: 'A graceful 4-tile EARL opening bends to Anchor.',
  },
  {
    id: 'bp-8',
    number: 8,
    title: 'The Workshop Bench',
    anchor: 'craft',
    keystone: 'realize',
    parChain: ['craft', 'rafter', 'terrace', 'racer', 'cereal', 'realize'],
    rackLetters: 'aacdeeefilnorrrs',
    gildedLetters: ['c', 'l'],
    parScore: 2000,
    note: 'Three 4-tile seams crown the grand joinery bench.',
  },
];
