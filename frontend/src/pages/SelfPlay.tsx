import placeStoneSoundInstance from "@/assets/sounds/placeStoneSoundInstance";
import Controls from "@/components/board/Controls";
import GameBoard, { type AnalysisOverlay } from "@/components/board/GameBoard";
import WinRate from "@/components/board/WinRate";
import AnalysisConfigFields from "@/components/settings/AnalysisConfigFields";
import {
    ConfigSelect,
    ConfigSlider,
    ConfigTextField,
} from "@/components/settings/ConfigFields";
import { ANALYSIS_RIGHT_PANEL_WIDTH } from "@/constants";
import { useSettings } from "@/contexts/SettingsContext";
import useAvailableModels from "@/hooks/useAvailableModels";
import useMoveKeys from "@/hooks/useMoveKeys";
import usePageTitle from "@/hooks/usePageTitle";
import useSelfPlay from "@/hooks/useSelfPlay";
import type { AnalysisConfig, GameData } from "@/types/game";
import { getErrorMessage } from "@/utils/errorFormatting";
import { sideToMove } from "@/utils/moves";
import {
    MAX_MOVE_LIMIT,
    SIDE_NAMES,
    type Side,
    describeEngine,
} from "@/utils/selfPlay";
import { downloadTextFile, movesToSgf } from "@/utils/sgf";
import DownloadIcon from "@mui/icons-material/Download";
import OpenInBrowserIcon from "@mui/icons-material/OpenInBrowser";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import RestartAltIcon from "@mui/icons-material/RestartAlt";
import SaveIcon from "@mui/icons-material/Save";
import SkipNextIcon from "@mui/icons-material/SkipNext";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Checkbox from "@mui/material/Checkbox";
import CircularProgress from "@mui/material/CircularProgress";
import FormControlLabel from "@mui/material/FormControlLabel";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Typography from "@mui/material/Typography";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

import api from "../api";
import { GAMES_URL } from "../constants";

/** "b"/"w" from a self-play result such as "White resigned, Black wins". */
const winnerFromResult = (result: string | null): string => {
    if (!result) return "Unknown";
    if (/black wins/i.test(result)) return "b";
    if (/white wins/i.test(result)) return "w";
    return "Unknown";
};

const NO_OVERLAYS: AnalysisOverlay[] = [];
const noop = () => {};

