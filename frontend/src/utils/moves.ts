import { GameMove, isValidMove } from "@/types/game";
import { toGTPFormat } from "@/utils/coordinates";

const isBlack = (color: string | null | undefined) =>
    (color ?? "").toUpperCase() === "B";

/**
 * Side to play at board position `moveIndex` (0 = start position, before
 * move 1). Handles handicap games, where White plays first after Black's
 * setup stones.
 */
export const sideToMove = (
    moves: GameMove[],
    moveIndex: number,
    setupStones: GameMove[] = []
): "B" | "W" => {
    const prevColor = moveIndex > 0 ? moves[moveIndex - 1]?.[0] : null;
    if (prevColor) return isBlack(prevColor) ? "W" : "B";
    if (setupStones.length === 0) return "B";
    const firstColor = moves[0]?.[0];
    if (firstColor) return isBlack(firstColor) ? "B" : "W";
    return setupStones.some(([color]) => !isBlack(color)) ? "B" : "W";
};

/**
 * Moves to send to LucidTree for the position after `upTo` moves: setup
 * (handicap) stones first, then the game moves, in GTP notation.
 */
export const toGtpMoves = (
    moves: GameMove[],
    upTo: number = moves.length,
    setupStones: GameMove[] = []
): [string, string][] =>
    [...setupStones, ...moves.slice(0, upTo)]
        .filter(isValidMove)
        .map(([color, [row, col]]) => [color, toGTPFormat(row, col)]);
