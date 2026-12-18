import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import {
    type ActiveElement,
    CategoryScale,
    type Chart,
    type ChartData,
    type ChartEvent,
    Chart as ChartJS,
    Filler,
    LineElement,
    LinearScale,
    PointElement,
    Tooltip,
    type TooltipItem,
} from "chart.js";
import { getRelativePosition } from "chart.js/helpers";
import { useMemo, useRef, useState } from "react";
import { Line } from "react-chartjs-2";

ChartJS.register(
    CategoryScale,
    LinearScale,
    PointElement,
    LineElement,
    Filler,
    Tooltip
);

type WinratePoint = { black: number; white: number };

/** One line on a multi-line chart (Compare: one per lane). */
export type WinRateSeries = {
    label: string;
    color: string;
    data: (WinratePoint | null)[];
};

// The plot area is a mid grey in both themes, so Black's and White's
// shading both stand out against it.
const PLOT_BACKGROUND = "#9e9e9e";
const BLACK_AREA = "rgba(17, 17, 17, 0.88)";
const WHITE_AREA = "rgba(250, 250, 250, 0.92)";

/**
 * Black's win rate over the game, on a fixed 0–100% axis. The area between
 * the line and 50% is shaded black where Black leads and white where White
 * does, so a lead changing hands crosses the middle line.
 */
