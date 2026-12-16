import { postWithRateLimitRetry } from "@/api";
import AnalysisActionButtons from "@/components/board/AnalysisActionButtons";
import Game from "@/components/board/Game";
import { type GameBoardHandle } from "@/components/board/GameBoard";
import AnalysisConfigFields from "@/components/settings/AnalysisConfigFields";
import {
    POST_ANALYSIS_URL,
    POST_WINRATE_URL,
    SGF_SAMPLE,
    SGF_SAMPLE_GAME_DATA,
} from "@/constants";
import { useSettings } from "@/contexts/SettingsContext";
import usePageTitle from "@/hooks/usePageTitle";
import {
    type AnalysisConfig,
    type AnalysisResult,
    type GameData,
    type GameState,
    WinrateResult,
} from "@/types/game";
import {
    winrateByPosition,
    winrateFromResults,
    withAnalysisAt,
} from "@/utils/analysis";
import { sanitizeAnalysisConfig } from "@/utils/analysisConfig";
import { defaultBoard as createDefaultBoard } from "@/utils/board";
import {
    buildAnalysisRequest,
    buildWinrateRequest,
} from "@/utils/buildAnalysisRequest";
import { getErrorMessage } from "@/utils/errorFormatting";
import { sideToMove, toGtpMoves } from "@/utils/moves";
import Box from "@mui/material/Box";
import SwipeableDrawer from "@mui/material/SwipeableDrawer";
import Typography from "@mui/material/Typography";
import { useCallback, useRef, useState } from "react";
import { toast } from "react-toastify";

const defaultBoard = (analysisConfig: AnalysisConfig): GameState => ({
    ...createDefaultBoard(analysisConfig),
    name: "Ke Jie v.s. AlphaGo Game 1",
    sgfContent: SGF_SAMPLE,
    gameData: SGF_SAMPLE_GAME_DATA as GameData,
    source: "sample",
});

