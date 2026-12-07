import api from "@/api";
import { GET_MODELS_URL } from "@/constants";
import { useEffect, useState } from "react";

export interface AvailableModels {
    /** Checkpoint names LucidTree has, e.g. ["v1", "v2"]. */
    models: string[];
    /** The model LucidTree uses when a request names none. */
    default: string | null;
}

const EMPTY: AvailableModels = { models: [], default: null };

// One request per page load, shared by every settings form on the page.
let modelsRequest: Promise<AvailableModels> | null = null;

const fetchModels = (): Promise<AvailableModels> => {
    if (!modelsRequest) {
        modelsRequest = api
            .get<AvailableModels>(GET_MODELS_URL)
            .then(({ data }) => ({
                models: Array.isArray(data.models) ? data.models : [],
                default: typeof data.default === "string" ? data.default : null,
            }))
            .catch(() => {
                // Let a later form try again (e.g. LucidTree was waking up).
                modelsRequest = null;
                return EMPTY;
            });
    }
    return modelsRequest;
};

/**
 * The model versions LucidTree can analyze with. Empty until the list
 * loads, and if it cannot be loaded.
 */
const useAvailableModels = (): AvailableModels => {
    const [available, setAvailable] = useState<AvailableModels>(EMPTY);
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
