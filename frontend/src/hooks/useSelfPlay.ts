import { postWithRateLimitRetry } from "@/api";
import { POST_ANALYSIS_URL } from "@/constants";
import type {
    AnalysisConfig,
    AnalysisResult,
    GameMove,
    WinratePoint,
} from "@/types/game";
import {
    type AIMoveResult,
    isLegalMove,
    parseAIMoveReply,
} from "@/utils/aiMove";
import { buildSelfPlayMoveRequest } from "@/utils/buildAnalysisRequest";
import { getErrorMessage } from "@/utils/errorFormatting";
import { sideToMove, toGtpMoves } from "@/utils/moves";
import { SIDE_NAMES, type Side, gameOverReason } from "@/utils/selfPlay";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "react-toastify";

export type SelfPlayStatus = "idle" | "running" | "paused" | "finished";

export interface SelfPlaySettings {
    /** Each side's engine. Read when its move is requested, so edits apply from the next move. */
    configs: Record<Side, AnalysisConfig>;
    /** Shared by both sides. */
    game: { rules: string; komi: number };
    /** Pause after each move while running, in milliseconds. */
    delayMs: number;
    /** The game stops after this many moves. */
    moveLimit: number;
}

/**
 * Runs an AI-vs-AI game against LucidTree, one /analyze/ request per move.
 * Only one request is in flight at a time, and 429s are retried by
 * postWithRateLimitRetry, so a game stays within the per-user rate limit.
 */
const useSelfPlay = (settings: SelfPlaySettings) => {
    const [moves, setMoves] = useState<GameMove[]>([]);
    /** Per position (as analysisData): the mover's own network estimate. */
    const [winrate, setWinrate] = useState<(WinratePoint | null)[]>([null]);
    const [status, setStatus] = useState<SelfPlayStatus>("idle");
    const [result, setResult] = useState<string | null>(null);
    const [thinking, setThinking] = useState(false);

    const movesRef = useRef(moves);
    const settingsRef = useRef(settings);
    settingsRef.current = settings;
    // Bumped by reset and unmount, so a reply for an old game is dropped.
    const gameIdRef = useRef(0);
    const thinkingRef = useRef(false);
    // A resigned game stays over; one stopped by the move limit can go on
    // once the limit is raised (BUG-Yian-13).
    const resignedRef = useRef(false);

    useEffect(
        () => () => {
            gameIdRef.current += 1;
        },
        []
    );

    /** Request and play the next move. */
    const playNextMove = useCallback(async () => {
        if (thinkingRef.current) return;
        const gameId = gameIdRef.current;
        const current = movesRef.current;
        const color = sideToMove(current, current.length);
        const { configs, game } = settingsRef.current;

        thinkingRef.current = true;
        setThinking(true);
        let data: AnalysisResult | null = null;
        let reply: AIMoveResult;
        try {
            const request = buildSelfPlayMoveRequest(
                configs[color],
                toGtpMoves(current),
                color,
                game
            );
            ({ data } = await postWithRateLimitRetry<AnalysisResult>(
                POST_ANALYSIS_URL,
                request
            ));
            reply = parseAIMoveReply(data, color);
        } catch (error) {
            console.error("Error while getting a self-play move:", error);
            reply = { kind: "error", message: getErrorMessage(error) };
        }
        if (gameId !== gameIdRef.current) return;
        thinkingRef.current = false;
        setThinking(false);

        const name = SIDE_NAMES[color];
        if (reply.kind === "resign") {
            const winner = SIDE_NAMES[color === "B" ? "W" : "B"];
            resignedRef.current = true;
            setStatus("finished");
            setResult(`${name} resigned, ${winner} wins`);
            return;
        }
        if (reply.kind === "move" && !isLegalMove(current, reply.move)) {
            reply = { kind: "error", message: "it chose an illegal move" };
        }
        if (reply.kind === "error") {
            setStatus("paused");
            const reason = reply.message ? ` ${reply.message}` : "";
            toast.error(
                `${name} couldn't choose a move.${reason} Self-play is paused: press Resume or Step to try again.`
            );
            return;
        }

        const move: GameMove =
            reply.kind === "move" ? reply.move : [color, null];
        const nextMoves = [...current, move];
        movesRef.current = nextMoves;
        setMoves(nextMoves);
        const positionWinrate = data?.stats?.winrate ?? null;
        setWinrate((prev) => {
            const updated: (WinratePoint | null)[] = Array.from(
                { length: nextMoves.length + 1 },
                (_, i) => prev[i] ?? null
            );
            updated[current.length] = positionWinrate;
            return updated;
        });
        const over = gameOverReason(nextMoves, settingsRef.current.moveLimit);
        if (over) {
            setStatus("finished");
            setResult(over);
        }
    }, []);

    // Raising the move limit past the moves played re-opens a game that the
    // limit stopped: it is paused, so Resume and Step carry on from there.
    useEffect(() => {
        if (status !== "finished" || resignedRef.current) return;
        if (gameOverReason(moves, settings.moveLimit)) return;
        setStatus("paused");
        setResult(null);
    }, [status, moves, settings.moveLimit]);

    // While running, request the next move once the last one is in, after
    // the chosen delay. Pausing lets a move already being chosen land.
    useEffect(() => {
        if (status !== "running" || thinking) return;
        const delay = moves.length === 0 ? 0 : settings.delayMs;
        const timer = setTimeout(() => void playNextMove(), delay);
        return () => clearTimeout(timer);
    }, [status, thinking, moves.length, settings.delayMs, playNextMove]);

    const start = useCallback(() => {
        if (gameOverReason(movesRef.current, settingsRef.current.moveLimit))
            return;
        setResult(null);
        setStatus("running");
    }, []);

    const pause = useCallback(() => setStatus("paused"), []);

    const step = useCallback(() => {
        if (thinkingRef.current) return;
        if (gameOverReason(movesRef.current, settingsRef.current.moveLimit))
            return;
        setStatus("paused");
        void playNextMove();
    }, [playNextMove]);

    const reset = useCallback(() => {
        gameIdRef.current += 1;
        thinkingRef.current = false;
        resignedRef.current = false;
        movesRef.current = [];
        setMoves([]);
        setWinrate([null]);
        setThinking(false);
        setStatus("idle");
        setResult(null);
    }, []);

    return {
        moves,
        winrate,
        status,
        result,
        thinking,
        start,
        pause,
        step,
        reset,
    };
};

export default useSelfPlay;
