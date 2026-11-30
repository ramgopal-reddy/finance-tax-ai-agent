import React, { useState, useEffect, useCallback } from "react";
import { ApiService, BackendHealth } from "@/services/api";
import { RefreshCw, Server, CheckCircle2, AlertTriangle } from "lucide-react";

export const BackendStatusBadge: React.FC = () => {
  const [health, setHealth] = useState<BackendHealth | null>(null);
  const [checking, setChecking] = useState(false);
  const [showPopover, setShowPopover] = useState(false);

  const pingBackend = useCallback(async () => {
    setChecking(true);
    try {
      const res = await ApiService.checkHealth();
      setHealth(res);
    } catch {
      setHealth({
        connected: false,
        latencyMs: 0,
        lastChecked: new Date(),
        error: "Connection failure",
      });
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    // Initial check
    pingBackend();

    // Regular interval: ping every 15 seconds
    const interval = setInterval(pingBackend, 15000);

    // Re-check on tab focus or network reconnect
    const handleOnline = () => pingBackend();
    const handleFocus = () => pingBackend();

    window.addEventListener("online", handleOnline);
    window.addEventListener("focus", handleFocus);

    return () => {
      clearInterval(interval);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("focus", handleFocus);
    };
  }, [pingBackend]);

  const isConnected = health?.connected ?? false;
  const baseUrl = ApiService.getBaseUrl();
  const hostLabel = baseUrl ? new URL(baseUrl).hostname : "Cloudflare Edge";

  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setShowPopover(!showPopover)}
        className={`flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-sans transition-all whitespace-nowrap shrink-0 ${
          checking && !health
            ? "bg-amber-500/10 border-amber-500/25 text-amber-300"
            : isConnected
            ? "bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/25 text-emerald-300"
            : "bg-rose-500/10 hover:bg-rose-500/20 border-rose-500/25 text-rose-300"
        }`}
        title={`Backend status: ${isConnected ? "Connected" : "Offline"} (${health?.latencyMs ?? 0}ms)`}
      >
        {/* Pulsing Status Dot */}
        <span className="relative flex h-2 w-2 shrink-0">
          {isConnected && (
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
          )}
          <span
            className={`relative inline-flex rounded-full h-2 w-2 ${
              checking && !health
                ? "bg-amber-400"
                : isConnected
                ? "bg-emerald-400"
                : "bg-rose-500"
            }`}
          />
        </span>

        {/* Status Text & Latency */}
        <span className="hidden sm:inline font-medium">
          {checking && !health
            ? "Connecting"
            : isConnected
            ? "Edge Live"
            : "Offline"}
        </span>

        {isConnected && health && (
          <span className="text-[10px] font-mono opacity-80 pl-0.5">
            {health.latencyMs}ms
          </span>
        )}
      </button>

      {/* Popover Card */}
      {showPopover && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setShowPopover(false)}
          />
          <div className="absolute right-0 mt-2 w-72 rounded-xl bg-zinc-950 border border-white/[0.12] p-3 shadow-2xl z-50 backdrop-blur-2xl text-xs font-sans">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-white/[0.08]">
              <div className="flex items-center gap-1.5 font-semibold text-zinc-100">
                <Server className="w-3.5 h-3.5 text-[var(--color-primary)]" />
                <span>Backend Telemetry</span>
              </div>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  pingBackend();
                }}
                disabled={checking}
                className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-white px-1.5 py-0.5 rounded hover:bg-white/[0.06] transition-colors disabled:opacity-50"
                title="Ping backend now"
              >
                <RefreshCw className={`w-3 h-3 ${checking ? "animate-spin text-[var(--color-primary)]" : ""}`} />
                <span>Ping</span>
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-zinc-300">
                <span className="text-zinc-500">Status</span>
                <span className="flex items-center gap-1 font-medium">
                  {isConnected ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-400">Connected</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                      <span className="text-rose-400">{health?.error || "Disconnected"}</span>
                    </>
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between text-zinc-300">
                <span className="text-zinc-500">Latency (RTT)</span>
                <span className="font-mono text-zinc-200">
                  {health ? `${health.latencyMs} ms` : "—"}
                </span>
              </div>

              <div className="flex items-center justify-between text-zinc-300">
                <span className="text-zinc-500">Infrastructure</span>
                <span className="font-mono text-[11px] text-zinc-200">
                  {health?.edge || "Cloudflare Workers"}
                </span>
              </div>

              <div className="flex items-center justify-between text-zinc-300">
                <span className="text-zinc-500">Target Host</span>
                <span className="font-mono text-[10px] text-zinc-400 truncate max-w-[140px]" title={hostLabel}>
                  {hostLabel}
                </span>
              </div>

              <div className="flex items-center justify-between text-zinc-300">
                <span className="text-zinc-500">Tax Fiscal Year</span>
                <span className="font-mono text-zinc-200">
                  {health?.fy ? `FY ${health.fy}` : "FY 2025-26"}
                </span>
              </div>

              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[10px] text-zinc-500">
                <span>Last probed</span>
                <span>
                  {health?.lastChecked
                    ? health.lastChecked.toLocaleTimeString()
                    : "Never"}
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
