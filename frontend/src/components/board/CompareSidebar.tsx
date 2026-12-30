import AnalysisActionButtons from "@/components/board/AnalysisActionButtons";
import Controls from "@/components/board/Controls";
import WinRate, { type WinRateSeries } from "@/components/board/WinRate";
import AnalysisConfigFields from "@/components/settings/AnalysisConfigFields";
import type { AiViewSettings, AnalysisConfig } from "@/types/game";
import Box from "@mui/material/Box";
import FormControlLabel from "@mui/material/FormControlLabel";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";

export type CompareSidebarLane = {
    name: string;
    color: string;
    analysisConfig: AnalysisConfig;
    draftAnalysisConfig: AnalysisConfig;
    loading: boolean;
    isDirty: boolean;
};

type CompareSidebarProps = {
    lanes: CompareSidebarLane[];
    activeLaneIndex: number;
    setActiveLaneIndex: (index: number) => void;
    setDraftAnalysisConfig: (laneIndex: number, config: AnalysisConfig) => void;
    onResetAnalysisSettings: (laneIndex: number) => void;
    onSaveAnalysisSettings: (laneIndex: number) => void;
    runForAll: boolean;
    setRunForAll: (value: boolean) => void;
    onGenerateWinrate: () => void;
    onAnalyzeCurrentMove: () => void;
    onAnalyzeAllMoves: () => void;
    /* Shared move controls */
    maxMove: number;
    currentMoveIndex: number | null;
    onMoveChange: (amount: number) => void;
    onPassMove: () => void;
    /* Win rate of every lane, one line each */
    winrateSeries: WinRateSeries[];
    setCurrentMoveIndex: (move: number) => void;
    aiView: AiViewSettings;
    onAiViewChange: (updates: Partial<AiViewSettings>) => void;
    /** The lanes share one board, so also its size. */
    boardSize: number;
};

/**
 * Inner content of the Compare sidebar. Used both inside the desktop Paper
 * and inside the mobile SwipeableDrawer.
 */
const CompareSidebar = ({
    lanes,
    activeLaneIndex,
    setActiveLaneIndex,
    setDraftAnalysisConfig,
    onResetAnalysisSettings,
    onSaveAnalysisSettings,
    runForAll,
    setRunForAll,
    onGenerateWinrate,
    onAnalyzeCurrentMove,
    onAnalyzeAllMoves,
    maxMove,
    currentMoveIndex,
    onMoveChange,
    onPassMove,
    winrateSeries,
    setCurrentMoveIndex,
    aiView,
    onAiViewChange,
    boardSize,
}: CompareSidebarProps) => {
    const active = lanes[activeLaneIndex];
    const anyLoading = lanes.some((l) => l.loading);
    const buttonsDisabled = runForAll ? anyLoading : active?.loading;

    return (
        <>
            {/* 1. Controls */}
            <Controls
                maxMove={maxMove}
                live={false}
                currentMoveIndex={currentMoveIndex}
                onMoveChange={onMoveChange}
                onPassMove={onPassMove}
                aiView={aiView}
                onAiViewChange={onAiViewChange}
                sx={{
                    borderRadius: 0,
                    boxShadow: "none",
                    borderBottom: 1,
                    borderColor: "divider",
                    flexWrap: "nowrap",
                    overflowX: "auto",
                    overflowY: "hidden",
                    // The panel is capped at the viewport height: without
                    // this the controls shrink and grow a scrollbar.
                    flexShrink: 0,
                }}
            />

            {/* One scroll area between the move controls and the action
                buttons (see Game.tsx). */}
            <Box
                sx={{
                    flex: "1 1 auto",
                    minHeight: 0,
                    overflowY: "auto",
                    overscrollBehavior: "contain",
                    scrollbarWidth: "thin",
                    scrollbarGutter: "stable",
                }}
            >
                {/* 2. Win Rate */}
                {aiView.showWinrateGraph && (
                    <Box
                        sx={{
                            borderBottom: 1,
                            borderColor: "divider",
                            flexShrink: 0,
                        }}
                    >
                        <WinRate
                            data={null}
                            series={winrateSeries}
                            setMove={setCurrentMoveIndex}
                            currentMove={currentMoveIndex ?? 0}
                        />
                    </Box>
                )}

                {/* 3. Lane tabs */}
                <Box
                    sx={{
                        borderBottom: 1,
                        borderColor: "divider",
                        flexShrink: 0,
                    }}
                >
                    <Tabs
                        value={Math.min(activeLaneIndex, lanes.length - 1)}
                        onChange={(_, value: number) =>
                            setActiveLaneIndex(value)
                        }
                        variant="scrollable"
                        scrollButtons="auto"
                        allowScrollButtonsMobile
                        sx={{
                            minHeight: 40,
                            "& .MuiTab-root": {
                                minHeight: 40,
                                textTransform: "none",
                                fontWeight: 500,
                                py: 0.5,
                            },
                        }}
                    >
                        {lanes.map((lane, idx) => (
                            <Tab
                                key={`${lane.name}-${idx}`}
                                value={idx}
                                label={
                                    <Stack
                                        direction="row"
                                        alignItems="center"
                                        spacing={1}
                                    >
                                        <Box
                                            sx={{
                                                width: 12,
                                                height: 12,
                                                borderRadius: "50%",
                                                backgroundColor: lane.color,
                                                border: "1px solid rgba(0,0,0,0.2)",
                                                flexShrink: 0,
                                            }}
                                        />
                                        <Typography
                                            variant="body2"
                                            sx={{
                                                maxWidth: 120,
                                                overflow: "hidden",
                                                textOverflow: "ellipsis",
                                                whiteSpace: "nowrap",
                                            }}
                                            title={lane.name}
                                        >
                                            {lane.name}
                                        </Typography>
                                    </Stack>
                                }
                            />
                        ))}
                    </Tabs>
                </Box>

                {/* 4. Settings header */}
                <Box
                    sx={{
                        px: 2,
                        pt: 1.5,
                        pb: 1,
                        borderBottom: 1,
                        borderColor: "divider",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        position: "sticky",
                        top: 0,
                        zIndex: 1,
                        bgcolor: "background.paper",
                    }}
                >
                    <Typography variant="subtitle1" fontWeight={500}>
                        Analysis settings
                    </Typography>
                </Box>

                {/* 5. AnalysisConfigFields for the active lane */}
                {active && (
                    <AnalysisConfigFields
                        analysisConfig={active.draftAnalysisConfig}
                        setAnalysisConfig={(config: AnalysisConfig) =>
                            setDraftAnalysisConfig(activeLaneIndex, config)
                        }
                        boardSize={boardSize}
                    />
                )}
            </Box>

            {/* 6. Action buttons */}
            <AnalysisActionButtons
                isDirty={!!active?.isDirty}
                disabled={!!buttonsDisabled}
                onReset={() => onResetAnalysisSettings(activeLaneIndex)}
                onSave={() => onSaveAnalysisSettings(activeLaneIndex)}
                onGenerateWinrate={onGenerateWinrate}
                onAnalyzeCurrentMove={onAnalyzeCurrentMove}
                onAnalyzeAllMoves={onAnalyzeAllMoves}
            >
                <FormControlLabel
                    control={
                        <Switch
                            checked={runForAll}
                            onChange={(e) => setRunForAll(e.target.checked)}
                        />
                    }
                    label={
                        <Typography variant="body2">
                            Run for all lanes
                        </Typography>
                    }
                    sx={{ alignSelf: "flex-start", m: 0 }}
                />
            </AnalysisActionButtons>
        </>
    );
};

export default CompareSidebar;
