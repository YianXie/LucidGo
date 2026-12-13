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
                Created by Ian Xie | &copy; {new Date().getFullYear()} All
                rights reserved |{" "}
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
