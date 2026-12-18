import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Grow from "@mui/material/Grow";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";

/**
 * The analysis actions under a settings panel (Analyze, its mobile drawer
 * and Compare). Analyzing the current position is the main action; the
 * whole-game run and the quick win-rate graph are secondary.
 */
const AnalysisActionButtons = ({
    isDirty,
    disabled,
    disabledReason,
    onReset,
    onSave,
    onGenerateWinrate,
    onAnalyzeCurrentMove,
    onAnalyzeAllMoves,
    children,
}: {
    isDirty: boolean;
    disabled: boolean;
    /** Shown instead of the hint while the buttons are disabled. */
    disabledReason?: string;
    onReset: () => void;
    onSave: () => void;
    onGenerateWinrate: () => void;
    onAnalyzeCurrentMove: () => void;
    onAnalyzeAllMoves: () => void;
    /** Extra controls above the buttons (e.g. Compare's "Run for all"). */
    children?: ReactNode;
}) => {
    return (
        <Box
            sx={{
                display: "flex",
                flexDirection: "column",
                gap: 1.5,
                p: 2,
                borderTop: 1,
                borderColor: "divider",
                flexShrink: 0,
                "& .MuiButton-root": { textTransform: "none" },
            }}
        >
            {isDirty && (
                <Box sx={{ display: "flex", gap: 1 }}>
                    <Grow in={true} timeout="auto">
                        <Button
                            variant="outlined"
                            color="error"
                            onClick={onReset}
                            fullWidth
                        >
                            Discard changes
                        </Button>
                    </Grow>
                    <Grow in={true} timeout="auto">
                        <Button variant="outlined" onClick={onSave} fullWidth>
                            Save settings
                        </Button>
                    </Grow>
                </Box>
            )}
            {children}
            <Button
                variant="contained"
                size="large"
                onClick={onAnalyzeCurrentMove}
                disabled={disabled}
                fullWidth
            >
                Analyze this position
            </Button>
            <Stack direction="row" spacing={1}>
                <Button
                    variant="outlined"
                    onClick={onAnalyzeAllMoves}
                    disabled={disabled}
                    fullWidth
                >
                    Analyze all moves
                </Button>
                <Button
                    variant="outlined"
                    onClick={onGenerateWinrate}
                    disabled={disabled}
                    fullWidth
                >
                    Quick win rate
                </Button>
            </Stack>
            <Typography variant="caption" color="text.secondary">
                {disabled && disabledReason
                    ? disabledReason
                    : "Analyze all moves runs the full analysis on every position. Quick win rate only draws the graph, from the network alone, in a few seconds."}
            </Typography>
        </Box>
    );
};

export default AnalysisActionButtons;
