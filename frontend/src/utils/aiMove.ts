import { BOARD_SIZE } from "@/constants";
import type { AnalysisResult, GameMove } from "@/types/game";
import { isValidMove } from "@/types/game";
import { toRowColFormat } from "@/utils/coordinates";
import Board from "@sabaki/go-board";

/** What the AI chose for its move, read from LucidTree's top move. */
export type AIMoveResult =
    | { kind: "move"; move: [string, [number, number]] }
    | { kind: "pass" }
    | { kind: "resign" }
    | { kind: "error"; message?: string };

/**
 * Read the AI's move for `color` from an /analyze/ reply: its top move, as
 * a board point, a pass or a resignation. Anything else is an error.
 */
export const parseAIMoveReply = (
    data: AnalysisResult | null | undefined,
    color: "B" | "W",
    boardSize: number = BOARD_SIZE
): AIMoveResult => {
    const reply = data?.top_moves?.[0]?.move?.trim();
    if (!reply) return { kind: "error" };
    if (reply.toLowerCase() === "pass") return { kind: "pass" };
    if (reply.toLowerCase() === "resign") return { kind: "resign" };
    const [row, col] = toRowColFormat(reply);
    if (
        !Number.isInteger(row) ||
        !Number.isInteger(col) ||
        row < 0 ||
        col < 0 ||
        row >= boardSize ||
        col >= boardSize
    ) {
        return { kind: "error" };
    }
    return { kind: "move", move: [color, [row, col]] };
};

/**
 * The position after `moves`, played with the same rules GameBoard uses to
 * draw it (illegal moves are skipped there, so they are skipped here too).
 */
export const boardAfter = (moves: GameMove[]): Board => {
    let board = Board.fromDimensions(BOARD_SIZE);
    for (const move of moves) {
        if (!isValidMove(move)) continue;
        const [color, vertex] = move;
        const sign = color.toUpperCase() === "B" ? 1 : -1;
        const check = board.analyzeMove(sign, vertex);
        if (!check.suicide && !check.ko && !check.overwrite) {
            board = board.makeMove(sign, vertex);
        }
    }
    return board;
};

/** Whether `move` is legal after `moves` (no suicide, ko or occupied point). */
export const isLegalMove = (
    moves: GameMove[],
    move: [string, [number, number]]
): boolean => {
    const [color, vertex] = move;
    const sign = color.toUpperCase() === "B" ? 1 : -1;
    const check = boardAfter(moves).analyzeMove(sign, vertex);
    return !check.suicide && !check.ko && !check.overwrite;
};
