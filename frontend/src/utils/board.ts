import {
    AiViewSettings,
    AnalysisConfig,
    GameData,
    GameState,
} from "@/types/game";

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
