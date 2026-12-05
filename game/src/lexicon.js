// Offline binary English lexicon loader, prefix-delta decoder, and fast seam-index queries.

/** Fetch and decode the offline binary lexicon asset bundled inside game/assets/lexicon.bin. */
export async function loadWorkshopLexicon(url = './assets/lexicon.bin') {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load offline lexicon (${response.status})`);
  }
  const buffer = await response.arrayBuffer();
  return decodeBinaryLexicon(buffer);
}

/** Decode DVTL v1 prefix-coded binary lexicon into Set, common tier, and seam prefix tables. */
export function decodeBinaryLexicon(buffer) {
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < MAGIC_BYTES.length; i += 1) {
    if (bytes[i] !== MAGIC_BYTES[i]) {
      throw new Error('Invalid DOVETAIL lexicon header');
    }
  }
  const view = new DataView(buffer);
  const count = view.getUint32(5, true);

  const validWords = new Set();
  const commonWords = [];
  const prefixes = new Set();
  const byPrefix = new Map();
  const commonByPrefix = new Map();

  let offset = 9;
  let prev = '';
  for (let i = 0; i < count; i += 1) {
    const hdr = bytes[offset++];
    const isCommon = (hdr & 0x80) !== 0;
    const sufLen = ((hdr >> 4) & 0x07) + 1;
    const cpl = hdr & 0x0f;

    let suffix = '';
    for (let j = 0; j < sufLen; j += 1) {
      suffix += String.fromCharCode(bytes[offset++]);
    }
    const word = prev.slice(0, cpl) + suffix;
    prev = word;

    validWords.add(word);
    if (isCommon) commonWords.push(word);

    for (let k = 2; k <= 4 && k < word.length; k += 1) {
      const pre = word.slice(0, k);
      prefixes.add(pre);
      let bucket = byPrefix.get(pre);
      if (!bucket) {
        bucket = [];
        byPrefix.set(pre, bucket);
      }
      bucket.push(word);

      if (isCommon) {
        let cBucket = commonByPrefix.get(pre);
        if (!cBucket) {
          cBucket = [];
          commonByPrefix.set(pre, cBucket);
        }
        cBucket.push(word);
      }
    }
  }

  return {
    validWords,
    commonWords,
    prefixes,
    byPrefix,
    commonByPrefix,
    stats: {
      totalWords: validWords.size,
      commonWords: commonWords.length,
    },
  };
}

/** Check whether `word` exists in the 35,959-word offline English lexicon. */
export function hasValidWord(lexicon, word) {
  return lexicon.validWords.has(String(word || '').toLowerCase());
}

/** Check whether any valid English word begins with `prefix` (length 2–4). */
export function hasWordPrefix(lexicon, prefix) {
  return lexicon.prefixes.has(String(prefix || '').toLowerCase());
}

/** Return valid words starting with `seam` (optionally limited to common everyday words). */
export function findSeamExtensions(lexicon, seam, commonOnly = false) {
  const key = String(seam || '').toLowerCase();
  const source = commonOnly ? lexicon.commonByPrefix : lexicon.byPrefix;
  return source.get(key) ?? [];
}

/** Summary counts for HUD/debug inspection. */
export function getLexiconStats(lexicon) {
  return lexicon.stats;
}

const MAGIC_BYTES = [0x44, 0x56, 0x54, 0x4c]; // "DVTL"
