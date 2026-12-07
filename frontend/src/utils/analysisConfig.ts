import type { AnalysisConfig } from "@/types/game";

type NumberLimit = { min: number; max?: number; integer?: boolean };

/**
 * Ranges LucidTree accepts for numeric analysis settings (its
 * LUCIDTREE_LIMITS and request validation). A value outside them makes every
 * analysis request fail, so configs are clamped into them before they are
 * saved or sent. Where LucidTree only requires a value above 0, the minimum
 * is the smallest value the settings form offers.
 */
export const ANALYSIS_NUMBER_LIMITS: {
    [S in keyof AnalysisConfig]?: {
        [F in keyof AnalysisConfig[S]]?: NumberLimit;
    };
} = {
    general: { max_time_ms: { min: 0 }, temperature: { min: 0 } },
    nn: { policy_softmax_temperature: { min: 0 } },
    mcts: {
        num_simulations: { min: 1, max: 5000, integer: true },
        c_puct: { min: 0.1 },
        dirichlet_alpha: { min: 0 },
        dirichlet_epsilon: { min: 0, max: 1 },
    },
    minimax: { depth: { min: 1, max: 3, integer: true } },
    output: {
        include_top_moves: { min: 1, max: 20, integer: true },
        prediction_graph_lengths: { min: 1, max: 10, integer: true },
    },
};

/** The largest seed LucidTree accepts (numpy's seed range is 0 .. 2**32 - 1). */
export const MAX_SEED = 4294967295;

const clampNumber = (value: unknown, limit: NumberLimit): number => {
    let n = Number(value);
    if (!Number.isFinite(n)) n = limit.min;
    if (limit.integer) n = Math.round(n);
    if (n < limit.min) n = limit.min;
    if (limit.max !== undefined && n > limit.max) n = limit.max;
    return n;
};

/**
 * A copy of `config` with every numeric setting clamped into the range
 * LucidTree accepts (for example a cleared field, which reads as 0).
 */
export const sanitizeAnalysisConfig = (
    config: AnalysisConfig
): AnalysisConfig => {
    const next = structuredClone(config);
    for (const [section, fields] of Object.entries(ANALYSIS_NUMBER_LIMITS)) {
        const target = next[section as keyof AnalysisConfig] as
            | Record<string, unknown>
            | undefined;
        if (!target) continue;
        for (const [field, limit] of Object.entries(
            fields as Record<string, NumberLimit>
        )) {
            if (field in target)
                target[field] = clampNumber(target[field], limit);
        }
    }
    return next;
};

/**
 * The seed to send, or null when the text is empty or not a whole number in
 * LucidTree's range (0 to MAX_SEED).
 */
export const parseSeed = (
    text: string | number | null | undefined
): number | null => {
    const trimmed = String(text ?? "").trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const seed = Number(trimmed);
    return seed <= MAX_SEED ? seed : null;
};

/** Whether the seed field's text is usable: empty, or a seed parseSeed accepts. */
export const isValidSeedText = (text: string | null | undefined): boolean =>
    String(text ?? "").trim() === "" || parseSeed(text) !== null;
