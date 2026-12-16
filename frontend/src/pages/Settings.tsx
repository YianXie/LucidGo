import Sidebar from "@/components/common/Sidebar";
import SidebarLayout from "@/components/common/SidebarLayout";
import SidebarLink from "@/components/common/SidebarLink";
import AnalysisConfigFields from "@/components/settings/AnalysisConfigFields";
import GeneralSettingsFields from "@/components/settings/GeneralSettingsFields";
import SettingsSaveResetButtons from "@/components/settings/SettingsSaveResetButtons";
import { DEFAULT_USER_SETTINGS, USER_SETTINGS_URL } from "@/constants";
import type {
    AnalysisConfig,
    GeneralSettings,
    UserSettings,
} from "@/types/game";
import { sanitizeAnalysisConfig } from "@/utils/analysisConfig";
import { getErrorMessage } from "@/utils/errorFormatting";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useEffect, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { toast } from "react-toastify";

import api from "../api";
import { useSettings } from "../contexts/SettingsContext";
import usePageTitle from "../hooks/usePageTitle";

const Settings = () => {
    usePageTitle("Settings");

    const { userSettings, setUserSettings } = useSettings();
    const { id } = useParams();
    const location = useLocation();

    const [loading, setLoading] = useState<string | null>(null);

    const [draftGeneralSettings, setDraftGeneralSettings] =
        useState<GeneralSettings>(userSettings.general_settings);
    const [draftAnalysisConfig, setDraftAnalysisConfig] =
        useState<AnalysisConfig>(userSettings.analysis_config);

    // If the saved settings change while this page is open (e.g. they
    // finish loading after mount), follow them unless the user has edits.
    const lastSavedRef = useRef(userSettings);
    useEffect(() => {
        const prev = lastSavedRef.current;
        lastSavedRef.current = userSettings;
        if (prev === userSettings) return;
        setDraftGeneralSettings((draft) =>
            JSON.stringify(draft) === JSON.stringify(prev.general_settings)
                ? userSettings.general_settings
                : draft
        );
        setDraftAnalysisConfig((draft) =>
            JSON.stringify(draft) === JSON.stringify(prev.analysis_config)
                ? userSettings.analysis_config
                : draft
        );
    }, [userSettings]);

    const generalSettingsDirty =
        JSON.stringify(draftGeneralSettings) !==
        JSON.stringify(userSettings.general_settings);
    const analysisConfigDirty =
        JSON.stringify(draftAnalysisConfig) !==
        JSON.stringify(userSettings.analysis_config);

    const handleSaveGeneralSettings = async (override?: GeneralSettings) => {
        setLoading("general");
        const generalSettings = override ?? draftGeneralSettings;
        const newSettings: UserSettings = {
            general_settings: generalSettings,
            analysis_config: userSettings.analysis_config,
        };
        try {
            await api.put(USER_SETTINGS_URL, newSettings);
            setUserSettings(newSettings);
            if (override !== undefined) setDraftGeneralSettings(override);
            toast.success("General settings saved.");
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setLoading(null);
        }
    };

    const handleSaveAnalysisConfig = async (override?: AnalysisConfig) => {
        setLoading("config");
        const analysisConfig = sanitizeAnalysisConfig(
            override ?? draftAnalysisConfig
        );
        const newSettings: UserSettings = {
            general_settings: userSettings.general_settings,
            analysis_config: analysisConfig,
        };
        try {
            await api.put(USER_SETTINGS_URL, newSettings);
            setUserSettings(newSettings);
            setDraftAnalysisConfig(analysisConfig);
            toast.success("Analysis configuration saved.");
        } catch (err) {
            toast.error(getErrorMessage(err));
        } finally {
            setLoading(null);
        }
    };

    const handleResetGeneralSettings = async () => {
        if (
            !window.confirm(
                "Are you sure you want to reset your general settings? This action cannot be undone."
            )
        )
            return;
        await handleSaveGeneralSettings(DEFAULT_USER_SETTINGS.general_settings);
    };

    const handleResetAnalysisConfig = async () => {
        if (
            !window.confirm(
                "Are you sure you want to reset the analysis configuration? This action cannot be undone."
            )
        )
            return;
        await handleSaveAnalysisConfig(DEFAULT_USER_SETTINGS.analysis_config);
    };

    const generalSettingsContent = (
        <Box sx={{ my: 2 }}>
            <GeneralSettingsFields
                generalSettings={draftGeneralSettings}
                setGeneralSettings={setDraftGeneralSettings}
            />
            <Typography>More settings are coming...</Typography>
            <SettingsSaveResetButtons
                onSave={() => void handleSaveGeneralSettings()}
                onReset={() => void handleResetGeneralSettings()}
                saveDisabled={loading !== null || !generalSettingsDirty}
                resetDisabled={loading !== null}
            />
        </Box>
    );

    const analysisConfigContent = (
        <Box sx={{ my: 2 }}>
            <AnalysisConfigFields
                analysisConfig={draftAnalysisConfig}
                setAnalysisConfig={setDraftAnalysisConfig}
            />
            <SettingsSaveResetButtons
                onSave={() => void handleSaveAnalysisConfig()}
                onReset={() => void handleResetAnalysisConfig()}
                saveDisabled={loading !== null || !analysisConfigDirty}
                resetDisabled={loading !== null}
            />
        </Box>
    );

    const pages = [
        {
            id: "general-settings",
            title: "General Settings",
            content: generalSettingsContent,
        },
        {
            id: "analysis-config",
            title: "Default Analysis Configuration",
            content: analysisConfigContent,
        },
    ];

    const sidebarContent = (
        <Sidebar title="Settings">
            {pages.map((page) => (
                <SidebarLink
                    key={page.id}
                    to={`/settings/${page.id}`}
                    isActive={location.pathname === `/settings/${page.id}`}
                >
                    {page.title}
                </SidebarLink>
            ))}
        </Sidebar>
    );

    const selectedPage = pages.find((page) => page.id === id);

    return (
        <SidebarLayout
            sidebar={sidebarContent}
            hasContent={!!selectedPage}
            welcomeTitle="Welcome to the settings page"
            welcomeSubtitle="Click on a settings to read it."
        >
            {selectedPage && (
                <Box>
                    <Typography
                        variant="h3"
                        component="h1"
                        fontWeight={600}
                        gutterBottom
                    >
                        {selectedPage.title}
                    </Typography>
                    {selectedPage.content}
                </Box>
            )}
        </SidebarLayout>
    );
};

export default Settings;
