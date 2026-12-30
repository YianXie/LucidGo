import { BOARD_SIZE, FIELDS_TO_MERGE } from "@/constants";
import { AnalysisConfig } from "@/types/game";
import {
    isKataGo,
    katagoSettings,
    parseSeed,
    sanitizeAnalysisConfig,
} from "@/utils/analysisConfig";

/** params.model for LucidTree, or nothing to use its default model. */
const modelParam = (config: AnalysisConfig): { model?: string } =>
    config.general.model ? { model: config.general.model } : {};

/**
 * The algorithm's own params. With KataGo, its search ("mcts") reads the
 * katago section instead of LucidTree's MCTS settings, and its raw network
 * ("nn") takes none.
 */
const algorithmParams = (config: AnalysisConfig): object => {
    const algorithm = config.general.algorithm;
    if (isKataGo(config)) {
        return algorithm === "mcts" ? katagoSettings(config) : {};
    }
    return config[algorithm as keyof AnalysisConfig] ?? {};
};

/**
 * Output flags for LucidTree. include_ownership is KataGo-only (and on by
 * default); the other engines never get it.
 */
const outputParams = (config: AnalysisConfig) => {
    const { include_ownership, ...output } = config.output;
    return isKataGo(config)
        ? { ...output, include_ownership: include_ownership ?? true }
        : output;
};

export const buildAnalysisRequest = (
    savedConfig: AnalysisConfig,
    moves: [string, string][],
    toPlay: string,
    boardSize: number = BOARD_SIZE
) => {
    // Configs saved before a limit was enforced (e.g. minimax depth 5) would
    // otherwise be rejected by LucidTree on every request.
    const analysisConfig = sanitizeAnalysisConfig(savedConfig);
    const request = {
        algo: analysisConfig.general.algorithm,
        rules: analysisConfig.general.rules,
        komi: analysisConfig.general.komi,
        board_size: boardSize,
        to_play: toPlay,
        moves: moves,
        params: {
            ...algorithmParams(analysisConfig),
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
        output: outputParams(analysisConfig),
    };
    return request;
};

/**
 * The AI's move is sampled at the config's temperature (LucidTree's
 * params.move_temperature), so 0 always plays the best move and higher values
 * vary it; the seed makes the draw repeatable. Minimax and KataGo can't sample.
 */
const withMoveTemperature = <T extends { params: object }>(
    request: T,
    config: AnalysisConfig
): T => {
    const temperature = config.general.temperature;
    if (
        !(temperature > 0) ||
        isKataGo(config) ||
        config.general.algorithm === "minimax"
    ) {
        return request;
    }
    return {
        ...request,
        params: { ...request.params, move_temperature: temperature },
    };
};

/**
 * Request for Play with AI's next move. It reads only the top move, so ask
 * LucidTree for nothing else: prediction graphs alone add one search per
 * follow-up move, which can run MCTS or minimax into LucidTree's time budget.
 */
export const buildAIMoveRequest = (
    analysisConfig: AnalysisConfig,
    moves: [string, string][],
    toPlay: string,
    boardSize: number = BOARD_SIZE
) =>
    withMoveTemperature(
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
                    include_ownership: false,
                },
            },
            moves,
            toPlay,
            boardSize
        ),
        analysisConfig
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
    withMoveTemperature(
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
                    include_ownership: false,
                },
            },
            moves,
            toPlay
        ),
        analysisConfig
    );

export const buildWinrateRequest = (
    moves: [string, string][],
    analysisConfig: AnalysisConfig,
    boardSize: number = BOARD_SIZE
) => {
    const request = {
        moves: moves,
        board_size: boardSize,
        params: {
            temperature: analysisConfig.general.temperature,
            // Same network as the analysis, so the graph and the moves agree.
            ...modelParam(analysisConfig),
            // KataGo's value depends on komi and rules (LucidTree's doesn't).
            ...(isKataGo(analysisConfig)
                ? {
                      komi: analysisConfig.general.komi,
                      rules: analysisConfig.general.rules,
                  }
                : {}),
        },
    };
    return request;
};
