import { useTheme } from "@mui/material/styles";

// The "eye" mark: eight stones around one empty teal point. In Go an eye is
// what keeps a group alive. Same geometry as public/logo.svg and favicon.svg.
const STONES = Array.from({ length: 8 }, (_, i) => {
    const angle = (i * Math.PI) / 4;
    return [32 + 20 * Math.cos(angle), 32 + 20 * Math.sin(angle)] as const;
});

export const LOGO_COLORS = {
    light: { stone: "#17191E", point: "#0E9384" },
    dark: { stone: "#F2EFE7", point: "#2DD4BF" },
} as const;

type LogoMarkProps = {
    size?: number;
    /** Accessible name; omit when visible text next to the mark names it. */
    title?: string;
};

const LogoMark = ({ size = 40, title }: LogoMarkProps) => {
    const { stone, point } = LOGO_COLORS[useTheme().palette.mode];
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 64 64"
            role={title ? "img" : undefined}
            aria-label={title}
            aria-hidden={title ? undefined : true}
            style={{ display: "block", flexShrink: 0 }}
        >
            {STONES.map(([cx, cy]) => (
                <circle
                    key={`${cx},${cy}`}
                    cx={cx}
                    cy={cy}
                    r={7.4}
                    fill={stone}
                />
            ))}
            <circle cx={32} cy={32} r={6.5} fill={point} />
        </svg>
    );
};

export default LogoMark;
