import type { AnalysisResult, WinratePoint } from "@/types/game";

/** An all-null analysis array covering every position (0..numMoves). */
export const emptyAnalysis = (numMoves: number): (AnalysisResult | null)[] =>
    Array.from({ length: numMoves + 1 }, () => null);

/**
 * Set the result for one position, keeping one slot per position so that
 * index i always means "after move i" (pads older, shorter arrays).
 */
export const withAnalysisAt = (
    existing: (AnalysisResult | null)[] | null,
    numMoves: number,
    moveIndex: number,
    result: AnalysisResult | null
): (AnalysisResult | null)[] => {
    const next = emptyAnalysis(numMoves);
    existing?.forEach((r, i) => {
        if (i < next.length) next[i] = r;
    });
    next[moveIndex] = result;
    return next;
};

/** Winrate per position, null where the position was not analyzed. */
export const winrateFromResults = (
    results: (AnalysisResult | null)[] | null | undefined
): (WinratePoint | null)[] =>
    (results ?? []).map((r) => r?.stats?.winrate ?? null);
