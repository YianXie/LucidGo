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
 * (handicap) stones first, then the game moves, in GTP notation, with
 * passes as "pass".
 *
 * Passes matter to LucidTree: a pass lifts the ko ban, so without it a
 * player connecting a ko right after the opponent passed looks like an
 * illegal recapture. But two passes in a row end the game there, and it
 * rejects every later request, so only the first pass of a run is sent.
 */
export const toGtpMoves = (
    moves: GameMove[],
    upTo: number = moves.length,
    setupStones: GameMove[] = []
): [string, string][] => {
    const gtpMoves: [string, string][] = [];
    let previousWasPass = false;
    for (const move of [...setupStones, ...moves.slice(0, upTo)]) {
        if (!isValidMove(move)) {
            if (!previousWasPass) gtpMoves.push([move[0], "pass"]);
            previousWasPass = true;
            continue;
        }
        const [color, [row, col]] = move;
        gtpMoves.push([color, toGTPFormat(row, col)]);
        previousWasPass = false;
    }
    return gtpMoves;
};
