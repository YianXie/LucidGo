/** Space kept between a stone on the edge and the canvas border, for the
 *  coordinates. */
const LABEL_SPACE = 30;

/** Where the points of a board are on its square canvas. */
export const boardGeometry = (boardSize: number, canvasSize: number) => {
    // Edge stones reach half a cell past the lines, so a board with fewer,
    // larger cells needs more padding. 50px on 19x19.
    const padding = Math.ceil(
        (canvasSize + 2 * LABEL_SPACE * (boardSize - 1)) / (2 * boardSize)
    );
    /** The distance between two lines. */
    const margin = (canvasSize - padding * 2) / (boardSize - 1);

    const toCanvas = (row: number, col: number): [number, number] => {
        if (row < 0 || row >= boardSize || col < 0 || col >= boardSize) {
            throw new RangeError(
                `<row> and <col> must be between 0 and ${boardSize - 1}, received ${row} and ${col}`
            );
        }
        return [
            margin * col + padding,
            margin * (boardSize - 1 - row) + padding,
        ];
    };

    /** The point nearest to a spot on the canvas, or null off the board. */
    const toBoard = (x: number, y: number): [number, number] | null => {
        // Not Math.round, which makes -0 of a spot just left of the first line.
        const nearest = (offset: number) => Math.floor(offset / margin + 0.5);
        const row = boardSize - 1 - nearest(y - padding);
        const col = nearest(x - padding);
        const onBoard =
            row >= 0 && row < boardSize && col >= 0 && col < boardSize;
        return onBoard ? [row, col] : null;
    };

    return { padding, margin, stoneRadius: margin / 2, toCanvas, toBoard };
};
