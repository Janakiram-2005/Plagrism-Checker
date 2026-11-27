import React from "react";
import {
  ShieldAlert,
  ShieldCheck,
  AlertTriangle,
  Crosshair,
  BookOpenCheck,
  Activity,
  Lock,
  FlaskConical,
  CheckCircle2,
} from "lucide-react";

function getVerdictMeta(score) {
  if (score <= 35) {
    return {
      label: "Low AI Risk (Human-Idiomatic)",
      badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/35",
      Icon: ShieldCheck,
    };
  }
  if (score <= 70) {
    return {
      label: "Moderate AI Tells",
      badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/35",
      Icon: AlertTriangle,
    };
  }
  return {
    label: "High AI Plagiarism Risk",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/35",
    Icon: ShieldAlert,
  };
}

function getCategoryBarColor(score, invert = false) {
  const effectiveRisk = invert ? 100 - score : score;
  if (effectiveRisk <= 35) return "bg-emerald-500";
  if (effectiveRisk <= 70) return "bg-amber-500";
  return "bg-rose-500";
}

export default function AuditPanel({
  result,
  inspectTarget,
  onInspectTargetChange,
  selectedAttemptNumber,
  onJumpToLine,
}) {
  if (!result) {
    return (
      <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-6 text-center">
        <div className="mx-auto max-w-2xl space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-950 px-3 py-1 text-xs font-medium text-slate-300">
            <Activity className="h-3.5 w-3.5 text-emerald-400" />
            <span>AI Plagiarism Analyzer &amp; Clean Rewriter Ready</span>
          </div>
          <p className="text-sm text-slate-300">
            Paste code into <span className="font-semibold text-cyan-300">Source Code</span> and click{" "}
            <span className="font-semibold text-cyan-300">Check Plag</span> or{" "}
            <span className="font-semibold text-emerald-300">Remove Plag</span>, or upload a prompt under{" "}
            <span className="font-semibold text-violet-300">Question / Upload</span> and click{" "}
            <span className="font-semibold text-violet-300">Solve Question</span>.
          </p>
          <p className="text-xs text-slate-500">
            Protected by Problem Contract Locking, Sandboxed I/O Verification, and 5-Gram + Sequence Structural Fingerprinting
          </p>
        </div>
      </section>
    );
  }

  const isQuestionSolveMode = result.mode === "question_solve";
  const attempts = result.attempts || [];
  const activeAttempt =
    attempts.find((a) => a.attempt_number === selectedAttemptNumber) ||
    result.best_attempt ||
    null;

  const isViewingAttempt =
    isQuestionSolveMode ||
    (inspectTarget === "attempt" && result.needs_regeneration && activeAttempt);

  const inspectedData = isViewingAttempt ? activeAttempt : result.original;
  const inspectedAudit = inspectedData.audit;
  const hybridScore = inspectedData.hybrid_score;
  const verdict = getVerdictMeta(hybridScore);
  const VerdictIcon = verdict.Icon;

  const categories = [
    {
      key: "syntax_boilerplate",
      label: "Syntax & Boilerplate",
      hint: "Defensive guards & textbook scaffolding",
      score: inspectedAudit.category_scores?.syntax_boilerplate ?? 0,
      invert: false,
    },
    {
      key: "logic_predictability",
      label: "Logic Predictability",
      hint: "Canonical LLM phrasing & control flow",
      score: inspectedAudit.category_scores?.logic_predictability ?? 0,
      invert: false,
    },
    {
      key: "comment_naming_tells",
      label: "Comment & Naming Tells",
      hint: "Docstrings, banners & verbose naming",
      score: inspectedAudit.category_scores?.comment_naming_tells ?? 0,
      invert: false,
    },
    {
      key: "contest_realism",
      label: "Human Realism",
      hint: "Natural human code authenticity (higher = better)",
      score: inspectedAudit.category_scores?.contest_realism ?? 0,
      invert: true,
    },
  ];

  const sourceFlaggedLines = result.original?.audit?.flagged_lines || [];
  const whyItChanged = activeAttempt?.why_it_changed || [];
  const styleSignals = inspectedData.style_signals || [];
  const contract = result.contract;
  const verification = activeAttempt?.verification;
  const sampleResults = verification?.sample_run?.results || [];
  const equivInfo = verification?.equivalence;

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-4 space-y-4">
      {/* Top Row: Risk Verdict + Summary + Target Switch */}
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="space-y-2 flex-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${verdict.badgeClass}`}
            >
              <VerdictIcon className="h-4 w-4" />
              <span>
                {hybridScore}% — {verdict.label}
              </span>
            </span>

            <span className="rounded-md border border-slate-800 bg-slate-950 px-2.5 py-1 font-mono text-[11px] text-slate-300">
              AI Audit: {inspectedData.ai_score}% · Local Style: {inspectedData.style_score}%
              {isViewingAttempt
                ? ` · 5-Gram/Seq Sim: ${activeAttempt.max_similarity ?? activeAttempt.structural_similarity}%`
                : ""}
            </span>

            {!isQuestionSolveMode && result.needs_regeneration && activeAttempt && (
              <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onInspectTargetChange("original")}
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                    !isViewingAttempt
                      ? "bg-slate-800 text-cyan-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Source Code ({result.original.hybrid_score}%)
                </button>
                <button
                  type="button"
                  onClick={() => onInspectTargetChange("attempt")}
                  className={`rounded-md px-2.5 py-1 font-medium transition cursor-pointer ${
                    isViewingAttempt
                      ? "bg-slate-800 text-emerald-300"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  Try {activeAttempt.attempt_number} ({activeAttempt.hybrid_score}%)
                </button>
              </div>
            )}
          </div>

          <p className="text-xs leading-relaxed text-slate-300">
            {inspectedAudit.mistakes_summary || "No anomalies detected."}
          </p>

          {inspectedAudit.preserves_topic === false && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/35 px-3 py-2 text-xs text-rose-200">
              <strong>Topic / Constraint Mismatch:</strong>{" "}
              {inspectedAudit.topic_drift_reason ||
                "Code appears misaligned with the specified prompt or complexity bounds."}
            </div>
          )}

          {contract && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-300">
              <Lock className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span className="font-semibold text-emerald-300">
                {contract.title || "Locked Contract"}:
              </span>
              <span>{contract.core_algorithm}</span>
              {contract.expected_complexity && (
                <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-slate-400 border border-slate-800">
                  {contract.expected_complexity}
                </span>
              )}
              {contract.constraints && (
                <span className="text-slate-400 truncate max-w-md">
                  · {contract.constraints}
                </span>
              )}
            </div>
          )}

          {styleSignals.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-0.5">
              {styleSignals.map((sig, idx) => (
                <span
                  key={idx}
                  className="rounded border border-slate-700/80 bg-slate-950 px-2 py-0.5 text-[11px] text-slate-300"
                >
                  {sig}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4-Category Progress Bars */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {categories.map((cat) => (
          <div
            key={cat.key}
            className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200">
                {cat.label}
              </span>
              <span className="font-mono text-xs font-bold text-slate-100">
                {cat.score}%
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${getCategoryBarColor(
                  cat.score,
                  cat.invert
                )}`}
                style={{ width: `${cat.score}%` }}
              />
            </div>
            <p className="text-[11px] text-slate-500">{cat.hint}</p>
          </div>
        ))}
      </div>

      {/* 3-Column Details Grid (Flagged Lines / Samples, Equivalence & Edge Cases, Rewrite Summary) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
        {/* Col 1: Flagged Lines OR Sample Test Results */}
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5">
          {isQuestionSolveMode ? (
            <>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <FlaskConical className="h-4 w-4 text-emerald-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                    Sample Verification
                  </h3>
                </div>
                {verification?.sample_run?.executed && (
                  <span className="font-mono text-[11px] text-emerald-300">
                    {verification.sample_run.passed_count}/
                    {verification.sample_run.total_count} Passed
                  </span>
                )}
              </div>

              {verification?.issues?.length > 0 && (
                <div className="rounded-lg border border-rose-500/35 bg-rose-950/30 p-2.5 text-xs text-rose-200">
                  {verification.issues.join(" · ")}
                </div>
              )}

              {sampleResults.length > 0 ? (
                <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {sampleResults.map((sr, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono font-semibold text-slate-300">
                          Sample #{idx + 1}
                        </span>
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                            sr.matched
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {sr.matched ? "Passed" : "Mismatch"}
                        </span>
                      </div>
                      <p className="font-mono text-[11px] text-slate-400 truncate">
                        Out: {sr.stdout || "(empty)"}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-slate-400">
                  {verification?.sample_run?.compile_error
                    ? `Runtime note: ${verification.sample_run.compile_error}`
                    : "Verified syntax completeness and problem-contract alignment."}
                </p>
              )}
            </>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Crosshair className="h-4 w-4 text-rose-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                    Flagged Lines
                  </h3>
                </div>
                <span className="text-[11px] text-slate-500">
                  Click to focus line
                </span>
              </div>

              {sourceFlaggedLines.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No specific suspicious lines flagged on the source code.
                </p>
              ) : (
                <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {sourceFlaggedLines.map((item, idx) => {
                    const isHigh = item.severity === "high";
                    return (
                      <li key={`${item.line}-${idx}`}>
                        <button
                          type="button"
                          onClick={() => onJumpToLine(item.line)}
                          className="w-full text-left rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 hover:border-emerald-500/50 hover:bg-slate-900 transition cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <span className="font-mono text-[11px] font-bold text-cyan-300">
                              Line {item.line}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                                isHigh
                                  ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                                  : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                              }`}
                            >
                              {item.severity}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 leading-snug">
                            {item.reason}
                          </p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>

        {/* Col 2: Equivalence, Completeness & Edge Cases */}
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-cyan-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Equivalence &amp; Edge Cases
            </h3>
          </div>

          {verification ? (
            <div className="space-y-2 text-xs">
              <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Completeness</span>
                  <span className={verification.complete ? "text-emerald-300 font-semibold" : "text-rose-300 font-semibold"}>
                    {verification.complete ? "Full Program ✓" : "Incomplete"}
                  </span>
                </div>
                {equivInfo && (
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400">Sandbox I/O Diff</span>
                    <span className={equivInfo.equivalent ? "text-emerald-300 font-semibold" : "text-rose-300 font-semibold"}>
                      {equivInfo.checked
                        ? `${equivInfo.passed_count}/${equivInfo.total_count} Matched`
                        : equivInfo.runtime_available
                        ? "Static Checked"
                        : "Contract Checked"}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Topic Alignment</span>
                  <span className={verification.preserves_topic ? "text-emerald-300 font-semibold" : "text-rose-300 font-semibold"}>
                    {verification.preserves_topic ? "On-Topic ✓" : "Drift Flagged"}
                  </span>
                </div>
              </div>

              {(contract?.edge_cases || []).length > 0 && (
                <ul className="space-y-1 text-[11px] text-slate-300 max-h-36 overflow-y-auto pr-1">
                  {contract.edge_cases.map((ec, i) => (
                    <li key={i} className="flex gap-1.5">
                      <span className="text-cyan-400">•</span>
                      <span>{ec}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p className="text-xs text-slate-400">
              Run <strong>Remove Plag</strong> or <strong>Solve Question</strong> to lock invariants and verify I/O equivalence across edge cases.
            </p>
          )}
        </div>

        {/* Col 3: Rewrite Summary / Design Notes */}
        <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpenCheck className="h-4 w-4 text-emerald-400" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                {isQuestionSolveMode ? "Solution Notes" : "Rewrite Summary"}
              </h3>
            </div>
            {result.needs_regeneration && activeAttempt && (
              <span className="font-mono text-[11px] text-slate-400">
                Try {activeAttempt.attempt_number}
              </span>
            )}
          </div>

          {!result.needs_regeneration ? (
            <div className="rounded-lg border border-emerald-500/25 bg-emerald-950/25 p-3 text-xs text-emerald-200 leading-relaxed">
              Source code passed below your {result.threshold}% risk threshold on the initial audit—no rewrite required.
            </div>
          ) : result.audited_only ? (
            <div className="rounded-lg border border-amber-500/25 bg-amber-950/25 p-3 text-xs text-amber-200 leading-relaxed">
              Scan complete. Click <strong>Remove Plag</strong> in the top bar to generate a compact human-idiomatic rewrite.
            </div>
          ) : whyItChanged.length === 0 ? (
            <p className="text-xs text-slate-400">
              No rewrite notes provided for this attempt.
            </p>
          ) : (
            <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {whyItChanged.map((bullet, idx) => (
                <li
                  key={idx}
                  className="flex gap-2 rounded-lg border border-slate-800/80 bg-slate-900/70 p-2.5 text-xs text-slate-200 leading-relaxed"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                  <span>{bullet}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
