import type { GameData } from "@/types/game";
import { type PositionSummary, describeWinner } from "@/utils/position";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

const Stone = ({ color }: { color: "B" | "W" }) => (
    <Box
        component="span"
        aria-hidden
        sx={{
            display: "inline-block",
            width: 14,
            height: 14,
            borderRadius: "50%",
            flexShrink: 0,
            bgcolor: color === "B" ? "#111" : "#fff",
            border: 1,
            borderColor: color === "B" ? "grey.600" : "grey.500",
        }}
    />
);

const Player = ({
    color,
    name,
    captures,
    toPlay,
}: {
    color: "B" | "W";
    name: string;
    captures: number;
    toPlay: boolean;
}) => (
    <Stack
        direction="row"
        spacing={0.75}
        alignItems="center"
        sx={{
            minWidth: 0,
            px: 1,
            py: 0.25,
            borderRadius: 1,
            // The side to move is outlined, so it reads without colour too.
            border: 1,
            borderColor: toPlay ? "primary.main" : "transparent",
        }}
        aria-label={`${color === "B" ? "Black" : "White"}: ${name}, ${captures} captured${toPlay ? ", to play" : ""}`}
    >
        <Stone color={color} />
        <Typography variant="body2" fontWeight={toPlay ? 600 : 400} noWrap>
            {name}
        </Typography>
        <Typography
            variant="caption"
            color="text.secondary"
            sx={{ whiteSpace: "nowrap" }}
        >
            {captures} captured
        </Typography>
    </Stack>
);

/** Players, captures, whose turn it is, komi and the result, above the board. */
const GameInfo = ({
    gameData,
    summary,
    note,
}: {
    gameData: GameData;
    summary: PositionSummary;
    /** Extra text at the end of the line (e.g. "You play Black"). */
    note?: string;
}) => {
    const known = (name: string | undefined, fallback: string) =>
        name && name !== "Unknown" ? name : fallback;
    const result = describeWinner(gameData.winner);
    const details = [
        gameData.komi != null ? `Komi ${gameData.komi}` : null,
        result,
        summary.lastMove
            ? `Last move ${summary.lastMove}`
            : `${summary.toPlay === "B" ? "Black" : "White"} to play`,
        note,
    ].filter(Boolean);

    return (
        <Stack
            direction="row"
            alignItems="center"
            flexWrap="wrap"
            useFlexGap
            sx={{ columnGap: 1, rowGap: 0.25, mb: 0.5 }}
        >
            <Player
                color="B"
                name={known(gameData.players?.black, "Black")}
                captures={summary.captures.black}
                toPlay={summary.toPlay === "B"}
            />
            <Player
                color="W"
                name={known(gameData.players?.white, "White")}
                captures={summary.captures.white}
                toPlay={summary.toPlay === "W"}
            />
            <Typography
                variant="caption"
                color="text.secondary"
                sx={{ ml: "auto", pr: 0.5 }}
            >
                {details.join(" · ")}
            </Typography>
        </Stack>
    );
};

export default GameInfo;
