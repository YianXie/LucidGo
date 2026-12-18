import AnalysisActionButtons from "@/components/board/AnalysisActionButtons";
import Controls from "@/components/board/Controls";
import GameBoard, { type GameBoardHandle } from "@/components/board/GameBoard";
import GameInfo from "@/components/board/GameInfo";
import SearchCutShortNote from "@/components/board/SearchCutShortNote";
import TopMovesTable from "@/components/board/TopMovesTable";
import WinRate from "@/components/board/WinRate";
import AnalysisConfigFields from "@/components/settings/AnalysisConfigFields";
import { ANALYSIS_RIGHT_PANEL_WIDTH } from "@/constants";
import { ANIMATION_MS } from "@/constants";
import {
    type AiViewSettings,
    type AnalysisConfig,
    type GameData,
    type GameSource,
    type GameState,
    type HistoryAnalysisSession,
} from "@/types/game";
import { isKataGo, sanitizeAnalysisConfig } from "@/utils/analysisConfig";
import { positionSummary } from "@/utils/position";
import { movesToSgf } from "@/utils/sgf";
import BookmarkIcon from "@mui/icons-material/Bookmark";
import BookmarkBorderIcon from "@mui/icons-material/BookmarkBorder";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteIcon from "@mui/icons-material/Delete";
import HistoryIcon from "@mui/icons-material/History";
import TuneIcon from "@mui/icons-material/Tune";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useEffect, useMemo, useState } from "react";
import { toast } from "react-toastify";

