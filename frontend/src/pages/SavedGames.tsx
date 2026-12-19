import api from "@/api";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { GAMES_URL } from "@/constants";
import usePageTitle from "@/hooks/usePageTitle";
import type { GameSource, GameSummary, HistoryEntry } from "@/types/game";
import { MAX_COMPARE_LANES } from "@/utils/compareColors";
import { getErrorMessage } from "@/utils/errorFormatting";
import { describeWinner } from "@/utils/position";
import { downloadTextFile, movesToSgf } from "@/utils/sgf";
import CloseIcon from "@mui/icons-material/Close";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import DeleteIcon from "@mui/icons-material/Delete";
import DownloadIcon from "@mui/icons-material/Download";
import EditIcon from "@mui/icons-material/Edit";
import SearchIcon from "@mui/icons-material/Search";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActions from "@mui/material/CardActions";
import CardContent from "@mui/material/CardContent";
import Checkbox from "@mui/material/Checkbox";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";

const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });
};

const SOURCE_LABELS: Record<GameSource, string> = {
    file: "Uploaded",
    sample: "Sample",
    live: "Played with AI",
    none: "Other",
};

type SortKey = "updated" | "analyzed" | "created" | "name";

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
    { value: "updated", label: "Recently changed" },
    { value: "analyzed", label: "Recently analyzed" },
    { value: "created", label: "Newest first" },
    { value: "name", label: "Name (A–Z)" },
];

const displayName = (game: GameSummary) => game.name || "Untitled game";

const time = (value: string | null) => (value ? Date.parse(value) : 0);

const sortGames = (games: GameSummary[], key: SortKey): GameSummary[] => {
    const sorted = [...games];
    if (key === "name") {
        sorted.sort((a, b) => displayName(a).localeCompare(displayName(b)));
    } else if (key === "created") {
        sorted.sort((a, b) => time(b.created_at) - time(a.created_at));
    } else if (key === "analyzed") {
        sorted.sort(
            (a, b) => time(b.last_analyzed_at) - time(a.last_analyzed_at)
        );
    } else {
        sorted.sort((a, b) => time(b.updated_at) - time(a.updated_at));
    }
    return sorted;
};

/** Whether the game's name or a player's name contains the search text. */
const matches = (game: GameSummary, query: string): boolean => {
    const text = query.trim().toLowerCase();
    if (!text) return true;
    return [
        displayName(game),
        game.game_data.players?.black,
        game.game_data.players?.white,
    ].some((value) => (value ?? "").toLowerCase().includes(text));
};

