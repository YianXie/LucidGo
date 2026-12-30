import {
    DEFAULT_USER_SETTINGS,
    SGF_SAMPLES,
    SUPPORTED_BOARD_SIZES,
} from "@/constants";
import type { AnalysisResult } from "@/types/game";
import { parseAIMoveReply } from "@/utils/aiMove";
import { defaultBoard, shownBoardSize } from "@/utils/board";
import { buildAIMoveRequest } from "@/utils/buildAnalysisRequest";
import { describe, expect, test } from "@jest/globals";

const config = DEFAULT_USER_SETTINGS.analysis_config;
const reply = (move: string) =>
    ({ top_moves: [{ move }] }) as unknown as AnalysisResult;

describe("board size picked before a game starts", () => {
    test("every size has a sample of that size", () => {
        for (const size of SUPPORTED_BOARD_SIZES) {
            expect(SGF_SAMPLES[size]).toContain(`SZ[${size}]`);
        }
    });

    test("applies until a game is loaded, then the game's own size does", () => {
        const board = defaultBoard(config);
        expect(shownBoardSize(board)).toBe(19);
        expect(shownBoardSize({ ...board, newGameSize: 9 })).toBe(9);
        expect(
            shownBoardSize({
                ...board,
                newGameSize: 9,
                gameData: { size: 19, moves: [] },
            })
        ).toBe(19);
    });
});

describe("Play with AI on 9x9", () => {
    test("asks for a move on the game's board size", () => {
        expect(buildAIMoveRequest(config, [], "B", 9).board_size).toBe(9);
        expect(buildAIMoveRequest(config, [], "B").board_size).toBe(19);
    });

    test("refuses a move off the board", () => {
        expect(parseAIMoveReply(reply("J9"), "W", 9)).toEqual({
            kind: "move",
            move: ["W", [8, 8]],
        });
        expect(parseAIMoveReply(reply("K10"), "W", 9).kind).toBe("error");
        expect(parseAIMoveReply(reply("K10"), "W").kind).toBe("move");
    });
});
