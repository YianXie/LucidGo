import api from "@/api";
import { DEFAULT_USER_SETTINGS, USER_SETTINGS_URL } from "@/constants";
import type { UserSettings } from "@/types/game";
import {
    type ReactNode,
    createContext,
    useContext,
    useEffect,
    useState,
} from "react";
import { toast } from "react-toastify";

interface SettingsContextValue {
    userSettings: UserSettings;
    setUserSettings: (settings: UserSettings) => void;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(
    undefined
);

/**
 * Loads the saved settings once and shares them. LucidGo runs locally for one
 * person, so there is no login: the backend keeps a single settings record.
 * Pages render only after the first load, so they never start from the
 * defaults and then switch (Settings seeds its form on mount).
 */
const SettingsProvider = ({ children }: { children: ReactNode }) => {
    const [userSettings, setUserSettings] = useState<UserSettings>(
        DEFAULT_USER_SETTINGS
    );
    const [loaded, setLoaded] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const { data } = await api.get<UserSettings>(USER_SETTINGS_URL);
                if (!cancelled && data) setUserSettings(data);
            } catch (error) {
                console.error(error);
                toast.error(
                    "Failed to load your settings, using the defaults. Is the backend running?"
                );
            } finally {
                if (!cancelled) setLoaded(true);
            }
        };
        void load();
        return () => {
            cancelled = true;
        };
    }, []);

    if (!loaded) return null;

    return (
        <SettingsContext.Provider value={{ userSettings, setUserSettings }}>
            {children}
        </SettingsContext.Provider>
    );
};

const useSettings = (): SettingsContextValue => {
    const ctx = useContext(SettingsContext);
    if (ctx === undefined)
        throw new Error("useSettings must be used within a SettingsProvider");
    return ctx;
};

// eslint-disable-next-line react-refresh/only-export-components
export { useSettings, SettingsProvider };