const GameCard = ({
    game,
    selected,
    onToggleSelected,
    onRename,
    onDownload,
    onDelete,
}: {
    game: GameSummary;
    selected: boolean;
    onToggleSelected: () => void;
    onRename: () => void;
    onDownload: () => void;
    onDelete: () => void;
}) => {
    const result = describeWinner(game.game_data.winner);
    return (
        <Card
            variant="outlined"
            component="li"
            sx={{
                listStyle: "none",
                display: "flex",
                alignItems: "stretch",
                borderColor: selected ? "primary.main" : undefined,
                boxShadow: selected
                    ? (theme) => `inset 0 0 0 1px ${theme.palette.primary.main}`
                    : undefined,
            }}
        >
            <Box
                sx={{
                    display: "flex",
                    alignItems: "flex-start",
                    pt: 1,
                    pl: 1,
                    flexShrink: 0,
                }}
            >
                <Checkbox
                    checked={selected}
                    onChange={onToggleSelected}
                    slotProps={{
                        input: {
                            "aria-label": `Select ${displayName(game)}`,
                        },
                    }}
                />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <CardContent sx={{ pb: 1, pl: 0.5 }}>
                    <Stack
                        direction="row"
                        justifyContent="space-between"
                        alignItems="flex-start"
                        spacing={1}
                    >
                        <Typography
                            variant="subtitle1"
                            component="h2"
                            fontWeight={600}
                            sx={{ minWidth: 0, overflowWrap: "anywhere" }}
                        >
                            {displayName(game)}
                        </Typography>
                        <Stack direction="row" spacing={1} flexShrink={0}>
                            <Chip
                                label={SOURCE_LABELS[game.source] ?? "Other"}
                                size="small"
                                variant="outlined"
                            />
                            <Chip
                                label={
                                    game.analysis_count === 1
                                        ? "1 analysis"
                                        : `${game.analysis_count} analyses`
                                }
                                size="small"
                                color={
                                    game.analysis_count > 0
                                        ? "primary"
                                        : "default"
                                }
                                variant="outlined"
                            />
                        </Stack>
                    </Stack>
                    <Stack
                        direction="row"
                        spacing={2}
                        sx={{ mt: 1 }}
                        flexWrap="wrap"
                        useFlexGap
                    >
                        <Typography variant="body2" color="text.secondary">
                            <strong>Black:</strong>{" "}
                            {game.game_data.players?.black ?? "Unknown"}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            <strong>White:</strong>{" "}
                            {game.game_data.players?.white ?? "Unknown"}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            <strong>Result:</strong> {result ?? "Unknown"}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                            <strong>Moves:</strong>{" "}
                            {game.game_data.moves?.length ?? 0}
                        </Typography>
                        {game.game_data.komi != null && (
                            <Typography variant="body2" color="text.secondary">
                                <strong>Komi:</strong> {game.game_data.komi}
                            </Typography>
                        )}
                    </Stack>
                    <Stack
                        direction="row"
                        spacing={2}
                        sx={{ mt: 1 }}
                        flexWrap="wrap"
                        useFlexGap
                    >
                        <Typography variant="caption" color="text.secondary">
                            Saved {formatDate(game.created_at)}
                        </Typography>
                        {game.last_analyzed_at && (
                            <Typography
                                variant="caption"
                                color="text.secondary"
                            >
                                Last analyzed{" "}
                                {formatDate(game.last_analyzed_at)}
                            </Typography>
                        )}
                    </Stack>
                </CardContent>
                <CardActions sx={{ flexWrap: "wrap", pl: 0 }}>
                    <Button
                        size="small"
                        variant="contained"
                        component={RouterLink}
                        to={`/analyze/?gameID=${game.id}`}
                    >
                        Open
                    </Button>
                    <Button
                        size="small"
                        startIcon={<EditIcon />}
                        onClick={onRename}
                    >
                        Rename
                    </Button>
                    <Button
                        size="small"
                        startIcon={<DownloadIcon />}
                        onClick={onDownload}
                    >
                        Download SGF
                    </Button>
                    <Button
                        size="small"
                        color="error"
                        startIcon={<DeleteIcon />}
                        onClick={onDelete}
                        sx={{ ml: "auto !important" }}
                    >
                        Delete
                    </Button>
                </CardActions>
            </Box>
        </Card>
    );
};

const SavedGamesSkeleton = () => {
    return (
        <Container maxWidth="md" sx={{ py: 4 }}>
            <Skeleton variant="text" width={200} height={48} />
            <Skeleton variant="text" width={140} height={24} sx={{ mb: 3 }} />
            {[1, 2].map((i) => (
                <Skeleton
                    key={i}
                    variant="rounded"
                    height={120}
                    sx={{ mb: 2 }}
                />
            ))}
        </Container>
    );
};

