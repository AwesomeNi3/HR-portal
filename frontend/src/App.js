"use client";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import "./App.css";
import { AuthProvider, useAuth } from "./packages/auth/AuthContext";
import Login from "./pages/Login";
import Shell from "./shell/Shell";

function Protected() {
  const { user } = useAuth();
  if (user === null) {
    return (
      <div className="min-h-screen grid place-items-center text-sm text-[#6B6A65]">
        <div>
          <span className="typing-dot" /> <span className="typing-dot" /> <span className="typing-dot" />
        </div>
      </div>
    );
  }
  if (user === false) return <Navigate to="/login" replace />;
  return <Shell />;
}

function Public() {
  const { user } = useAuth();
  if (user && user !== false) return <Navigate to="/directory" replace />;
  return <Login />;
}

export default function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Public />} />
            <Route path="/*" element={<Protected />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}
