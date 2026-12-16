import axios, { type AxiosError } from "axios";

/** The LucidGo backend; `make run-all` serves it on port 8000. */
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

const api = axios.create({
    baseURL: API_URL,
});

/** How often a rate-limited (429) analysis request is retried, and the
 *  longest single wait, so a stuck server can't hold a request forever. */
const MAX_RATE_LIMIT_RETRIES = 3;
const MAX_RETRY_WAIT_SECONDS = 60;

/**
 * POST to an analysis endpoint, waiting and retrying when the server answers
 * 429 (rate limited). Analyze All sends one request per position, so it
 * slows down to the allowed rate instead of losing positions. The wait comes
 * from the Retry-After header when present. Other errors are thrown as usual.
 */
export const postWithRateLimitRetry = async <T>(
    url: string,
    body: unknown,
    /** Aborting it cancels the request and any wait before a retry. */
    signal?: AbortSignal
) => {
    for (let attempt = 0; ; attempt++) {
        try {
            return await api.post<T>(url, body, { signal });
        } catch (err) {
            const response = (err as AxiosError).response;
            if (
                signal?.aborted ||
                response?.status !== 429 ||
                attempt >= MAX_RATE_LIMIT_RETRIES
            ) {
                throw err;
            }
            const retryAfter = Number(response.headers?.["retry-after"]);
            const seconds =
                Number.isFinite(retryAfter) && retryAfter > 0
                    ? Math.min(retryAfter, MAX_RETRY_WAIT_SECONDS)
                    : 2 ** (attempt + 1);
            await new Promise((resolve) => setTimeout(resolve, seconds * 1000));
        }
    }
};

export default api;
