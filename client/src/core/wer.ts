// Word Error Rate (WER) calculator for live human audio benchmarking.
// Computes standard Levenshtein edit distance at word level after script normalisation.

import { tokenize } from './parser/normalise';

export interface WerResult {
  wer: number; // 0.0 .. 1.0+ (can exceed 1 if many insertions)
  werPct: number;
  edits: number;
  refWords: number;
  hypWords: number;
}

export function computeWer(reference: string, hypothesis: string): WerResult {
  const ref = tokenize(reference).map((t) => t.t);
  const hyp = tokenize(hypothesis).map((t) => t.t);
  const m = ref.length;
  const n = hyp.length;

  if (m === 0) {
    return { wer: n === 0 ? 0 : 1, werPct: n === 0 ? 0 : 100, edits: n, refWords: 0, hypWords: n };
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = ref[i - 1] === hyp[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }

  const edits = dp[m][n];
  const wer = edits / m;
  return {
    wer,
    werPct: Math.round(wer * 1000) / 10,
    edits,
    refWords: m,
    hypWords: n,
  };
}
