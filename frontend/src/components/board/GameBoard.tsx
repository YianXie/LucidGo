import { postWithRateLimitRetry } from "@/api";
import board_bg from "@/assets/images/board/board-bg.webp";
import placeStoneSoundInstance from "@/assets/sounds/placeStoneSoundInstance";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import Upload from "@/components/common/Upload";
import {
    BOARD_SIZE,
    GTP_LETTERS,
    POST_ANALYSIS_URL,
    STAR_POINTS,
    SUPPORTED_BOARD_SIZES,
} from "@/constants";
import {
    type AnalysisConfig,
    type AnalysisResult,
    type GameData,
    type GameMove,
    type GameSource,
    isValidMove,
} from "@/types/game";
import { type AIMoveResult, parseAIMoveReply } from "@/utils/aiMove";
import { boardSizeOf } from "@/utils/board";
import { boardGeometry } from "@/utils/boardGeometry";
import { buildAIMoveRequest } from "@/utils/buildAnalysisRequest";
import { getContrastColor } from "@/utils/compareColors";
import {
    isGtpPass,
    parseGtpBoardPoint,
    toGTPFormat,
} from "@/utils/coordinates";
import { getErrorMessage } from "@/utils/errorFormatting";
import { sideToMove, toGtpMoves } from "@/utils/moves";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import Board from "@sabaki/go-board";
import {
    forwardRef,
    useCallback,
    useEffect,
    useImperativeHandle,
    useRef,
    useState,
} from "react";
import { toast } from "react-toastify";

export type GameBoardHandle = {
    handlePassMove: () => void;
};

type TopMoveEntry = AnalysisResult["top_moves"][number];

export type AnalysisOverlay = {
    analysisData: (AnalysisResult | null)[] | null;
    color: string;
    label?: string;
};

type GameBoardProps = {
    gameData: GameData | null;
    overlays: AnalysisOverlay[];
    isLoading: boolean;
    loadedValue: number | null;
    live: boolean;
    analysisConfig: AnalysisConfig;
    source: GameSource;
    currentMoveIndex: number | null;
    setCurrentMoveIndex: (move: number) => void;
    onSourceChange: (source: GameSource) => void;
    onViewSample: () => void;
    /** The board size for the sample and Play with AI, before a game starts. */
    newGameSize?: number;
    onNewGameSizeChange?: (size: number) => void;
    /** Start a game against the AI, playing the given colour. */
    onLive: (userColor: "B" | "W") => void;
    onFileChange: (file: File | null | undefined) => void;
    showRecommendedMoves?: boolean;
    /** Shade KataGo's territory estimate (single-overlay boards only). */
    showTerritory?: boolean;
    /** Called with the full move list whenever a move is played in live mode. */
    onMovesChange?: (moves: GameMove[]) => void;
    /** The colour the user plays in live mode (default Black). */
    userColor?: "B" | "W";
    /**
     * A live game ended: by resignation (`winner` is "b" or "w") or two
     * passes (`winner` is null, the game is not scored).
     */
    onLiveGameEnd?: (winner: "b" | "w" | null, moves: GameMove[]) => void;
    /** What the loading overlay says, e.g. "Analyzing move 12 of 200". */
    loadingLabel?: string | null;
    /** Shows a Cancel button on the loading overlay. */
    onCancelLoading?: () => void;
    /**
     * A top move (index into top_moves) to show on the board with its
     * follow-up line, e.g. the row selected in the top-moves table.
     */
    previewTopMoveIndex?: number | null;
    /** In review mode, clicking a point tries a move there (default true). */
    allowVariations?: boolean;
};

const NO_SETUP_STONES: GameMove[] = [];

const formatSuggestedMoveWinrate = (
    winrate: { black: number; white: number },
    sideToMove: "B" | "W"
): string => {
    const pct = sideToMove === "B" ? winrate.black : winrate.white;
    return `${pct.toFixed(1)}%`;
};

/** A score lead (positive = Black ahead) from the side to move's view. */
const formatScoreLead = (lead: number, sideToMove: "B" | "W"): string => {
    const own = sideToMove === "B" ? lead : -lead;
    return `${own >= 0 ? "+" : ""}${own.toFixed(1)}`;
};

