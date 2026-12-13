import { lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import ProtectedRoute from "./components/common/ProtectedRoute";
import Layout from "./components/layout/Layout";
import Home from "./pages/Home";
import NotFoundPage from "./pages/NotFoundPage";

// Route pages load on demand so the first visit downloads less JavaScript.
const Analyze = lazy(() => import("./pages/Analyze"));
const Compare = lazy(() => import("./pages/Compare"));
const Demo = lazy(() => import("./pages/Demo"));
const Docs = lazy(() => import("./pages/Docs"));
const SelfPlay = lazy(() => import("./pages/SelfPlay"));
const Settings = lazy(() => import("./pages/Settings"));
const Login = lazy(() => import("./pages/auth/Login"));
const Logout = lazy(() => import("./pages/auth/Logout"));
const Profile = lazy(() => import("./pages/auth/Profile"));
const Register = lazy(() => import("./pages/auth/Register"));

const App = () => {
    return (
        <BrowserRouter>
            <Routes>
                <Route path="/" element={<Layout />}>
                    <Route index element={<Home />} />
                    <Route path="demo/" element={<Demo />} />
                    <Route path="self-play/" element={<SelfPlay />} />
                    <Route
                        path="analyze/"
                        element={
                            <ProtectedRoute>
                                <Analyze />
                            </ProtectedRoute>
                        }
                    />
                    <Route path="docs/" element={<Docs />} />
                    <Route path="docs/:id/" element={<Docs />} />
                    <Route
                        path="profile/"
                        element={
                            <ProtectedRoute>
                                <Profile />
                            </ProtectedRoute>
                        }
                    />
                    <Route
                        path="settings/"
                        element={
                            <ProtectedRoute>
                                <Settings />
                            </ProtectedRoute>
                        }
                    />
                    <Route
                        path="compare/"
                        element={
                            <ProtectedRoute>
                                <Compare />
                            </ProtectedRoute>
                        }
                    />
                    <Route
                        path="settings/:id/"
                        element={
                            <ProtectedRoute>
                                <Settings />
                            </ProtectedRoute>
                        }
                    />
                    <Route path="login/" element={<Login />} />
                    <Route path="register/" element={<Register />} />
                    <Route path="logout/" element={<Logout />} />
                    <Route path="*" element={<NotFoundPage />} />
                </Route>
            </Routes>
        </BrowserRouter>
    );
};

export default App;
