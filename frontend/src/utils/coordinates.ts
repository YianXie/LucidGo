import { BOARD_SIZE, GTP_LETTERS } from "@/constants";

/**
 * Convert a [row, col] (0-based) formatted  coords to a GTP-formatted coords (e.g. B14)
 */
export function toGTPFormat(row: number, col: number): string {
    if (row > 18 || row < 0 || col > 18 || col < 0) {
        throw new RangeError("row or col not in valid range (1-19)");
    }

    const letter = GTP_LETTERS[col].toUpperCase();

    return `${letter}${row + 1}`;
}

/**
 * Convert a GTP-formatted coords to a [row, col] formatted coords
 */
export function toRowColFormat(coords: string): [number, number] {
    const col = GTP_LETTERS.indexOf(coords[0].toUpperCase());
    const row = Number(coords.substring(1)) - 1;

    return [row, col];
}

/** Whether a GTP move string is a pass ("pass" in any letter case). */
export function isGtpPass(move: string): boolean {
    return move.trim().toUpperCase() === "PASS";
}

/**
 * Parse a GTP board point (e.g. "Q16") to [row, col], or null for a pass or
 * anything that is not a point on the board.
 */
export function parseGtpBoardPoint(
    move: string,
    boardSize: number = BOARD_SIZE
): [number, number] | null {
    const m = move.trim().toUpperCase();
    if (m.length < 2 || m.length > 3) return null;

    const col = GTP_LETTERS.indexOf(m[0]);
    const row = Number(m.substring(1)) - 1;
    if (col < 0 || col >= boardSize) return null;
    if (!Number.isInteger(row) || row < 0 || row >= boardSize) return null;
    return [row, col];
}
