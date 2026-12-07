import { FIELDS_TO_MERGE } from "@/constants";
import { AnalysisConfig } from "@/types/game";

export const buildAnalysisRequest = (
    analysisConfig: AnalysisConfig,
    moves: [string, string][],
    toPlay: string
) => {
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
                        const trimmed = String(val).trim();
                        if (trimmed !== "") {
                            const parsed = Number(trimmed);
                            if (!isNaN(parsed)) acc[field] = parsed;
                        }
                    } else {
                        acc[field] = val as number;
                    }
                    return acc;
                },
                {} as Record<string, number>
            ),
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

export const buildWinrateRequest = (
    moves: [string, string][],
    analysisConfig: AnalysisConfig
) => {
    const request = {
        moves: moves,
        params: {
            temperature: analysisConfig.general.temperature,
        },
    };
    return request;
};