const WinRate = ({
    data: dataProp,
    setMove,
    currentMove,
    scoreLead,
    emptyText = "Run AI analysis to see the win rate graph",
    series,
}: {
    /** One entry per position; null where that position was not analyzed. */
    data: (WinratePoint | null)[] | null | undefined;
    setMove: (n: number) => void;
    currentMove: number;
    /** KataGo's score lead at the current move (positive = Black ahead). */
    scoreLead?: number | null;
    /** Shown instead of the chart while there is no data. */
    emptyText?: string;
    /**
     * Several lines instead of `data` (Compare), each in its lane's colour
     * and without the black/white shading.
     */
    series?: WinRateSeries[];
}) => {
    let data = dataProp;
    const multi = series !== undefined;
    const seriesWithData = (series ?? []).filter((s) =>
        s.data.some((point) => point !== null)
    );
    if (multi) {
        // The longest lane sets the x axis; all lanes share one game.
        const longest = seriesWithData.reduce<(WinratePoint | null)[]>(
            (acc, s) => (s.data.length > acc.length ? s.data : acc),
            []
        );
        data = longest.length > 0 ? longest : null;
    }
    const theme = useTheme();
    const [hoverX, setHoverX] = useState<number | null>(null);
    const chartRef = useRef<Chart<"line"> | null>(null);

    const dataLength = data?.length ?? 0;
    // Read inside the memoized plugin, which would otherwise keep the
    // length from the first render (0) and never draw the move line.
    const dataLengthRef = useRef(dataLength);
    dataLengthRef.current = dataLength;
    const dataRef = useRef(data);
    dataRef.current = data;
    const seriesRef = useRef(seriesWithData);
    seriesRef.current = seriesWithData;

    const textColor = theme.palette.text.secondary;

    const options = useMemo(
        () => ({
            responsive: true,
            maintainAspectRatio: false,
            animation: false as const,
            interaction: { mode: "index" as const, intersect: false },
            plugins: {
                legend: { display: false },
                tooltip: {
                    displayColors: false,
                    callbacks: {
                        title: (items: TooltipItem<"line">[]) =>
                            `Move ${items[0]?.dataIndex ?? 0}`,
                        label: (item: TooltipItem<"line">) => {
                            const lane = seriesRef.current[item.datasetIndex];
                            if (seriesRef.current.length > 0 && lane) {
                                const p = lane.data[item.dataIndex];
                                return `${lane.label}: ${p ? `Black ${p.black.toFixed(1)}%` : "not analyzed"}`;
                            }
                            const point = dataRef.current?.[item.dataIndex];
                            if (!point) return "Not analyzed";
                            return `Black ${point.black.toFixed(1)}% · White ${point.white.toFixed(1)}%`;
                        },
                    },
                },
                verticalLine: {
                    hoverX: hoverX,
                    currentMove: currentMove,
                },
            },
            scales: {
                y: {
                    min: 0,
                    max: 100,
                    title: {
                        display: true,
                        text: "Black win rate (%)",
                        color: textColor,
                    },
                    ticks: { stepSize: 25, color: textColor },
                    grid: {
                        color: (ctx: { tick: { value: number } }) =>
                            ctx.tick.value === 50
                                ? "rgba(0,0,0,0.55)"
                                : "rgba(0,0,0,0.12)",
                    },
                },
                x: {
                    title: { display: true, text: "Move", color: textColor },
                    ticks: { color: textColor, maxTicksLimit: 10 },
                    grid: { display: false },
                },
            },
            onHover: (
                event: ChartEvent,
                _active: ActiveElement[],
                chart: Chart
            ) => {
                const chartArea = chart.chartArea;
                const xScale = chart.scales.x;

                const { x: mouseX, y: mouseY } = getRelativePosition(
                    event as unknown as MouseEvent,
                    chart
                );

                if (
                    mouseX < chartArea.left ||
                    mouseX > chartArea.right ||
                    mouseY < chartArea.top ||
                    mouseY > chartArea.bottom
                ) {
                    setHoverX(null);
                } else {
                    const xValue = xScale.getValueForPixel(mouseX) ?? 0;
                    const snappedIndex = Math.max(
                        0,
                        Math.min(dataLength - 1, Math.round(xValue))
                    );
                    setHoverX(xScale.getPixelForValue(snappedIndex));
                }
            },
            onClick: (
                event: ChartEvent,
                _elements: ActiveElement[],
                chart: Chart
            ) => {
                const chartArea = chart.chartArea;
                const xScale = chart.scales.x;
                const { x: mouseX, y: mouseY } = getRelativePosition(
                    event as unknown as MouseEvent,
                    chart
                );
                if (
                    mouseX < chartArea.left ||
                    mouseX > chartArea.right ||
                    mouseY < chartArea.top ||
                    mouseY > chartArea.bottom
                ) {
                    return;
                }
                const xValue = xScale.getValueForPixel(mouseX) ?? 0;
                const snappedIndex = Math.max(
                    0,
                    Math.min(dataLength - 1, Math.round(xValue))
                );
                setMove(snappedIndex);
            },
        }),
        [hoverX, currentMove, dataLength, setMove, textColor]
    );

    const plugins = useMemo(
        () => [
            {
                id: "plotBackground",
                beforeDraw: (chart: Chart) => {
                    const { ctx, chartArea } = chart;
                    if (!chartArea) return;
                    ctx.save();
                    ctx.fillStyle = PLOT_BACKGROUND;
                    ctx.fillRect(
                        chartArea.left,
                        chartArea.top,
                        chartArea.width,
                        chartArea.height
                    );
                    ctx.restore();
                },
            },
            {
                id: "verticalLine",
                afterDraw: (chart: Chart) => {
                    const pluginOpts = (
                        chart.options.plugins as {
                            verticalLine?: {
                                hoverX?: number | null;
                                currentMove?: number;
                            };
                        }
                    ).verticalLine;

                    const { ctx: canvasContext, chartArea, scales } = chart;
                    const xScale = scales.x;

                    // Current move: teal dashed line.
                    const currentMoveValue = pluginOpts?.currentMove;
                    const length = dataLengthRef.current;
                    if (
                        currentMoveValue != null &&
                        length > 0 &&
                        currentMoveValue >= 0 &&
                        currentMoveValue < length
                    ) {
                        const currentX =
                            xScale.getPixelForValue(currentMoveValue);
                        canvasContext.save();
                        canvasContext.beginPath();
                        canvasContext.moveTo(currentX, chartArea.top);
                        canvasContext.lineTo(currentX, chartArea.bottom);
                        canvasContext.lineWidth = 2;
                        canvasContext.strokeStyle = "rgba(0, 150, 136, 0.9)";
                        canvasContext.setLineDash([4, 4]);
                        canvasContext.stroke();
                        canvasContext.restore();
                    }

                    // Pointer: red solid line.
                    const hoverXValue = pluginOpts?.hoverX;
                    if (hoverXValue != null) {
                        canvasContext.save();
                        canvasContext.beginPath();
                        canvasContext.moveTo(hoverXValue, chartArea.top);
                        canvasContext.lineTo(hoverXValue, chartArea.bottom);
                        canvasContext.lineWidth = 2;
                        canvasContext.strokeStyle = "rgba(255, 0, 0, 0.8)";
                        canvasContext.setLineDash([]);
                        canvasContext.stroke();
                        canvasContext.restore();
                    }
                },
            },
            {
                id: "eventListener",
                beforeEvent: (
                    _chart: Chart,
                    args: { event: { type: string } }
                ) => {
                    if (args.event.type === "mouseout") {
                        setHoverX(null);
                    }
                },
            },
        ],
        []
    );

    const lineData = useMemo((): ChartData<"line"> => {
        const points = data ?? [];
        if (multi) {
            return {
                labels: Array.from({ length: points.length }, (_, i) => i),
                datasets: seriesWithData.map((s) => ({
                    label: s.label,
                    data: s.data.map((rate) => (rate ? rate.black : null)),
                    borderColor: s.color,
                    backgroundColor: s.color,
                    borderWidth: 2,
                    tension: 0.2,
                    pointRadius: 0,
                    pointHoverRadius: 3,
                    spanGaps: true,
                    fill: false,
                })),
            };
        }
        return {
            labels: Array.from({ length: points.length }, (_, i) => i),
            datasets: [
                {
                    label: "Black win rate",
                    data: points.map((rate) => (rate ? rate.black : null)),
                    borderColor: "rgba(66, 66, 66, 0.9)",
                    borderWidth: 1.5,
                    tension: 0.2,
                    pointRadius: 0,
                    pointHoverRadius: 3,
                    spanGaps: true,
                    fill: {
                        target: { value: 50 },
                        above: BLACK_AREA,
                        below: WHITE_AREA,
                    },
                },
            ],
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [data, multi, series]);

    if (!data || data.length === 0) {
        return (
            <Box
                sx={{ my: 1, width: "100%", px: 2, py: 2, textAlign: "center" }}
            >
                <Typography variant="body2" color="text.secondary">
                    {emptyText}
                </Typography>
            </Box>
        );
    }

    if (multi) {
        return (
            <>
                <Box sx={{ mt: 1, px: 1, textAlign: "center" }} role="status">
                    <Typography variant="body2" component="span">
                        Move {currentMove}, Black's win rate:{" "}
                    </Typography>
                    {seriesWithData.map((s) => {
                        const p = s.data[currentMove];
                        return (
                            <Typography
                                key={s.label}
                                variant="body2"
                                component="span"
                                sx={{ whiteSpace: "nowrap", mx: 0.5 }}
                            >
                                <Box
                                    component="span"
                                    aria-hidden
                                    sx={{
                                        display: "inline-block",
                                        width: 10,
                                        height: 10,
                                        borderRadius: "50%",
                                        bgcolor: s.color,
                                        mr: 0.5,
                                    }}
                                />
                                {s.label}{" "}
                                <strong>
                                    {p ? `${p.black.toFixed(1)}%` : "–"}
                                </strong>
                            </Typography>
                        );
                    })}
                </Box>
                <Box
                    sx={{
                        position: "relative",
                        mb: 1,
                        height: 200,
                        width: "100%",
                        cursor: "pointer",
                    }}
                >
                    <Line
                        ref={chartRef}
                        data={lineData}
                        options={options}
                        plugins={plugins}
                        aria-label="Black's win rate by move for each lane. Click to jump to a move."
                        role="img"
                    />
                </Box>
            </>
        );
    }

    const current = data[currentMove] ?? null;
    const leader = current
        ? current.black >= current.white
            ? "Black"
            : "White"
        : null;

    return (
        <>
            <Typography
                variant="body2"
                sx={{ textAlign: "center", mt: 1, px: 1 }}
                role="status"
            >
                Move {currentMove}:{" "}
                {current && leader ? (
                    <>
                        <strong>
                            {leader}{" "}
                            {Math.max(current.black, current.white).toFixed(1)}%
                        </strong>{" "}
                        <Typography
                            component="span"
                            variant="body2"
                            color="text.secondary"
                        >
                            ({leader === "Black" ? "White" : "Black"}{" "}
                            {Math.min(current.black, current.white).toFixed(1)}
                            %)
                        </Typography>
                    </>
                ) : (
                    <Typography
                        component="span"
                        variant="body2"
                        color="text.secondary"
                    >
                        not analyzed
                    </Typography>
                )}
            </Typography>
            <Box
                sx={{
                    position: "relative",
                    mb: 1,
                    height: 200,
                    width: "100%",
                    cursor: "pointer",
                }}
            >
                <Line
                    ref={chartRef}
                    data={lineData}
                    options={options}
                    plugins={plugins}
                    aria-label="Black's win rate by move. Click to jump to a move."
                    role="img"
                />
            </Box>
            {typeof scoreLead === "number" ? (
                <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ textAlign: "center", mb: 1 }}
                    aria-label="score lead"
                >
                    Score lead (KataGo):{" "}
                    <strong>
                        {Math.abs(scoreLead) < 0.05
                            ? "even"
                            : `${scoreLead > 0 ? "B" : "W"}+${Math.abs(scoreLead).toFixed(1)}`}
                    </strong>
                </Typography>
            ) : null}
        </>
    );
};

export default WinRate;
