import "@fontsource/roboto/300.css";
import "@fontsource/roboto/400.css";
import "@fontsource/roboto/500.css";
import "@fontsource/roboto/700.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import ThemeWrapper from "./components/common/ThemeWrapper";
import { SettingsProvider } from "./contexts/SettingsContext";

// After a new deploy, an open tab can ask for a page file that no longer
// exists. Reload once to pick up the new files.
window.addEventListener("vite:preloadError", (event) => {
    const last = Number(sessionStorage.getItem("preloadReloadedAt") || 0);
    if (Date.now() - last > 10000) {
        event.preventDefault();
        sessionStorage.setItem("preloadReloadedAt", String(Date.now()));
        window.location.reload();
    }
});

const rootEl = document.getElementById("root");
if (!rootEl) {
    throw new Error('Root element with id "root" not found');
}

createRoot(rootEl).render(
    // <StrictMode>
    <ThemeWrapper>
        <SettingsProvider>
            <App />
        </SettingsProvider>
    </ThemeWrapper>
    // </StrictMode>
);
