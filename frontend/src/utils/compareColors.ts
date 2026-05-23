/**
 * Fixed 5-color high-contrast palette used to identify lanes in the Compare
 * view. Lanes are assigned a color by their index. The palette caps the
 * Compare feature at 5 lanes (matching the 5-game maximum enforced upstream
 * in the Analyze page comparison checkboxes).
 */
export const COMPARE_COLORS: readonly string[] = [
    "rgb(229, 57, 53)", // red
    "rgb(30, 136, 229)", // blue
    "rgb(67, 160, 71)", // green
    "rgb(251, 140, 0)", // orange
    "rgb(142, 36, 170)", // purple
];

export const MAX_COMPARE_LANES = COMPARE_COLORS.length;

export function getRGBFromString(string: string): [number, number, number] {
    const numbers = string.match(/\d+(\.\d+)?/g) as [string, string, string];
    return [parseInt(numbers[0]), parseInt(numbers[1]), parseInt(numbers[2])];
}

export function compareColorAt(index: number): string {
    return COMPARE_COLORS[index % COMPARE_COLORS.length];
}

export function getContrastColor(color: string): string {
    const [r, g, b] = getRGBFromString(color);
    const yiq = (r * 299 + g * 587 + b * 114) / 1000;
    return yiq >= 128 ? "#000000" : "#ffffff";
}
