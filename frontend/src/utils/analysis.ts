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
