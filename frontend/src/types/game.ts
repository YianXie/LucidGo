/** Board coordinates as a [row, col] pair, or null for a pass move. */
export type MoveCoords = [number, number] | null;

/** A single move: [color, coords]. Coords is null for pass/unknown moves. */
export type GameMove = [string, MoveCoords];

/** How a board got its game: loaded from a file, the built-in sample, live, or not yet chosen. */
export type GameSource = "file" | "sample" | "live" | "none";

/** Type guard: returns true when the move has valid (non-null) coordinates. */
export function isValidMove(
    move: GameMove
): move is [string, [number, number]] {
    return move[1] !== null;
}

export interface HistoryAnalysisSession {
    id: string;
    analysis_config: AnalysisConfig;
    results: AnalysisResult[];
    created_at: string;
}

export interface HistoryEntry {
    analysis_sessions: HistoryAnalysisSession[];
    created_at: string;
    game_data: GameData;
    id: string;
    name: string;
    sgf_data: string;
    source: GameSource;
    updated_at: string;
}

export interface GameData {
    size: number | null;
    moves: GameMove[];
    /** Stones placed before move 1 (e.g. handicap stones from AB/AW). */
    setup_stones?: GameMove[];
    komi?: number;
    players?: { black: string; white: string };
    winner?: string;
}

/** Black/white win probability in percent. */
export type WinratePoint = { black: number; white: number };

/** Per-board UI toggles for AI analysis overlays and charts. */
export interface AiViewSettings {
    showRecommendedMoves: boolean;
    showWinrateGraph: boolean;
}

export interface GameState {
    /** Stable identity for React keys and per-board UI state (survives deletes/reorders). */
    boardId: string;
    name: string | null;
    file: File | null;
    gameID: string | null;
    sgfContent: string;
    gameData: GameData | null;
    analysisData: (AnalysisResult | null)[] | null;
    /** Per-position winrate; null where that position has no analysis. */
    winrate: (WinratePoint | null)[];
    currentMoveIndex: number | null;
    loading: boolean;
    source: GameSource;
    live: boolean;
    loadedValue: number | null;
    analysisConfig: AnalysisConfig;
    draftAnalysisConfig: AnalysisConfig;
    aiView: AiViewSettings;
}

export interface UserSettings {
    general_settings: GeneralSettings;
    analysis_config: AnalysisConfig;
}

export interface GeneralSettings {
    auto_save_games: boolean;
}

export interface AnalysisConfig {
    general: {
        algorithm: string;
        rules: string;
        komi: number;
        max_time_ms: number;
        temperature: number;
        seed: string;
        /**
         * LucidTree checkpoint to analyze with (e.g. "v2"). Empty or absent
         * means LucidTree's default, so a renamed checkpoint can't strand it.
         */
        model?: string;
    };
    /** No settings of its own: LucidTree's network reads general.temperature. */
    nn: Record<string, never>;
    mcts: {
        num_simulations: number;
        c_puct: number;
        dirichlet_alpha: number;
        dirichlet_epsilon: number;
        value_weight: number;
        policy_weight: number;
        select_by: "visit_count" | "value";
    };
    minimax: {
        depth: number;
        use_alpha_beta: boolean;
    };
    output: {
        include_top_moves: number;
        include_policy: boolean;
        include_winrate: boolean;
        include_visits: boolean;
        include_prediction_graphs: boolean;
        prediction_graph_lengths: number;
    };
}

export interface AnalysisResult {
    algo: string;
    stats: {
        elapsed_ms: number;
        winrate: { black: number; white: number };
        policy: number[];
        prediction_graphs?: [number, number][][];
        [key: string]: unknown;
    };
    top_moves: {
        move: string;
        policy?: number;
        winrate?: { black: number; white: number };
        visits?: number;
    }[];
    [key: string]: unknown;
}

export interface WinrateResult {
    winrate: { black: number; white: number }[];
}

export interface GameSummary {
    id: string;
    name: string;
    source: GameSource;
    game_data: GameData;
    analysis_count: number;
    last_analyzed_at: string | null;
    created_at: string;
    updated_at: string;
}
