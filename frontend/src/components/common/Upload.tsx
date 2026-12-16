import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import { useId, useState } from "react";

const Upload = ({
    setFile,
    accept,
}: {
    setFile: (file: File) => void;
    accept: string;
}) => {
    const [isDragging, setIsDragging] = useState(false);
    // Unique per instance: several empty boards each render an Upload, and a
    // shared id made every label open the first board's file input.
    const inputId = useId();

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            setFile(files[0]);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files.length > 0) {
            setFile(e.target.files[0]);
        }
    };

    return (
        <Paper
            component="label"
            htmlFor={inputId}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            sx={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                p: { xs: 2, sm: 5 },
                minHeight: { xs: 150, sm: 256 },
                cursor: "pointer",
                border: 2,
                borderStyle: "dashed",
                borderColor: isDragging ? "primary.main" : "divider",
                backgroundColor: "background.paper",
                opacity: isDragging ? 0.8 : 1,
                transition: "all 0.2s ease-in-out",
                "&:hover": {
                    borderColor: "primary.main",
                    opacity: 0.8,
                },
            }}
        >
            <CloudUploadIcon
                sx={{
                    fontSize: 48,
                    mb: 2,
                    color: "text.secondary",
                }}
            />
            <Typography variant="body1" sx={{ mb: 1, fontWeight: 600 }}>
                Click to upload or drag and drop
            </Typography>
            <Typography variant="body2" color="text.secondary">
                {accept} file
            </Typography>
            <input
                id={inputId}
                type="file"
                accept={accept}
                style={{ display: "none" }}
                onChange={handleFileChange}
            />
        </Paper>
    );
};

export default Upload;
