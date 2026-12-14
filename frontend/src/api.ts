import axios, { type AxiosError } from "axios";

/** The LucidGo backend; `make run-all` serves it on port 8000. */
const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8000";

const api = axios.create({
    baseURL: API_URL,
    withCredentials: true,
});

/** Fired on window when the refresh token is rejected; AuthContext logs out. */
export const SESSION_EXPIRED_EVENT = "lucidgo:session-expired";

let isRefreshing = false;
type QueueItem = {
    resolve: (token: string) => void;
    reject: (err: unknown) => void;
};
let refreshQueue: QueueItem[] = [];

const processQueue = (error: unknown, newAccessToken: string | null = null) => {
    refreshQueue.forEach(({ resolve, reject }) => {
        if (error) reject(error);
        else if (newAccessToken) resolve(newAccessToken);
    });
    refreshQueue = [];
};

api.interceptors.request.use((config) => {
    const token = localStorage.getItem("access");
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

const refreshClient = axios.create({
    baseURL: API_URL,
});

api.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
        const originalRequest = error.config;
        if (!originalRequest) {
            return Promise.reject(error);
        }

        if (!error.response || error.response.status !== 401) {
            return Promise.reject(error);
        }

        if (originalRequest._retry) {
            return Promise.reject(error);
        }

        const refreshToken = localStorage.getItem("refresh");
        if (!refreshToken) {
            return Promise.reject(error);
        }

        if (isRefreshing) {
            return new Promise((resolve, reject) => {
                refreshQueue.push({
                    resolve: (newAccessToken: string) => {
                        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
                        resolve(api(originalRequest));
                    },
                    reject,
                });
            });
        }

        originalRequest._retry = true;
        isRefreshing = true;

        try {
            const { data } = await refreshClient.post<{ access: string }>(
                "/auth/token/refresh/",
                {
                    refresh: refreshToken,
                }
            );

            const newAccessToken = data.access;
            localStorage.setItem("access", newAccessToken);

            processQueue(null, newAccessToken);

            originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
            return api(originalRequest);
        } catch (refreshError) {
            processQueue(refreshError, null);

            // Only a rejected refresh token ends the session. A network
            // error or 5xx keeps the tokens so a later request can retry.
            const status = (refreshError as AxiosError).response?.status;
            if (status === 400 || status === 401) {
                localStorage.removeItem("access");
                localStorage.removeItem("refresh");
                window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
            }
            return Promise.reject(refreshError);
        } finally {
            isRefreshing = false;
        }
    }
);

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
export const postWithRateLimitRetry = async <T>(url: string, body: unknown) => {
    for (let attempt = 0; ; attempt++) {
        try {
            return await api.post<T>(url, body);
        } catch (err) {
            const response = (err as AxiosError).response;
            if (response?.status !== 429 || attempt >= MAX_RATE_LIMIT_RETRIES) {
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
