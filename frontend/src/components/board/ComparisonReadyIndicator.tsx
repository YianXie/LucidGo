import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { useForkRef } from "@mui/material/utils";
import { forwardRef, useEffect, useRef } from "react";

type ComparisonReadyIndicatorProps = {
    games: string[];
    onCompare: () => void;
};

/** Space kept between the bar and the bottom of the window. */
const BAR_MARGIN = 16;

/**
 * The bar shown while boards are selected for comparison. It floats over the
 * bottom of the page, so it publishes its height as `--compare-bar-space`
 * (pages add that much padding) and lifts the bottom toasts above itself.
 */
const ComparisonReadyIndicator = forwardRef<
    HTMLDivElement,
    ComparisonReadyIndicatorProps
>(({ games, onCompare }, ref) => {
    const ownRef = useRef<HTMLDivElement>(null);
    const handleRef = useForkRef(ref, ownRef);

    useEffect(() => {
        const el = ownRef.current;
        if (!el) return;
        const root = document.documentElement;
        const update = () => {
            const space = el.offsetHeight + BAR_MARGIN * 2;
            root.style.setProperty("--compare-bar-space", `${space}px`);
            root.style.setProperty("--toastify-toast-bottom", `${space}px`);
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(el);
        return () => {
            observer.disconnect();
            root.style.removeProperty("--compare-bar-space");
            root.style.removeProperty("--toastify-toast-bottom");
        };
    }, []);

    return (
        <Paper
            ref={handleRef}
            elevation={8}
            role="region"
            aria-label="Boards selected for comparison"
            sx={{
                position: "fixed",
                bottom: BAR_MARGIN,
                left: { xs: BAR_MARGIN, md: `calc(88px + ${BAR_MARGIN}px)` },
                right: BAR_MARGIN,
                mx: "auto",
                maxWidth: 960,
                display: "flex",
                flexWrap: { xs: "wrap", sm: "nowrap" },
                gap: 1.5,
                justifyContent: "space-between",
                alignItems: "center",
                px: 2.5,
                py: 1.5,
                borderRadius: 3,
                bgcolor: "primary.main",
                color: "primary.contrastText",
                zIndex: (theme) => theme.zIndex.snackbar,
            }}
        >
            <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" sx={{ opacity: 0.85 }}>
                    {games.length >= 2
                        ? `Compare ${games.length} boards`
                        : "Select at least 2 boards to compare"}
                </Typography>
                <Typography
                    fontWeight={500}
                    sx={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                    }}
                >
                    {games.join(" · ")}
                </Typography>
            </Box>
            <Button
                variant="contained"
                color="inherit"
                onClick={onCompare}
                disabled={games.length < 2}
                sx={{
                    flexShrink: 0,
                    textTransform: "none",
                    fontWeight: 600,
                    color: "primary.dark",
                    bgcolor: "#fff",
                    "&:hover": { bgcolor: "grey.100" },
                    "&.Mui-disabled": {
                        bgcolor: "rgba(255, 255, 255, 0.35)",
                        color: "rgba(255, 255, 255, 0.8)",
                    },
                }}
            >
                Compare
            </Button>
        </Paper>
    );
});

export default ComparisonReadyIndicator;
