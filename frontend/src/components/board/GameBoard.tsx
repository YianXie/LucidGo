import { postWithRateLimitRetry } from "@/api";
import board_bg from "@/assets/images/board/board-bg.webp";
import placeStoneSoundInstance from "@/assets/sounds/placeStoneSoundInstance";
import Upload from "@/components/common/Upload";
import { BOARD_SIZE, GTP_LETTERS, POST_ANALYSIS_URL } from "@/constants";
import {
    type AnalysisConfig,
    type AnalysisResult,
    type GameData,
    type GameMove,
    type GameSource,
    isValidMove,
} from "@/types/game";
import { type AIMoveResult, parseAIMoveReply } from "@/utils/aiMove";
import { buildAIMoveRequest } from "@/utils/buildAnalysisRequest";
import { getContrastColor } from "@/utils/compareColors";
import { isGtpPass, parseGtpBoardPoint } from "@/utils/coordinates";
import { getErrorMessage } from "@/utils/errorFormatting";
import { sideToMove, toGtpMoves } from "@/utils/moves";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import Link from "@mui/material/Link";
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
    onLive: () => void;
    onFileChange: (file: File | null | undefined) => void;
    showRecommendedMoves?: boolean;
    /** Shade KataGo's territory estimate (single-overlay boards only). */
    showTerritory?: boolean;
    /** Called with the full move list whenever a move is played in live mode. */
    onMovesChange?: (moves: GameMove[]) => void;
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
            onLive,
            onFileChange,
            showRecommendedMoves = true,
            showTerritory = true,
            onMovesChange,
        },
        ref
    ) {
        const boardSize = BOARD_SIZE;
        const canvasSize = 800;
        const padding = 50;
        const margin = (canvasSize - padding * 2) / (boardSize - 1);
        const stoneRadius = margin / 2;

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

        const userColor = "B" as const;
        const AIColor = "W" as const;

        useEffect(() => {
            if (boardSize > 19 || boardSize < 2) {
                throw new RangeError(
                    `<size> must be between 2 - 19, received ${boardSize}`
                );
            }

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
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, []);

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
            gameRef.current = g;

            setToPlay(sideToMove(replayMoves, cm, setupStones));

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

            const handleClick = (event: MouseEvent) => {
                event.preventDefault();
                onMoveChange(1);
            };
            const handleContextMenu = (event: MouseEvent) => {
                event.preventDefault();
                onMoveChange(-1);
            };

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

        const boardToCanvasCoords = (row: number, col: number) => {
            if (
                row < 0 ||
                row > boardSize - 1 ||
                col < 0 ||
                col > boardSize - 1
            ) {
                throw new RangeError(
                    `<row> or <col> must be between 0 and ${boardSize - 1}, received ${row} or ${col}`
                );
            }

            return [
                margin * col + padding,
                (boardSize - row - 1) * margin + padding,
            ] as const;
        };

        const canvasToBoardCoords = (
            x: number,
            y: number
        ): [number, number] | [null, null] => {
            if (
                x < padding ||
                x > canvasSize - padding ||
                y < padding ||
                y > canvasSize - padding
            ) {
                return [null, null];
            }

            return [
                Math.round(boardSize - 1 - (y - padding) / margin),
                Math.round((x - padding) / margin),
            ];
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
                const pt = parseGtpBoardPoint(topMove.move);
                if (!pt) continue;
                const [row, col] = pt;
                if (row < 0 || row >= boardSize || col < 0 || col >= boardSize)
                    continue;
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

                if (boardSize === 19) {
                    if ([4 - 1, 10 - 1, 16 - 1].includes(i)) {
                        for (let x = 0; x < 3; x++) {
                            canvasContext.beginPath();
                            canvasContext.arc(
                                padding + margin * i,
                                padding + margin * (4 - 1) + margin * 6 * x,
                                stoneRadius / 4,
                                0,
                                2 * Math.PI
                            );
                            canvasContext.stroke();
                            canvasContext.fill();
                        }
                        canvasContext.closePath();
                    }
                }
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
                    canvasSize - padding / 2
                );
                canvasContext.fillText(
                    GTP_LETTERS[i],
                    padding + margin * i,
                    padding / 2
                );

                canvasContext.fillText(
                    String(i + 1),
                    canvasSize - padding / 2,
                    canvasSize - padding - margin * i
                );
                canvasContext.fillText(
                    String(i + 1),
                    padding / 2,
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
            void getAIMove(movesForRequest).then((result) => {
                if (result.kind === "move" && tryPlayMove(result.move)) return;
                if (result.kind === "pass") {
                    setLiveMoves([...movesRef.current, [AIColor, null]]);
                    toast.info("The AI passed");
                    return;
                }
                if (result.kind === "resign") {
                    toast.info("The AI resigned");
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
                    const pt = parseGtpBoardPoint(entry.move);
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

                const fill = `rgba(255, 0, 0, ${Math.max(0.3, 1 / (index + 1))})`;
                const [cx, cy] = boardToCanvasCoords(row, col);
                canvasContext.beginPath();
                canvasContext.arc(cx, cy, stoneRadius - 2, 0, 2 * Math.PI);
                canvasContext.fillStyle = fill;
                canvasContext.fill();

                // Win rate, plus KataGo's score lead beneath it when known.
                const lines: { text: string; size: number }[] = [];
                if (entry.winrate != null) {
                    lines.push({
                        text: formatSuggestedMoveWinrate(
                            entry.winrate,
                            sideToMove
                        ),
                        size: 11,
                    });
                }
                if (typeof entry.score_lead === "number") {
                    lines.push({
                        text: formatScoreLead(entry.score_lead, sideToMove),
                        size: 9,
                    });
                }
                const lineGap = 11;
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
                    const pt = parseGtpBoardPoint(entry.move);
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

                if (hoveredTopMoveIdxRef.current !== null) {
                    drawPredictionGraph(
                        canvasContext,
                        hoveredTopMoveIdxRef.current,
                        sideToMoveNow
                    );
                }
            }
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
                canvasContext.beginPath();
                canvasContext.arc(
                    canvasX,
                    canvasY,
                    stoneRadius / 4,
                    0,
                    2 * Math.PI
                );
                canvasContext.fillStyle = "red";
                canvasContext.fill();
                canvasContext.closePath();
            }
        };

        const handleHover = (event: MouseEvent) => {
            const canvas = canvasRef.current;
            if (!canvas) return;
            if (toPlayRef.current !== userColor) {
                canvas.style.cursor = "default";
                return;
            }

            const { clientX, clientY } = event;
            const coords = clientToCanvasCoords(clientX, clientY);
            if (coords[0] === null || coords[1] === null) return;
            const [canvasX, canvasY] = coords;
            const [row, col] = canvasToBoardCoords(canvasX, canvasY);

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
            if (toPlayRef.current !== userColor) return;
            const { clientX, clientY } = event;
            const coords = clientToCanvasCoords(clientX, clientY);
            if (coords[0] === null || coords[1] === null) return;
            const [canvasX, canvasY] = coords;
            const [row, col] = canvasToBoardCoords(canvasX, canvasY);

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

        const handleAnalysisHover = (event: MouseEvent) => {
            if (!showRecommendedMoves) return;
            const canvas = canvasRef.current;
            if (!canvas) return;

            const { clientX, clientY } = event;
            const coords = clientToCanvasCoords(clientX, clientY);
            if (coords[0] === null || coords[1] === null) return;

            const newIdx = getTopMoveAtCoords(coords[0], coords[1]);
            if (newIdx !== hoveredTopMoveIdxRef.current) {
                hoveredTopMoveIdxRef.current = newIdx;
                const ctx = canvas.getContext("2d");
                redrawBoardAndStones(ctx);
            }
        };

        const handleAnalysisLeave = () => {
            if (hoveredTopMoveIdxRef.current === null) return;
            hoveredTopMoveIdxRef.current = null;
            const canvas = canvasRef.current;
            if (!canvas) return;
            const ctx = canvas.getContext("2d");
            redrawBoardAndStones(ctx);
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
                AIColor
            );
            try {
                const { data } = await postWithRateLimitRetry<AnalysisResult>(
                    POST_ANALYSIS_URL,
                    request
                );
                return parseAIMoveReply(data, AIColor);
            } catch (error) {
                console.error("Error while getting AI move:", error);
                return { kind: "error", message: getErrorMessage(error) };
            }
        };

        const handlePassMove = () => {
            if (toPlayRef.current !== userColor) return;
            const passMove: GameMove = [userColor, null];
            const nextMoves = [...movesRef.current, passMove];
            setLiveMoves(nextMoves);
            requestAIMove(nextMoves);
        };

        hoverRef.current = handleHover;
        clickRef.current = handleClick;
        analysisHoverRef.current = handleAnalysisHover;
        analysisLeaveRef.current = handleAnalysisLeave;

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
                                color: "primary.main",
                                textAlign: "center",
                                width: "100%",
                            }}
                        >
                            Loading...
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
                                        sx={{ color: "primary.main" }}
                                    >
                                        {loadedValue.toFixed(1)}%
                                    </Typography>
                                </Box>
                            </Box>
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
                                mt: 2,
                                "&:hover": {
                                    color: "primary.dark",
                                },
                            }}
                        >
                            View a sample
                        </Link>
                        <Link
                            component="button"
                            onClick={onLive}
                            sx={{
                                color: "primary.light",
                                textDecoration: "underline",
                                display: "flex",
                                alignItems: "center",
                                gap: 0.5,
                                cursor: "pointer",
                                mt: 2,
                                "&:hover": {
                                    color: "primary.dark",
                                },
                            }}
                        >
                            Play with AI
                        </Link>
                    </Box>
                )}
                <canvas
                    ref={canvasRef}
                    width={canvasSize}
                    height={canvasSize}
                    style={{
                        width: "100%",
                        height: "auto",
                        display: "block",
                        maxWidth: `${canvasSize}px`,
                    }}
                />
                {passSuggestions.map(({ label, rank, winrate }) => (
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