const SelfPlay = () => {
    usePageTitle("Self-play");

    const { userSettings } = useSettings();
    const availableModels = useAvailableModels();
    const initialConfig = userSettings.analysis_config;

    const [configs, setConfigs] = useState<Record<Side, AnalysisConfig>>({
        B: initialConfig,
        W: initialConfig,
    });
    const [rules, setRules] = useState(initialConfig.general.rules);
    const [komi, setKomi] = useState(initialConfig.general.komi);
    const [delayMs, setDelayMs] = useState(500);
    const [moveLimit, setMoveLimit] = useState(400);
    const [sound, setSound] = useState(true);
    const [settingsSide, setSettingsSide] = useState<Side>("B");
    // null follows the latest move; a number is a position the user went back to.
    const [viewIndex, setViewIndex] = useState<number | null>(null);

    const game = useMemo(() => ({ rules, komi }), [rules, komi]);
    const {
        moves,
        winrate,
        status,
        result,
        thinking,
        start,
        pause,
        step,
        reset,
    } = useSelfPlay({ configs, game, delayMs, moveLimit });

    const gameData = useMemo<GameData>(
        () => ({
            size: 19,
            moves,
            komi,
            players: {
                black: describeEngine(configs.B, availableModels.default),
                white: describeEngine(configs.W, availableModels.default),
            },
            winner: winnerFromResult(result),
        }),
        [moves, komi, configs, availableModels.default, result]
    );

    const navigate = useNavigate();
    // The saved copy of this game and how many moves it had, so a game that
    // went on after saving is saved again.
    const [saved, setSaved] = useState<{ id: string; moves: number } | null>(
        null
    );
    const [saving, setSaving] = useState(false);
    const savedIsCurrent = saved !== null && saved.moves === moves.length;

    const saveGame = async (): Promise<string | null> => {
        if (savedIsCurrent) return saved.id;
        setSaving(true);
        try {
            const { data } = await api.post<{ id: string }>(GAMES_URL, {
                name: `Self-play: ${gameData.players?.black} vs ${gameData.players?.white}`,
                source: "live",
                game_data: gameData,
                sgf_data: movesToSgf(gameData),
            });
            setSaved({ id: data.id, moves: moves.length });
            return data.id;
        } catch (error) {
            toast.error(`Couldn't save the game: ${getErrorMessage(error)}`);
            return null;
        } finally {
            setSaving(false);
        }
    };

    const shownMove = viewIndex ?? moves.length;
    const showMove = (index: number) => {
        const clamped = Math.max(0, Math.min(index, moves.length));
        setViewIndex(clamped >= moves.length ? null : clamped);
    };

    useMoveKeys(
        moves.length > 0 ? (amount) => showMove(shownMove + amount) : null
    );

    // Click a stone onto the board for each new move while following it.
    const lastSoundedRef = useRef(0);
    useEffect(() => {
        const n = moves.length;
        const isNewMove = n > lastSoundedRef.current;
        lastSoundedRef.current = n;
        if (!isNewMove || !sound || viewIndex !== null) return;
        if (moves[n - 1]?.[1] === null) return;
        placeStoneSoundInstance.currentTime = 0;
        void placeStoneSoundInstance.play().catch(() => {});
    }, [moves, sound, viewIndex]);

    const handleReset = () => {
        reset();
        setSaved(null);
        setViewIndex(null);
        lastSoundedRef.current = 0;
    };

    const toPlay = sideToMove(moves, moves.length);
    const statusText = (() => {
        if (status === "finished") {
            const text = `Game over: ${result ?? "finished"}`;
            return result?.includes("move limit")
                ? `${text}. Raise the move limit to carry on.`
                : text;
        }
        if (thinking) return `${SIDE_NAMES[toPlay]} is thinking…`;
        if (status === "running") return `${SIDE_NAMES[toPlay]} to play`;
        if (status === "paused") return "Paused";
        return "Pick each side's engine, then press Start";
    })();
    const lastMove = moves[moves.length - 1];
    const passNote =
        lastMove && lastMove[1] === null && status !== "finished"
            ? `${SIDE_NAMES[lastMove[0] as Side]} passed.`
            : null;

    const running = status === "running";
    const finished = status === "finished";

    const playbackPanel = (
        <Stack spacing={2} sx={{ p: 2 }}>
            <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap" }}>
                {running ? (
                    <Button
                        variant="contained"
                        startIcon={<PauseIcon />}
                        onClick={pause}
                    >
                        Pause
                    </Button>
                ) : (
                    <Button
                        variant="contained"
                        startIcon={<PlayArrowIcon />}
                        onClick={start}
                        disabled={finished}
                    >
                        {status === "idle" ? "Start" : "Resume"}
                    </Button>
                )}
                <Button
                    variant="outlined"
                    startIcon={<SkipNextIcon />}
                    onClick={step}
                    disabled={running || thinking || finished}
                >
                    Step
                </Button>
                <Button
                    variant="outlined"
                    color="warning"
                    startIcon={<RestartAltIcon />}
                    onClick={handleReset}
                    disabled={moves.length === 0 && !thinking}
                >
                    New game
                </Button>
            </Stack>
            <ConfigSlider
                label="Delay (ms)"
                tooltip="Pause after each move before the next one is requested. Each move also takes as long as that side's engine needs to choose it."
                value={delayMs}
                min={0}
                max={3000}
                step={100}
                ariaLabel="self-play-delay"
                onChange={setDelayMs}
            />
            <ConfigTextField
                label="Move limit"
                type="number"
                value={moveLimit}
                inputProps={{ min: 1, max: MAX_MOVE_LIMIT, step: 10 }}
                tooltip="The game stops after this many moves. LucidTree's engines rarely pass, so without a limit a game can go on filling the board."
                onChange={(v) =>
                    setMoveLimit(
                        Math.max(
                            1,
                            Math.min(MAX_MOVE_LIMIT, Math.round(Number(v)) || 1)
                        )
                    )
                }
            />
            <FormControlLabel
                control={
                    <Checkbox
                        checked={sound}
                        onChange={(e) => setSound(e.target.checked)}
                    />
                }
                label="Stone sound"
            />
            <Stack
                direction="row"
                spacing={1}
                sx={{
                    flexWrap: "wrap",
                    "& .MuiButton-root": { textTransform: "none" },
                }}
                useFlexGap
            >
                <Button
                    size="small"
                    startIcon={<SaveIcon />}
                    disabled={
                        moves.length === 0 ||
                        running ||
                        saving ||
                        savedIsCurrent
                    }
                    onClick={async () => {
                        if (await saveGame())
                            toast.success("Saved to your games");
                    }}
                >
                    {savedIsCurrent ? "Saved" : "Save game"}
                </Button>
                <Button
                    size="small"
                    startIcon={<DownloadIcon />}
                    disabled={moves.length === 0}
                    onClick={() =>
                        downloadTextFile(
                            `self-play-${moves.length}-moves.sgf`,
                            movesToSgf(gameData)
                        )
                    }
                >
                    Download SGF
                </Button>
                <Button
                    size="small"
                    startIcon={<OpenInBrowserIcon />}
                    disabled={moves.length === 0 || running || saving}
                    onClick={async () => {
                        const id = await saveGame();
                        if (id) navigate(`/analyze/?gameID=${id}`);
                    }}
                >
                    Open in Analyze
                </Button>
            </Stack>
            {running && moves.length > 0 && (
                <Typography variant="caption" color="text.secondary">
                    Pause to save the game or open it in Analyze.
                </Typography>
            )}
        </Stack>
    );

    // Rules and komi are fixed once a game is under way.
    const gameStarted = moves.length > 0 || thinking;

    const gameSettingsPanel = (
        <Stack spacing={2} sx={{ p: 2 }}>
            <Typography variant="subtitle1" fontWeight={600}>
                Game
            </Typography>
            <ConfigSelect
                label="Rules"
                value={rules}
                id="self-play-rules-select"
                labelID="self-play-rules-label"
                tooltip="Shared by both sides. It changes how the engines score finished positions in their search. Fixed once the game starts: press New game to change it."
                disabled={gameStarted}
                options={[
                    { value: "japanese", label: "Japanese" },
                    { value: "chinese", label: "Chinese" },
                ]}
                onChange={setRules}
            />
            <ConfigTextField
                label="Komi"
                type="number"
                value={komi}
                inputProps={{ min: 0.5, max: 10.5, step: 1.0 }}
                tooltip="Shared by both sides. Fixed once the game starts: press New game to change it."
                disabled={gameStarted}
                onChange={(v) => setKomi(Number(v))}
            />
        </Stack>
    );

    const sidePanel = (
        <Box>
            <Tabs
                value={settingsSide}
                onChange={(_, side: Side) => setSettingsSide(side)}
                variant="fullWidth"
            >
                {(["B", "W"] as const).map((side) => (
                    <Tab
                        key={side}
                        value={side}
                        label={`${SIDE_NAMES[side]}: ${describeEngine(configs[side], availableModels.default)}`}
                        sx={{ textTransform: "none" }}
                    />
                ))}
            </Tabs>
            <Box sx={{ p: 2 }}>
                <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ mb: 1 }}
                >
                    Changes apply from {SIDE_NAMES[settingsSide]}'s next move.
                </Typography>
                <AnalysisConfigFields
                    key={settingsSide}
                    idPrefix={`self-play-${settingsSide}-`}
                    analysisConfig={configs[settingsSide]}
                    setAnalysisConfig={(config) =>
                        setConfigs((prev) => ({
                            ...prev,
                            [settingsSide]: config,
                        }))
                    }
                    hideSection={["output"]}
                    hideGeneralFields={["rules", "komi"]}
                />
                <Button
                    size="small"
                    sx={{ mt: 1 }}
                    onClick={() =>
                        setConfigs((prev) => ({
                            ...prev,
                            [settingsSide === "B" ? "W" : "B"]:
                                prev[settingsSide],
                        }))
                    }
                >
                    Copy to {SIDE_NAMES[settingsSide === "B" ? "W" : "B"]}
                </Button>
            </Box>
        </Box>
    );

    return (
        <Box
            sx={{
                flex: 1,
                minWidth: 0,
                width: "100%",
                display: "flex",
                flexDirection: { xs: "column", md: "row" },
                justifyContent: "center",
                alignItems: { xs: "stretch", md: "flex-start" },
                gap: 3,
                py: 4,
                px: 2,
                boxSizing: "border-box",
            }}
        >
            <Box sx={{ flex: 1, minWidth: 0, maxWidth: 800 }}>
                <Stack
                    direction="row"
                    spacing={2}
                    sx={{ mb: 1, alignItems: "center", flexWrap: "wrap" }}
                >
                    <Typography variant="h5" fontWeight={600}>
                        AI self-play
                    </Typography>
                    <Typography variant="body1" color="text.secondary">
                        ⚫ {gameData.players?.black} vs ⚪{" "}
                        {gameData.players?.white}
                    </Typography>
                </Stack>
                <Stack
                    direction="row"
                    spacing={1}
                    sx={{ mb: 1, alignItems: "center", minHeight: 28 }}
                >
                    {thinking && <CircularProgress size={18} />}
                    <Typography
                        variant="body1"
                        fontWeight={finished ? 600 : 400}
                        role="status"
                    >
                        {[
                            statusText,
                            passNote,
                            status === "idle" ? null : `Move ${moves.length}`,
                            viewIndex !== null ? `viewing ${shownMove}` : null,
                        ]
                            .filter(Boolean)
                            .join(" · ")}
                    </Typography>
                </Stack>
                <GameBoard
                    gameData={gameData}
                    overlays={NO_OVERLAYS}
                    isLoading={false}
                    loadedValue={null}
                    live={false}
                    analysisConfig={configs.B}
                    source="live"
                    currentMoveIndex={shownMove}
                    setCurrentMoveIndex={showMove}
                    onSourceChange={noop}
                    onViewSample={noop}
                    onLive={noop}
                    onFileChange={noop}
                    showRecommendedMoves={false}
                    // Trying moves would fight the game still being played.
                    allowVariations={status !== "running"}
                />
            </Box>

            <Paper
                elevation={1}
                square
                sx={{
                    width: ANALYSIS_RIGHT_PANEL_WIDTH,
                    flexShrink: 0,
                    display: "flex",
                    flexDirection: "column",
                    alignSelf: { xs: "stretch", md: "flex-start" },
                    "& > *:not(:last-child)": {
                        borderBottom: 1,
                        borderColor: "divider",
                    },
                }}
            >
                {playbackPanel}
                <Controls
                    maxMove={moves.length}
                    live={false}
                    currentMoveIndex={shownMove}
                    onMoveChange={(amount) => showMove(shownMove + amount)}
                    onPassMove={noop}
                    sx={{ borderRadius: 0, boxShadow: "none" }}
                />
                <Box>
                    <WinRate
                        data={winrate}
                        setMove={showMove}
                        currentMove={shownMove}
                        emptyText="The win rate graph appears once the game starts"
                    />
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        component="p"
                        sx={{ px: 2, pb: 1 }}
                    >
                        Each point is the estimate of the side about to move,
                        from its own model, so with two models the line
                        alternates between their opinions.
                    </Typography>
                </Box>
                {gameSettingsPanel}
                {sidePanel}
            </Paper>
        </Box>
    );
};

export default SelfPlay;
