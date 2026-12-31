import ConfirmDialog from "@/components/common/ConfirmDialog";
import AnalysisConfigFields from "@/components/settings/AnalysisConfigFields";
import GeneralSettingsFields from "@/components/settings/GeneralSettingsFields";
import { DEFAULT_USER_SETTINGS, USER_SETTINGS_URL } from "@/constants";
import type {
    AnalysisConfig,
    GeneralSettings,
    UserSettings,
} from "@/types/game";
import { sanitizeAnalysisConfig } from "@/utils/analysisConfig";
import { getErrorMessage } from "@/utils/errorFormatting";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import Slide from "@mui/material/Slide";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "react-toastify";

import api from "../api";
import { useSettings } from "../contexts/SettingsContext";
import usePageTitle from "../hooks/usePageTitle";

/** Old links (/settings/<id>) scroll to the section with that id. */
const GENERAL_ID = "general-settings";
const ANALYSIS_ID = "analysis-config";

const Section = ({
    id,
    title,
    description,
    children,
}: {
    id: string;
    title: string;
    description: string;
    children: ReactNode;
}) => (
    <Paper
        component="section"
        id={id}
        aria-labelledby={`${id}-title`}
        variant="outlined"
        sx={{ p: { xs: 2, sm: 3 }, scrollMarginTop: 16 }}
    >
        <Typography
            id={`${id}-title`}
            variant="h5"
            component="h2"
            fontWeight={600}
        >
            {title}
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            {description}
        </Typography>
        {children}
    </Paper>
);

const Settings = () => {
    usePageTitle("Settings");

    const { userSettings, setUserSettings } = useSettings();
    const { id } = useParams();

    const [saving, setSaving] = useState(false);
    const [confirmReset, setConfirmReset] = useState(false);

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

    useEffect(() => {
        if (id) document.getElementById(id)?.scrollIntoView();
    }, [id]);

    const dirty =
        JSON.stringify(draftGeneralSettings) !==
            JSON.stringify(userSettings.general_settings) ||
        JSON.stringify(draftAnalysisConfig) !==
            JSON.stringify(userSettings.analysis_config);

    // Closing or reloading the tab with unsaved edits asks first.
    useEffect(() => {
        if (!dirty) return;
        const onBeforeUnload = (event: BeforeUnloadEvent) => {
            event.preventDefault();
        };
        window.addEventListener("beforeunload", onBeforeUnload);
        return () => window.removeEventListener("beforeunload", onBeforeUnload);
    }, [dirty]);

    const save = async (settings: UserSettings, message: string) => {
        setSaving(true);
        const next: UserSettings = {
            general_settings: settings.general_settings,
            analysis_config: sanitizeAnalysisConfig(settings.analysis_config),
        };
        try {
            await api.put(USER_SETTINGS_URL, next);
            setUserSettings(next);
            setDraftGeneralSettings(next.general_settings);
            setDraftAnalysisConfig(next.analysis_config);
            toast.success(message);
        } catch (err) {
            toast.error(`Couldn't save the settings: ${getErrorMessage(err)}`);
        } finally {
            setSaving(false);
        }
    };

    const discard = () => {
        setDraftGeneralSettings(userSettings.general_settings);
        setDraftAnalysisConfig(userSettings.analysis_config);
    };

    return (
        <Container maxWidth="md" sx={{ py: 4, pb: dirty ? 12 : 4 }}>
            <Typography variant="h4" component="h1" fontWeight={600}>
                Settings
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                Stored on this computer, in LucidGo&apos;s local database.
            </Typography>

            <Stack spacing={3}>
                <Section
                    id={GENERAL_ID}
                    title="General"
                    description="How LucidGo behaves."
                >
                    <GeneralSettingsFields
                        generalSettings={draftGeneralSettings}
                        setGeneralSettings={setDraftGeneralSettings}
                    />
                </Section>

                <Section
                    id={ANALYSIS_ID}
                    title="Default analysis settings"
                    description="Every new board starts with these. Boards that are already open keep their own settings, which you change in the panel beside each board."
                >
                    <AnalysisConfigFields
                        analysisConfig={draftAnalysisConfig}
                        setAnalysisConfig={setDraftAnalysisConfig}
                    />
                    <Button
                        color="error"
                        sx={{ mt: 2, textTransform: "none" }}
                        onClick={() => setConfirmReset(true)}
                        disabled={saving}
                    >
                        Reset analysis settings to the defaults
                    </Button>
                </Section>
            </Stack>

            <Slide direction="up" in={dirty} mountOnEnter unmountOnExit>
                <Paper
                    elevation={8}
                    role="region"
                    aria-label="Unsaved changes"
                    sx={{
                        position: "fixed",
                        bottom: 16,
                        // Centred with margins: Slide sets its own
                        // transform, which would replace a translateX.
                        left: 0,
                        right: 0,
                        mx: "auto",
                        width: "min(640px, calc(100% - 32px))",
                        px: 2,
                        py: 1.5,
                        zIndex: (theme) => theme.zIndex.snackbar,
                    }}
                >
                    <Stack
                        direction="row"
                        alignItems="center"
                        spacing={1}
                        sx={{ "& .MuiButton-root": { textTransform: "none" } }}
                    >
                        <Typography variant="body2" sx={{ flex: 1 }}>
                            You have unsaved changes.
                        </Typography>
                        <Button onClick={discard} disabled={saving}>
                            Discard
                        </Button>
                        <Button
                            variant="contained"
                            disabled={saving}
                            onClick={() =>
                                void save(
                                    {
                                        general_settings: draftGeneralSettings,
                                        analysis_config: draftAnalysisConfig,
                                    },
                                    "Settings saved"
                                )
                            }
                        >
                            Save
                        </Button>
                    </Stack>
                </Paper>
            </Slide>

            <ConfirmDialog
                open={confirmReset}
                title="Reset the default analysis settings?"
                confirmLabel="Reset"
                onCancel={() => setConfirmReset(false)}
                onConfirm={() => {
                    setConfirmReset(false);
                    void save(
                        {
                            general_settings: userSettings.general_settings,
                            analysis_config:
                                DEFAULT_USER_SETTINGS.analysis_config,
                        },
                        "Analysis settings reset to the defaults"
                    );
                }}
            >
                New boards will start with LucidGo&apos;s defaults. Boards that
                are already open are not changed.
            </ConfirmDialog>
            <Box />
        </Container>
    );
};

export default Settings;