const Game = ({
    gameIndex,
    gameState,
    updateGame,
    selectedGameIndex,
    selectedGameSGF,
    onSelectGame,
    onGenerateWinrate,
    onAnalyzeCurrentMove,
    onAnalyzeAllMoves,
    handleBoardPassMove,
    setCurrentSettingsIndex,
    setSettingsDrawerOpen,
    onSaveGame,
    onUnsaveGame,
    onDeleteBoard,
    onDuplicateBoard,
    onSaveAnalysisSettings,
    onResetAnalysisSettings,
    analysisConfigIsDirty,
    analysisSessions,
    selectedAnalysisSession,
    setSelectedAnalysisSession,
    loadHistorySession,
    historyMenuAnchor,
    setHistoryMenuAnchor,
    gameBoardRefs,
    isCreating = false,
    isDeleting = false,
    numGames,
    compareOk,
    active = false,
    onActivate,
    onCancelLoading,
}: {
    gameIndex: number;
    gameState: GameState;
    updateGame: (updates: Partial<GameState>) => void;
    selectedGameIndex?: number[];
    selectedGameSGF?: string | null;
    onSelectGame?: (checked: boolean) => void;
    onGenerateWinrate: () => void;
    onAnalyzeCurrentMove: () => void;
    onAnalyzeAllMoves: () => void;
    handleBoardPassMove: () => void;
    setCurrentSettingsIndex: (id: number) => void;
    setSettingsDrawerOpen: (opened: boolean) => void;
    onSaveGame?: () => void;
    onUnsaveGame?: () => void;
    onDeleteBoard?: () => void;
    /** Adds a board with the same game, to compare settings. */
    onDuplicateBoard?: () => void;
    onSaveAnalysisSettings: () => void;
    onResetAnalysisSettings: () => void;
    analysisConfigIsDirty: boolean;
    analysisSessions?: HistoryAnalysisSession[];
    selectedAnalysisSession?: string | null;
    setSelectedAnalysisSession?: (id: string) => void;
    loadHistorySession?: (id: string) => void;
    historyMenuAnchor?: Element | null;
    setHistoryMenuAnchor?: (anchor: HTMLElement | null) => void;
    gameBoardRefs: React.MutableRefObject<
        Record<number, GameBoardHandle | null>
    >;
    isCreating?: boolean;
    isDeleting?: boolean;
    numGames: number;
    compareOk?: boolean;
    /** This board receives the keyboard shortcuts (outlined when several). */
    active?: boolean;
    onActivate?: () => void;
    /** Cancels the running Analyze All Moves. */
    onCancelLoading?: () => void;
}) => {
    const [compareCheckboxTooltipTitle, setCompareCheckboxTooltipTitle] =
        useState("");

    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down("md"));

    const thisSelected =
        selectedGameIndex &&
        selectedGameIndex.some((index) => index === gameIndex);
    const checkboxDisabled =
        !thisSelected &&
        (!selectedGameIndex ||
            !compareOk ||
            gameState.live ||
            !gameState.gameData?.moves ||
            selectedGameIndex.length >= 5 ||
            (selectedGameSGF && gameState.sgfContent !== selectedGameSGF));

    useEffect(() => {
        if (!compareOk)
            setCompareCheckboxTooltipTitle(
                "Load the same game on at least two boards to compare them (Duplicate board does it in one click)"
            );
        else if (gameState.live)
            setCompareCheckboxTooltipTitle(
                "Finish the game against the AI to compare it"
            );
        else if (!gameState.gameData?.moves)
            setCompareCheckboxTooltipTitle("Load a game on this board first");
        else if (selectedGameIndex && selectedGameIndex.length >= 5)
            setCompareCheckboxTooltipTitle(
                "Up to 5 boards can be compared: unselect one first"
            );
        else if (selectedGameSGF && gameState.sgfContent !== selectedGameSGF)
            setCompareCheckboxTooltipTitle(
                "Only boards with the same game can be compared"
            );
        else if (thisSelected)
            setCompareCheckboxTooltipTitle("Remove from the comparison");
        else setCompareCheckboxTooltipTitle("Select for comparison");
    }, [
        compareOk,
        gameState.gameData?.moves,
        gameState.live,
        gameState.sgfContent,
        selectedGameIndex,
        selectedGameSGF,
        thisSelected,
    ]);

    const moveIndex = gameState.currentMoveIndex ?? 0;
    const summary = useMemo(
        () =>
            gameState.gameData
                ? positionSummary(gameState.gameData, moveIndex)
                : null,
        [gameState.gameData, moveIndex]
    );
    const currentResult = gameState.analysisData?.[moveIndex];

    // The top move shown on the board: the table row under the pointer,
    // else the one pinned by a click. Both belong to one position.
    const [pinnedMove, setPinnedMove] = useState<number | null>(null);
    const [hoveredMove, setHoveredMove] = useState<number | null>(null);
    useEffect(() => {
        setPinnedMove(null);
        setHoveredMove(null);
    }, [moveIndex, currentResult]);

    const topMovesTable =
        summary && !gameState.live && gameState.aiView.showRecommendedMoves ? (
            <TopMovesTable
                result={currentResult}
                toPlay={summary.toPlay}
                selectedIndex={pinnedMove}
                onSelect={setPinnedMove}
                onPreview={setHoveredMove}
            />
        ) : null;

    const handleMoveChange = (amount: number) => {
        const current = gameState.currentMoveIndex ?? 0;
        updateGame({
            currentMoveIndex: Math.max(
                0,
                Math.min(
                    current + amount,
                    gameState.gameData?.moves.length ?? 0
                )
            ),
        });
    };

    const controlsProps = {
        disabled: !gameState.gameData,
        showTerritoryToggle: isKataGo(gameState.analysisConfig),
        maxMove: gameState.gameData?.moves.length,
        live: gameState.live,
        currentMoveIndex: gameState.currentMoveIndex,
        onMoveChange: handleMoveChange,
        onGenerateWinrate: onGenerateWinrate,
        onAnalyzeCurrentMove: onAnalyzeCurrentMove,
        onAnalyzeAllMoves: onAnalyzeAllMoves,
        onPassMove: handleBoardPassMove,
        aiView: gameState.aiView,
        onAiViewChange: (updates: Partial<AiViewSettings>) =>
            updateGame({
                aiView: { ...gameState.aiView, ...updates },
            }),
    };

    const winRateProps = {
        data: gameState.winrate,
        setMove: (move: number) => updateGame({ currentMoveIndex: move }),
        currentMove: gameState.currentMoveIndex ?? 0,
        scoreLead:
            gameState.analysisData?.[gameState.currentMoveIndex ?? 0]?.stats
                ?.score_lead,
    };

    return (
        <Stack
            onPointerDownCapture={onActivate}
            onFocusCapture={onActivate}
            gap={2}
            direction={{ xs: "column", md: "row" }}
            alignItems={{ xs: "stretch", md: "flex-start" }}
            justifyContent="center"
            sx={{
                position: "relative",
                width: { xs: "100%", md: "max-content" },
                maxWidth: "none",
                mx: "auto",
                flexShrink: { xs: 1, md: 0 },
                willChange: "transform",
                ...(isDeleting && {
                    animation: `boardDeleteExit ${ANIMATION_MS}ms ease-in forwards`,
                    pointerEvents: "none",
                }),
                ...(isCreating && {
                    animation: `boardCreate ${ANIMATION_MS}ms ease-out forwards`,
                    pointerEvents: "none",
                }),
            }}
        >
            <Box>
                <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                >
                    <TextField
                        variant="standard"
                        value={gameState.name ?? `Board ${gameIndex + 1}`}
                        slotProps={{
                            htmlInput: { "aria-label": "Board name" },
                        }}
                        onChange={(event) =>
                            updateGame({
                                name: event.target.value,
                            })
                        }
                        sx={{
                            flex: 1,
                            minWidth: 0,
                            "& .MuiInput-underline:before": {
                                borderBottom: "none",
                            },
                            "& .MuiInput-underline:hover:not(.Mui-disabled):before":
                                {
                                    borderBottom: "1px solid",
                                    borderBottomColor: "text.primary",
                                },
                        }}
                    />
                    <Box>
                        {isMobile && (
                            <Tooltip title="Analysis settings" arrow>
                                <IconButton
                                    onClick={() => {
                                        setCurrentSettingsIndex(gameIndex);
                                        setSettingsDrawerOpen(true);
                                    }}
                                    size="small"
                                >
                                    <TuneIcon fontSize="small" />
                                </IconButton>
                            </Tooltip>
                        )}
                        {(onSaveGame || onUnsaveGame) && (
                            <Tooltip
                                title={
                                    gameState.gameData === null
                                        ? ""
                                        : gameState.gameID
                                          ? "Unsave game"
                                          : "Save game"
                                }
                                arrow
                            >
                                <span>
                                    <IconButton
                                        onClick={() =>
                                            gameState.gameID
                                                ? void onUnsaveGame?.()
                                                : void onSaveGame?.()
                                        }
                                        disabled={gameState.gameData === null}
                                        aria-label={
                                            gameState.gameID
                                                ? "Unsave game"
                                                : "Save game"
                                        }
                                        color={
                                            gameState.gameID
                                                ? "primary"
                                                : "default"
                                        }
                                    >
                                        {gameState.gameID ? (
                                            <BookmarkIcon />
                                        ) : (
                                            <BookmarkBorderIcon />
                                        )}
                                    </IconButton>
                                </span>
                            </Tooltip>
                        )}
                        {onDuplicateBoard && (
                            <Tooltip
                                title={
                                    gameState.gameData && !gameState.live
                                        ? "Duplicate board (to compare settings)"
                                        : ""
                                }
                                arrow
                            >
                                <span>
                                    <IconButton
                                        aria-label="Duplicate board"
                                        onClick={onDuplicateBoard}
                                        disabled={
                                            !gameState.gameData ||
                                            gameState.live
                                        }
                                    >
                                        <ContentCopyIcon />
                                    </IconButton>
                                </span>
                            </Tooltip>
                        )}
                        {onDeleteBoard && (
                            <Tooltip title={"Delete board"} arrow>
                                <IconButton
                                    onClick={onDeleteBoard}
                                    sx={{
                                        color: "error.main",
                                        "&:hover": {
                                            backgroundColor: "#ff000010",
                                        },
                                    }}
                                    disabled={numGames === 1}
                                >
                                    <DeleteIcon color="inherit" />
                                </IconButton>
                            </Tooltip>
                        )}
                        {onSelectGame && (
                            <Tooltip title={compareCheckboxTooltipTitle} arrow>
                                <span>
                                    <Checkbox
                                        slotProps={{
                                            input: {
                                                "aria-label":
                                                    "Select for comparison",
                                            },
                                        }}
                                        checked={
                                            selectedGameIndex !== null &&
                                            selectedGameIndex !== undefined &&
                                            selectedGameIndex.some(
                                                (index) => index === gameIndex
                                            )
                                        }
                                        disabled={checkboxDisabled as boolean}
                                        onChange={(
                                            event: React.ChangeEvent<HTMLInputElement>
                                        ) => {
                                            onSelectGame(event.target.checked);
                                        }}
                                    />
                                </span>
                            </Tooltip>
                        )}
                    </Box>
                </Stack>
                {gameState.gameData && summary && (
                    <GameInfo gameData={gameState.gameData} summary={summary} />
                )}
                <Box
                    sx={{
                        // Marks the board the arrow keys act on.
                        outline: active && numGames > 1 ? "2px solid" : "none",
                        outlineColor: "primary.main",
                        outlineOffset: 2,
                    }}
                >
                    <GameBoard
                        ref={(handle) => {
                            gameBoardRefs.current[gameIndex] = handle;
                        }}
                        gameData={gameState.gameData}
                        overlays={[
                            {
                                analysisData: gameState.analysisData,
                                color: "rgba(255, 0, 0, 1)",
                            },
                        ]}
                        isLoading={gameState.loading}
                        loadedValue={gameState.loadedValue}
                        loadingLabel={gameState.loadingLabel}
                        onCancelLoading={onCancelLoading}
                        previewTopMoveIndex={hoveredMove ?? pinnedMove}
                        userColor={gameState.userColor}
                        live={gameState.live}
                        // The AI plays with the settings shown in the panel.
                        analysisConfig={sanitizeAnalysisConfig(
                            gameState.draftAnalysisConfig
                        )}
                        source={gameState.source}
                        currentMoveIndex={gameState.currentMoveIndex}
                        setCurrentMoveIndex={(move) =>
                            updateGame({
                                currentMoveIndex: move,
                            })
                        }
                        showRecommendedMoves={
                            gameState.aiView.showRecommendedMoves
                        }
                        showTerritory={gameState.aiView.showTerritory ?? true}
                        onSourceChange={(source: GameSource) =>
                            updateGame({
                                source: source,
                            })
                        }
                        onViewSample={() =>
                            updateGame({
                                source: "sample",
                            })
                        }
                        onLive={(userColor) => {
                            const liveData: GameData = {
                                komi: gameState.draftAnalysisConfig.general
                                    .komi,
                                moves: [],
                                size: 19,
                                players:
                                    userColor === "B"
                                        ? { black: "You", white: "AI" }
                                        : { black: "AI", white: "You" },
                                winner: "Unknown",
                            };
                            updateGame({
                                gameData: liveData,
                                currentMoveIndex: 0,
                                live: true,
                                source: "live",
                                userColor,
                            });
                        }}
                        onLiveGameEnd={(winner, moves) => {
                            if (!gameState.gameData) return;
                            // The finished game becomes an ordinary board:
                            // step through it, analyze it, save it.
                            const finished: GameData = {
                                ...gameState.gameData,
                                moves,
                                winner: winner ?? "Unknown",
                            };
                            updateGame({
                                live: false,
                                gameData: finished,
                                sgfContent: movesToSgf(finished),
                                currentMoveIndex: moves.length,
                            });
                            const user = gameState.userColor ?? "B";
                            toast.info(
                                winner === null
                                    ? "Both sides passed, so the game is over. You can now review and analyze it."
                                    : winner === user.toLowerCase()
                                      ? "The AI resigned. You win! You can now review and analyze the game."
                                      : "You resigned. You can now review and analyze the game."
                            );
                        }}
                        onFileChange={(file) => updateGame({ file })}
                        onMovesChange={(moves) =>
                            // Keep gameData in sync with live play so the analysis
                            // buttons see the moves actually on the board.
                            gameState.gameData &&
                            updateGame({
                                gameData: { ...gameState.gameData, moves },
                            })
                        }
                    />
                </Box>
                {gameState.gameData && !gameState.live && (
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        component="p"
                        sx={{
                            mt: 0.5,
                            px: 1,
                            display: { xs: "none", md: "block" },
                        }}
                    >
                        ← → step through the game (Shift for 5, Home/End for the
                        first/last move). Click a point to try a move.
                    </Typography>
                )}
                {gameState.aiView.showRecommendedMoves && (
                    <SearchCutShortNote
                        results={[
                            {
                                result: gameState.analysisData?.[
                                    gameState.currentMoveIndex ?? 0
                                ],
                            },
                        ]}
                    />
                )}

                {/* Mobile: controls + winrate below board */}
                <Box
                    sx={{
                        display: {
                            xs: "block",
                            md: "none",
                        },
                    }}
                >
                    <Controls {...controlsProps} />
                    {gameState.aiView.showWinrateGraph && (
                        <WinRate {...winRateProps} />
                    )}
                    {topMovesTable}
                </Box>
            </Box>

            {/* Desktop right sidebar */}
            <Paper
                elevation={1}
                square
                sx={{
                    width: ANALYSIS_RIGHT_PANEL_WIDTH,
                    flexShrink: 0,
                    display: { xs: "none", md: "flex" },
                    flexDirection: "column",
                    position: "sticky",
                    top: 16,
                    maxHeight: "calc(100vh - 32px)",
                    overflow: "hidden",
                    alignSelf: "flex-start",
                    pointerEvents: gameState.loading ? "none" : "auto",
                    opacity: gameState.loading ? 0.5 : 1,
                    filter: gameState.loading ? "brightness(0.5)" : "none",
                    cursor: gameState.loading ? "not-allowed" : "auto",
                }}
            >
                {/* 1. Controls */}
                <Controls
                    {...controlsProps}
                    sx={{
                        borderRadius: 0,
                        boxShadow: "none",
                        borderBottom: 1,
                        borderColor: "divider",
                        flexWrap: "nowrap",
                        overflowX: "auto",
                    }}
                />

                {/* 2. Win Rate */}
                {gameState.aiView.showWinrateGraph && (
                    <Box
                        sx={{
                            borderBottom: 1,
                            borderColor: "divider",
                            flexShrink: 0,
                        }}
                    >
                        <WinRate {...winRateProps} />
                    </Box>
                )}

                {/* 3. Top moves at this position */}
                {topMovesTable && currentResult?.top_moves?.length ? (
                    <Box
                        sx={{
                            borderBottom: 1,
                            borderColor: "divider",
                            flexShrink: 0,
                            maxHeight: 220,
                            overflowY: "auto",
                            scrollbarWidth: "thin",
                        }}
                    >
                        {topMovesTable}
                    </Box>
                ) : null}

                {/* 4. Settings header */}
                <Box
                    sx={{
                        px: 2,
                        pt: 1.5,
                        pb: 1,
                        borderBottom: 1,
                        borderColor: "divider",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexShrink: 0,
                        cursor: "default",
                    }}
                >
                    <Typography variant="subtitle1" fontWeight={500}>
                        Analysis settings
                    </Typography>
                    {gameState.gameID &&
                        analysisSessions &&
                        analysisSessions.length > 0 &&
                        setHistoryMenuAnchor && (
                            <>
                                <Tooltip title="Past configurations" arrow>
                                    <IconButton
                                        size="medium"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            setHistoryMenuAnchor(
                                                e.currentTarget
                                            );
                                        }}
                                    >
                                        <HistoryIcon fontSize="medium" />
                                    </IconButton>
                                </Tooltip>
                                <Menu
                                    anchorEl={historyMenuAnchor ?? null}
                                    open={Boolean(historyMenuAnchor)}
                                    onClose={() => setHistoryMenuAnchor(null)}
                                    anchorOrigin={{
                                        vertical: "bottom",
                                        horizontal: "right",
                                    }}
                                    transformOrigin={{
                                        vertical: "top",
                                        horizontal: "right",
                                    }}
                                    slotProps={{
                                        list: {
                                            autoFocusItem: true,
                                        },
                                    }}
                                >
                                    {analysisSessions.map((session) => {
                                        const algo =
                                            session.analysis_config?.general
                                                ?.algorithm ?? "Unknown";
                                        const date = new Date(
                                            session.created_at
                                        ).toLocaleDateString(undefined, {
                                            month: "short",
                                            day: "numeric",
                                            year: "numeric",
                                        });
                                        return (
                                            <MenuItem
                                                key={session.id}
                                                onClick={() => {
                                                    void loadHistorySession?.(
                                                        session.id
                                                    );
                                                    setSelectedAnalysisSession?.(
                                                        session.id
                                                    );
                                                }}
                                            >
                                                <ListItemIcon>
                                                    {session.id ===
                                                        selectedAnalysisSession && (
                                                        <CheckIcon color="primary" />
                                                    )}
                                                </ListItemIcon>
                                                <ListItemText>
                                                    {algo} &mdash; {date}
                                                </ListItemText>
                                            </MenuItem>
                                        );
                                    })}
                                </Menu>
                            </>
                        )}
                </Box>

                {/* Settings content */}
                <Box
                    sx={{
                        flex: 1,
                        overflow: "auto",
                        scrollbarWidth: "thin",
                    }}
                >
                    <AnalysisConfigFields
                        analysisConfig={gameState.draftAnalysisConfig}
                        setAnalysisConfig={(config: AnalysisConfig) =>
                            updateGame({
                                draftAnalysisConfig: config,
                            })
                        }
                    />
                </Box>

                {/* Action buttons */}
                <AnalysisActionButtons
                    isDirty={analysisConfigIsDirty}
                    disabled={gameState.gameData === null}
                    disabledReason="Load a game on this board to analyze it."
                    onReset={onResetAnalysisSettings}
                    onSave={onSaveAnalysisSettings}
                    onGenerateWinrate={onGenerateWinrate}
                    onAnalyzeCurrentMove={onAnalyzeCurrentMove}
                    onAnalyzeAllMoves={onAnalyzeAllMoves}
                />
            </Paper>
        </Stack>
    );
};

export default Game;
