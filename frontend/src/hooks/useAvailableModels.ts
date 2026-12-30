import api from "@/api";
import { GET_MODELS_URL } from "@/constants";
import { useEffect, useState } from "react";

export interface AvailableModels {
    /** Checkpoint names LucidTree has, e.g. ["v1", "v2"]. */
    models: string[];
    /** The model LucidTree uses when a request names none. */
    default: string | null;
    /**
     * The same, per board size, e.g. {"19": "v3", "9": "v3-9x9"}. A size is
     * missing when LucidTree has no network for it (or is too old to say).
     */
    defaults: Record<string, string>;
    /** The board size each model was trained on, where LucidTree says. */
    boardSizes: Record<string, number>;
    /**
     * Whether LucidTree can run KataGo: the network it would use, or why it
     * can't. null when LucidTree doesn't report it (older versions).
     */
    katago: KataGoStatus | null;
    /** Whether LucidTree answered (false while loading or if unreachable). */
    loaded: boolean;
}

export type KataGoStatus =
    | { available: true; network: string }
    | { available: false; reason: string };

export const NO_MODELS: AvailableModels = {
    models: [],
    default: null,
    defaults: {},
    boardSizes: {},
    katago: null,
    loaded: false,
};

const parseKataGo = (value: unknown): KataGoStatus | null => {
    if (!value || typeof value !== "object") return null;
    const v = value as Record<string, unknown>;
    if (v.available === true) {
        return {
            available: true,
            network: typeof v.network === "string" ? v.network : "",
        };
    }
    if (v.available === false) {
        return {
            available: false,
            reason: typeof v.reason === "string" ? v.reason : "",
        };
    }
    return null;
};

const recordOf = <T extends string | number>(
    value: unknown,
    type: "string" | "number"
): Record<string, T> =>
    value && typeof value === "object"
        ? (Object.fromEntries(
              Object.entries(value).filter(([, v]) => typeof v === type)
          ) as Record<string, T>)
        : {};

// One request per page load, shared by every settings form on the page.
let modelsRequest: Promise<AvailableModels> | null = null;

/** The models LucidTree has. Resolves to `NO_MODELS` when it can't be reached. */
export const fetchModels = (): Promise<AvailableModels> => {
    if (!modelsRequest) {
        modelsRequest = api
            .get<Record<string, unknown>>(GET_MODELS_URL)
            .then(({ data }) => ({
                models: Array.isArray(data.models) ? data.models : [],
                default: typeof data.default === "string" ? data.default : null,
                defaults: recordOf<string>(data.defaults, "string"),
                boardSizes: recordOf<number>(data.board_sizes, "number"),
                katago: parseKataGo(data.katago),
                loaded: true,
            }))
            .catch(() => {
                // Let a later form try again (e.g. LucidTree was waking up).
                modelsRequest = null;
                return NO_MODELS;
            });
    }
    return modelsRequest;
};

/**
 * The model versions LucidTree can analyze with. Empty until the list
 * loads, and if it cannot be loaded.
 */
const useAvailableModels = (): AvailableModels => {
    const [available, setAvailable] = useState<AvailableModels>(NO_MODELS);
    useEffect(() => {
        let active = true;
        fetchModels().then((result) => {
            if (active) setAvailable(result);
        });
        return () => {
            active = false;
        };
    }, []);
    return available;
};

export default useAvailableModels;
