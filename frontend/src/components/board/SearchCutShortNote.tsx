import type { AnalysisResult } from "@/types/game";
import { searchCutShortNote } from "@/utils/analysis";
import Typography from "@mui/material/Typography";

/**
 * Notes under the board for results whose search LucidTree stopped early
 * (time limit). Renders nothing when every result is complete.
 */
const SearchCutShortNote = ({
    results,
}: {
    /** One entry per overlay; `label` names the lane on the Compare page. */
    results: { label?: string; result: AnalysisResult | null | undefined }[];
}) => {
    const notes = results.flatMap(({ label, result }) => {
        const note = searchCutShortNote(result);
        if (!note) return [];
        return [label ? `${label}: ${note}` : note];
    });
    if (notes.length === 0) return null;

    return (
        <>
            {notes.map((note, index) => (
                <Typography
                    key={index}
                    role="status"
                    variant="caption"
                    component="p"
                    color="warning.main"
                    sx={{ mt: 0.5, px: 1 }}
                >
                    {note}
                </Typography>
            ))}
        </>
    );
};

export default SearchCutShortNote;
