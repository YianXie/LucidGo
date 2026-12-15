import { AiViewSettings, AnalysisConfig, GameState } from "@/types/game";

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
