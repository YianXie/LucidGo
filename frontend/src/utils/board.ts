import { BOARD_SIZE, SUPPORTED_BOARD_SIZES } from "@/constants";
import type { AvailableModels } from "@/hooks/useAvailableModels";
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
        newGameSize: BOARD_SIZE,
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

/** The size a board shows: its game's, or the one picked for the next game. */
export const shownBoardSize = (
    board: Pick<GameState, "gameData" | "newGameSize">
): number => (board.gameData ? boardSizeOf(board.gameData) : board.newGameSize);

/** What LucidTree reports about which model plays which board size. */
export type ModelSizes = Pick<AvailableModels, "defaults" | "boardSizes"> & {
    /** False while LucidTree has not answered: nothing is known yet. */
    loaded?: boolean;
};

/**
 * Whether a LucidTree model ("" = its default) can analyze this board size.
 * Models LucidTree says nothing about (older versions) know 19x19 only.
 */
export const modelPlaysSize = (
    model: string,
    boardSize: number,
    { defaults, boardSizes }: ModelSizes
): boolean =>
    model === ""
        ? boardSize === BOARD_SIZE || String(boardSize) in defaults
        : (boardSizes[model] ?? BOARD_SIZE) === boardSize;

/**
 * The config with an engine that can play this board size: the chosen one if
 * it can, else LucidTree's default model for the size, else KataGo. MiniMax
 * only plays 19x19, so other sizes use the tree search instead.
 */
export const withEngineForSize = (
    analysisConfig: AnalysisConfig,
    boardSize: number,
    models: ModelSizes
): AnalysisConfig => {
    if (isKataGo(analysisConfig)) return analysisConfig;
    const { general } = analysisConfig;
    const chosen = general.model ?? "";
    const model = modelPlaysSize(chosen, boardSize, models) ? chosen : "";
    // An unreachable LucidTree says nothing about this size, so don't switch
    // engines: its own default for the size may well exist.
    if (models.loaded !== false && !modelPlaysSize(model, boardSize, models)) {
        return withKataGo(analysisConfig);
    }
    const algorithm =
        boardSize !== BOARD_SIZE && general.algorithm === "minimax"
            ? "mcts"
            : general.algorithm;
    return model === chosen && algorithm === general.algorithm
        ? analysisConfig
        : { ...analysisConfig, general: { ...general, model, algorithm } };
};

/** The config to analyze a loaded game with: its komi, and its board size. */
export const configForGame = (
    analysisConfig: AnalysisConfig,
    gameData: GameData | null,
    models: ModelSizes
): AnalysisConfig =>
    withEngineForSize(
        withGameKomi(analysisConfig, gameData),
        boardSizeOf(gameData),
        models
    );
