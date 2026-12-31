import type { AnalysisResult } from "@/types/game";
import { getErrorMessage } from "@/utils/errorFormatting";

/** Stop a run after this many positions fail in a row (LucidTree is down). */
export const MAX_CONSECUTIVE_FAILURES = 3;

export type AnalyzeAllOutcome = {
    /** One slot per position; unreached or failed ones keep `existing`. */
    results: (AnalysisResult | null)[];
    status: "done" | "cancelled" | "stopped";
    /** Positions analyzed in this run. */
    analyzed: number;
    /** Positions that failed in this run. */
    failed: number;
    lastError: string | null;
};

/**
 * Analyze positions 0..numMoves one at a time. It can be cancelled through
 * `signal`, and gives up after a few failures in a row instead of failing
 * on every remaining position. Errors are returned, not shown, so the caller
 * reports them once.
 */
export const analyzeAllPositions = async ({
    numMoves,
    existing,
    signal,
    analyze,
    onProgress,
}: {
    numMoves: number;
    existing: (AnalysisResult | null)[] | null;
    signal: AbortSignal;
    analyze: (position: number) => Promise<AnalysisResult>;
    /** Called before each position with its index. */
    onProgress: (position: number) => void;
}): Promise<AnalyzeAllOutcome> => {
    const results: (AnalysisResult | null)[] = Array.from(
        { length: numMoves + 1 },
        (_, i) => existing?.[i] ?? null
    );
    let analyzed = 0;
    let failed = 0;
    let consecutiveFailures = 0;
    let lastError: string | null = null;
    let status: AnalyzeAllOutcome["status"] = "done";

    for (let position = 0; position <= numMoves; position++) {
        if (signal.aborted) {
            status = "cancelled";
            break;
        }
        onProgress(position);
        try {
            results[position] = await analyze(position);
            analyzed++;
            consecutiveFailures = 0;
        } catch (error) {
            if (signal.aborted) {
                status = "cancelled";
                break;
            }
            console.error(`Error analyzing position ${position}:`, error);
            results[position] = null;
            failed++;
            consecutiveFailures++;
            lastError = getErrorMessage(error);
            if (consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
                status = "stopped";
                break;
            }
        }
    }
    return { results, status, analyzed, failed, lastError };
};

/** One sentence for the toast after a run, or null when all went well. */
export const analyzeAllMessage = (
    outcome: AnalyzeAllOutcome,
    numMoves: number
): { level: "info" | "warning" | "error"; text: string } | null => {
    const total = numMoves + 1;
    const reason = outcome.lastError ? `: ${outcome.lastError}` : "";
    if (outcome.status === "cancelled") {
        return {
            level: "info",
            text: `Analysis cancelled. ${outcome.analyzed} of ${total} positions were analyzed.`,
        };
    }
    if (outcome.status === "stopped") {
        return {
            level: "error",
            text: `Analysis stopped after ${MAX_CONSECUTIVE_FAILURES} errors in a row${reason.replace(/\.$/, "")}. ${outcome.analyzed} of ${total} positions were analyzed.`,
        };
    }
    if (outcome.failed > 0) {
        return {
            level: "warning",
            text: `${outcome.failed} of ${total} positions could not be analyzed${reason}`,
        };
    }
    return null;
};
