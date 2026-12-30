import { type GameData, isValidMove } from "@/types/game";
import { boardSizeOf } from "@/utils/board";

const escapeText = (text: string) => text.replace(/([\]\\])/g, "\\$1");

/** [row, col] (row 0 at the bottom) to an SGF point such as "pd". */
const sgfPoint = (row: number, col: number, boardSize: number) =>
    String.fromCharCode(97 + col) +
    String.fromCharCode(97 + (boardSize - 1 - row));

/**
 * A minimal SGF for a game that has none (one played against the AI), so it
 * can be saved, downloaded and re-opened. Passes are written as empty moves.
 */
export const movesToSgf = (gameData: GameData): string => {
    const boardSize = boardSizeOf(gameData);
    const root = [
        "GM[1]",
        "FF[4]",
        `SZ[${boardSize}]`,
        gameData.komi != null ? `KM[${gameData.komi}]` : "",
        gameData.players?.black
            ? `PB[${escapeText(gameData.players.black)}]`
            : "",
        gameData.players?.white
            ? `PW[${escapeText(gameData.players.white)}]`
            : "",
    ];
    const winner = (gameData.winner ?? "").toLowerCase();
    if (winner === "b" || winner === "w") {
        root.push(`RE[${winner.toUpperCase()}+R]`);
    }
    const black: string[] = [];
    const white: string[] = [];
    for (const stone of gameData.setup_stones ?? []) {
        if (!isValidMove(stone)) continue;
        const point = `[${sgfPoint(stone[1][0], stone[1][1], boardSize)}]`;
        (stone[0].toUpperCase() === "B" ? black : white).push(point);
    }
    if (black.length) root.push(`AB${black.join("")}`);
    if (white.length) root.push(`AW${white.join("")}`);

    const moves = gameData.moves.map((move) => {
        const color = move[0].toUpperCase() === "B" ? "B" : "W";
        const point = isValidMove(move)
            ? sgfPoint(move[1][0], move[1][1], boardSize)
            : "";
        return `;${color}[${point}]`;
    });
    return `(;${root.join("")}${moves.join("")})`;
};

/** Offer `content` to the browser as a file download. */
export const downloadTextFile = (filename: string, content: string) => {
    const url = URL.createObjectURL(
        new Blob([content], { type: "application/x-go-sgf" })
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
};

/**
 * The text of an SGF file. SGF names its own character set in the root's CA
 * property (e.g. CA[GB2312] or CA[Shift_JIS] in older Chinese, Japanese and
 * Korean files); without one, or with one the browser doesn't know, it is
 * read as UTF-8, as before.
 */
export const decodeSgf = (bytes: ArrayBuffer): string => {
    // CA's value is ASCII, so a byte-for-byte read is enough to find it.
    const head = new TextDecoder("latin1").decode(bytes.slice(0, 4096));
    const charset = /CA\[([^\]]+)\]/.exec(head)?.[1].trim();
    if (charset) {
        try {
            return new TextDecoder(charset).decode(bytes);
        } catch {
            // Unknown label: fall back to UTF-8.
        }
    }
    return new TextDecoder("utf-8").decode(bytes);
};
