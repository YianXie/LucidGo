import type { HistoryAnalysisSession } from "@/types/game";
import { isKataGo, katagoSettings } from "@/utils/analysisConfig";

const ALGORITHM_NAMES: Record<string, string> = {
    nn: "Neural network",
    mcts: "MCTS",
    minimax: "MiniMax",
};

/**
 * What a saved analysis ran with, e.g. "v3 · MCTS · 500 simulations" or
 * "KataGo · Search · 400 visits", so runs can be told apart.
 */
export const describeSessionConfig = (
    session: HistoryAnalysisSession
): string => {
    const config = session.analysis_config;
    const general = config?.general;
    if (!general) return "Unknown settings";
    const parts: string[] = [];
    if (isKataGo(config)) {
        parts.push("KataGo");
        if (general.algorithm === "mcts") {
            parts.push("Search", `${katagoSettings(config).max_visits} visits`);
        } else {
            parts.push("Raw network");
        }
    } else {
        parts.push(general.model || "Default model");
        parts.push(ALGORITHM_NAMES[general.algorithm] ?? general.algorithm);
        if (general.algorithm === "mcts" && config.mcts) {
            parts.push(`${config.mcts.num_simulations} simulations`);
        } else if (general.algorithm === "minimax" && config.minimax) {
            parts.push(`depth ${config.minimax.depth}`);
        }
    }
    return parts.join(" · ");
};

/** When the analysis was saved and how many positions it covers. */
export const describeSessionMeta = (
    session: HistoryAnalysisSession
): string => {
    const date = new Date(session.created_at).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
    });
    const analyzed = (session.results ?? []).filter(Boolean).length;
    return analyzed > 0 ? `${date} · ${analyzed} positions` : date;
};
