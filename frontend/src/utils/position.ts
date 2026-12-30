import { BOARD_SIZE } from "@/constants";
import { type GameData, type GameMove, isValidMove } from "@/types/game";
import { boardSizeOf } from "@/utils/board";
import { toGTPFormat } from "@/utils/coordinates";
import { sideToMove } from "@/utils/moves";
import Board from "@sabaki/go-board";

const signOf = (color: string) => (color.toUpperCase() === "B" ? 1 : -1);

/**
 * The board after `moveIndex` moves, played the way GameBoard draws it:
 * setup stones first, illegal moves skipped.
 */
export const boardAt = (
    moves: GameMove[],
    moveIndex: number,
    setupStones: GameMove[] = [],
    boardSize: number = BOARD_SIZE
): Board => {
    let board = Board.fromDimensions(boardSize);
    for (const stone of setupStones) {
        if (!isValidMove(stone)) continue;
        board.set(stone[1], signOf(stone[0]));
    }
    for (let i = 0; i < Math.min(moveIndex, moves.length); i++) {
        const move = moves[i];
        if (!move || !isValidMove(move)) continue;
        const sign = signOf(move[0]);
        const check = board.analyzeMove(sign, move[1]);
        if (!check.suicide && !check.ko && !check.overwrite) {
            board = board.makeMove(sign, move[1]);
        }
    }
    return board;
};

export type PositionSummary = {
    toPlay: "B" | "W";
    /** Stones each side has captured so far. */
    captures: { black: number; white: number };
    /** The move that led here ("Q16", "pass"), or null at the start. */
    lastMove: string | null;
};

/** Who is to play, the captures and the last move at a position. */
export const positionSummary = (
    gameData: GameData,
    moveIndex: number
): PositionSummary => {
    const setup = gameData.setup_stones ?? [];
    const board = boardAt(
        gameData.moves,
        moveIndex,
        setup,
        boardSizeOf(gameData)
    );
    const last = moveIndex > 0 ? gameData.moves[moveIndex - 1] : null;
    return {
        toPlay: sideToMove(gameData.moves, moveIndex, setup),
        captures: {
            black: board.getCaptures(1),
            white: board.getCaptures(-1),
        },
        lastMove: !last
            ? null
            : isValidMove(last)
              ? toGTPFormat(last[1][0], last[1][1])
              : "pass",
    };
};

/** "Black won" / "White won" from an SGF winner ("b"/"w"), else null. */
export const describeWinner = (winner: string | undefined): string | null => {
    const w = (winner ?? "").trim().toLowerCase();
    if (w === "b" || w === "black") return "Black won";
    if (w === "w" || w === "white") return "White won";
    return null;
};
