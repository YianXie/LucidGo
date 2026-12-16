import placeStoneSoundInstance from "@/assets/sounds/placeStoneSoundInstance";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import type { ReactNode } from "react";

const ControlMoveButton = ({
    icon,
    label,
    shortcut,
    amount,
    onMoveChange,
    disabled,
}: {
    icon: ReactNode;
    label: string;
    /** The key that does the same, shown in the tooltip (e.g. "→"). */
    shortcut?: string;
    amount: number;
    onMoveChange: (amount: number) => void;
    disabled: boolean;
}) => {
    return (
        <Tooltip
            title={disabled ? "" : shortcut ? `${label} (${shortcut})` : label}
            arrow
            placement="top"
        >
            <span>
                <IconButton
                    disabled={disabled}
                    aria-label={label}
                    onClick={() => {
                        placeStoneSoundInstance.currentTime = 0;
                        void placeStoneSoundInstance.play();
                        onMoveChange(amount);
                    }}
                >
                    {icon}
                </IconButton>
            </span>
        </Tooltip>
    );
};

export default ControlMoveButton;
