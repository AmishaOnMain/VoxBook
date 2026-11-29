import React from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import AppShell from "../components/layout/AppShell";
import { ProtectedRoute, PublicOnlyRoute } from "../components/common/ProtectedRoute";
import BookDetailsPage from "../pages/BookDetailsPage";
import Dashboard from "../pages/Dashboard";
import Library from "../pages/Library";
import ListeningHistory from "../pages/ListeningHistory";
import LoginPage from "../pages/LoginPage";
import RegisterPage from "../pages/RegisterPage";
import Settings from "../pages/Settings";
import UploadPage from "../pages/UploadPage";

export default function AppRouter() {
  return (
    <Routes>
      <Route element={<PublicOnlyRoute />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
      </Route>

      <Route element={<ProtectedRoute />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<Dashboard />} />
          <Route path="/library" element={<Library />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/books/:bookId" element={<BookDetailsPage />} />
          <Route path="/history" element={<ListeningHistory />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
