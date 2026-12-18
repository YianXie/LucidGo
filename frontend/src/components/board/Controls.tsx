import type { AiViewSettings } from "@/types/game";
import { DEFAULT_AI_VIEW } from "@/utils/board";
import ArrowBackIosIcon from "@mui/icons-material/ArrowBackIos";
import ArrowForwardIosIcon from "@mui/icons-material/ArrowForwardIos";
import BackHandIcon from "@mui/icons-material/BackHand";
import FastForwardIcon from "@mui/icons-material/FastForward";
import FastRewindIcon from "@mui/icons-material/FastRewind";
import HandymanIcon from "@mui/icons-material/Handyman";
import SkipNextIcon from "@mui/icons-material/SkipNext";
import SkipPreviousIcon from "@mui/icons-material/SkipPrevious";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import type { SxProps, Theme } from "@mui/material/styles";
import { useState } from "react";

import ControlMoveButton from "./ControlMoveButton";

const FAST_FORWARD_AMOUNT = 5;

const Controls = ({
    maxMove: maxMoveProp,
    live,
    currentMoveIndex,
    onMoveChange,
    onPassMove,
    aiView = DEFAULT_AI_VIEW,
    onAiViewChange,
    showTerritoryToggle = false,
    disabled = false,
    sx: sxOverride,
}: {
    /** Number of moves in the game; undefined before a game is loaded. */
    maxMove: number | undefined;
    live: boolean;
    currentMoveIndex: number | null;
    onMoveChange: (amount: number) => void;
    onPassMove: () => void;
    aiView?: AiViewSettings;
    /** No AI tools menu without it (e.g. self-play, which has no analysis). */
    onAiViewChange?: (updates: Partial<AiViewSettings>) => void;
    /** Offer the territory switch (KataGo boards only). */
    showTerritoryToggle?: boolean;
    /** Everything off, e.g. before a game is loaded. */
    disabled?: boolean;
    sx?: SxProps<Theme>;
}) => {
    const moveIndex = currentMoveIndex ?? 0;
    const maxMove = maxMoveProp ?? 0;
    const [aiToolsAnchor, setAiToolsAnchor] = useState<HTMLElement | null>(
        null
    );

    const toggleAiView = (key: keyof AiViewSettings) => {
        // Settings missing from older saved state default to on.
        onAiViewChange?.({ [key]: !(aiView[key] ?? true) });
    };

    return (
        <Paper
            sx={[
                {
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: { xs: 0, sm: 1 },
                    p: { xs: 0.5, sm: 1 },
                    borderRadius: "0 0 12px 12px",
                    // One row on phones too: smaller buttons instead of wrapping.
                    flexWrap: "nowrap",
                    "& .MuiIconButton-root": { p: { xs: 0.5, sm: 1 } },
                },
                ...(Array.isArray(sxOverride)
                    ? sxOverride
                    : sxOverride
                      ? [sxOverride]
                      : []),
            ]}
        >
            {onAiViewChange && (
                <Box>
                    <Tooltip
                        title={!live && !disabled ? "AI analysis tools" : ""}
                        arrow
                        placement="top"
                    >
                        <span>
                            <IconButton
                                aria-label="AI analysis tools"
                                aria-haspopup="true"
                                aria-expanded={Boolean(aiToolsAnchor)}
                                size="small"
                                disabled={live || disabled}
                                onClick={(event) =>
                                    setAiToolsAnchor(event.currentTarget)
                                }
                            >
                                <HandymanIcon />
                            </IconButton>
                        </span>
                    </Tooltip>
                    <Menu
                        anchorEl={aiToolsAnchor}
                        open={Boolean(aiToolsAnchor)}
                        onClose={() => setAiToolsAnchor(null)}
                        anchorOrigin={{
                            vertical: "top",
                            horizontal: "left",
                        }}
                        transformOrigin={{
                            vertical: "bottom",
                            horizontal: "left",
                        }}
                        slotProps={{
                            list: {
                                dense: true,
                                sx: { minWidth: 280, py: 0.5 },
                            },
                        }}
                    >
                        <MenuItem
                            onClick={() => toggleAiView("showRecommendedMoves")}
                            sx={{ pr: 1 }}
                        >
                            <ListItemText primary="Display recommended moves" />
                            <Switch
                                edge="end"
                                size="small"
                                checked={aiView.showRecommendedMoves}
                                tabIndex={-1}
                                sx={{ pointerEvents: "none" }}
                                inputProps={{
                                    "aria-label": "Display recommended moves",
                                }}
                            />
                        </MenuItem>
                        <MenuItem
                            onClick={() => toggleAiView("showWinrateGraph")}
                            sx={{ pr: 1 }}
                        >
                            <ListItemText primary="Display winrate graph" />
                            <Switch
                                edge="end"
                                size="small"
                                checked={aiView.showWinrateGraph}
                                tabIndex={-1}
                                sx={{ pointerEvents: "none" }}
                                inputProps={{
                                    "aria-label": "Display winrate graph",
                                }}
                            />
                        </MenuItem>
                        {showTerritoryToggle && (
                            <MenuItem
                                onClick={() => toggleAiView("showTerritory")}
                                sx={{ pr: 1 }}
                            >
                                <ListItemText primary="Display territory" />
                                <Switch
                                    edge="end"
                                    size="small"
                                    checked={aiView.showTerritory ?? true}
                                    tabIndex={-1}
                                    sx={{ pointerEvents: "none" }}
                                    inputProps={{
                                        "aria-label": "Display territory",
                                    }}
                                />
                            </MenuItem>
                        )}
                    </Menu>
                </Box>
            )}

            <Stack
                direction="row"
                spacing={{ xs: 0, sm: 0.5 }}
                sx={{ ml: "auto" }}
            >
                <ControlMoveButton
                    amount={-maxMove}
                    icon={<SkipPreviousIcon />}
                    label="Move to the beginning"
                    shortcut="Home"
                    onMoveChange={onMoveChange}
                    disabled={disabled || moveIndex <= 0 || live}
                />
                <ControlMoveButton
                    amount={-FAST_FORWARD_AMOUNT}
                    icon={<FastRewindIcon />}
                    label={`Rewind ${FAST_FORWARD_AMOUNT} moves`}
                    shortcut="Shift+←"
                    onMoveChange={onMoveChange}
                    disabled={disabled || moveIndex <= 0 || live}
                />
                <ControlMoveButton
                    amount={-1}
                    icon={<ArrowBackIosIcon />}
                    label="Move backward 1 move"
                    shortcut="←"
                    onMoveChange={onMoveChange}
                    disabled={disabled || moveIndex <= 0 || live}
                />
            </Stack>

            <Typography
                variant="body2"
                aria-label={`Move ${moveIndex} of ${maxMove}`}
                sx={{
                    minWidth: { xs: 56, sm: 64 },
                    textAlign: "center",
                    fontWeight: 500,
                    whiteSpace: "nowrap",
                }}
            >
                {moveIndex}
                <Typography
                    component="span"
                    variant="body2"
                    color="text.secondary"
                >
                    {" "}
                    / {maxMove}
                </Typography>
            </Typography>

            <Stack
                direction="row"
                spacing={{ xs: 0, sm: 0.5 }}
                sx={{ mr: "auto" }}
            >
                <ControlMoveButton
                    amount={1}
                    icon={<ArrowForwardIosIcon fontSize="small" />}
                    label="Move forward 1 move"
                    shortcut="→"
                    onMoveChange={onMoveChange}
                    disabled={disabled || moveIndex >= maxMove || live}
                />
                <ControlMoveButton
                    amount={FAST_FORWARD_AMOUNT}
                    icon={<FastForwardIcon />}
                    label={`Fast forward ${FAST_FORWARD_AMOUNT} moves`}
                    shortcut="Shift+→"
                    onMoveChange={onMoveChange}
                    disabled={disabled || moveIndex >= maxMove || live}
                />
                <ControlMoveButton
                    amount={maxMove}
                    icon={<SkipNextIcon />}
                    label="Move to the end"
                    shortcut="End"
                    onMoveChange={onMoveChange}
                    disabled={disabled || moveIndex >= maxMove || live}
                />
            </Stack>

            <Tooltip title={live ? "Pass the move" : ""} arrow placement="top">
                <span>
                    <IconButton
                        aria-label="Pass the move"
                        size="small"
                        disabled={disabled || !live}
                        onClick={onPassMove}
                    >
                        <BackHandIcon />
                    </IconButton>
                </span>
            </Tooltip>
        </Paper>
    );
};

export default Controls;
