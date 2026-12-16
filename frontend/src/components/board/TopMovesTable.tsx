import type { AnalysisResult } from "@/types/game";
import Box from "@mui/material/Box";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

/**
 * The engine's candidate moves for the current position, with every number
 * it returned. Hovering, focusing or clicking a row shows that move (and its
 * follow-up line, when there is one) on the board, so the preview works
 * without a mouse.
 */
const TopMovesTable = ({
    result,
    toPlay,
    selectedIndex,
    onSelect,
    onPreview,
}: {
    result: AnalysisResult | null | undefined;
    toPlay: "B" | "W";
    /** The row pinned by a click, if any. */
    selectedIndex: number | null;
    onSelect: (index: number | null) => void;
    /** The row under the pointer or keyboard focus, or null. */
    onPreview: (index: number | null) => void;
}) => {
    const moves = result?.top_moves ?? [];
    if (moves.length === 0) return null;

    const hasWinrate = moves.some((m) => m.winrate != null);
    const hasScore = moves.some((m) => typeof m.score_lead === "number");
    const hasVisits = moves.some((m) => typeof m.visits === "number");
    const hasPolicy = moves.some((m) => typeof m.policy === "number");
    const side = toPlay === "B" ? "Black" : "White";

    return (
        <Box sx={{ px: 1, py: 1 }}>
            <Typography
                variant="caption"
                color="text.secondary"
                component="p"
                sx={{ px: 1, pb: 0.5 }}
            >
                Top moves for {side}. Select one to preview it on the board.
            </Typography>
            <Table size="small" aria-label={`Top moves for ${side}`}>
                <TableHead>
                    <TableRow>
                        <TableCell sx={{ width: 28 }}>#</TableCell>
                        <TableCell>Move</TableCell>
                        {hasWinrate && (
                            <TableCell align="right">Win %</TableCell>
                        )}
                        {hasScore && <TableCell align="right">Score</TableCell>}
                        {hasVisits && (
                            <TableCell align="right">Visits</TableCell>
                        )}
                        {hasPolicy && (
                            <TableCell align="right">Policy</TableCell>
                        )}
                    </TableRow>
                </TableHead>
                <TableBody>
                    {moves.map((move, index) => {
                        const winrate = move.winrate
                            ? toPlay === "B"
                                ? move.winrate.black
                                : move.winrate.white
                            : null;
                        const score =
                            typeof move.score_lead === "number"
                                ? toPlay === "B"
                                    ? move.score_lead
                                    : -move.score_lead
                                : null;
                        const selected = selectedIndex === index;
                        return (
                            <TableRow
                                key={`${index}-${move.move}`}
                                hover
                                selected={selected}
                                tabIndex={0}
                                aria-selected={selected}
                                onClick={() =>
                                    onSelect(selected ? null : index)
                                }
                                onKeyDown={(event) => {
                                    if (
                                        event.key === "Enter" ||
                                        event.key === " "
                                    ) {
                                        event.preventDefault();
                                        onSelect(selected ? null : index);
                                    }
                                }}
                                onMouseEnter={() => onPreview(index)}
                                onMouseLeave={() => onPreview(null)}
                                onFocus={() => onPreview(index)}
                                onBlur={() => onPreview(null)}
                                sx={{
                                    cursor: "pointer",
                                    "& td": { py: 0.25 },
                                    "&:focus-visible": {
                                        outline: "2px solid",
                                        outlineColor: "primary.main",
                                        outlineOffset: -2,
                                    },
                                }}
                            >
                                <TableCell>{index + 1}</TableCell>
                                <TableCell sx={{ fontWeight: 600 }}>
                                    {move.move.toUpperCase() === "PASS"
                                        ? "Pass"
                                        : move.move}
                                </TableCell>
                                {hasWinrate && (
                                    <TableCell align="right">
                                        {winrate != null
                                            ? winrate.toFixed(1)
                                            : "–"}
                                    </TableCell>
                                )}
                                {hasScore && (
                                    <TableCell align="right">
                                        {score != null
                                            ? `${score >= 0 ? "+" : ""}${score.toFixed(1)}`
                                            : "–"}
                                    </TableCell>
                                )}
                                {hasVisits && (
                                    <TableCell align="right">
                                        {move.visits ?? "–"}
                                    </TableCell>
                                )}
                                {hasPolicy && (
                                    <TableCell align="right">
                                        {typeof move.policy === "number"
                                            ? `${(move.policy * 100).toFixed(1)}%`
                                            : "–"}
                                    </TableCell>
                                )}
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </Box>
    );
};

export default TopMovesTable;
