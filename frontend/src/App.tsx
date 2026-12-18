import { lazy } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import Layout from "./components/layout/Layout";
import Home from "./pages/Home";
import NotFoundPage from "./pages/NotFoundPage";

// Route pages load on demand so the first visit downloads less JavaScript.
const Analyze = lazy(() => import("./pages/Analyze"));
const Compare = lazy(() => import("./pages/Compare"));
const Docs = lazy(() => import("./pages/Docs"));
const SavedGames = lazy(() => import("./pages/SavedGames"));
const SelfPlay = lazy(() => import("./pages/SelfPlay"));
const Settings = lazy(() => import("./pages/Settings"));

const App = () => {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Layout />}>
                    <Route index element={<Home />} />
                    {/* The old sandbox page; Analyze covers it. */}
                    <Route
                        path="demo/"
                        element={<Navigate to="/analyze/" replace />}
                    />
                    <Route path="self-play/" element={<SelfPlay />} />
                    <Route path="analyze/" element={<Analyze />} />
                    <Route path="docs/" element={<Docs />} />
                    <Route path="docs/:id/" element={<Docs />} />
                    <Route path="games/" element={<SavedGames />} />
                    {/* Old link from when saved games lived on the profile page. */}
                    <Route
                        path="profile/"
                        element={<Navigate to="/games/" replace />}
                    />
                    <Route path="settings/" element={<Settings />} />
                    <Route path="settings/:id/" element={<Settings />} />
                    <Route path="compare/" element={<Compare />} />
                    <Route path="*" element={<NotFoundPage />} />
                </Route>
            </Routes>
        </BrowserRouter>
    );
};

export default App;
