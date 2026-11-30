import React, { useState } from "react";
import { UserProfile } from "@/types";
import { ApiService } from "@/services/api";
import { X, Lock, Mail, User, ShieldCheck, Sparkles } from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthSuccess: (user: UserProfile) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onAuthSuccess }) => {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;

    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      let user: UserProfile;
      if (mode === "login") {
        user = await ApiService.authLogin(email, password);
      } else {
        user = await ApiService.authSignup(email, password, name);
      }
      onAuthSuccess(user);
      onClose();
    } catch (err: any) {
      setError(err.message || "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-md p-4 animate-in fade-in duration-150">
      <div
        className="w-full max-w-sm rounded-2xl linear-card p-6 border border-white/[0.12] shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1 rounded-md hover:bg-white/[0.06] text-zinc-500 hover:text-zinc-300 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Brand */}
        <div className="text-center mb-5">
          <div className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-zinc-900 border border-white/[0.1] mb-2 shadow-sm">
            <Sparkles className="w-4 h-4 text-indigo-400" />
          </div>
          <h3 className="font-sans font-semibold text-sm text-zinc-100">
            FineTax Account Access
          </h3>
          <p className="text-xs text-zinc-400 mt-0.5">
            Connect to activate your daily 500-Neuron quota & SQLite DO memory
          </p>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-zinc-900 border border-white/[0.08] mb-4 text-xs font-sans">
          <button
            onClick={() => setMode("login")}
            className={`py-1 rounded-md transition-all ${
              mode === "login"
                ? "bg-zinc-800 text-white font-medium shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Log In
          </button>
          <button
            onClick={() => setMode("signup")}
            className={`py-1 rounded-md transition-all ${
              mode === "signup"
                ? "bg-zinc-800 text-white font-medium shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Register
          </button>
        </div>

        {error && (
          <div className="mb-3 p-2 rounded-lg bg-rose-500/10 border border-rose-500/20 text-xs font-mono text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3 text-xs font-sans">
          {mode === "signup" && (
            <div>
              <label className="block text-zinc-400 mb-1">Full Name</label>
              <div className="relative">
                <User className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Rishi Kumar"
                  className="w-full bg-zinc-900 border border-white/[0.08] rounded-lg py-2 pl-8 pr-3 text-zinc-100 placeholder-zinc-600 focus:border-white/20 focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-zinc-400 mb-1">Email Address</label>
            <div className="relative">
              <Mail className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="analyst@finetax.ai"
                className="w-full bg-zinc-900 border border-white/[0.08] rounded-lg py-2 pl-8 pr-3 text-zinc-100 placeholder-zinc-600 focus:border-white/20 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-zinc-400 mb-1">Password</label>
            <div className="relative">
              <Lock className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full bg-zinc-900 border border-white/[0.08] rounded-lg py-2 pl-8 pr-3 text-zinc-100 placeholder-zinc-600 focus:border-white/20 focus:outline-none"
              />
            </div>
          </div>

          <div className="pt-1.5">
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2 rounded-lg bg-zinc-100 hover:bg-white disabled:opacity-40 text-zinc-950 font-medium text-xs font-sans transition-all shadow-sm flex items-center justify-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>{loading ? "Authenticating…" : mode === "login" ? "Authorize Session" : "Claim 500 Neurons"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