const GameBoard = forwardRef<GameBoardHandle, GameBoardProps>(
    function GameBoard(
        {
            gameData,
            overlays,
            isLoading,
            loadedValue,
            live,
            analysisConfig,
            source,
            currentMoveIndex,
            setCurrentMoveIndex,
            onSourceChange,
            onViewSample,
            newGameSize = BOARD_SIZE,
            onNewGameSizeChange,
            onLive,
            onFileChange,
            showRecommendedMoves = true,
            showTerritory = true,
            onMovesChange,
            userColor = "B",
            onLiveGameEnd,
            loadingLabel,
            onCancelLoading,
            previewTopMoveIndex = null,
            allowVariations = true,
        },
        ref
    ) {
        const boardSize = gameData ? boardSizeOf(gameData) : newGameSize;
        const canvasSize = 800;
        const {
            padding,
            margin,
            stoneRadius,
            toCanvas: boardToCanvasCoords,
            toBoard: canvasToBoardCoords,
        } = boardGeometry(boardSize, canvasSize);
        const starRadius = 5;
        const coordsOffset = 25;
        // Text on the suggested moves grows with the stones, but not as fast.
        const labelScale = Math.min(
            1.45,
            stoneRadius / boardGeometry(BOARD_SIZE, canvasSize).stoneRadius
        );

        const gameRef = useRef(Board.fromDimensions(boardSize));
        const toPlayRef = useRef<"B" | "W">("B");

        const canvasRef = useRef<HTMLCanvasElement>(null);
        const [boardImageData, setBoardImageData] = useState<ImageData | null>(
            null
        );
        const [toPlay, setToPlay] = useState<"B" | "W">("B");
        toPlayRef.current = toPlay;
        const [moves, setMoves] = useState<GameMove[]>(gameData?.moves ?? []);
        const movesRef = useRef(moves);
        movesRef.current = moves;

        const hoverRef = useRef<(event: MouseEvent) => void>(() => {});
        const clickRef = useRef<(event: MouseEvent) => void>(() => {});
        const hoveredTopMoveIdxRef = useRef<number | null>(null);
        const analysisHoverRef = useRef<(event: MouseEvent) => void>(() => {});
        const analysisLeaveRef = useRef<() => void>(() => {});
        const reviewClickRef = useRef<(event: MouseEvent) => void>(() => {});
        const reviewContextMenuRef = useRef<(event: MouseEvent) => void>(
            () => {}
        );
        /** The legal point under the pointer in review mode, if any. */
        const ghostRef = useRef<[number, number] | null>(null);

        /**
         * Moves the user is trying out from the current position. They are
         * only shown on this board: the game itself is unchanged, and they
         * are dropped when the position changes.
         */
        const [variation, setVariation] = useState<
            [string, [number, number]][]
        >([]);
        /** Move number (1…N) of each variation stone, keyed "row,col". */
        const variationNumbersRef = useRef(new Map<string, number>());

        // Live play against the AI.
        const [aiThinking, setAiThinking] = useState(false);
        const aiThinkingRef = useRef(false);
        aiThinkingRef.current = aiThinking;
        /** Bumped whenever a pending AI reply must be ignored. */
        const liveGenerationRef = useRef(0);
        const [resignOpen, setResignOpen] = useState(false);

        useEffect(() => {
            if (!gameData) return;
            setMoves(gameData.moves ?? []);
        }, [gameData]);

        const replayMoves = live ? moves : (gameData?.moves ?? []);
        const setupStones = gameData?.setup_stones ?? NO_SETUP_STONES;

        const onMoveChange = useCallback(
            (amount: number) => {
                const next = (currentMoveIndex ?? 0) + amount;
                setCurrentMoveIndex(Math.max(0, Math.min(next, moves.length)));
            },
            [currentMoveIndex, moves.length, setCurrentMoveIndex]
        );

        const AIColor = userColor === "B" ? ("W" as const) : ("B" as const);

        // A variation belongs to one position: leaving it ends the variation.
        const gameMoves = gameData?.moves;
        useEffect(() => {
            setVariation((prev) => (prev.length > 0 ? [] : prev));
        }, [currentMoveIndex, gameMoves, live]);

        useEffect(() => {
            if (variation.length === 0) return;
            const onKeyDown = (event: KeyboardEvent) => {
                if (event.key === "Escape") setVariation([]);
            };
            window.addEventListener("keydown", onKeyDown);
            return () => window.removeEventListener("keydown", onKeyDown);
        }, [variation.length]);

        useEffect(() => {
            gameRef.current = Board.fromDimensions(boardSize);
            const canvas = canvasRef.current;
            if (!canvas) return;

            const canvasContext = canvas.getContext("2d", {
                willReadFrequently: true,
            });
            if (!canvasContext) return;

            const devicePixelRatio = window.devicePixelRatio || 1;
            canvas.width = canvasSize * devicePixelRatio;
            canvas.height = canvasSize * devicePixelRatio;
            canvasContext.scale(devicePixelRatio, devicePixelRatio);

            const boardBackgroundImage = new Image();
            boardBackgroundImage.src = board_bg;

            boardBackgroundImage.onload = () => {
                canvasContext.drawImage(
                    boardBackgroundImage,
                    0,
                    0,
                    canvasSize,
                    canvasSize
                );
                drawBoard(canvasContext);
                drawCoords(canvasContext);
                setBoardImageData(
                    canvasContext.getImageData(
                        0,
                        0,
                        canvasSize * devicePixelRatio,
                        canvasSize * devicePixelRatio
                    )
                );
            };
            // A board of another size must not be drawn over by this one.
            return () => {
                boardBackgroundImage.onload = null;
            };
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [boardSize]);

        useEffect(() => {
            hoveredTopMoveIdxRef.current = null;
            const cm = currentMoveIndex ?? 0;
            let g = Board.fromDimensions(boardSize);
            for (const stone of setupStones) {
                if (!isValidMove(stone)) continue;
                const [color, [row, col]] = stone;
                g.set([row, col], color.toUpperCase() === "B" ? 1 : -1);
            }
            for (let i = 0; i < Math.min(cm, replayMoves.length); i++) {
                const move = replayMoves[i];
                if (!move || !isValidMove(move)) continue;

                const [color, [row, col]] = move;
                const sign = color.toUpperCase() === "B" ? 1 : -1;
                const check = g.analyzeMove(sign, [row, col]);
                if (!check.suicide && !check.ko && !check.overwrite) {
                    g = g.makeMove(sign, [row, col]);
                }
            }
            const numbers = new Map<string, number>();
            let lastVariationColor: string | null = null;
            variation.forEach((move, index) => {
                const [color, [row, col]] = move;
                const sign = color.toUpperCase() === "B" ? 1 : -1;
                const check = g.analyzeMove(sign, [row, col]);
                if (check.suicide || check.ko || check.overwrite) return;
                g = g.makeMove(sign, [row, col]);
                numbers.set(`${row},${col}`, index + 1);
                lastVariationColor = color.toUpperCase();
            });
            variationNumbersRef.current = numbers;
            ghostRef.current = null;
            gameRef.current = g;

            setToPlay(
                lastVariationColor
                    ? lastVariationColor === "B"
                        ? "W"
                        : "B"
                    : sideToMove(replayMoves, cm, setupStones)
            );

            if (!canvasRef.current) return;
            const canvasContext = canvasRef.current.getContext("2d");
            redrawBoardAndStones(canvasContext);
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [
            currentMoveIndex,
            replayMoves,
            boardSize,
            boardImageData,
            overlays,
            showRecommendedMoves,
            showTerritory,
            variation,
            previewTopMoveIndex,
        ]);

        useEffect(() => {
            if (!live) return;
            const canvas = canvasRef.current;
            if (!canvas) return;
            const onMove = (e: MouseEvent) => hoverRef.current(e);
            const onClick = (e: MouseEvent) => clickRef.current(e);
            canvas.addEventListener("mousemove", onMove);
            canvas.addEventListener("click", onClick);

            return () => {
                canvas.removeEventListener("mousemove", onMove);
                canvas.removeEventListener("click", onClick);
            };
        }, [live]);

        useEffect(() => {
            if (live || !gameData) return;

            const handleWheel = (event: WheelEvent) => {
                // Read the modifier from the event itself; tracking it via
                // keydown/keyup got stuck "on" after releasing other keys.
                if (!event.ctrlKey && !event.metaKey) return;
                event.preventDefault();
                if (event.deltaY > 0) onMoveChange(1);
                else if (event.deltaY < 0) onMoveChange(-1);
            };

            const canvas = canvasRef.current;
            canvas?.addEventListener("wheel", handleWheel, { passive: false });

            return () => {
                canvas?.removeEventListener("wheel", handleWheel);
            };
        }, [live, gameData, onMoveChange]);

        useEffect(() => {
            if (live || !gameData) return;

            const handleClick = (event: MouseEvent) =>
                reviewClickRef.current(event);
            const handleContextMenu = (event: MouseEvent) =>
                reviewContextMenuRef.current(event);

            const canvas = canvasRef.current;
            canvas?.addEventListener("click", handleClick, { passive: false });
            canvas?.addEventListener("contextmenu", handleContextMenu, {
                passive: false,
            });

            return () => {
                canvas?.removeEventListener("click", handleClick);
                canvas?.removeEventListener("contextmenu", handleContextMenu);
            };
        }, [live, gameData, onMoveChange]);

        useEffect(() => {
            if (showRecommendedMoves) return;
            hoveredTopMoveIdxRef.current = null;
            if (!canvasRef.current) return;
            const canvasContext = canvasRef.current.getContext("2d");
            redrawBoardAndStones(canvasContext);
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [showRecommendedMoves]);

        useEffect(() => {
            if (live) return;
            const canvas = canvasRef.current;
            if (!canvas) return;
            const onMove = (e: MouseEvent) => analysisHoverRef.current(e);
            const onLeave = () => analysisLeaveRef.current();
            canvas.addEventListener("mousemove", onMove);
            canvas.addEventListener("mouseleave", onLeave);
            return () => {
                canvas.removeEventListener("mousemove", onMove);
                canvas.removeEventListener("mouseleave", onLeave);
            };
        }, [live]);

        const clientToCanvasCoords = (x: number, y: number) => {
            if (!canvasRef.current) return [null, null] as const;

            const bounds = canvasRef.current.getBoundingClientRect();
            // Scale from rendered CSS pixels back to logical canvas pixels
            const scale = canvasSize / bounds.width;
            const canvasX = (x - bounds.left) * scale;
            const canvasY = (y - bounds.top) * scale;

            return [canvasX, canvasY] as const;
        };

        /** Returns the index (into top_moves) of whichever top-move stone the
         *  given canvas coords are hovering over, or null if none. Only operates
         *  on single-overlay mode since prediction graphs are per-overlay. */
        const getTopMoveAtCoords = (
            canvasX: number,
            canvasY: number
        ): number | null => {
            if (!showRecommendedMoves) return null;
            if (overlays.length !== 1) return null;
            const analysisIndex = currentMoveIndex ?? 0;
            const slice = overlays[0].analysisData?.[analysisIndex];
            if (!slice?.top_moves?.length) return null;
            if (!slice.stats?.prediction_graphs?.length) return null;

            for (const [index, topMove] of slice.top_moves.entries()) {
                if (index >= slice.stats.prediction_graphs.length) continue;
                const pt = parseGtpBoardPoint(topMove.move, boardSize);
                if (!pt) continue;
                const [row, col] = pt;
                const [cx, cy] = boardToCanvasCoords(row, col);
                if (Math.hypot(canvasX - cx, canvasY - cy) <= stoneRadius) {
                    return index;
                }
            }
            return null;
        };

        const drawBoard = (canvasContext: CanvasRenderingContext2D) => {
            for (let i = 0; i < boardSize; i++) {
                if (i === 0 || i === boardSize - 1) {
                    canvasContext.lineWidth = 1.25;
                } else {
                    canvasContext.lineWidth = 0.75;
                }

                canvasContext.beginPath();
                canvasContext.moveTo(padding + margin * i, padding);
                canvasContext.lineTo(
                    padding + margin * i,
                    canvasSize - padding
                );

                canvasContext.moveTo(padding, padding + margin * i);
                canvasContext.lineTo(
                    canvasSize - padding,
                    padding + margin * i
                );

                canvasContext.stroke();
                canvasContext.closePath();
            }

            // Stones drawn earlier may have left another colour.
            canvasContext.fillStyle = "black";
            for (const [row, col] of STAR_POINTS[boardSize] ?? []) {
                const [x, y] = boardToCanvasCoords(row, col);
                canvasContext.beginPath();
                canvasContext.arc(x, y, starRadius, 0, 2 * Math.PI);
                canvasContext.fill();
            }
        };

        const drawCoords = (canvasContext: CanvasRenderingContext2D) => {
            canvasContext.font = "15px Arial";
            canvasContext.textBaseline = "middle";
            canvasContext.textAlign = "center";
            canvasContext.fillStyle = "black";

            for (let i = 0; i < boardSize; i++) {
                canvasContext.fillText(
                    GTP_LETTERS[i],
                    padding + margin * i,
                    canvasSize - coordsOffset
                );
                canvasContext.fillText(
                    GTP_LETTERS[i],
                    padding + margin * i,
                    coordsOffset
                );

                canvasContext.fillText(
                    String(i + 1),
                    canvasSize - coordsOffset,
                    canvasSize - padding - margin * i
                );
                canvasContext.fillText(
                    String(i + 1),
                    coordsOffset,
                    canvasSize - padding - margin * i
                );
            }
        };

        const tryPlayMove = (move: [string, [number, number]]): boolean => {
            const [color, [row, col]] = move;
            const sign = color.toUpperCase() === "B" ? 1 : -1;
            const g = gameRef.current;
            const check = g.analyzeMove(sign, [row, col]);
            if (!check.suicide && !check.ko && !check.overwrite) {
                gameRef.current = g.makeMove(sign, [row, col]);
                const nextMoves = [...movesRef.current, move];
                movesRef.current = nextMoves;
                setMoves(nextMoves);
                onMovesChange?.(nextMoves);
                setCurrentMoveIndex(nextMoves.length);

                placeStoneSoundInstance.currentTime = 0;
                void placeStoneSoundInstance.play();

                if (color === userColor) {
                    requestAIMove(nextMoves);
                }
                return true;
            }
            console.error("Invalid move:", move);
            return false;
        };

        const setLiveMoves = (nextMoves: GameMove[]) => {
            movesRef.current = nextMoves;
            setMoves(nextMoves);
            onMovesChange?.(nextMoves);
            setCurrentMoveIndex(nextMoves.length);
        };

        /** Ask the AI for its reply. If it can't give a legal one, undo the
         *  player's last move so the turn returns to them instead of the
         *  board waiting forever on White. */
        const requestAIMove = (movesForRequest: GameMove[]) => {
            const generation = ++liveGenerationRef.current;
            setAiThinking(true);
            void getAIMove(movesForRequest).then((result) => {
                // The game ended, or the move was taken back, meanwhile.
                if (generation !== liveGenerationRef.current) return;
                setAiThinking(false);
                if (result.kind === "move" && tryPlayMove(result.move)) return;
                if (result.kind === "pass") {
                    const previous =
                        movesRef.current[movesRef.current.length - 1];
                    const nextMoves: GameMove[] = [
                        ...movesRef.current,
                        [AIColor, null],
                    ];
                    setLiveMoves(nextMoves);
                    if (previous && previous[1] === null) {
                        endLiveGame(null, nextMoves);
                    } else {
                        toast.info(
                            "The AI passed. Pass too to end the game, or keep playing."
                        );
                    }
                    return;
                }
                if (result.kind === "resign") {
                    endLiveGame(
                        userColor === "B" ? "b" : "w",
                        movesRef.current
                    );
                    return;
                }
                setLiveMoves(movesRef.current.slice(0, -1));
                const reason =
                    result.kind === "error" && result.message
                        ? ` (${result.message})`
                        : "";
                toast.error(
                    `The AI couldn't respond${reason}, so your last move was undone. Please try again.`
                );
            });
        };

        /** Stop live play and hand the finished game to the parent. */
        const endLiveGame = (
            winner: "b" | "w" | null,
            finalMoves: GameMove[]
        ) => {
            liveGenerationRef.current++;
            setAiThinking(false);
            onLiveGameEnd?.(winner, finalMoves);
        };

        /** Take back the user's last move, and the AI's reply to it. */
        const handleUndo = () => {
            if (aiThinkingRef.current) return;
            const next = [...movesRef.current];
            if (next[next.length - 1]?.[0].toUpperCase() === AIColor)
                next.pop();
            if (next[next.length - 1]?.[0].toUpperCase() !== userColor) return;
            next.pop();
            setLiveMoves(next);
        };

        const canUndo =
            !aiThinking &&
            moves.some(([color]) => color.toUpperCase() === userColor);

        // Playing White: the AI opens the game.
        useEffect(() => {
            if (
                live &&
                userColor === "W" &&
                movesRef.current.length === 0 &&
                !aiThinkingRef.current
            ) {
                requestAIMove([]);
            }
            // A reply that arrives after live play stopped is ignored.
            const generation = liveGenerationRef;
            return () => {
                generation.current++;
            };
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, [live, userColor]);

        const drawSingleOverlay = (
            canvasContext: CanvasRenderingContext2D,
            overlay: AnalysisOverlay,
            sideToMove: "B" | "W"
        ) => {
            const analysisIndex = currentMoveIndex ?? 0;
            const slice = overlay.analysisData?.[analysisIndex];
            if (!slice?.top_moves?.length) return;

            // Keep each move's rank from LucidTree: a pass is shown beside the
            // board (see passSuggestions), so it must not promote the next
            // move to the top-choice shading.
            const ordered = slice.top_moves
                .map((entry, index) => {
                    const pt = parseGtpBoardPoint(entry.move, boardSize);
                    return pt ? { entry, index, row: pt[0], col: pt[1] } : null;
                })
                .filter(
                    (
                        x
                    ): x is {
                        entry: TopMoveEntry;
                        index: number;
                        row: number;
                        col: number;
                    } => x !== null
                );

            const board = gameRef.current;
            for (const { entry, index, row, col } of ordered) {
                const sign = board.get([row, col]);
                if (sign !== 0 && sign != null) continue;

                // Teal, so suggestions never look like the last-move marker;
                // the best move is solid and the rest fade with rank.
                const fill = `rgba(0, 137, 123, ${index === 0 ? 0.95 : Math.max(0.45, 0.85 - index * 0.1)})`;
                const [cx, cy] = boardToCanvasCoords(row, col);
                canvasContext.beginPath();
                canvasContext.arc(cx, cy, stoneRadius - 2, 0, 2 * Math.PI);
                canvasContext.fillStyle = fill;
                canvasContext.fill();
                if (index === 0) {
                    canvasContext.lineWidth = 2;
                    canvasContext.strokeStyle = "#fff";
                    canvasContext.stroke();
                }
                drawRankBadge(canvasContext, cx, cy, index + 1);

                // Win rate, plus KataGo's score lead beneath it when known.
                const lines: { text: string; size: number }[] = [];
                if (entry.winrate != null) {
                    lines.push({
                        text: formatSuggestedMoveWinrate(
                            entry.winrate,
                            sideToMove
                        ),
                        size: 11 * labelScale,
                    });
                }
                if (typeof entry.score_lead === "number") {
                    lines.push({
                        text: formatScoreLead(entry.score_lead, sideToMove),
                        size: 9 * labelScale,
                    });
                }
                const lineGap = 11 * labelScale;
                lines.forEach(({ text, size }, i) => {
                    const y = cy + (i - (lines.length - 1) / 2) * lineGap;
                    canvasContext.font = `bold ${size}px Arial`;
                    canvasContext.textBaseline = "middle";
                    canvasContext.textAlign = "center";
                    canvasContext.lineWidth = 3;
                    canvasContext.strokeStyle = "rgba(0,0,0,0.65)";
                    canvasContext.strokeText(text, cx, y);
                    canvasContext.fillStyle = "#fff";
                    canvasContext.fillText(text, cx, y);
                });
            }
        };

        /** The move's rank (1 = best) in a small badge at its top right,
         *  so the order doesn't rely on colour alone. */
        const drawRankBadge = (
            canvasContext: CanvasRenderingContext2D,
            cx: number,
            cy: number,
            rank: number
        ) => {
            const r = Math.max(6, stoneRadius * 0.36);
            const bx = cx + stoneRadius * 0.62;
            const by = cy - stoneRadius * 0.62;
            canvasContext.save();
            canvasContext.beginPath();
            canvasContext.arc(bx, by, r, 0, 2 * Math.PI);
            canvasContext.fillStyle = "#fff";
            canvasContext.fill();
            canvasContext.lineWidth = 1;
            canvasContext.strokeStyle = "rgba(0, 0, 0, 0.6)";
            canvasContext.stroke();
            canvasContext.font = `bold ${Math.round(r * 1.3)}px Arial`;
            canvasContext.textBaseline = "middle";
            canvasContext.textAlign = "center";
            canvasContext.fillStyle = "#111";
            canvasContext.fillText(String(rank), bx, by + 0.5);
            canvasContext.restore();
        };

        const drawMultiOverlays = (
            canvasContext: CanvasRenderingContext2D,
            overlayList: AnalysisOverlay[]
        ) => {
            const analysisIndex = currentMoveIndex ?? 0;
            const board = gameRef.current;

            // Collect each overlay's top-1 (legal) move grouped by board point so
            // we can fan-offset overlapping markers.
            const groups = new Map<
                string,
                { color: string; row: number; col: number; index: number }[]
            >();
            overlayList.forEach((overlay) => {
                const slice = overlay.analysisData?.[analysisIndex];
                if (!slice?.top_moves?.length) return;

                for (const [index, entry] of slice.top_moves.entries()) {
                    const pt = parseGtpBoardPoint(entry.move, boardSize);
                    if (!pt) continue;
                    const [row, col] = pt;
                    const sign = board.get([row, col]);
                    if (sign !== 0 && sign != null) continue;

                    const key = `${row},${col}`;
                    const arr = groups.get(key) ?? [];
                    arr.push({ color: overlay.color, row, col, index });
                    groups.set(key, arr);
                }
            });

            const dotRadius = stoneRadius * 0.7;
            const offsetDistance = stoneRadius * 0.55;
            const fontSize = Math.max(9, Math.floor(stoneRadius * 0.68));

            for (const markers of groups.values()) {
                const n = markers.length;
                markers.forEach((marker, i) => {
                    const [cx, cy] = boardToCanvasCoords(
                        marker.row,
                        marker.col
                    );

                    let drawX = cx;
                    let drawY = cy;
                    if (n > 1) {
                        const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
                        drawX = cx + Math.cos(angle) * offsetDistance;
                        drawY = cy + Math.sin(angle) * offsetDistance;
                    }

                    canvasContext.beginPath();
                    canvasContext.arc(drawX, drawY, dotRadius, 0, 2 * Math.PI);
                    canvasContext.fillStyle = marker.color;
                    canvasContext.fill();
                    canvasContext.lineWidth = 1.5;
                    canvasContext.strokeStyle = "rgba(0,0,0,0.6)";
                    canvasContext.stroke();
                    canvasContext.closePath();

                    canvasContext.font = `bold ${fontSize}px Arial`;
                    canvasContext.textBaseline = "middle";
                    canvasContext.textAlign = "center";
                    canvasContext.fillStyle = getContrastColor(marker.color);
                    canvasContext.fillText(
                        String(marker.index + 1),
                        drawX,
                        drawY
                    );
                });
            }
        };

        /** Draws the predicted response sequence for the hovered top move.
         *  Stones are numbered 1…N in the order they are played, alternating
         *  colors starting with the opponent of the current side to move. */
        const drawPredictionGraph = (
            canvasContext: CanvasRenderingContext2D,
            hoveredIdx: number,
            sideToMove: "B" | "W"
        ) => {
            if (overlays.length !== 1) return;
            const analysisIndex = currentMoveIndex ?? 0;
            const slice = overlays[0].analysisData?.[analysisIndex];
            const graphMoves = slice?.stats?.prediction_graphs?.[hoveredIdx];
            if (!graphMoves?.length) return;

            const fontSize = Math.max(9, Math.floor(stoneRadius * 0.68));
            let color: "B" | "W" = sideToMove === "B" ? "W" : "B";

            for (const [i, [row, col]] of graphMoves.entries()) {
                if (
                    row < 0 ||
                    col < 0 ||
                    row >= boardSize ||
                    col >= boardSize
                ) {
                    color = color === "B" ? "W" : "B";
                    continue;
                }

                const [cx, cy] = boardToCanvasCoords(row, col);
                const fillColor =
                    color === "B"
                        ? "rgba(30,30,30,0.88)"
                        : "rgba(225,225,225,0.88)";
                const textColor = color === "B" ? "#fff" : "#111";

                canvasContext.beginPath();
                canvasContext.arc(cx, cy, stoneRadius - 2, 0, 2 * Math.PI);
                canvasContext.fillStyle = fillColor;
                canvasContext.fill();
                canvasContext.lineWidth = 1.5;
                canvasContext.strokeStyle = "rgba(0,0,0,0.55)";
                canvasContext.stroke();
                canvasContext.closePath();

                canvasContext.font = `bold ${fontSize}px Arial`;
                canvasContext.textBaseline = "middle";
                canvasContext.textAlign = "center";
                canvasContext.fillStyle = textColor;
                canvasContext.fillText(String(i + 1), cx, cy);

                color = color === "B" ? "W" : "B";
            }
        };

        const redrawBoardAndStones = (
            canvasContext: CanvasRenderingContext2D | null
        ) => {
            const canvas = canvasRef.current;
            if (!canvas || !boardImageData || !canvasContext) return;
            canvasContext.putImageData(boardImageData, 0, 0);
            drawStones(canvasContext);

            const analysisIndex = currentMoveIndex ?? 0;
            // The analysis belongs to the game position, not to a variation.
            if (variation.length === 0)
                drawAnalysis(canvasContext, analysisIndex);

            const ghost = ghostRef.current;
            if (ghost && !live) {
                drawStone(
                    canvasContext,
                    ghost[0],
                    ghost[1],
                    toPlayRef.current === "B"
                        ? "rgba(0, 0, 0, 0.5)"
                        : "rgba(255, 255, 255, 0.6)",
                    false
                );
            }
        };

        /** Territory, suggested moves and the previewed line. */
        const drawAnalysis = (
            canvasContext: CanvasRenderingContext2D,
            analysisIndex: number
        ) => {
            if (showTerritory && overlays.length === 1) {
                const ownership =
                    overlays[0].analysisData?.[analysisIndex]?.stats?.ownership;
                if (ownership?.length === boardSize * boardSize) {
                    drawTerritory(canvasContext, ownership);
                }
            }
            const sideToMoveNow = sideToMove(
                replayMoves,
                analysisIndex,
                setupStones
            );

            if (showRecommendedMoves) {
                if (overlays.length === 1) {
                    drawSingleOverlay(
                        canvasContext,
                        overlays[0],
                        sideToMoveNow
                    );
                } else if (overlays.length > 1) {
                    drawMultiOverlays(canvasContext, overlays);
                }

                const previewIndex =
                    hoveredTopMoveIdxRef.current ?? previewTopMoveIndex;
                if (previewIndex !== null && overlays.length === 1) {
                    drawPreviewRing(canvasContext, previewIndex);
                    drawPredictionGraph(
                        canvasContext,
                        previewIndex,
                        sideToMoveNow
                    );
                }
            }
        };

        /** Rings the previewed top move so it can be found on the board. */
        const drawPreviewRing = (
            canvasContext: CanvasRenderingContext2D,
            topMoveIndex: number
        ) => {
            const analysisIndex = currentMoveIndex ?? 0;
            const entry =
                overlays[0]?.analysisData?.[analysisIndex]?.top_moves?.[
                    topMoveIndex
                ];
            const pt = entry ? parseGtpBoardPoint(entry.move, boardSize) : null;
            if (!pt) return;
            const [cx, cy] = boardToCanvasCoords(pt[0], pt[1]);
            canvasContext.save();
            canvasContext.beginPath();
            canvasContext.arc(cx, cy, stoneRadius + 1, 0, 2 * Math.PI);
            canvasContext.lineWidth = 3;
            canvasContext.strokeStyle = "#1565c0";
            canvasContext.stroke();
            canvasContext.restore();
        };

        /**
         * KataGo's ownership estimate: a square on each point, black or
         * white by owner, larger and more opaque the surer KataGo is. On a
         * stone, only a square of the other color shows, marking it dead.
         */
        const drawTerritory = (
            canvasContext: CanvasRenderingContext2D,
            ownership: number[]
        ) => {
            const board = gameRef.current;
            for (let row = 0; row < boardSize; row++) {
                for (let col = 0; col < boardSize; col++) {
                    const value = ownership[row * boardSize + col];
                    const strength = Math.min(1, Math.abs(value));
                    if (!Number.isFinite(value) || strength < 0.15) continue;
                    const stone = board.get([row, col]) ?? 0;
                    const owner = value > 0 ? 1 : -1;
                    if (stone === owner) continue;
                    const [cx, cy] = boardToCanvasCoords(row, col);
                    const half =
                        stone === 0
                            ? stoneRadius * (0.25 + 0.45 * strength)
                            : stoneRadius * 0.35;
                    // A dead-stone mark is drawn solid so it reads on the stone.
                    const alpha =
                        stone === 0
                            ? (owner === 1 ? 0.2 : 0.25) + 0.55 * strength
                            : 0.9;
                    canvasContext.fillStyle =
                        owner === 1
                            ? `rgba(0, 0, 0, ${alpha})`
                            : `rgba(255, 255, 255, ${alpha})`;
                    canvasContext.fillRect(
                        cx - half,
                        cy - half,
                        half * 2,
                        half * 2
                    );
                }
            }
        };

        const drawStones = (canvasContext: CanvasRenderingContext2D) => {
            const cm = currentMoveIndex ?? 0;
            const lastMove = cm !== 0 ? replayMoves[cm - 1] : null;
            let lastMoveCoords: [number, number] | null = null;

            if (lastMove && isValidMove(lastMove)) {
                const [, [row, col]] = lastMove;
                lastMoveCoords = [row, col];
            }
            // In a variation the stones are numbered instead.
            const numbers = variationNumbersRef.current;
            if (numbers.size > 0) lastMoveCoords = null;

            const board = gameRef.current;
            for (let row = 0; row < board.signMap.length; row++) {
                for (let col = 0; col < board.signMap[row].length; col++) {
                    const color = board.get([row, col]);

                    if (color === 0 || color === null) {
                        continue;
                    }

                    const isHighlighted =
                        lastMoveCoords !== null &&
                        lastMoveCoords[0] === row &&
                        lastMoveCoords[1] === col;

                    drawStone(
                        canvasContext,
                        row,
                        col,
                        color === 1 ? "black" : "white",
                        true,
                        isHighlighted
                    );

                    const number = numbers.get(`${row},${col}`);
                    if (number !== undefined) {
                        const [cx, cy] = boardToCanvasCoords(row, col);
                        canvasContext.font = `bold ${Math.max(9, Math.floor(stoneRadius * 0.68))}px Arial`;
                        canvasContext.textBaseline = "middle";
                        canvasContext.textAlign = "center";
                        canvasContext.fillStyle = color === 1 ? "#fff" : "#111";
                        canvasContext.fillText(String(number), cx, cy);
                    }
                }
            }
        };

        const drawStone = (
            canvasContext: CanvasRenderingContext2D,
            row: number,
            col: number,
            color: string,
            stroke = true,
            highlight = false
        ) => {
            canvasContext.fillStyle = color;
            canvasContext.beginPath();
            const [canvasX, canvasY] = boardToCanvasCoords(row, col);
            canvasContext.arc(
                canvasX,
                canvasY,
                stoneRadius - 2,
                0,
                2 * Math.PI
            );
            if (stroke) canvasContext.stroke();
            canvasContext.fill();
            canvasContext.closePath();

            if (highlight) {
                // Last move: a ring in the opposite colour, distinct from
                // the (teal) suggestions.
                canvasContext.save();
                canvasContext.beginPath();
                canvasContext.arc(
                    canvasX,
                    canvasY,
                    stoneRadius * 0.45,
                    0,
                    2 * Math.PI
                );
                canvasContext.lineWidth = Math.max(2, stoneRadius * 0.12);
                canvasContext.strokeStyle = color === "black" ? "#fff" : "#111";
                canvasContext.stroke();
                canvasContext.closePath();
                canvasContext.restore();
            }
        };

        const handleHover = (event: MouseEvent) => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            if (toPlayRef.current !== userColor || aiThinkingRef.current) {
                canvas.style.cursor = "default";
                return;
            }

            const { clientX, clientY } = event;
            const coords = clientToCanvasCoords(clientX, clientY);
            if (coords[0] === null || coords[1] === null) return;
            const [canvasX, canvasY] = coords;
            const [row, col] = canvasToBoardCoords(canvasX, canvasY) ?? [
                null,
                null,
            ];

            const canvasContext = canvas.getContext("2d");
            redrawBoardAndStones(canvasContext);
            let nextCursor = "default";
            if (row !== null && col !== null) {
                const check = gameRef.current.analyzeMove(
                    userColor === "B" ? 1 : -1,
                    [row, col]
                );
                if (!check.suicide && !check.ko && !check.overwrite) {
                    nextCursor = "pointer";
                    const color =
                        userColor === "B"
                            ? "rgba(0, 0, 0, 0.5)"
                            : "rgba(255, 255, 255, 0.5)";
                    drawStone(canvasContext!, row, col, color, false);
                } else {
                    nextCursor = "not-allowed";
                }
            }
            if (canvas.style.cursor !== nextCursor) {
                canvas.style.cursor = nextCursor;
            }
        };

        const handleClick = (event: MouseEvent) => {
            if (toPlayRef.current !== userColor || aiThinkingRef.current)
                return;
            const { clientX, clientY } = event;
            const coords = clientToCanvasCoords(clientX, clientY);
            if (coords[0] === null || coords[1] === null) return;
            const [canvasX, canvasY] = coords;
            const [row, col] = canvasToBoardCoords(canvasX, canvasY) ?? [
                null,
                null,
            ];

            if (row !== null && col !== null) {
                const check = gameRef.current.analyzeMove(
                    userColor === "B" ? 1 : -1,
                    [row, col]
                );
                if (!check.suicide && !check.ko && !check.overwrite) {
                    tryPlayMove([userColor, [row, col]]);
                }
            }
        };

        /** The legal point for the side to move under the pointer, if any. */
        const legalPointAt = (
            clientX: number,
            clientY: number
        ): [number, number] | null => {
            const coords = clientToCanvasCoords(clientX, clientY);
            if (coords[0] === null || coords[1] === null) return null;
            const [row, col] = canvasToBoardCoords(coords[0], coords[1]) ?? [
                null,
                null,
            ];
            if (row === null || col === null) return null;
            const check = gameRef.current.analyzeMove(
                toPlayRef.current === "B" ? 1 : -1,
                [row, col]
            );
            if (check.suicide || check.ko || check.overwrite) return null;
            return [row, col];
        };

        const handleAnalysisHover = (event: MouseEvent) => {
            const canvas = canvasRef.current;
            if (!canvas) return;

            const { clientX, clientY } = event;
            const coords = clientToCanvasCoords(clientX, clientY);
            if (coords[0] === null || coords[1] === null) return;

            const newIdx =
                showRecommendedMoves && variation.length === 0
                    ? getTopMoveAtCoords(coords[0], coords[1])
                    : null;
            const point =
                allowVariations && gameData
                    ? legalPointAt(clientX, clientY)
                    : null;
            // On a suggested move its numbers stay readable: no ghost stone.
            const ghost = newIdx === null ? point : null;
            const previous = ghostRef.current;
            const ghostChanged =
                ghost?.[0] !== previous?.[0] || ghost?.[1] !== previous?.[1];
            if (newIdx !== hoveredTopMoveIdxRef.current || ghostChanged) {
                hoveredTopMoveIdxRef.current = newIdx;
                ghostRef.current = ghost;
                redrawBoardAndStones(canvas.getContext("2d"));
            }
            const cursor = point ? "pointer" : "default";
            if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
        };

        const handleAnalysisLeave = () => {
            if (hoveredTopMoveIdxRef.current === null && !ghostRef.current)
                return;
            hoveredTopMoveIdxRef.current = null;
            ghostRef.current = null;
            const canvas = canvasRef.current;
            if (!canvas) return;
            redrawBoardAndStones(canvas.getContext("2d"));
        };

        /** Review mode: a click tries a move at that point (a variation). */
        const handleReviewClick = (event: MouseEvent) => {
            if (!allowVariations) return;
            const point = legalPointAt(event.clientX, event.clientY);
            if (!point) return;
            event.preventDefault();
            setVariation((prev) => [...prev, [toPlayRef.current, point]]);
            placeStoneSoundInstance.currentTime = 0;
            void placeStoneSoundInstance.play().catch(() => {});
        };

        /** Review mode: right-click takes back a variation move, or steps back. */
        const handleReviewContextMenu = (event: MouseEvent) => {
            event.preventDefault();
            if (variation.length > 0) setVariation((prev) => prev.slice(0, -1));
            else onMoveChange(-1);
        };

        const getAIMove = async (
            movesForRequest: GameMove[]
        ): Promise<AIMoveResult> => {
            if (!gameData) return { kind: "error" };

            const gtpMoves = toGtpMoves(
                movesForRequest,
                movesForRequest.length,
                setupStones
            );

            const request = buildAIMoveRequest(
                analysisConfig,
                gtpMoves,
                AIColor,
                boardSize
            );
            try {
                const { data } = await postWithRateLimitRetry<AnalysisResult>(
                    POST_ANALYSIS_URL,
                    request
                );
                return parseAIMoveReply(data, AIColor, boardSize);
            } catch (error) {
                console.error("Error while getting AI move:", error);
                return { kind: "error", message: getErrorMessage(error) };
            }
        };

        const handlePassMove = () => {
            if (toPlayRef.current !== userColor || aiThinkingRef.current)
                return;
            const previous = movesRef.current[movesRef.current.length - 1];
            const passMove: GameMove = [userColor, null];
            const nextMoves = [...movesRef.current, passMove];
            setLiveMoves(nextMoves);
            // Two passes in a row end the game.
            if (previous && previous[1] === null) {
                endLiveGame(null, nextMoves);
                return;
            }
            requestAIMove(nextMoves);
        };

        hoverRef.current = handleHover;
        clickRef.current = handleClick;
        analysisHoverRef.current = handleAnalysisHover;
        analysisLeaveRef.current = handleAnalysisLeave;
        reviewClickRef.current = handleReviewClick;
        reviewContextMenuRef.current = handleReviewContextMenu;

        // The canvas's text alternative: the position, the last move and,
        // when shown, the AI's ranked suggestions.
        const boardDescription = (() => {
            const cm = currentMoveIndex ?? 0;
            const parts = [`Go board at move ${cm}`];
            const last = cm > 0 ? replayMoves[cm - 1] : null;
            if (last) {
                const [color, point] = last;
                const who = color === "b" || color === "B" ? "Black" : "White";
                parts.push(
                    isValidMove(last) && point
                        ? `last move ${who} ${toGTPFormat(point[0], point[1])}`
                        : `last move ${who} passed`
                );
            }
            const slice =
                showRecommendedMoves && overlays.length === 1
                    ? overlays[0].analysisData?.[cm]
                    : null;
            if (slice?.top_moves?.length) {
                const side = sideToMove(replayMoves, cm, setupStones);
                parts.push(
                    "AI suggestions: " +
                        slice.top_moves
                            .map(
                                (m, i) =>
                                    `${i + 1} ${m.move}${m.winrate ? ` ${formatSuggestedMoveWinrate(m.winrate, side)}` : ""}`
                            )
                            .join(", ")
                );
            }
            return parts.join("; ");
        })();

        const handlePassMoveRef = useRef(handlePassMove);
        handlePassMoveRef.current = handlePassMove;
        useImperativeHandle(
            ref,
            () => ({
                handlePassMove: () => handlePassMoveRef.current(),
            }),
            []
        );

        // A suggested pass has no board point, so list it under the board.
        const passSuggestions = (() => {
            if (!showRecommendedMoves) return [];
            const position = currentMoveIndex ?? 0;
            const toPlay = sideToMove(replayMoves, position, setupStones);
            return overlays.flatMap((overlay) => {
                const topMoves = overlay.analysisData?.[position]?.top_moves;
                const index =
                    topMoves?.findIndex((entry) => isGtpPass(entry.move)) ?? -1;
                if (!topMoves || index < 0) return [];
                const winrate = topMoves[index].winrate;
                return [
                    {
                        label: overlays.length > 1 ? overlay.label : undefined,
                        rank: index + 1,
                        winrate: winrate
                            ? formatSuggestedMoveWinrate(winrate, toPlay)
                            : null,
                    },
                ];
            });
        })();

        return (
            <Box
                sx={{
                    position: "relative",
                }}
            >
                {isLoading && (
                    <Box
                        sx={{
                            position: "absolute",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "center",
                            alignItems: "center",
                            width: "100%",
                            height: "100%",
                            gap: 4,
                            backdropFilter: "blur(4px) brightness(0.5)",
                            zIndex: (theme) => theme.zIndex.appBar - 1,
                        }}
                    >
                        <Typography
                            variant="body1"
                            fontWeight={600}
                            sx={{
                                color: "#fff",
                                textAlign: "center",
                                width: "100%",
                            }}
                        >
                            {loadingLabel || "Loading..."}
                        </Typography>
                        {loadedValue == null ? (
                            <CircularProgress size={120} />
                        ) : (
                            <Box
                                sx={{
                                    position: "relative",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                }}
                            >
                                <CircularProgress
                                    size={120}
                                    variant="determinate"
                                    value={loadedValue}
                                />
                                <Box
                                    sx={{
                                        top: 0,
                                        left: 0,
                                        bottom: 0,
                                        right: 0,
                                        position: "absolute",
                                        display: "flex",
                                        alignItems: "center",
                                        justifyContent: "center",
                                    }}
                                >
                                    <Typography
                                        variant="body1"
                                        component="div"
                                        fontWeight={600}
                                        sx={{ color: "#fff" }}
                                    >
                                        {loadedValue.toFixed(1)}%
                                    </Typography>
                                </Box>
                            </Box>
                        )}
                        {onCancelLoading && (
                            <Button
                                variant="contained"
                                color="inherit"
                                onClick={onCancelLoading}
                                sx={{ color: "#000", bgcolor: "#fff" }}
                            >
                                Cancel
                            </Button>
                        )}
                    </Box>
                )}
                {source === "none" && !live && (
                    <Box
                        sx={{
                            position: "absolute",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "center",
                            alignItems: "center",
                            width: "100%",
                            height: "100%",
                            color: "#fff",
                            gap: 2,
                            backdropFilter: "blur(4px) brightness(0.5)",
                            zIndex: (theme) => theme.zIndex.appBar - 1,
                        }}
                    >
                        <Upload
                            setFile={(file) => {
                                onFileChange(file);
                                onSourceChange("file");
                            }}
                            accept={".sgf"}
                        />
                        {onNewGameSizeChange && (
                            <Stack
                                direction="row"
                                spacing={1}
                                alignItems="center"
                                sx={{ mt: 2 }}
                            >
                                <Typography variant="body2">
                                    Board size
                                </Typography>
                                <ToggleButtonGroup
                                    exclusive
                                    size="small"
                                    color="primary"
                                    value={newGameSize}
                                    onChange={(_, size: number | null) => {
                                        // null: the selected size was clicked.
                                        if (size !== null)
                                            onNewGameSizeChange(size);
                                    }}
                                    aria-label="Board size"
                                    sx={{ bgcolor: "background.paper" }}
                                >
                                    {SUPPORTED_BOARD_SIZES.map((size) => (
                                        <ToggleButton
                                            key={size}
                                            value={size}
                                            sx={{ px: 1.5, py: 0.25 }}
                                        >
                                            {size}×{size}
                                        </ToggleButton>
                                    ))}
                                </ToggleButtonGroup>
                            </Stack>
                        )}
                        <Link
                            component="button"
                            onClick={onViewSample}
                            sx={{
                                color: "primary.light",
                                textDecoration: "underline",
                                display: "flex",
                                alignItems: "center",
                                gap: 0.5,
                                cursor: "pointer",
                                "&:hover": {
                                    color: "primary.dark",
                                },
                            }}
                        >
                            View a {newGameSize}×{newGameSize} sample
                        </Link>
                        <Stack direction="row" spacing={1} alignItems="center">
                            <Typography variant="body2">
                                Play the AI as
                            </Typography>
                            {(["B", "W"] as const).map((color) => (
                                <Link
                                    key={color}
                                    component="button"
                                    onClick={() => onLive(color)}
                                    sx={{
                                        color: "primary.light",
                                        textDecoration: "underline",
                                        cursor: "pointer",
                                        "&:hover": { color: "primary.dark" },
                                    }}
                                >
                                    {color === "B" ? "Black" : "White"}
                                </Link>
                            ))}
                        </Stack>
                    </Box>
                )}
                <canvas
                    ref={canvasRef}
                    role="img"
                    aria-label={boardDescription}
                    width={canvasSize}
                    height={canvasSize}
                    style={{
                        width: "100%",
                        height: "auto",
                        display: "block",
                        maxWidth: `${canvasSize}px`,
                    }}
                />
                {live && (
                    <Stack
                        direction="row"
                        alignItems="center"
                        spacing={1}
                        sx={{ mt: 0.5, px: 1, minHeight: 36 }}
                    >
                        {aiThinking && <CircularProgress size={16} />}
                        <Typography
                            variant="body2"
                            role="status"
                            sx={{ flex: 1 }}
                        >
                            You play {userColor === "B" ? "Black" : "White"}
                            {" · "}
                            {aiThinking ? "The AI is thinking…" : "Your turn"}
                        </Typography>
                        <Button
                            size="small"
                            onClick={handleUndo}
                            disabled={!canUndo}
                        >
                            Undo
                        </Button>
                        <Button
                            size="small"
                            color="error"
                            onClick={() => setResignOpen(true)}
                            disabled={moves.length === 0}
                        >
                            Resign
                        </Button>
                        <ConfirmDialog
                            open={resignOpen}
                            title="Resign this game?"
                            confirmLabel="Resign"
                            cancelLabel="Keep playing"
                            onCancel={() => setResignOpen(false)}
                            onConfirm={() => {
                                setResignOpen(false);
                                endLiveGame(
                                    userColor === "B" ? "w" : "b",
                                    movesRef.current
                                );
                            }}
                        >
                            The game ends and you can review and analyze it.
                        </ConfirmDialog>
                    </Stack>
                )}
                {!live && variation.length > 0 && (
                    <Stack
                        direction="row"
                        alignItems="center"
                        spacing={1}
                        sx={{ mt: 0.5, px: 1, minHeight: 36 }}
                    >
                        <Typography
                            variant="body2"
                            role="status"
                            sx={{ flex: 1 }}
                        >
                            Trying a variation ({variation.length}{" "}
                            {variation.length === 1 ? "move" : "moves"}). The
                            game itself is unchanged.
                        </Typography>
                        <Button
                            size="small"
                            onClick={() =>
                                setVariation((prev) => prev.slice(0, -1))
                            }
                        >
                            Undo
                        </Button>
                        <Button size="small" onClick={() => setVariation([])}>
                            Back to the game
                        </Button>
                    </Stack>
                )}
                {variation.length === 0 &&
                    passSuggestions.map(({ label, rank, winrate }) => (
                        <Typography
                            key={`${label ?? ""}-${rank}`}
                            variant="caption"
                            component="p"
                            sx={{ mt: 0.5, px: 1 }}
                        >
                            {label ? `${label}: ` : ""}
                            {rank === 1
                                ? "Top suggestion: pass"
                                : `Suggestion ${rank}: pass`}
                            {winrate ? ` (${winrate})` : ""}
                        </Typography>
                    ))}
            </Box>
        );
    }
);

GameBoard.displayName = "GameBoard";

export default GameBoard;