const Demo = () => {
    usePageTitle("Demo");

    const { userSettings } = useSettings();

    const gameBoardRefs = useRef<Record<number, GameBoardHandle | null>>({});

    const [settingsDrawerOpen, setSettingsDrawerOpen] = useState(false);
    const [currentSettingsIndex, setCurrentSettingsIndex] = useState<number>(0);
    const [games, setGames] = useState<GameState[]>([
        defaultBoard(userSettings.analysis_config),
    ]);

    const handleBoardPassMove = useCallback((boardIndex: number) => {
        gameBoardRefs.current[boardIndex]?.handlePassMove();
    }, []);

    const updateGame = (index: number, updates: Partial<GameState>) => {
        setGames((prev) =>
            prev.map((board, i) =>
                i === index ? { ...board, ...updates } : board
            )
        );
    };

    const analyzeMove = useCallback(
        async (gameIndex: number, moveIndex: number) => {
            const gameData = games[gameIndex].gameData;
            const analysisConfig = games[gameIndex].analysisConfig;
            if (!gameData || !analysisConfig) return null;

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

            const request = buildAnalysisRequest(
                analysisConfig,
                pastMoves,
                toPlay
            );
            try {
                const { data } = await postWithRateLimitRetry<AnalysisResult>(
                    POST_ANALYSIS_URL,
                    request
                );
                return data;
            } catch (error) {
                toast.error(
                    `Error analyzing move ${moveIndex + 1}: ${getErrorMessage(error)}`
                );
                console.error(`Error analyzing move ${moveIndex + 1}:`, error);
            }
            return null;
        },
        [games]
    );

    const onGenerateWinrate = useCallback(
        async (gameIndex: number) => {
            const gameData = games[gameIndex].gameData;
            const config = games[gameIndex].analysisConfig;
            if (!gameData || !config) return;

            updateGame(gameIndex, { loading: true, loadedValue: null });

            const pastMoves = toGtpMoves(
                gameData.moves,
                gameData.moves.length,
                gameData.setup_stones
            );

            const request = buildWinrateRequest(pastMoves, config);
            try {
                const { data } = await postWithRateLimitRetry<WinrateResult>(
                    POST_WINRATE_URL,
                    request
                );
                updateGame(gameIndex, {
                    winrate: winrateByPosition(
                        data.winrate,
                        gameData.moves,
                        gameData.setup_stones
                    ),
                });
            } catch (error) {
                toast.error(
                    `Error generating winrate: ${getErrorMessage(error)}`
                );
                console.error(`Error generating winrate:`, error);
            } finally {
                updateGame(gameIndex, { loading: false });
            }
        },
        [games]
    );

    const onAnalyzeCurrentMove = useCallback(
        async (gameIndex: number) => {
            const gameData = games[gameIndex].gameData;
            const analysisConfig = games[gameIndex].analysisConfig;
            const currentMove = games[gameIndex].currentMoveIndex;
            if (!gameData || !analysisConfig || currentMove === null) return;

            updateGame(gameIndex, { loading: true, loadedValue: null });

            const result = await analyzeMove(gameIndex, currentMove);
            const numMoves = gameData.moves.length;
            setGames((prev) =>
                prev.map((board, i) =>
                    i === gameIndex
                        ? {
                              ...board,
                              analysisData: withAnalysisAt(
                                  board.analysisData,
                                  numMoves,
                                  currentMove,
                                  result
                              ),
                              loading: false,
                          }
                        : board
                )
            );
        },
        [games, analyzeMove]
    );

    const onAnalyzeAllMoves = useCallback(
        async (gameIndex: number) => {
            const gameData = games[gameIndex].gameData;
            const analysisConfig = games[gameIndex].analysisConfig;
            if (!gameData || !analysisConfig) return;

            updateGame(gameIndex, { loading: true, loadedValue: null });

            const denom = Math.max(gameData.moves.length, 1);
            // Keep a null slot for failed positions so index i stays "after
            // move i"; compacting would shift every later result.
            const analysisResults: (AnalysisResult | null)[] = [];
            for (let i = 0; i <= gameData.moves.length; i++) {
                analysisResults.push(await analyzeMove(gameIndex, i));
                updateGame(gameIndex, {
                    loadedValue: (100 / denom) * i,
                });
            }
            updateGame(gameIndex, { loadedValue: null });
            updateGame(gameIndex, { analysisData: analysisResults });
            updateGame(gameIndex, {
                winrate: winrateFromResults(analysisResults),
            });
            updateGame(gameIndex, { loading: false });
        },
        [analyzeMove, games]
    );

    const onResetAnalysisSettings = (gameIndex: number) => {
        updateGame(gameIndex, {
            draftAnalysisConfig: games[gameIndex].analysisConfig,
        });
    };

    const onSaveAnalysisSettings = (gameIndex: number) => {
        const next = sanitizeAnalysisConfig(
            games[gameIndex].draftAnalysisConfig
        );
        updateGame(gameIndex, {
            analysisConfig: next,
            draftAnalysisConfig: structuredClone(next),
        });
        toast.success("Configuration updated");
    };

    const analysisConfigIsDirty = (gameIndex: number) => {
        return (
            JSON.stringify(games[gameIndex].analysisConfig) !==
            JSON.stringify(games[gameIndex].draftAnalysisConfig)
        );
    };

    return (
        <Box
            sx={{
                flex: 1,
                minWidth: 0,
                width: "100%",
                display: "flex",
                flexDirection: "column",
                alignItems: "stretch",
                gap: 4,
                py: 4,
                px: 2,
                boxSizing: "border-box",
            }}
        >
            <Box
                sx={{
                    width: "100%",
                    overflowX: "auto",
                    overflowY: "visible",
                    WebkitOverflowScrolling: "touch",
                }}
            >
                <Box
                    sx={{
                        width: { xs: "100%", md: "max-content" },
                        minWidth: "100%",
                        boxSizing: "border-box",
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                        alignItems: "center",
                    }}
                >
                    {games.map((game, gameIndex) => (
                        <Game
                            key={gameIndex}
                            gameIndex={gameIndex}
                            gameState={game}
                            updateGame={(update: Partial<GameState>) =>
                                updateGame(gameIndex, update)
                            }
                            onGenerateWinrate={() =>
                                onGenerateWinrate(gameIndex)
                            }
                            onAnalyzeCurrentMove={() =>
                                onAnalyzeCurrentMove(gameIndex)
                            }
                            onAnalyzeAllMoves={() =>
                                onAnalyzeAllMoves(gameIndex)
                            }
                            handleBoardPassMove={() =>
                                handleBoardPassMove(gameIndex)
                            }
                            setCurrentSettingsIndex={setCurrentSettingsIndex}
                            setSettingsDrawerOpen={setSettingsDrawerOpen}
                            onSaveAnalysisSettings={() =>
                                onSaveAnalysisSettings(gameIndex)
                            }
                            onResetAnalysisSettings={() =>
                                onResetAnalysisSettings(gameIndex)
                            }
                            analysisConfigIsDirty={analysisConfigIsDirty(
                                gameIndex
                            )}
                            gameBoardRefs={gameBoardRefs}
                            numGames={games.length}
                        />
                    ))}
                </Box>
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
                            maxHeight: "80vh",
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
                <Box
                    sx={{
                        px: 2,
                        pt: 1,
                        pb: 1,
                        borderBottom: 1,
                        borderColor: "divider",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexShrink: 0,
                    }}
                >
                    <Typography variant="h6" component="h2">
                        Analysis settings
                    </Typography>
                </Box>
                <Box
                    sx={{
                        flex: 1,
                        overflow: "auto",
                        px: 2,
                        py: 2,
                        scrollbarWidth: "thin",
                    }}
                >
                    {games[currentSettingsIndex] && (
                        <AnalysisConfigFields
                            analysisConfig={
                                games[currentSettingsIndex].draftAnalysisConfig
                            }
                            setAnalysisConfig={(config: AnalysisConfig) =>
                                updateGame(currentSettingsIndex, {
                                    draftAnalysisConfig: config,
                                })
                            }
                        />
                    )}
                </Box>
                <AnalysisActionButtons
                    isDirty={analysisConfigIsDirty(currentSettingsIndex)}
                    disabled={games[currentSettingsIndex].gameData === null}
                    onReset={() =>
                        onResetAnalysisSettings(currentSettingsIndex)
                    }
                    onSave={() => onSaveAnalysisSettings(currentSettingsIndex)}
                    onGenerateWinrate={() =>
                        onGenerateWinrate(currentSettingsIndex)
                    }
                    onAnalyzeCurrentMove={() =>
                        onAnalyzeCurrentMove(currentSettingsIndex)
                    }
                    onAnalyzeAllMoves={() =>
                        onAnalyzeAllMoves(currentSettingsIndex)
                    }
                />
            </SwipeableDrawer>
        </Box>
    );
};

export default Demo;
