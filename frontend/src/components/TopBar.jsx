import React from "react";
import {
  ShieldCheck,
  Loader2,
  Sparkles,
  ScanSearch,
  Wand2,
  KeyRound,
  AlertTriangle,
  SlidersHorizontal,
  Code2,
  RefreshCw,
  Save,
  Check,
  XCircle,
} from "lucide-react";

const LANGUAGES = ["C++", "Python", "Java", "JavaScript", "C"];

export default function TopBar({
  health,
  healthChecking,
  onRefreshHealth,
  language,
  onLanguageChange,
  threshold,
  savedThreshold,
  riskJustSaved,
  onThresholdChange,
  onSaveThreshold,
  runningAction,
  pipelineStatus,
  canRunCode,
  canSolveQuestion,
  onCheckCode,
  onCancelRun,
  onRegenerateCode,
  onSolveFromQuestion,
}) {
  const keyFound = Boolean(health?.key_found);
  const keyValid = health?.key_valid !== false;
  const keyReady = keyFound && keyValid;
  const isRunning = Boolean(runningAction);
  const hasUnsavedRisk = threshold !== savedThreshold;

  const activeRuntimes = Object.entries(health?.runtimes || {})
    .filter(([, ok]) => ok)
    .map(([lang]) => lang);
  const runtimeLabel = activeRuntimes.length
    ? `Sandbox: ${activeRuntimes.join(", ")}`
    : "Sandbox: Contract + Static";

  return (
    <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur supports-[backdrop-filter]:bg-slate-900/75 px-4 py-3">
      <div className="mx-auto flex max-w-[1800px] flex-wrap items-center justify-between gap-3">
        {/* Brand + Key Status */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-slate-100">
                  CodeJudge AI
                </h1>
                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-400 border border-slate-700">
                  Local Mentor
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Strict AI Plagiarism Audit &amp; Human-Idiomatic Refinement
              </p>
            </div>
          </div>

          <div className="h-6 w-px bg-slate-800 hidden sm:block" />

          {/* Live vertex-api-key.json Status Pill */}
          <div
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium border transition-colors ${
              keyReady
                ? "bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
                : "bg-rose-500/10 text-rose-300 border-rose-500/30"
            }`}
            title={
              keyReady
                ? `Vertex AI ready (${health?.location || "global"} · ${health?.model || "gemini-4-hydrogen"}) · ${runtimeLabel}`
                : health?.key_error ||
                  "Paste your GCP service account JSON at backend/vertex-api-key.json"
            }
          >
            <span
              className={`h-2 w-2 rounded-full ${
                keyReady ? "bg-emerald-400 animate-pulse" : "bg-rose-400"
              }`}
            />
            {keyReady ? (
              <KeyRound className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
            )}
            <span>
              {health === null
                ? "Checking Backend..."
                : health?.status === "offline"
                ? "Backend Offline (Port 5000)"
                : keyReady
                ? `Ready (${health?.model || "gemini-4-hydrogen"})`
                : keyFound
                ? "Invalid vertex-api-key.json"
                : "Missing vertex-api-key.json"}
            </span>
            <button
              type="button"
              onClick={onRefreshHealth}
              disabled={healthChecking}
              className="ml-0.5 rounded-full p-0.5 text-current/70 hover:bg-white/10 hover:text-current transition cursor-pointer"
              title="Run live Vertex AI API health check"
            >
              <RefreshCw
                className={`h-3 w-3 ${healthChecking ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>

        {/* Controls: Language, Threshold Slider, Check, Regenerate, Solve from Question */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Language Selector */}
          <label className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-950/70 px-2.5 py-1.5 text-xs text-slate-300">
            <Code2 className="h-3.5 w-3.5 text-slate-400" />
            <span className="text-slate-400 font-medium">Lang</span>
            <select
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
              disabled={isRunning}
              className="bg-transparent text-xs font-semibold text-slate-100 focus:outline-none cursor-pointer disabled:opacity-60"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang} value={lang} className="bg-slate-900 text-slate-100">
                  {lang}
                </option>
              ))}
            </select>
          </label>

          {/* Threshold Slider + Save Risk Button */}
          <div className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-950/70 px-3 py-1.5">
            <div className="flex items-center gap-1.5 text-xs text-slate-400">
              <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-400" />
              <span className="whitespace-nowrap">Max Risk</span>
            </div>
            <input
              type="range"
              min={10}
              max={60}
              step={1}
              value={threshold}
              disabled={isRunning}
              onChange={(e) => onThresholdChange(Number(e.target.value))}
              className="cj-slider w-20 sm:w-24 disabled:opacity-50"
              aria-label="Max Allowed Risk Percentage"
            />
            <span className="w-8 text-right font-mono text-xs font-bold text-indigo-300">
              {threshold}%
            </span>
            <button
              type="button"
              onClick={onSaveThreshold}
              disabled={isRunning}
              title={`Save ${threshold}% as default Max Allowed Risk`}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50 ${
                riskJustSaved
                  ? "border-emerald-500/50 bg-emerald-500/20 text-emerald-200"
                  : hasUnsavedRisk
                  ? "border-amber-500/50 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30"
                  : "border-slate-700 bg-slate-900 text-slate-300 hover:border-indigo-500/50 hover:text-white"
              }`}
            >
              {riskJustSaved ? (
                <>
                  <Check className="h-3 w-3 text-emerald-300" />
                  <span>Saved</span>
                </>
              ) : (
                <>
                  <Save className="h-3 w-3" />
                  <span>Save</span>
                </>
              )}
            </button>
          </div>

          {/* Separated Check Button */}
          <button
            type="button"
            onClick={onCheckCode}
            disabled={isRunning || !canRunCode}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/45 bg-sky-500/15 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 active:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-50 transition cursor-pointer"
          >
            {runningAction === "check" ? (
              <Loader2 className="h-4 w-4 animate-spin text-sky-300" />
            ) : (
              <ScanSearch className="h-4 w-4 text-sky-300" />
            )}
            <span>
              {runningAction === "check" ? "Checking..." : "Check Code"}
            </span>
          </button>

          {/* Middle Cancel Button */}
          <button
            type="button"
            onClick={onCancelRun}
            disabled={!isRunning}
            title={
              isRunning
                ? "Cancel the currently running audit or regeneration"
                : "Available while checking, regenerating, or solving"
            }
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
              isRunning
                ? "border-rose-500/60 bg-rose-600/25 text-rose-100 hover:bg-rose-600/40 active:bg-rose-600/50 cursor-pointer shadow-sm shadow-rose-500/20"
                : "border-slate-800 bg-slate-900/70 text-slate-500 opacity-55 cursor-not-allowed"
            }`}
          >
            <XCircle className="h-4 w-4" />
            <span>Cancel</span>
          </button>

          {/* Separated Regenerate Button */}
          <button
            type="button"
            onClick={onRegenerateCode}
            disabled={isRunning || !canRunCode}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-lg shadow-indigo-500/20 hover:bg-indigo-500 active:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 transition cursor-pointer"
          >
            {runningAction === "regenerate" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>
              {runningAction === "regenerate"
                ? "Regenerating..."
                : "Regenerate Clean"}
            </span>
          </button>

          {/* Solve Directly From Uploaded/Pasted Question */}
          <button
            type="button"
            onClick={onSolveFromQuestion}
            disabled={isRunning || !canSolveQuestion}
            title={
              canSolveQuestion
                ? "Build a full, plagiarism-free verified solution directly from the uploaded/pasted Question"
                : "Paste or upload a Question first to generate a full solution"
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/45 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 active:bg-emerald-500/30 disabled:cursor-not-allowed disabled:opacity-45 transition cursor-pointer"
          >
            {runningAction === "solve" ? (
              <Loader2 className="h-4 w-4 animate-spin text-emerald-300" />
            ) : (
              <Wand2 className="h-4 w-4 text-emerald-300" />
            )}
            <span>
              {runningAction === "solve" ? "Solving..." : "Solve Question"}
            </span>
          </button>
        </div>
      </div>

      {/* Live Pipeline Status Strip */}
      {(isRunning || pipelineStatus) && (
        <div className="mx-auto mt-2.5 flex max-w-[1800px] items-center justify-between gap-3 rounded-md border border-indigo-500/25 bg-indigo-950/35 px-3 py-1.5 text-xs text-indigo-200">
          <div className="flex items-center gap-2 min-w-0">
            {isRunning ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-indigo-400" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            )}
            <span className="font-mono text-[11px] truncate">{pipelineStatus}</span>
          </div>
          {isRunning && (
            <button
              type="button"
              onClick={onCancelRun}
              className="inline-flex shrink-0 items-center gap-1 rounded border border-rose-500/50 bg-rose-500/20 px-2 py-0.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/35 transition cursor-pointer"
            >
              <XCircle className="h-3 w-3" />
              <span>Stop</span>
            </button>
          )}
        </div>
      )}
    </header>
  );
}
