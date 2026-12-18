import BarChartIcon from "@mui/icons-material/BarChart";
import DescriptionIcon from "@mui/icons-material/Description";
import FeedbackIcon from "@mui/icons-material/Feedback";
import FolderIcon from "@mui/icons-material/Folder";
import HomeIcon from "@mui/icons-material/Home";
import MenuIcon from "@mui/icons-material/Menu";
import SettingsIcon from "@mui/icons-material/Settings";
import SmartToyIcon from "@mui/icons-material/SmartToy";
import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Toolbar from "@mui/material/Toolbar";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import { alpha, useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import { type ReactNode, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import logo from "/logo.png";

const FEEDBACK_FORM_URL =
    "https://docs.google.com/forms/d/e/1FAIpQLSd1lZB24lr6HgIMJNqvVyx9lT2Q4F2_0iGXPeu3oeQ_MDt3Lg/viewform?usp=publish-editor";

// Visible outline for keyboard users (the default ripple is too faint).
const focusRing = {
    "&.Mui-focusVisible": {
        outline: "2px solid",
        outlineColor: "primary.main",
        outlineOffset: 2,
    },
};

interface NavItem {
    icon: ReactNode;
    label: string;
    path: string;
}

const NavSidebar = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const theme = useTheme();
    const isMobile = useMediaQuery(theme.breakpoints.down("md"));
    const [mobileOpen, setMobileOpen] = useState(false);

    const navItems: NavItem[] = [
        { icon: <HomeIcon />, label: "Home", path: "/" },
        { icon: <BarChartIcon />, label: "Analyze", path: "/analyze" },
        { icon: <SmartToyIcon />, label: "Self-play", path: "/self-play" },
        { icon: <FolderIcon />, label: "Saved games", path: "/games" },
        { icon: <DescriptionIcon />, label: "Docs", path: "/docs" },
    ];

    // Pinned to the bottom of the desktop sidebar.
    const bottomItems: NavItem[] = [
        { icon: <SettingsIcon />, label: "Settings", path: "/settings" },
    ];

    const openFeedbackForm = () =>
        window.open(FEEDBACK_FORM_URL, "_blank", "noopener,noreferrer");

    const isActive = (path: string) =>
        path === "/"
            ? location.pathname === "/"
            : location.pathname.startsWith(path);

    // A rail item: the icon with its label underneath, so the pages can be
    // told apart without hovering.
    const renderRailButton = ({
        key,
        icon,
        label,
        active = false,
        onClick,
    }: {
        key: string;
        icon: ReactNode;
        label: string;
        active?: boolean;
        onClick: () => void;
    }) => (
        <ButtonBase
            key={key}
            onClick={onClick}
            aria-current={active ? "page" : undefined}
            sx={{
                width: 72,
                py: 0.75,
                borderRadius: 2,
                flexDirection: "column",
                gap: 0.25,
                color: active ? "primary.main" : "text.secondary",
                bgcolor: active
                    ? (t) => alpha(t.palette.primary.main, 0.12)
                    : undefined,
                "&:hover": {
                    bgcolor: (t) =>
                        alpha(t.palette.primary.main, active ? 0.18 : 0.06),
                    color: active ? "primary.main" : "text.primary",
                },
                ...focusRing,
            }}
        >
            {icon}
            <Typography
                variant="caption"
                sx={{
                    lineHeight: 1.2,
                    fontWeight: active ? 600 : 400,
                    textAlign: "center",
                }}
            >
                {label}
            </Typography>
        </ButtonBase>
    );

    const renderDesktopItem = (item: NavItem) =>
        renderRailButton({
            key: item.path,
            icon: item.icon,
            label: item.label,
            active: isActive(item.path),
            onClick: () => navigate(item.path),
        });

    if (!isMobile) {
        return (
            <Box
                sx={{
                    flexShrink: 0,
                    backgroundColor: (theme) =>
                        theme.palette.mode === "dark"
                            ? alpha(theme.palette.common.white, 0.1)
                            : theme.palette.grey[100],
                    borderRight: 1,
                    borderColor: "divider",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    boxShadow: 1,
                    py: 1.5,
                    px: 0.75,
                    gap: 0.5,
                    overflowY: "auto",
                    height: "100vh",
                    position: "sticky",
                    top: 0,
                    zIndex: (t) => t.zIndex.drawer,
                }}
            >
                <ButtonBase
                    onClick={() => navigate("/")}
                    aria-label="LucidGo home"
                    sx={{
                        flexDirection: "column",
                        borderRadius: 2,
                        p: 0.5,
                        mb: 1,
                        ...focusRing,
                    }}
                >
                    <img
                        src={logo}
                        alt=""
                        draggable={false}
                        style={{ height: 36, width: 36 }}
                    />
                    <Typography
                        variant="caption"
                        sx={{ fontWeight: 600, letterSpacing: 0.3 }}
                    >
                        LucidGo
                    </Typography>
                </ButtonBase>

                {navItems.map(renderDesktopItem)}

                <Box sx={{ flex: 1 }} />

                {bottomItems.map(renderDesktopItem)}
                <Tooltip
                    title="Opens a feedback form in a new tab"
                    placement="right"
                    arrow
                >
                    {renderRailButton({
                        key: "feedback",
                        icon: <FeedbackIcon />,
                        label: "Feedback",
                        onClick: openFeedbackForm,
                    })}
                </Tooltip>
            </Box>
        );
    }

    // Mobile: AppBar + Drawer
    const drawer = (
        <Box onClick={() => setMobileOpen(false)}>
            <List>
                {[...navItems, ...bottomItems].map((item) => (
                    <ListItem key={item.path} disablePadding>
                        <ListItemButton
                            onClick={() => navigate(item.path)}
                            selected={isActive(item.path)}
                        >
                            <ListItemIcon>{item.icon}</ListItemIcon>
                            <ListItemText primary={item.label} />
                        </ListItemButton>
                    </ListItem>
                ))}
                <ListItem disablePadding>
                    <ListItemButton onClick={openFeedbackForm}>
                        <ListItemIcon>
                            <FeedbackIcon />
                        </ListItemIcon>
                        <ListItemText primary="Feedback form" />
                    </ListItemButton>
                </ListItem>
            </List>
        </Box>
    );

    return (
        <>
            <AppBar
                component="header"
                color="default"
                position="static"
                sx={{ boxShadow: 4, userSelect: "none" }}
            >
                <Toolbar sx={{ justifyContent: "space-between" }}>
                    <Box
                        sx={{
                            display: "flex",
                            alignItems: "center",
                            gap: 1.5,
                            cursor: "pointer",
                        }}
                        onClick={() => navigate("/")}
                    >
                        <img
                            src={logo}
                            alt="Logo"
                            draggable={false}
                            style={{ height: 40, width: 40 }}
                        />
                        <Typography variant="h6" fontWeight={500}>
                            LucidGo
                        </Typography>
                    </Box>
                    <IconButton
                        color="inherit"
                        aria-label="open navigation"
                        onClick={() => setMobileOpen(true)}
                    >
                        <MenuIcon />
                    </IconButton>
                </Toolbar>
            </AppBar>
            <Drawer
                variant="temporary"
                open={mobileOpen}
                anchor="right"
                onClose={() => setMobileOpen(false)}
                ModalProps={{ keepMounted: true }}
                sx={{
                    display: { xs: "block", md: "none" },
                    "& .MuiDrawer-paper": {
                        boxSizing: "border-box",
                        width: 240,
                    },
                }}
            >
                {drawer}
            </Drawer>
        </>
    );
};

export default NavSidebar;
