import AppBar from "@mui/material/AppBar";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";

const Footer = () => {
    return (
        <AppBar
            component="footer"
            color="default"
            sx={{
                position: "relative",
                marginTop: "auto",
                height: "fit-content",
                width: "100%",
                boxShadow: 4,
                padding: 2,
                userSelect: "none",
                textAlign: "center",
            }}
        >
            <Typography>
                Created by Ian Xie | Open source under the{" "}
                <Link
                    href="https://github.com/YianXie/LucidGo/blob/main/LICENSE"
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ color: "primary.dark", fontWeight: 500 }}
                >
                    MIT License
                </Link>{" "}
                |{" "}
                <Link
                    href="https://github.com/YianXie/LucidGo"
                    target="_blank"
                    rel="noopener noreferrer"
                    sx={{ color: "primary.dark", fontWeight: 500 }}
                >
                    GitHub
                </Link>
            </Typography>
        </AppBar>
    );
};

export default Footer;
