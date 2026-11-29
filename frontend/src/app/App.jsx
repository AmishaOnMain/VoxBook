import React from "react";
import { AuthProvider } from "../context/AuthContext";
import { PlayerProvider } from "../context/PlayerContext";
import { ToastProvider } from "../context/ToastContext";
import AppRouter from "./router";

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <PlayerProvider>
          <AppRouter />
        </PlayerProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
