import { useEffect, useRef } from "react";

/** How far Shift+arrow jumps, matching the fast-forward buttons. */
export const KEY_JUMP_AMOUNT = 5;
/** Larger than any game: Home/End clamp to the first/last move. */
const WHOLE_GAME = 100000;

/** True when the key press belongs to a control that uses arrow keys itself. */
const isTypingTarget = (target: EventTarget | null): boolean => {
    if (!(target instanceof HTMLElement)) return false;
    if (target.isContentEditable) return true;
    if (target instanceof HTMLTextAreaElement) return true;
    if (target instanceof HTMLSelectElement) return true;
    if (target instanceof HTMLInputElement) {
        return !["checkbox", "radio", "button"].includes(target.type);
    }
    return (
        target.closest(
            '[role="slider"], [role="tab"], [role="tablist"], [role="menu"], [role="listbox"], [role="combobox"], [role="dialog"]'
        ) !== null
    );
};

/**
 * Step through a game with the keyboard: ←/→ one move, Shift+←/→ five,
 * Home/End the first/last move. Pass null to turn it off (no game loaded,
 * or a live game where the position can't be changed).
 */
const useMoveKeys = (onMoveChange: ((amount: number) => void) | null) => {
    const handlerRef = useRef(onMoveChange);
    handlerRef.current = onMoveChange;

    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            const handler = handlerRef.current;
            if (!handler || event.defaultPrevented) return;
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            if (isTypingTarget(event.target)) return;

            const jump = event.shiftKey ? KEY_JUMP_AMOUNT : 1;
            let amount: number;
            if (event.key === "ArrowLeft") amount = -jump;
            else if (event.key === "ArrowRight") amount = jump;
            else if (event.key === "Home") amount = -WHOLE_GAME;
            else if (event.key === "End") amount = WHOLE_GAME;
            else return;

            event.preventDefault();
            handler(amount);
        };
        window.addEventListener("keydown", onKeyDown);
        return () => window.removeEventListener("keydown", onKeyDown);
    }, []);
};

export default useMoveKeys;
