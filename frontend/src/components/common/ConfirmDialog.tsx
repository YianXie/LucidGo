import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogTitle from "@mui/material/DialogTitle";
import type { ReactNode } from "react";

/** Asks before an action that can't be undone. */
const ConfirmDialog = ({
    open,
    title,
    children,
    confirmLabel,
    cancelLabel = "Cancel",
    destructive = true,
    onConfirm,
    onCancel,
}: {
    open: boolean;
    title: string;
    children?: ReactNode;
    confirmLabel: string;
    cancelLabel?: string;
    destructive?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}) => (
    <Dialog open={open} onClose={onCancel} maxWidth="xs" fullWidth>
        <DialogTitle>{title}</DialogTitle>
        {children && (
            <DialogContent>
                <DialogContentText component="div">
                    {children}
                </DialogContentText>
            </DialogContent>
        )}
        <DialogActions>
            <Button onClick={onCancel} autoFocus>
                {cancelLabel}
            </Button>
            <Button
                onClick={onConfirm}
                color={destructive ? "error" : "primary"}
                variant="contained"
            >
                {confirmLabel}
            </Button>
        </DialogActions>
    </Dialog>
);

export default ConfirmDialog;
