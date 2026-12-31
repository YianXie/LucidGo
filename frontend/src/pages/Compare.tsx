import api, { postWithRateLimitRetry } from "@/api";
import CompareLegend from "@/components/board/CompareLegend";
import CompareSidebar, {
    type CompareSidebarLane,
} from "@/components/board/CompareSidebar";
import Controls from "@/components/board/Controls";
import GameBoard, {
    type AnalysisOverlay,
    type GameBoardHandle,
} from "@/components/board/GameBoard";
import SearchCutShortNote from "@/components/board/SearchCutShortNote";
import WinRate from "@/components/board/WinRate";
import {
    ANALYSIS_RIGHT_PANEL_WIDTH,
    BOARD_COLUMN_WIDTH,
    GAMES_URL,
    POST_ANALYSIS_URL,
    POST_WINRATE_URL,
} from "@/constants";
import { useSettings } from "@/contexts/SettingsContext";
import { fetchModels } from "@/hooks/useAvailableModels";
import useMoveKeys from "@/hooks/useMoveKeys";
import usePageTitle from "@/hooks/usePageTitle";
import {
    type AiViewSettings,
    type AnalysisConfig,
    type AnalysisResult,
    type GameData,
    type HistoryAnalysisSession,
    type HistoryEntry,
    type WinratePoint,
    type WinrateResult,
} from "@/types/game";
import {
    winrateByPosition,
    winrateFromResults,
    withAnalysisAt,
} from "@/utils/analysis";
import { sanitizeAnalysisConfig } from "@/utils/analysisConfig";
import { analyzeAllMessage, analyzeAllPositions } from "@/utils/analyzeAll";
import { DEFAULT_AI_VIEW, boardSizeOf, configForGame } from "@/utils/board";
import {
    buildAnalysisRequest,
    buildWinrateRequest,
} from "@/utils/buildAnalysisRequest";
import { MAX_COMPARE_LANES, compareColorAt } from "@/utils/compareColors";
import { getErrorMessage } from "@/utils/errorFormatting";
import { sideToMove, toGtpMoves } from "@/utils/moves";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import TuneIcon from "@mui/icons-material/Tune";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import SwipeableDrawer from "@mui/material/SwipeableDrawer";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";

type CompareLane = {
    gameID: string;
    name: string;
    color: string;
    analysisData: (AnalysisResult | null)[] | null;
    winrate: (WinratePoint | null)[];
    analysisConfig: AnalysisConfig;
    draftAnalysisConfig: AnalysisConfig;
    loading: boolean;
    loadedValue: number | null;
    loadingLabel?: string | null;
};

