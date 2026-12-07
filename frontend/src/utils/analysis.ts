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

/**
 * A short note when LucidTree stopped this search early, else null.
 *
 * LucidTree stops at the time limit (the user's max_time_ms, or its own
 * per-request budget) and reports it only in stats: minimax returns the
 * deepest depth it finished, MCTS how many simulations ran, and either flags
 * prediction graphs that were cut short.
 */
export const searchCutShortNote = (
    result: AnalysisResult | null | undefined
): string | null => {
    const stats = result?.stats;
    if (!stats) return null;
    const isNumber = (v: unknown): v is number =>
        typeof v === "number" && Number.isFinite(v);

    const parts: string[] = [];
    const { depth, search_depth_reached: depthReached } = stats;
    if (isNumber(depth) && isNumber(depthReached) && depthReached < depth) {
        parts.push(`reached depth ${depthReached} of ${depth}`);
    }
    const { num_simulations: simulations, simulations_run: simulationsRun } =
        stats;
    if (
        isNumber(simulations) &&
        isNumber(simulationsRun) &&
        simulationsRun < simulations
    ) {
        parts.push(`ran ${simulationsRun} of ${simulations} simulations`);
    }
    if (stats.prediction_graphs_truncated === true) {
        parts.push("some follow-up lines are shorter than asked");
    }
    if (parts.length === 0) return null;
    return `Search hit the time limit: ${parts.join(", ")}.`;
};
