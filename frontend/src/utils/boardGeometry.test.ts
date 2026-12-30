import { boardGeometry } from "@/utils/boardGeometry";
import { describe, expect, it, test } from "@jest/globals";

const LABEL_SPACE = 30;

describe("boardGeometry", () => {
    test.each([9, 19])(
        "leaves room for the coordinates beside edge stones on %ix%i",
        (size) => {
            const { padding, stoneRadius } = boardGeometry(size, 800);
            expect(padding - stoneRadius).toBeGreaterThanOrEqual(LABEL_SPACE);
        }
    );

    it("keeps the 19x19 board as it was", () => {
        expect(boardGeometry(19, 800).padding).toBe(50);
    });

    test.each([9, 19])("finds every point on %ix%i", (size) => {
        const { toCanvas, toBoard } = boardGeometry(size, 800);
        for (let row = 0; row < size; row++)
            for (let col = 0; col < size; col++)
                expect(toBoard(...toCanvas(row, col))).toEqual([row, col]);
    });

    it("draws row 0 at the bottom", () => {
        const { padding, toCanvas } = boardGeometry(9, 800);
        expect(toCanvas(0, 0)).toEqual([padding, 800 - padding]);
        expect(toCanvas(8, 8)).toEqual([800 - padding, padding]);
    });

    it("counts a click anywhere on an edge stone", () => {
        const { stoneRadius, toCanvas, toBoard } = boardGeometry(9, 800);
        const [x, y] = toCanvas(0, 0);
        expect(toBoard(x - stoneRadius * 0.9, y)).toEqual([0, 0]);
        expect(toBoard(x, y + stoneRadius * 0.9)).toEqual([0, 0]);
    });

    it("ignores a click on the coordinates", () => {
        expect(boardGeometry(9, 800).toBoard(10, 400)).toBeNull();
        expect(boardGeometry(9, 800).toBoard(400, 790)).toBeNull();
    });
});
