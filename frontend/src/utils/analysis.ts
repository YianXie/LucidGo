import type { AnalysisResult, GameMove, WinratePoint } from "@/types/game";
import { toGtpMoves } from "@/utils/moves";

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
 * Map LucidTree's /winrate reply onto positions, so index p is the position
 * after p game moves (the same indexing as analysisData).
 *
 * LucidTree returns one entry per move it was sent, for the position after
 * that move, and none for the empty board. Setup stones are sent first, so
 * position 0 of a handicap game is the entry after the last setup stone.
 * Positions with no entry (the empty board) are null.
 */
export const winrateByPosition = (
    sent: WinratePoint[],
    moves: GameMove[],
    setupStones: GameMove[] = []
): (WinratePoint | null)[] =>
    Array.from({ length: moves.length + 1 }, (_, position) => {
        const entry = toGtpMoves(moves, position, setupStones).length - 1;
        return entry >= 0 ? (sent[entry] ?? null) : null;
    });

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
    // KataGo stops at max_time_ms with fewer visits than asked.
    const { max_visits: maxVisits, visits } = stats;
    if (
        stats.model === "katago" &&
        isNumber(maxVisits) &&
        isNumber(visits) &&
        visits < maxVisits
    ) {
        parts.push(`ran ${visits} of ${maxVisits} visits`);
    }
    if (stats.prediction_graphs_truncated === true) {
        parts.push("some follow-up lines are shorter than asked");
    }
    if (parts.length === 0) return null;
    return `Search hit the time limit: ${parts.join(", ")}.`;
};