const SavedGames = () => {
    usePageTitle("Saved games");

    const [games, setGames] = useState<GameSummary[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [query, setQuery] = useState("");
    const [sortKey, setSortKey] = useState<SortKey>("updated");
    const [renaming, setRenaming] = useState<GameSummary | null>(null);
    const [newName, setNewName] = useState("");
    const [deleting, setDeleting] = useState<GameSummary | null>(null);
    const [busy, setBusy] = useState(false);
    const [selectedIds, setSelectedIds] = useState<Set<string>>(
        () => new Set()
    );
    const [bulkDeleting, setBulkDeleting] = useState(false);
    const navigate = useNavigate();

    const fetchGames = useCallback(async () => {
        setLoading(true);
        setLoadError(null);
        try {
            const { data } = await api.get<GameSummary[]>(GAMES_URL);
            setGames(data);
        } catch (error) {
            console.error("Failed to fetch games:", error);
            setLoadError(getErrorMessage(error));
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchGames();
    }, [fetchGames]);

    const shownGames = useMemo(
        () =>
            sortGames(
                games.filter((game) => matches(game, query)),
                sortKey
            ),
        [games, query, sortKey]
    );

    // Actions apply to the selected games that the search still shows, so a
    // game hidden by the search is never deleted by surprise.
    const selectedGames = useMemo(
        () => shownGames.filter((game) => selectedIds.has(game.id)),
        [shownGames, selectedIds]
    );
    const allShownSelected =
        shownGames.length > 0 && selectedGames.length === shownGames.length;

    const toggleSelected = (id: string) => {
        setSelectedIds((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleSelectAll = () => {
        setSelectedIds(
            allShownSelected
                ? new Set()
                : new Set(shownGames.map((game) => game.id))
        );
    };

    const clearSelection = () => setSelectedIds(new Set());

    const handleBulkDelete = async () => {
        const targets = selectedGames;
        setBusy(true);
        const results = await Promise.allSettled(
            targets.map((game) => api.delete(`${GAMES_URL}${game.id}/`))
        );
        const deleted = new Set(
            targets
                .filter((_, i) => results[i].status === "fulfilled")
                .map((game) => game.id)
        );
        const failed = targets.length - deleted.size;
        setGames((prev) => prev.filter((game) => !deleted.has(game.id)));
        setSelectedIds((prev) => {
            const next = new Set(prev);
            deleted.forEach((id) => next.delete(id));
            return next;
        });
        if (deleted.size > 0) {
            toast.success(
                deleted.size === 1
                    ? "Deleted 1 game"
                    : `Deleted ${deleted.size} games`
            );
        }
        if (failed > 0) {
            toast.error(
                failed === 1
                    ? "Couldn't delete 1 game"
                    : `Couldn't delete ${failed} games`
            );
        }
        setBulkDeleting(false);
        setBusy(false);
    };

    const handleBulkDownload = async () => {
        for (const game of selectedGames) {
            await handleDownload(game);
        }
    };

    const handleBulkCompare = () => {
        navigate(
            `/compare?gameIDs=${selectedGames.map((game) => game.id).join(",")}`
        );
    };

    const selectedAnalysisCount = selectedGames.reduce(
        (sum, game) => sum + game.analysis_count,
        0
    );
    const canCompare =
        selectedGames.length >= 2 && selectedGames.length <= MAX_COMPARE_LANES;

    const handleRename = async () => {
        if (!renaming) return;
        setBusy(true);
        try {
            const { data } = await api.patch<HistoryEntry>(
                `${GAMES_URL}${renaming.id}/`,
                { name: newName.trim() }
            );
            setGames((prev) =>
                prev.map((game) =>
                    game.id === renaming.id
                        ? {
                              ...game,
                              name: data.name,
                              updated_at: data.updated_at,
                          }
                        : game
                )
            );
            setRenaming(null);
        } catch (error) {
            toast.error(`Couldn't rename the game: ${getErrorMessage(error)}`);
        } finally {
            setBusy(false);
        }
    };

    const handleDelete = async () => {
        if (!deleting) return;
        setBusy(true);
        try {
            await api.delete(`${GAMES_URL}${deleting.id}/`);
            setGames((prev) => prev.filter((game) => game.id !== deleting.id));
            setSelectedIds((prev) => {
                const next = new Set(prev);
                next.delete(deleting.id);
                return next;
            });
            toast.success(`Deleted “${displayName(deleting)}”`);
            setDeleting(null);
        } catch (error) {
            toast.error(`Couldn't delete the game: ${getErrorMessage(error)}`);
        } finally {
            setBusy(false);
        }
    };

    const handleDownload = async (game: GameSummary) => {
        try {
            const { data } = await api.get<HistoryEntry>(
                `${GAMES_URL}${game.id}`
            );
            // Games saved before live games kept an SGF have none: write one.
            const sgf = data.sgf_data || movesToSgf(data.game_data);
            const filename =
                displayName(game)
                    .replace(/[^\w\- ]+/g, "")
                    .trim()
                    .replace(/\s+/g, "-") || "game";
            downloadTextFile(`${filename}.sgf`, sgf);
        } catch (error) {
            toast.error(
                `Couldn't download the game: ${getErrorMessage(error)}`
            );
        }
    };

    if (loading) {
        return <SavedGamesSkeleton />;
    }

    return (
        <Container maxWidth="md" sx={{ py: 4 }}>
            <Typography variant="h4" component="h1" fontWeight={600}>
                Saved games
            </Typography>

            {loadError ? (
                <Alert
                    severity="error"
                    sx={{ mt: 2 }}
                    action={
                        <Button
                            color="inherit"
                            size="small"
                            onClick={() => void fetchGames()}
                        >
                            Try again
                        </Button>
                    }
                >
                    Couldn&apos;t load your saved games. {loadError}
                </Alert>
            ) : games.length === 0 ? (
                <Box sx={{ textAlign: "center", py: 8 }}>
                    <Typography variant="h6" component="p" gutterBottom>
                        No saved games yet
                    </Typography>
                    <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mb: 3 }}
                    >
                        Open a game on the Analyze page and press the bookmark
                        above the board to keep it here with its analyses.
                    </Typography>
                    <Button
                        variant="contained"
                        component={RouterLink}
                        to="/analyze/"
                    >
                        Analyze a game
                    </Button>
                </Box>
            ) : (
                <>
                    <Typography
                        variant="body2"
                        color="text.secondary"
                        sx={{ mb: 2 }}
                        role="status"
                    >
                        {query.trim()
                            ? `${shownGames.length} of ${games.length} games`
                            : games.length === 1
                              ? "1 game"
                              : `${games.length} games`}
                    </Typography>
                    <Stack
                        direction={{ xs: "column", sm: "row" }}
                        spacing={2}
                        sx={{ mb: 2 }}
                    >
                        <TextField
                            size="small"
                            fullWidth
                            placeholder="Search by game or player name"
                            value={query}
                            onChange={(event) => setQuery(event.target.value)}
                            slotProps={{
                                htmlInput: { "aria-label": "Search games" },
                                input: {
                                    startAdornment: (
                                        <InputAdornment position="start">
                                            <SearchIcon fontSize="small" />
                                        </InputAdornment>
                                    ),
                                },
                            }}
                        />
                        <TextField
                            select
                            size="small"
                            label="Sort by"
                            value={sortKey}
                            onChange={(event) =>
                                setSortKey(event.target.value as SortKey)
                            }
                            sx={{ minWidth: 200 }}
                        >
                            {SORT_OPTIONS.map((option) => (
                                <MenuItem
                                    key={option.value}
                                    value={option.value}
                                >
                                    {option.label}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Stack>

                    {shownGames.length > 0 && (
                        <Paper
                            variant="outlined"
                            sx={{
                                position: "sticky",
                                top: 8,
                                zIndex: 2,
                                mb: 2,
                                px: 1,
                                py: 0.5,
                                display: "flex",
                                alignItems: "center",
                                flexWrap: "wrap",
                                gap: 1,
                                bgcolor:
                                    selectedGames.length > 0
                                        ? "action.selected"
                                        : "background.paper",
                            }}
                        >
                            <Checkbox
                                checked={allShownSelected}
                                indeterminate={
                                    selectedGames.length > 0 &&
                                    !allShownSelected
                                }
                                onChange={toggleSelectAll}
                                slotProps={{
                                    input: {
                                        "aria-label": allShownSelected
                                            ? "Deselect all games"
                                            : "Select all games",
                                    },
                                }}
                            />
                            <Typography
                                variant="body2"
                                sx={{ mr: "auto" }}
                                aria-live="polite"
                            >
                                {selectedGames.length === 0
                                    ? "Select all"
                                    : `${selectedGames.length} selected`}
                            </Typography>
                            {selectedGames.length > 0 && (
                                <>
                                    <Tooltip
                                        title={
                                            canCompare
                                                ? ""
                                                : `Select 2 to ${MAX_COMPARE_LANES} games to compare`
                                        }
                                    >
                                        <span>
                                            <Button
                                                size="small"
                                                startIcon={
                                                    <CompareArrowsIcon />
                                                }
                                                disabled={!canCompare}
                                                onClick={handleBulkCompare}
                                            >
                                                Compare
                                            </Button>
                                        </span>
                                    </Tooltip>
                                    <Button
                                        size="small"
                                        startIcon={<DownloadIcon />}
                                        onClick={() =>
                                            void handleBulkDownload()
                                        }
                                    >
                                        Download SGF
                                    </Button>
                                    <Button
                                        size="small"
                                        color="error"
                                        startIcon={<DeleteIcon />}
                                        disabled={busy}
                                        onClick={() => setBulkDeleting(true)}
                                    >
                                        Delete
                                    </Button>
                                    <Tooltip title="Clear selection">
                                        <IconButton
                                            size="small"
                                            aria-label="Clear selection"
                                            onClick={clearSelection}
                                        >
                                            <CloseIcon fontSize="small" />
                                        </IconButton>
                                    </Tooltip>
                                </>
                            )}
                        </Paper>
                    )}

                    {shownGames.length === 0 ? (
                        <Typography
                            variant="body2"
                            color="text.secondary"
                            sx={{ py: 4, textAlign: "center" }}
                        >
                            No games match “{query.trim()}”.
                        </Typography>
                    ) : (
                        <Stack component="ul" spacing={2} sx={{ p: 0, m: 0 }}>
                            {shownGames.map((game) => (
                                <GameCard
                                    key={game.id}
                                    game={game}
                                    selected={selectedIds.has(game.id)}
                                    onToggleSelected={() =>
                                        toggleSelected(game.id)
                                    }
                                    onRename={() => {
                                        setNewName(game.name);
                                        setRenaming(game);
                                    }}
                                    onDownload={() => void handleDownload(game)}
                                    onDelete={() => setDeleting(game)}
                                />
                            ))}
                        </Stack>
                    )}
                </>
            )}

            <Dialog
                open={renaming !== null}
                onClose={() => setRenaming(null)}
                maxWidth="xs"
                fullWidth
            >
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        void handleRename();
                    }}
                >
                    <DialogTitle>Rename game</DialogTitle>
                    <DialogContent>
                        <TextField
                            autoFocus
                            fullWidth
                            margin="dense"
                            label="Name"
                            value={newName}
                            onChange={(event) => setNewName(event.target.value)}
                            slotProps={{ htmlInput: { maxLength: 255 } }}
                        />
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setRenaming(null)}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={busy}
                        >
                            Rename
                        </Button>
                    </DialogActions>
                </form>
            </Dialog>

            <ConfirmDialog
                open={deleting !== null}
                title={`Delete “${deleting ? displayName(deleting) : ""}”?`}
                confirmLabel="Delete"
                onCancel={() => setDeleting(null)}
                onConfirm={() => void handleDelete()}
            >
                {deleting && deleting.analysis_count > 0
                    ? `The game and its ${deleting.analysis_count === 1 ? "saved analysis" : `${deleting.analysis_count} saved analyses`} are deleted. This can't be undone.`
                    : "This can't be undone."}
            </ConfirmDialog>

            <ConfirmDialog
                open={bulkDeleting}
                title={
                    selectedGames.length === 1
                        ? "Delete 1 game?"
                        : `Delete ${selectedGames.length} games?`
                }
                confirmLabel="Delete"
                onCancel={() => setBulkDeleting(false)}
                onConfirm={() => void handleBulkDelete()}
            >
                {selectedAnalysisCount > 0
                    ? `The games and their ${selectedAnalysisCount === 1 ? "saved analysis" : `${selectedAnalysisCount} saved analyses`} are deleted. This can't be undone.`
                    : "This can't be undone."}
            </ConfirmDialog>
        </Container>
    );
};

export default SavedGames;
