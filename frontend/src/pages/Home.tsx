import Footer from "@/components/layout/Footer";
import BarChartIcon from "@mui/icons-material/BarChart";
import CompareArrowsIcon from "@mui/icons-material/CompareArrows";
import FolderIcon from "@mui/icons-material/Folder";
import GitHubIcon from "@mui/icons-material/GitHub";
import PsychologyIcon from "@mui/icons-material/Psychology";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import SportsEsportsIcon from "@mui/icons-material/SportsEsports";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Card from "@mui/material/Card";
import CardActionArea from "@mui/material/CardActionArea";
import CardMedia from "@mui/material/CardMedia";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import type { ReactNode } from "react";
import { useNavigate } from "react-router-dom";

import demoPicture from "../assets/images/home/demo.webp";
import usePageTitle from "../hooks/usePageTitle";

const GITHUB_URL = "https://github.com/YianXie/LucidGo";

interface Feature {
    icon: ReactNode;
    title: string;
    description: string;
    path: string;
}

const FEATURES: Feature[] = [
    {
        icon: <BarChartIcon />,
        title: "Review and analyze",
        description:
            "Load an SGF file and see the AI's top moves, win rates and follow-up lines at every position, or the win rate graph for the whole game.",
        path: "/analyze/",
    },
    {
        icon: <SportsEsportsIcon />,
        title: "Play with AI",
        description:
            "Play a game against the AI as Black or White, with undo, then review and analyze it.",
        path: "/analyze/",
    },
    {
        icon: <SmartToyIcon />,
        title: "AI self-play",
        description:
            "Pick an engine and settings for each side and watch them play. Save the game or open it for analysis.",
        path: "/self-play/",
    },
    {
        icon: <CompareArrowsIcon />,
        title: "Compare",
        description:
            "Analyze the same game with different engines or settings and overlay their top moves and win rate graphs.",
        path: "/analyze/",
    },
    {
        icon: <PsychologyIcon />,
        title: "LucidTree and KataGo",
        description:
            "Analysis comes from LucidTree's own networks (neural network, MCTS or MiniMax), or from KataGo with score leads and territory when it is installed.",
        path: "/docs/how-to-use/",
    },
    {
        icon: <FolderIcon />,
        title: "Saved games",
        description:
            "Keep games with their analysis, then search, rename, download or delete them.",
        path: "/games/",
    },
];

const Home = () => {
    usePageTitle("Home");

    const navigate = useNavigate();

    return (
        <>
            <Box
                sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    py: { xs: 4, md: 8 },
                    px: 2,
                }}
            >
                <Typography
                    variant="h2"
                    component="h1"
                    sx={{
                        fontWeight: 600,
                        textAlign: "center",
                        fontSize: { xs: "2.25rem", md: "3.75rem" },
                    }}
                >
                    Welcome to LucidGo
                </Typography>
                <Typography
                    variant="h6"
                    component="p"
                    color="text.secondary"
                    sx={{
                        textAlign: "center",
                        fontWeight: 400,
                        maxWidth: 640,
                        my: 2,
                    }}
                >
                    Review your Go games with an AI you can tune and inspect,
                    play against it, or watch it play itself. Everything runs on
                    your own computer.
                </Typography>

                <Stack
                    direction={{ xs: "column", sm: "row" }}
                    spacing={2}
                    sx={{ mt: 2 }}
                >
                    <Button
                        variant="contained"
                        size="large"
                        onClick={() => navigate("/analyze/")}
                        sx={{
                            px: 4,
                            py: 1.5,
                            textTransform: "none",
                            fontSize: "1rem",
                        }}
                    >
                        Start analyzing
                    </Button>
                    <Button
                        variant="outlined"
                        size="large"
                        onClick={() => navigate("/docs/get-started/")}
                        sx={{
                            px: 4,
                            py: 1.5,
                            textTransform: "none",
                            fontSize: "1rem",
                        }}
                    >
                        Read the guide
                    </Button>
                    <Button
                        variant="text"
                        size="large"
                        startIcon={<GitHubIcon />}
                        href={GITHUB_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        sx={{
                            px: 3,
                            py: 1.5,
                            textTransform: "none",
                            fontSize: "1rem",
                        }}
                    >
                        GitHub
                    </Button>
                </Stack>

                <Card
                    component="figure"
                    sx={{ maxWidth: 800, width: "100%", mt: 5, mx: 0, mb: 0 }}
                >
                    <CardActionArea
                        onClick={() => navigate("/analyze/")}
                        aria-label="Open the Analyze page"
                    >
                        <CardMedia
                            component="img"
                            image={demoPicture}
                            alt="The Analyze page: a game on the board with the AI's top moves and the win rate graph"
                            width={1200}
                            height={1197}
                            decoding="async"
                            sx={{
                                width: "100%",
                                height: "auto",
                                objectFit: "contain",
                            }}
                        />
                    </CardActionArea>
                    <Typography
                        component="figcaption"
                        variant="body2"
                        color="text.secondary"
                        sx={{ p: 1.5, textAlign: "center" }}
                    >
                        The Analyze page. Click to open it.
                    </Typography>
                </Card>

                <Box
                    component="section"
                    aria-labelledby="features-heading"
                    sx={{ maxWidth: 1000, width: "100%", mt: 8 }}
                >
                    <Typography
                        id="features-heading"
                        variant="h4"
                        component="h2"
                        sx={{ fontWeight: 600, textAlign: "center", mb: 3 }}
                    >
                        What you can do
                    </Typography>
                    <Box
                        sx={{
                            display: "grid",
                            gridTemplateColumns: {
                                xs: "1fr",
                                sm: "1fr 1fr",
                                md: "1fr 1fr 1fr",
                            },
                            gap: 2,
                        }}
                    >
                        {FEATURES.map((feature) => (
                            <Paper
                                key={feature.title}
                                variant="outlined"
                                sx={{ display: "flex" }}
                            >
                                <CardActionArea
                                    onClick={() => navigate(feature.path)}
                                    sx={{
                                        p: 2.5,
                                        display: "flex",
                                        flexDirection: "column",
                                        alignItems: "flex-start",
                                        justifyContent: "flex-start",
                                        gap: 1,
                                        height: "100%",
                                    }}
                                >
                                    <Box
                                        sx={{
                                            color: "primary.main",
                                            display: "flex",
                                        }}
                                    >
                                        {feature.icon}
                                    </Box>
                                    <Typography
                                        variant="subtitle1"
                                        component="h3"
                                        sx={{ fontWeight: 600 }}
                                    >
                                        {feature.title}
                                    </Typography>
                                    <Typography
                                        variant="body2"
                                        color="text.secondary"
                                    >
                                        {feature.description}
                                    </Typography>
                                </CardActionArea>
                            </Paper>
                        ))}
                    </Box>
                </Box>
            </Box>
            <Footer />
        </>
    );
};

export default Home;