const Compare = () => {
    usePageTitle("Compare");

    const { userSettings } = useSettings();
    const navigate = useNavigate();

    const [searchParams] = useSearchParams();
    const gameIDsText = searchParams.get("gameIDs") ?? "";
    const gameIDs = useMemo(
        () => gameIDsText.split(",").filter((id) => id.length > 0),
        [gameIDsText]
    );

    const [gameData, setGameData] = useState<GameData | null>(null);
    const [lanes, setLanes] = useState<CompareLane[]>([]);
    const [currentMoveIndex, setCurrentMoveIndex] = useState<number>(0);
    const [activeLaneIndex, setActiveLaneIndex] = useState<number>(0);
    const [runForAll, setRunForAll] = useState<boolean>(false);
    const [settingsDrawerOpen, setSettingsDrawerOpen] =
        useState<boolean>(false);
    const [aiView, setAiView] = useState<AiViewSettings>(DEFAULT_AI_VIEW);
    const [bootstrapped, setBootstrapped] = useState<boolean>(false);

    const gameBoardRef = useRef<GameBoardHandle | null>(null);
    // Analyze All Moves runs in flight (one per lane); Cancel stops them all.
    const analyzeAllControllers = useRef(new Set<AbortController>());
    useEffect(() => {
        const controllers = analyzeAllControllers.current;
        return () => controllers.forEach((c) => c.abort());
    }, []);

    useEffect(() => {
        if (gameIDs.length < 2 || gameIDs.length > MAX_COMPARE_LANES) {
            toast.error(
                `A comparison needs 2 to ${MAX_COMPARE_LANES} games. Tick the boards to compare on the Analyze page.`
            );
            navigate("/analyze/", { replace: true });
            return;
        }

        let cancelled = false;
        const load = async () => {
            try {
                const responses = await Promise.all(
                    gameIDs.map((id) =>
                        api.get<HistoryEntry>(`${GAMES_URL}${id}`)
                    )
                );
                if (cancelled) return;

                const entries = responses.map((r) => r.data);
                const firstGameData = entries[0]?.game_data;
                if (!firstGameData) {
                    toast.error(
                        "Couldn't open the comparison: a game has no moves."
                    );
                    navigate("/games/", { replace: true });
                    return;
                }
                // Every lane is drawn on one board.
                const size = boardSizeOf(firstGameData);
                if (entries.some((e) => boardSizeOf(e.game_data) !== size)) {
                    toast.error(
                        "Couldn't open the comparison: the games have different board sizes."
                    );
                    navigate("/games/", { replace: true });
                    return;
                }

                // The game detail endpoint lists sessions without their
                // results, so fetch each game's latest session in full.
                const latestSessions = await Promise.all(
                    entries.map((entry) => {
                        const latest = entry.analysis_sessions[0];
                        if (!latest) return Promise.resolve(null);
                        return api
                            .get<HistoryAnalysisSession>(
                                `${GAMES_URL}${entry.id}/analyses/${latest.id}/`
                            )
                            .then((r) => r.data)
                            .catch((error) => {
                                console.error(
                                    "Failed to load analysis session:",
                                    error
                                );
                                return null;
                            });
                    })
                );
                const models = await fetchModels();
                if (cancelled) return;

                const initialLanes: CompareLane[] = entries.map(
                    (entry, idx) => {
                        const latestSession = latestSessions[idx];
                        const config = latestSession
                            ? structuredClone(latestSession.analysis_config)
                            : structuredClone(
                                  configForGame(
                                      userSettings.analysis_config,
                                      entry.game_data,
                                      models
                                  )
                              );
                        const results = latestSession?.results ?? null;
                        const winrate = winrateFromResults(results);
                        return {
                            gameID: entry.id,
                            name: entry.name || `Board ${idx + 1}`,
                            color: compareColorAt(idx),
                            analysisData: results,
                            winrate,
                            analysisConfig: config,
                            draftAnalysisConfig: structuredClone(config),
                            loading: false,
                            loadedValue: null,
                        };
                    }
                );

                setGameData(firstGameData);
                setLanes(initialLanes);
                setCurrentMoveIndex(0);
                setActiveLaneIndex(0);
                setBootstrapped(true);
            } catch (error) {
                if (cancelled) return;
                console.error("Failed to load games for comparison:", error);
                const status = (error as { response?: { status?: number } })
                    .response?.status;
                toast.error(
                    status === 404
                        ? "Couldn't open the comparison: one of its games was deleted."
                        : `Couldn't open the comparison: ${getErrorMessage(error)}`
                );
                navigate("/games/", { replace: true });
            }
        };

        void load();
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gameIDsText]);

    const updateLane = (laneIndex: number, updates: Partial<CompareLane>) => {
        setLanes((prev) =>
            prev.map((lane, i) =>
                i === laneIndex ? { ...lane, ...updates } : lane
            )
        );
    };

    const moves = gameData?.moves ?? [];
    const boardSize = boardSizeOf(gameData);

    /**
     * The config a lane analyzes with: what its settings panel shows.
     * Unsaved edits are applied first.
     */
    const applyDraftConfig = (laneIndex: number): AnalysisConfig => {
        const lane = lanes[laneIndex];
        if (
            JSON.stringify(lane.analysisConfig) ===
            JSON.stringify(lane.draftAnalysisConfig)
        ) {
            return lane.analysisConfig;
        }
        const next = sanitizeAnalysisConfig(lane.draftAnalysisConfig);
        updateLane(laneIndex, {
            analysisConfig: next,
            draftAnalysisConfig: structuredClone(next),
        });
        return next;
    };

    /** Analyze one position. Throws on failure; the caller reports it. */
    const requestAnalysis = async (
        analysisConfig: AnalysisConfig,
        moveIndex: number,
        signal?: AbortSignal
    ): Promise<AnalysisResult> => {
        if (!gameData) throw new Error("No game loaded");
        const pastMoves = toGtpMoves(
            gameData.moves,
            moveIndex,
            gameData.setup_stones
        );
        const toPlay = sideToMove(
            gameData.moves,
            moveIndex,
            gameData.setup_stones
        );

        // Disable the prediction graph feature for better performance
        // Since the comparison page does not support prediction graph
        const configCopy = structuredClone(analysisConfig);
        configCopy.output.include_prediction_graphs = false;
        const request = buildAnalysisRequest(
            configCopy,
            pastMoves,
            toPlay,
            boardSize
        );
        const { data } = await postWithRateLimitRetry<AnalysisResult>(
            POST_ANALYSIS_URL,
            request,
            signal
        );
        return data;
    };

    const onGenerateWinrateForLane = async (laneIndex: number) => {
        const lane = lanes[laneIndex];
        if (!lane || !gameData) return;
        const config = applyDraftConfig(laneIndex);

        updateLane(laneIndex, {
            loading: true,
            loadedValue: null,
            loadingLabel: "Generating the win rate graph…",
        });

        const pastMoves = toGtpMoves(
            gameData.moves,
            gameData.moves.length,
            gameData.setup_stones
        );

        const request = buildWinrateRequest(pastMoves, config, boardSize);
        try {
            const { data } = await postWithRateLimitRetry<WinrateResult>(
                POST_WINRATE_URL,
                request
            );
            updateLane(laneIndex, {
                winrate: winrateByPosition(
                    data.winrate,
                    gameData.moves,
                    gameData.setup_stones
                ),
            });
        } catch (error) {
            toast.error(
                `Couldn't generate the win rate for "${lane.name}": ${getErrorMessage(error)}`
            );
            console.error(
                `Error generating winrate for lane "${lane.name}":`,
                error
            );
        } finally {
            updateLane(laneIndex, { loading: false, loadingLabel: null });
        }
    };

    const onAnalyzeCurrentMoveForLane = async (laneIndex: number) => {
        const lane = lanes[laneIndex];
        if (!lane || !gameData) return;
        const config = applyDraftConfig(laneIndex);

        updateLane(laneIndex, {
            loading: true,
            loadedValue: null,
            loadingLabel: `Analyzing move ${currentMoveIndex}…`,
        });

        let next = lane.analysisData;
        try {
            const result = await requestAnalysis(config, currentMoveIndex);
            next = withAnalysisAt(
                lane.analysisData,
                gameData.moves.length,
                currentMoveIndex,
                result
            );
        } catch (error) {
            toast.error(
                `Couldn't analyze move ${currentMoveIndex} for "${lane.name}": ${getErrorMessage(error)}`
            );
            console.error(`Error analyzing move ${currentMoveIndex}:`, error);
        }

        updateLane(laneIndex, {
            analysisData: next,
            loading: false,
            loadingLabel: null,
        });
    };

    const onAnalyzeAllMovesForLane = async (laneIndex: number) => {
        const lane = lanes[laneIndex];
        if (!lane || !gameData) return;
        const config = applyDraftConfig(laneIndex);
        const numMoves = gameData.moves.length;

        const controller = new AbortController();
        analyzeAllControllers.current.add(controller);
        updateLane(laneIndex, { loading: true, loadedValue: 0 });

        const outcome = await analyzeAllPositions({
            numMoves,
            existing: lane.analysisData,
            signal: controller.signal,
            analyze: (position) =>
                requestAnalysis(config, position, controller.signal),
            onProgress: (position) =>
                updateLane(laneIndex, {
                    loadedValue: (100 / (numMoves + 1)) * position,
                    loadingLabel: `Analyzing move ${position} of ${numMoves}`,
                }),
        });
        analyzeAllControllers.current.delete(controller);

        updateLane(laneIndex, {
            loadedValue: null,
            loadingLabel: null,
            analysisData: outcome.results,
            winrate: winrateFromResults(outcome.results),
            loading: false,
        });

        const message = analyzeAllMessage(outcome, numMoves);
        if (message) toast[message.level](`${lane.name}: ${message.text}`);

        // Like Analyze, keep a complete run with the lane's saved game.
        if (outcome.status === "done" && outcome.failed === 0) {
            try {
                await api.post(`${GAMES_URL}${lane.gameID}/analyses/`, {
                    analysis_config: config,
                    results: outcome.results,
                });
            } catch (error) {
                console.error("Failed to save analysis session:", error);
                toast.error(
                    `${lane.name}: the analysis finished but couldn't be saved.`
                );
            }
        }
    };

    const cancelAnalyzeAll = () =>
        analyzeAllControllers.current.forEach((c) => c.abort());

    const runForAllLanes = async (fn: (laneIndex: number) => Promise<void>) => {
        await Promise.all(lanes.map((_, idx) => fn(idx)));
    };

    const onGenerateWinrate = () => {
        if (runForAll) {
            void runForAllLanes(onGenerateWinrateForLane);
        } else {
            void onGenerateWinrateForLane(activeLaneIndex);
        }
    };

    const onAnalyzeCurrentMove = () => {
        if (runForAll) {
            void runForAllLanes(onAnalyzeCurrentMoveForLane);
        } else {
            void onAnalyzeCurrentMoveForLane(activeLaneIndex);
        }
    };

    const onAnalyzeAllMoves = () => {
        if (runForAll) {
            void runForAllLanes(onAnalyzeAllMovesForLane);
        } else {
            void onAnalyzeAllMovesForLane(activeLaneIndex);
        }
    };

    const setDraftAnalysisConfig = (
        laneIndex: number,
        config: AnalysisConfig
    ) => {
        updateLane(laneIndex, { draftAnalysisConfig: config });
    };

    const onResetAnalysisSettings = (laneIndex: number) => {
        const lane = lanes[laneIndex];
        if (!lane) return;
        updateLane(laneIndex, {
            draftAnalysisConfig: structuredClone(lane.analysisConfig),
        });
    };

    const onSaveAnalysisSettings = (laneIndex: number) => {
        const lane = lanes[laneIndex];
        if (!lane) return;
        const next = sanitizeAnalysisConfig(lane.draftAnalysisConfig);
        updateLane(laneIndex, {
            analysisConfig: next,
            draftAnalysisConfig: structuredClone(next),
        });
        toast.success(`Configuration updated for "${lane.name}"`);
    };

    const onMoveChange = (amount: number) => {
        const next = currentMoveIndex + amount;
        setCurrentMoveIndex(Math.max(0, Math.min(next, moves.length)));
    };

    const onPassMove = () => {
        gameBoardRef.current?.handlePassMove();
    };

    const overlays: AnalysisOverlay[] = useMemo(
        () =>
            lanes.map((lane) => ({
                analysisData: lane.analysisData,
                color: lane.color,
                label: lane.name,
            })),
        [lanes]
    );

    const sidebarLanes: CompareSidebarLane[] = useMemo(
        () =>
            lanes.map((lane) => ({
                name: lane.name,
                color: lane.color,
                analysisConfig: lane.analysisConfig,
                draftAnalysisConfig: lane.draftAnalysisConfig,
                loading: lane.loading,
                isDirty:
                    JSON.stringify(lane.analysisConfig) !==
                    JSON.stringify(lane.draftAnalysisConfig),
            })),
        [lanes]
    );

    const winrateSeries = useMemo(
        () =>
            lanes.map((lane) => ({
                label: lane.name,
                color: lane.color,
                data: lane.winrate,
            })),
        [lanes]
    );

    const legendItems = useMemo(
        () => lanes.map((lane) => ({ name: lane.name, color: lane.color })),
        [lanes]
    );

    const activeLane = lanes[activeLaneIndex];
    const isAnyLoading = lanes.some((l) => l.loading);
    // Show the progress of a lane that is actually running.
    const progressLane =
        activeLane?.loading && activeLane.loadedValue !== null
            ? activeLane
            : (lanes.find((l) => l.loading && l.loadedValue !== null) ??
              lanes.find((l) => l.loading));
    const aggregatedLoadedValue = progressLane?.loadedValue ?? null;

    useMoveKeys(bootstrapped && !isAnyLoading ? onMoveChange : null);

    const sidebarProps = {
        lanes: sidebarLanes,
        activeLaneIndex,
        setActiveLaneIndex,
        setDraftAnalysisConfig,
        onResetAnalysisSettings,
        onSaveAnalysisSettings,
        runForAll,
        setRunForAll,
        onGenerateWinrate,
        onAnalyzeCurrentMove,
        onAnalyzeAllMoves,
        maxMove: moves.length,
        currentMoveIndex,
        onMoveChange,
        onPassMove,
        winrateSeries,
        setCurrentMoveIndex: (move: number) => setCurrentMoveIndex(move),
        aiView,
        onAiViewChange: (updates: Partial<AiViewSettings>) =>
            setAiView((prev) => ({ ...prev, ...updates })),
        boardSize,
    };

    if (!bootstrapped || !gameData) {
        return (
            <Box
                sx={{
                    flex: 1,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    py: 8,
                }}
            >
                <Typography variant="body1" color="text.secondary">
                    Loading comparison...
                </Typography>
            </Box>
        );
    }

    return (
        <Box
            sx={{
                flex: 1,
                minWidth: 0,
                width: "100%",
                display: "flex",
                flexDirection: "column",
                gap: 2,
                py: 4,
                px: 2,
                boxSizing: "border-box",
            }}
        >
            <Stack
                direction="row"
                alignItems="center"
                justifyContent="center"
                position="relative"
                sx={{ mb: 1 }}
            >
                <Box sx={{ position: "absolute", left: 0 }}>
                    <Button
                        startIcon={<ArrowBackIcon />}
                        onClick={() =>
                            // Back to where the comparison was opened from,
                            // or Analyze when it was opened directly.
                            window.history.state?.idx > 0
                                ? navigate(-1)
                                : navigate("/analyze/")
                        }
                        sx={{ textTransform: "none" }}
                    >
                        Back
                    </Button>
                </Box>
                <Typography
                    variant="h4"
                    component="h1"
                    fontWeight={500}
                    textAlign="center"
                >
                    Compare
                </Typography>
                <Box
                    sx={{
                        position: "absolute",
                        right: 0,
                        display: { xs: "block", md: "none" },
                    }}
                >
                    <Tooltip title="Analysis settings" arrow>
                        <IconButton onClick={() => setSettingsDrawerOpen(true)}>
                            <TuneIcon />
                        </IconButton>
                    </Tooltip>
                </Box>
            </Stack>

            <CompareLegend items={legendItems} />

            <Box
                sx={{
                    width: "100%",
                    overflowX: "auto",
                    overflowY: "visible",
                    WebkitOverflowScrolling: "touch",
                }}
            >
                <Stack
                    direction={{ xs: "column", md: "row" }}
                    alignItems={{ xs: "stretch", md: "flex-start" }}
                    justifyContent="center"
                    gap={2}
                    sx={{
                        width: { xs: "100%", md: "max-content" },
                        mx: "auto",
                    }}
                >
                    <Box sx={{ width: BOARD_COLUMN_WIDTH }}>
                        <GameBoard
                            ref={(handle) => {
                                gameBoardRef.current = handle;
                            }}
                            gameData={gameData}
                            overlays={overlays}
                            isLoading={isAnyLoading}
                            loadedValue={aggregatedLoadedValue}
                            loadingLabel={progressLane?.loadingLabel}
                            onCancelLoading={
                                aggregatedLoadedValue !== null
                                    ? cancelAnalyzeAll
                                    : undefined
                            }
                            live={false}
                            analysisConfig={
                                activeLane?.analysisConfig ??
                                userSettings.analysis_config
                            }
                            source="file"
                            currentMoveIndex={currentMoveIndex}
                            setCurrentMoveIndex={setCurrentMoveIndex}
                            onSourceChange={() => {}}
                            onViewSample={() => {}}
                            onLive={() => {}}
                            onFileChange={() => {}}
                            showRecommendedMoves={aiView.showRecommendedMoves}
                        />
                        {aiView.showRecommendedMoves && (
                            <SearchCutShortNote
                                results={lanes.map((lane) => ({
                                    label: lane.name,
                                    result: lane.analysisData?.[
                                        currentMoveIndex
                                    ],
                                }))}
                            />
                        )}

                        {/* Mobile: shared controls + winrate below the board */}
                        <Box sx={{ display: { xs: "block", md: "none" } }}>
                            <Controls
                                maxMove={moves.length}
                                live={false}
                                currentMoveIndex={currentMoveIndex}
                                onMoveChange={onMoveChange}
                                onPassMove={onPassMove}
                                aiView={aiView}
                                onAiViewChange={(updates) =>
                                    setAiView((prev) => ({
                                        ...prev,
                                        ...updates,
                                    }))
                                }
                            />
                            {aiView.showWinrateGraph && (
                                <WinRate
                                    data={null}
                                    series={winrateSeries}
                                    setMove={setCurrentMoveIndex}
                                    currentMove={currentMoveIndex}
                                />
                            )}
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
                            pointerEvents: isAnyLoading ? "none" : "auto",
                            opacity: isAnyLoading ? 0.6 : 1,
                            filter: isAnyLoading ? "brightness(0.8)" : "none",
                            cursor: isAnyLoading ? "not-allowed" : "auto",
                        }}
                    >
                        <CompareSidebar {...sidebarProps} />
                    </Paper>
                </Stack>
            </Box>

            {/* Mobile-only: analysis settings bottom drawer */}
            <SwipeableDrawer
                anchor="bottom"
                open={settingsDrawerOpen}
                onOpen={() => setSettingsDrawerOpen(true)}
                onClose={() => setSettingsDrawerOpen(false)}
                disableSwipeToOpen
                sx={{ display: { xs: "block", md: "none" } }}
                slotProps={{
                    paper: {
                        sx: {
                            maxHeight: "85vh",
                            borderRadius: "16px 16px 0 0",
                            display: "flex",
                            flexDirection: "column",
                        },
                    },
                }}
            >
                <Box
                    sx={{
                        width: 40,
                        height: 4,
                        bgcolor: "divider",
                        borderRadius: 2,
                        mx: "auto",
                        mt: 1.5,
                        mb: 1,
                        flexShrink: 0,
                    }}
                />
                <CompareSidebar {...sidebarProps} />
            </SwipeableDrawer>
        </Box>
    );
};

export default Compare;
