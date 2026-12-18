import type { HistoryAnalysisSession } from "@/types/game";
import {
    describeSessionConfig,
    describeSessionMeta,
} from "@/utils/analysisSession";
import CheckIcon from "@mui/icons-material/Check";
import HistoryIcon from "@mui/icons-material/History";
import IconButton from "@mui/material/IconButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import ListSubheader from "@mui/material/ListSubheader";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Tooltip from "@mui/material/Tooltip";

/**
 * The history button beside "Analysis settings" on a saved game: lists the
 * game's saved analyses (newest first) with the settings each ran with.
 */
const SavedAnalysesMenu = ({
    sessions,
    selectedId,
    anchor,
    onOpen,
    onClose,
    onSelect,
}: {
    sessions: HistoryAnalysisSession[];
    selectedId: string | null;
    anchor: Element | null;
    onOpen: (anchor: HTMLElement) => void;
    onClose: () => void;
    onSelect: (sessionId: string) => void;
}) => (
    <>
        <Tooltip title="Saved analyses of this game" arrow>
            <IconButton
                size="medium"
                aria-label="Saved analyses"
                onClick={(e) => {
                    e.stopPropagation();
                    onOpen(e.currentTarget);
                }}
            >
                <HistoryIcon fontSize="medium" />
            </IconButton>
        </Tooltip>
        <Menu
            anchorEl={anchor}
            open={Boolean(anchor)}
            onClose={onClose}
            anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
            transformOrigin={{ vertical: "top", horizontal: "right" }}
            slotProps={{ list: { autoFocusItem: true, dense: true } }}
        >
            <ListSubheader sx={{ lineHeight: 2.5 }}>
                Saved analyses (newest first)
            </ListSubheader>
            {sessions.map((session, index) => (
                <MenuItem
                    key={session.id}
                    selected={session.id === selectedId}
                    onClick={() => {
                        onSelect(session.id);
                        onClose();
                    }}
                >
                    <ListItemIcon>
                        {session.id === selectedId && (
                            <CheckIcon color="primary" />
                        )}
                    </ListItemIcon>
                    <ListItemText
                        primary={
                            describeSessionConfig(session) +
                            (index === 0 ? " (latest)" : "")
                        }
                        secondary={describeSessionMeta(session)}
                    />
                </MenuItem>
            ))}
        </Menu>
    </>
);

export default SavedAnalysesMenu;
