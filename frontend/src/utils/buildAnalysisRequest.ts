import { FIELDS_TO_MERGE } from "@/constants";
import { AnalysisConfig } from "@/types/game";
import { parseSeed, sanitizeAnalysisConfig } from "@/utils/analysisConfig";

/** params.model for LucidTree, or nothing to use its default model. */
const modelParam = (config: AnalysisConfig): { model?: string } =>
    config.general.model ? { model: config.general.model } : {};

export const buildAnalysisRequest = (
    savedConfig: AnalysisConfig,
    moves: [string, string][],
    toPlay: string
) => {
    // Configs saved before a limit was enforced (e.g. minimax depth 5) would
    // otherwise be rejected by LucidTree on every request.
    const analysisConfig = sanitizeAnalysisConfig(savedConfig);
    const request = {
        algo: analysisConfig.general.algorithm,
        rules: analysisConfig.general.rules,
        komi: analysisConfig.general.komi,
        to_play: toPlay,
        moves: moves,
        params: {
            ...analysisConfig[
                analysisConfig.general.algorithm as keyof typeof analysisConfig
            ],
            ...FIELDS_TO_MERGE.reduce(
                (acc, field) => {
                    const val =
                        analysisConfig.general[
                            field as keyof typeof analysisConfig.general
                        ];
                    if (field === "seed") {
                        // An invalid seed is flagged in the settings form
                        // and left out here, rather than failing the request.
                        const seed = parseSeed(val as string);
                        if (seed !== null) acc[field] = seed;
                    } else {
                        acc[field] = val as number;
                    }
                    return acc;
                },
                {} as Record<string, number>
            ),
            ...modelParam(analysisConfig),
        },
        output: analysisConfig.output,
    };
    return request;
};

/**
 * Request for Play with AI's next move. It reads only the top move, so ask
 * LucidTree for nothing else: prediction graphs alone add one search per
 * follow-up move, which can run MCTS or minimax into LucidTree's time budget.
 */
export const buildAIMoveRequest = (
    analysisConfig: AnalysisConfig,
    moves: [string, string][],
    toPlay: string
) =>
    buildAnalysisRequest(
        {
            ...analysisConfig,
            output: {
                ...analysisConfig.output,
                include_top_moves: 1,
                include_policy: false,
                include_winrate: false,
                include_visits: false,
                include_prediction_graphs: false,
            },
        },
        moves,
        toPlay
    );

/**
 * Request for one self-play move. Like Play with AI it asks only for the top
 * move, plus the position's win rate (one extra network evaluation, no
 * search) for the self-play win rate graph. Rules and komi belong to the
 * game, so both sides use the same ones whatever their own configs say.
 */
export const buildSelfPlayMoveRequest = (
    analysisConfig: AnalysisConfig,
    moves: [string, string][],
    toPlay: string,
    game: { rules: string; komi: number }
) =>
    buildAnalysisRequest(
        {
            ...analysisConfig,
            general: { ...analysisConfig.general, ...game },
            output: {
                ...analysisConfig.output,
                include_top_moves: 1,
                include_policy: false,
                include_winrate: true,
                include_visits: false,
                include_prediction_graphs: false,
            },
        },
        moves,
        toPlay
    );

export const buildWinrateRequest = (
    moves: [string, string][],
    analysisConfig: AnalysisConfig
) => {
    const request = {
        moves: moves,
        params: {
            temperature: analysisConfig.general.temperature,
            // Same network as the analysis, so the graph and the moves agree.
            ...modelParam(analysisConfig),
        },
    };
    return request;
};
