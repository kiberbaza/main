/**
 * Adaptive Damerau-Levenshtein fuzzy matcher with QWERTY + ЙЦУКЕН keyboard adjacency weighting.
 *
 * - Treats adjacent transpositions (roblxo -> roblox, phyton -> python, windwos -> windows) as cost 1.
 * - Neighboring-key substitutions cost 0.75 instead of 1.0.
 * - Strictly guards short words, technical codes (0x..., .dll, versions), C++/C#/.NET.
 */

const KEYBOARD_ROWS_EN = ['qwertyuiop[]', 'asdfghjkl;\'', 'zxcvbnm,.'];
const KEYBOARD_ROWS_RU = ['йцукенгшщзхъ', 'фывапролджэ', 'ячсмитьбю'];

const KEY_POS = new Map<string, { row: number; col: number; layout: number }>();

KEYBOARD_ROWS_EN.forEach((row, rIdx) => {
  for (let c = 0; c < row.length; c++) {
    KEY_POS.set(row[c], { row: rIdx, col: c, layout: 0 });
  }
});
KEYBOARD_ROWS_RU.forEach((row, rIdx) => {
  for (let c = 0; c < row.length; c++) {
    KEY_POS.set(row[c], { row: rIdx, col: c, layout: 1 });
  }
});

function substitutionCost(a: string, b: string): number {
  if (a === b) return 0;
  const pa = KEY_POS.get(a);
  const pb = KEY_POS.get(b);
  if (pa && pb && pa.layout === pb.layout) {
    const dr = Math.abs(pa.row - pb.row);
    const dc = Math.abs(pa.col - pb.col);
    if (dr <= 1 && dc <= 1) return 0.75;
  }
  return 1.0;
}

export function maxFuzzyDistance(term: string, isTech: boolean): number {
  if (isTech) return 0;
  const len = term.length;
  if (len <= 3) return 0;
  if (len <= 5) return 1.0;
  return 2.0;
}

/**
 * Optimal String Alignment (Damerau-Levenshtein) with keyboard-adjacency substitution cost
 * and fast length-difference pruning.
 */
export function damerauDistance(a: string, b: string, limit: number): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > Math.ceil(limit)) return limit + 1;
  if (a === b) return 0;

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    let rowMin = limit + 1;
    const ca = a[i - 1];
    for (let j = 1; j <= n; j++) {
      const cb = b[j - 1];
      const cost = substitutionCost(ca, cb);
      let val = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );

      // Adjacent transposition (e.g. roblxo <-> roblox, phyton <-> python)
      if (i > 1 && j > 1 && ca === b[j - 2] && a[i - 2] === cb) {
        val = Math.min(val, dp[i - 2][j - 2] + 0.9);
      }

      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > limit) return limit + 1;
  }

  return dp[m][n];
}

export interface FuzzyCandidate {
  term: string;
  distance: number;
  weight: number;
}

export function findFuzzyMatches(
  queryTerm: string,
  vocabByLength: Map<number, string[]>,
  isTech: boolean,
  maxResults = 4
): FuzzyCandidate[] {
  const limit = maxFuzzyDistance(queryTerm, isTech);
  if (limit <= 0) return [];

  const qLen = queryTerm.length;
  const minLen = Math.max(3, qLen - Math.ceil(limit));
  const maxLen = qLen + Math.ceil(limit);

  const hits: FuzzyCandidate[] = [];

  for (let len = minLen; len <= maxLen; len++) {
    const bucket = vocabByLength.get(len);
    if (!bucket) continue;
    for (const candidate of bucket) {
      if (candidate === queryTerm) continue;
      // Fast script mismatch check: don't fuzzy-match Cyrillic directly against Latin
      const qIsCyr = queryTerm.charCodeAt(0) >= 0x0400;
      const cIsCyr = candidate.charCodeAt(0) >= 0x0400;
      if (qIsCyr !== cIsCyr) continue;

      const dist = damerauDistance(queryTerm, candidate, limit);
      if (dist <= limit) {
        // Confidence decays cleanly with edit ratio
        const ratio = dist / Math.max(qLen, candidate.length);
        const weight = Math.max(0.35, 0.84 - ratio * 1.4);
        hits.push({ term: candidate, distance: dist, weight });
      }
    }
  }

  hits.sort((a, b) => a.distance - b.distance || b.weight - a.weight);
  return hits.slice(0, maxResults);
}
