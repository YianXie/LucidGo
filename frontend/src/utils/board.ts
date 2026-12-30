import { BOARD_SIZE, SUPPORTED_BOARD_SIZES } from "@/constants";
import {
    AiViewSettings,
    AnalysisConfig,
    GameData,
    GameState,
} from "@/types/game";
import { isKataGo, withKataGo } from "@/utils/analysisConfig";

export const DEFAULT_AI_VIEW: AiViewSettings = {
    showRecommendedMoves: true,
    showWinrateGraph: true,
    showTerritory: true,
};

export function defaultBoard(analysisConfig: AnalysisConfig): GameState {
    return {
        boardId: crypto.randomUUID(),
        name: null,
        file: null,
        gameID: null,
        sgfContent: "",
        gameData: null,
        analysisData: null,
        winrate: [],
        currentMoveIndex: null,
        loading: false,
        source: "none",
        live: false,
        loadedValue: null,
        analysisConfig: analysisConfig,
        draftAnalysisConfig: analysisConfig,
        aiView: DEFAULT_AI_VIEW,
    };
}

/**
 * The config with the game's own komi (the SGF's KM), so a loaded game is
 * analyzed with the komi it was played with. Without a KM the config's komi
 * stays. The settings panel shows it and the user can still change it.
 */
export function withGameKomi(
    analysisConfig: AnalysisConfig,
    gameData: GameData | null
): AnalysisConfig {
    const komi = gameData?.komi;
    if (typeof komi !== "number" || !Number.isFinite(komi)) {
        return analysisConfig;
    }
    if (analysisConfig.general.komi === komi) return analysisConfig;
    return {
        ...analysisConfig,
        general: { ...analysisConfig.general, komi },
    };
}

/** Whether LucidGo can open a game on this board size. */
export const isSupportedBoardSize = (size: number | null): boolean =>
    size !== null && SUPPORTED_BOARD_SIZES.includes(size);

/** The size of the game's board (19 when the game doesn't have a usable one). */
export const boardSizeOf = (gameData: GameData | null | undefined): number => {
    const size = gameData?.size ?? null;
    return size !== null && isSupportedBoardSize(size) ? size : BOARD_SIZE;
};

/**
 * The config with an engine that can play this board size. LucidTree's own
 * networks only know 19x19, so any other size is analyzed with KataGo.
 */
export const withEngineForSize = (
    analysisConfig: AnalysisConfig,
    boardSize: number
): AnalysisConfig =>
    boardSize === BOARD_SIZE || isKataGo(analysisConfig)
        ? analysisConfig
        : withKataGo(analysisConfig);

/** The config to analyze a loaded game with: its komi, and its board size. */
export const configForGame = (
    analysisConfig: AnalysisConfig,
    gameData: GameData | null
): AnalysisConfig =>
    withEngineForSize(
        withGameKomi(analysisConfig, gameData),
        boardSizeOf(gameData)
    );
