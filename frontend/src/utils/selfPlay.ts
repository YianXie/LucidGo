import type { AnalysisConfig, GameMove } from "@/types/game";

export type Side = "B" | "W";

export const SIDE_NAMES: Record<Side, string> = { B: "Black", W: "White" };

export const ALGORITHM_NAMES: Record<string, string> = {
    nn: "Neural Network",
    mcts: "MCTS",
    minimax: "MiniMax",
};

/** The highest move limit the page offers. */
export const MAX_MOVE_LIMIT = 1000;

/** A short label for one side's engine, e.g. "MCTS · v2". */
export const describeEngine = (
    config: AnalysisConfig,
    defaultModel: string | null
): string => {
    const algorithm =
        ALGORITHM_NAMES[config.general.algorithm] ?? config.general.algorithm;
    const model = config.general.model || defaultModel || "default model";
    return `${algorithm} · ${model}`;
};

/**
 * Why the game is over after `moves`, or null while it goes on. Resigning
 * is not a move in the list, so the caller ends the game for that itself.
 */
export const gameOverReason = (
    moves: GameMove[],
    moveLimit: number
): string | null => {
    const n = moves.length;
    if (n >= 2 && moves[n - 1][1] === null && moves[n - 2][1] === null) {
        return "Both players passed";
    }
    if (n >= moveLimit) return `Stopped at the ${moveLimit}-move limit`;
    return null;
};
