import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Box from "@mui/material/Box";
import Checkbox from "@mui/material/Checkbox";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";

const fieldRowSx = { display: "flex", alignItems: "center", gap: 2 } as const;

/**
 * A field label that shows an optional dotted-underline tooltip.
 */
const ConfigLabel = ({
    label,
    tooltip,
}: {
    label: string;
    tooltip?: string;
}) => {
    if (tooltip) {
        return (
            <Tooltip title={tooltip} placement="top" arrow>
                <Typography
                    variant="body1"
                    sx={{
                        textDecoration: "underline",
                        textDecorationStyle: "dotted",
                    }}
                >
                    {label}
                </Typography>
            </Tooltip>
        );
    }
    return <Typography variant="body1">{label}</Typography>;
};

/**
 * A labeled text/number input field row used in config forms.
 */
const ConfigTextField = ({
    label,
    value,
    type = "text",
    onChange,
    inputProps,
    tooltip,
    error,
    helperText,
    disabled = false,
}: {
    label: string;
    value: string | number;
    type?: string;
    onChange: (value: string) => void;
    inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
    tooltip?: string;
    error?: boolean;
    helperText?: string;
    disabled?: boolean;
}) => {
    return (
        <Box sx={fieldRowSx}>
            <ConfigLabel label={label} tooltip={tooltip} />
            <TextField
                variant="standard"
                type={type}
                value={value}
                error={error}
                helperText={helperText}
                disabled={disabled}
                slotProps={{
                    htmlInput: inputProps ? { ...inputProps } : undefined,
                }}
                onChange={(e) => onChange(e.target.value)}
            />
        </Box>
    );
};

/**
 * A labeled checkbox field row used in config forms.
 */
const ConfigCheckbox = ({
    label,
    checked,
    tooltip,
    onChange,
}: {
    label: string;
    checked: boolean;
    tooltip?: string;
    onChange: (checked: boolean) => void;
}) => {
    return (
        <Box sx={{ ...fieldRowSx, gap: 1 }}>
            <Checkbox
                checked={checked}
                onChange={(e) => onChange(e.target.checked)}
                sx={{ width: 16, p: 0 }}
            />
            <ConfigLabel label={label} tooltip={tooltip} />
        </Box>
    );
};

/**
 * A labeled slider field row used in config forms.
 */
const ConfigSlider = ({
    label,
    value,
    onChange,
    min,
    max,
    step,
    ariaLabel,
    tooltip,
    formatValue = (v: number) => String(v),
}: {
    label: string;
    value: number;
    onChange: (value: number) => void;
    min: number;
    max: number;
    step: number;
    ariaLabel: string;
    tooltip?: string;
    /** How a value reads in the end labels and the thumb (e.g. 0 = "No limit"). */
    formatValue?: (value: number) => string;
}) => {
    return (
        <Box sx={fieldRowSx}>
            <ConfigLabel label={label} tooltip={tooltip} />
            <Stack
                direction="row"
                spacing={2}
                sx={{ flex: 1, minWidth: 0, alignItems: "center" }}
            >
                <Typography variant="body2" sx={{ whiteSpace: "nowrap" }}>
                    {formatValue(min)}
                </Typography>
                <Slider
                    value={value}
                    onChange={(_, v) => onChange(v as number)}
                    min={min}
                    max={max}
                    step={step}
                    valueLabelDisplay="auto"
                    valueLabelFormat={formatValue}
                    getAriaValueText={formatValue}
                    aria-label={ariaLabel}
                />
                <Typography variant="body2" sx={{ whiteSpace: "nowrap" }}>
                    {formatValue(max)}
                </Typography>
            </Stack>
        </Box>
    );
};

/**
 * A labeled select/dropdown field row used in config forms.
 */
const ConfigSelect = ({
    label,
    value,
    onChange,
    options,
    id,
    tooltip,
    labelID,
    disabled = false,
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    options: { value: string; label: string; disabled?: boolean }[];
    id?: string;
    tooltip?: string;
    labelID?: string;
    disabled?: boolean;
}) => {
    return (
        <Box sx={fieldRowSx}>
            <ConfigLabel label={label} tooltip={tooltip} />
            <Select
                variant="standard"
                value={value}
                onChange={(e) => onChange(e.target.value)}
                // Shows the label of an option whose value is "".
                displayEmpty
                disabled={disabled}
                id={id}
                labelId={labelID}
            >
                {options.map((opt) => (
                    <MenuItem
                        key={opt.value}
                        value={opt.value}
                        disabled={opt.disabled}
                    >
                        {opt.label}
                    </MenuItem>
                ))}
            </Select>
        </Box>
    );
};

/**
 * A collapsible accordion section for grouping related config fields.
 */
const ConfigSection = ({
    title,
    subtitle,
    defaultExpanded = false,
    children,
}: {
    title: string;
    /** A short line beside the title, e.g. what the section holds. */
    subtitle?: string;
    defaultExpanded?: boolean;
    children: React.ReactNode;
}) => {
    return (
        <Accordion
            defaultExpanded={defaultExpanded}
            disableGutters
            elevation={0}
            slotProps={{
                transition: {
                    // Bring a section that opened below the fold into view,
                    // e.g. Advanced at the bottom of the analysis panel.
                    onEntered: (node: HTMLElement) =>
                        node.parentElement?.scrollIntoView({
                            block: "nearest",
                            behavior: "smooth",
                        }),
                },
            }}
            sx={{
                // Clear the sticky "Analysis settings" header when scrolled.
                scrollMarginTop: 56,
                border: "1px solid",
                borderColor: "divider",
                "&:not(:last-child)": { borderBottom: 0 },
                "&::before": { display: "none" },
            }}
        >
            <AccordionSummary
                expandIcon={<ExpandMoreIcon />}
                sx={{
                    minHeight: 44,
                    "& .MuiAccordionSummary-content": { my: 1 },
                }}
            >
                <Typography variant="subtitle1" fontWeight={500}>
                    {title}
                </Typography>
                {subtitle && (
                    <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ ml: 1, alignSelf: "center" }}
                    >
                        {subtitle}
                    </Typography>
                )}
            </AccordionSummary>
            <AccordionDetails sx={{ pt: 0 }}>
                <Box
                    sx={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 2,
                        pb: 1,
                    }}
                >
                    {children}
                </Box>
            </AccordionDetails>
        </Accordion>
    );
};

export {
    ConfigTextField,
    ConfigCheckbox,
    ConfigSlider,
    ConfigSelect,
    ConfigSection,
};
