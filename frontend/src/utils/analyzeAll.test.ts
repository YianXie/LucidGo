import { analyzeAllMessage } from "@/utils/analyzeAll";
import { describe, expect, test } from "@jest/globals";

describe("analyzeAllMessage", () => {
    test("does not double the full stop after the server's reason", () => {
        const outcome = {
            results: [],
            status: "stopped" as const,
            analyzed: 0,
            failed: 3,
            lastError: "Could not reach the analysis server.",
        };
        expect(analyzeAllMessage(outcome, 30)?.text).toBe(
            "Analysis stopped after 3 errors in a row: Could not reach the analysis server. 0 of 31 positions were analyzed."
        );
    });
});
