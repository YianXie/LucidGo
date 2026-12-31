import { DEFAULT_USER_SETTINGS } from "@/constants";
import type { AnalysisConfig, GameData, GameMove } from "@/types/game";
import {
    boardSizeOf,
    configForGame,
    isSupportedBoardSize,
    withEngineForSize,
} from "@/utils/board";
import {
    buildAnalysisRequest,
    buildSelfPlayMoveRequest,
    buildWinrateRequest,
} from "@/utils/buildAnalysisRequest";
import { parseGtpBoardPoint } from "@/utils/coordinates";
import { positionSummary } from "@/utils/position";
import { movesToSgf } from "@/utils/sgf";
import { describe, expect, test } from "@jest/globals";

const config = DEFAULT_USER_SETTINGS.analysis_config;
const withModel = (model: string, algorithm = "nn"): AnalysisConfig => ({
    ...config,
    general: { ...config.general, model, algorithm },
});
// What an up-to-date LucidTree reports, and one without a 9x9 network.
const models = {
    defaults: { "19": "v3", "9": "v3-9x9" },
    boardSizes: { v2: 19, v3: 19, "v3-9x9": 9 },
};
const oldModels = { defaults: {}, boardSizes: {} };
const game = (size: number | null, moves: GameMove[] = []): GameData => ({
    size,
    moves,
});

describe("boardSizeOf", () => {
    test("is the game's own size", () => {
        expect(boardSizeOf(game(9))).toBe(9);
        expect(boardSizeOf(game(19))).toBe(19);
    });

    test("falls back to 19 without a size LucidGo can show", () => {
        expect(boardSizeOf(null)).toBe(19);
        expect(boardSizeOf(game(null))).toBe(19);
        expect(boardSizeOf(game(25))).toBe(19);
    });

    test("supports 9x9 and 19x19 only", () => {
        expect([9, 13, 19, 25, null].map(isSupportedBoardSize)).toEqual([
            true,
            false,
            true,
            false,
            false,
        ]);
    });
});

describe("the engine for a board size", () => {
    test("9x9 uses LucidTree's default model for the size", () => {
        for (const model of ["", "v3"]) {
            const { general } = withEngineForSize(
                withModel(model, "mcts"),
                9,
                models
            );
            expect(general.model).toBe("");
            expect(general.algorithm).toBe("mcts");
        }
    });

    test("a model trained on the size is kept, and dropped on another", () => {
        const own = withModel("v3-9x9");
        expect(withEngineForSize(own, 9, models)).toBe(own);
        expect(withEngineForSize(own, 19, models).general.model).toBe("");
    });

    test("9x9 replaces MiniMax with the tree search", () => {
        const { general } = withEngineForSize(
            withModel("", "minimax"),
            9,
            models
        );
        expect(general.algorithm).toBe("mcts");
    });

    test("9x9 falls back to KataGo's search without a 9x9 network", () => {
        for (const own of [
            withModel(""),
            withModel("v3", "mcts"),
            withModel("", "minimax"),
        ]) {
            const { general } = withEngineForSize(own, 9, oldModels);
            expect(general.model).toBe("katago");
            expect(general.algorithm).toBe("mcts");
        }
    });

    test("9x9 keeps a KataGo config as it is", () => {
        const raw = withModel("katago", "nn");
        expect(withEngineForSize(raw, 9, models)).toBe(raw);
    });

    test("keeps the engine choice while the model list has not loaded", () => {
        // LucidTree was off or unreachable: nothing says 9x9 needs KataGo.
        const unknown = { defaults: {}, boardSizes: {}, loaded: false };
        expect(withEngineForSize(config, 9, unknown)).toBe(config);
        expect(
            withEngineForSize(withModel("v3", "minimax"), 9, unknown).general
        ).toMatchObject({ model: "", algorithm: "mcts" });
    });

    test("19x19 keeps every config as it is", () => {
        const own = withModel("v3");
        expect(withEngineForSize(own, 19, models)).toBe(own);
    });

    test("a loaded game sets both its komi and an engine that can play it", () => {
        const { general } = configForGame(
            config,
            { ...game(9), komi: 7 },
            oldModels
        );
        expect(general.komi).toBe(7);
        expect(general.model).toBe("katago");
    });
});

describe("requests to LucidTree", () => {
    test("carry the board size", () => {
        expect(buildAnalysisRequest(config, [], "B", 9).board_size).toBe(9);
        expect(buildWinrateRequest([], config, 9).board_size).toBe(9);
    });

    test("self-play is 19x19", () => {
        const request = buildSelfPlayMoveRequest(config, [], "B", {
            rules: "chinese",
            komi: 7.5,
        });
        expect(request.board_size).toBe(19);
    });
});

describe("parseGtpBoardPoint", () => {
    test("reads the corners of a 9x9 board", () => {
        expect(parseGtpBoardPoint("A1", 9)).toEqual([0, 0]);
        expect(parseGtpBoardPoint("J9", 9)).toEqual([8, 8]);
    });

    test("is null for a point off a 9x9 board", () => {
        for (const point of ["K1", "A10", "Q16"]) {
            expect(parseGtpBoardPoint(point, 9)).toBeNull();
            expect(parseGtpBoardPoint(point, 19)).not.toBeNull();
        }
    });
});

describe("positionSummary", () => {
    // White's stone in the top right corner has two liberties on a 9x9
    // board, so Black captures it. On a 19x19 board it would have four.
    const moves: GameMove[] = [
        ["b", [8, 7]],
        ["w", [8, 8]],
        ["b", [7, 8]],
    ];

    test("captures at the edge of a 9x9 board", () => {
        expect(positionSummary(game(9, moves), 3).captures.black).toBe(1);
        expect(positionSummary(game(19, moves), 3).captures.black).toBe(0);
    });
});

describe("movesToSgf", () => {
    test("writes points from the top of the game's own board", () => {
        const moves: GameMove[] = [
            ["b", [8, 0]], // A9, the top left corner
            ["w", [0, 8]], // J1, the bottom right corner
            ["b", null],
        ];
        expect(movesToSgf(game(9, moves))).toBe(
            "(;GM[1]FF[4]SZ[9];B[aa];W[ii];B[])"
        );
    });

    test("still writes 19x19 games", () => {
        expect(movesToSgf(game(19, [["b", [15, 15]]]))).toBe(
            "(;GM[1]FF[4]SZ[19];B[pd])"
        );
    });
});
