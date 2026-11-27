import React, { useEffect, useRef, useState } from "react";
import Editor, { DiffEditor } from "@monaco-editor/react";
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  FileCode2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  Trash2,
  FlaskConical,
  Upload,
  FileText,
  X,
  Loader2,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  GitCompare,
  Columns2,
} from "lucide-react";

const MONACO_LANGUAGE_MAP = {
  "C++": "cpp",
  Python: "python",
  Java: "java",
  JavaScript: "javascript",
  C: "c",
};

const EDITOR_OPTIONS = {
  fontSize: 13,
  lineHeight: 18,
  fontFamily: "'Cascadia Code', 'Fira Code', Consolas, 'Courier New', monospace",
  fontLigatures: false,
  letterSpacing: 0,
  minimap: { enabled: false },
  scrollBeyondLastLine: false,
  automaticLayout: true,
  tabSize: 2,
  wordWrap: "on",
  padding: { top: 10, bottom: 10 },
  glyphMargin: true,
  renderLineHighlight: "line",
};

function getScoreBadgeClasses(score, threshold) {
  if (score <= threshold) {
    return "bg-emerald-500/15 text-emerald-300 border-emerald-500/35";
  }
  if (score <= 70) {
    return "bg-amber-500/15 text-amber-300 border-amber-500/35";
  }
  return "bg-rose-500/15 text-rose-300 border-rose-500/35";
}

export default function CodePanes({
  code,
  auditedCode,
  onCodeChange,
  language,
  problemStatement,
  onProblemStatementChange,
  questionAttachment,
  extractingQuestion,
  onUploadQuestionFile,
  onRemoveQuestionFile,
  onLoadSample,
  onClearCode,
  result,
  selectedAttemptNumber,
  onSelectAttempt,
  onInspectOriginal,
  inspectTarget,
  jumpRequest,
  runningAction,
  onRetryBetter,
}) {
  const [showProblem, setShowProblem] = useState(false);
  const [copied, setCopied] = useState(false);
  const [diffMode, setDiffMode] = useState(false);

  const leftEditorRef = useRef(null);
  const monacoRef = useRef(null);
  const decorationsRef = useRef(null);
  const fileInputRef = useRef(null);

  const monacoLang = MONACO_LANGUAGE_MAP[language] || "plaintext";
  const flaggedLines = result?.original?.audit?.flagged_lines || [];
  const attempts = result?.attempts || [];
  const activeAttempt =
    attempts.find((a) => a.attempt_number === selectedAttemptNumber) ||
    result?.best_attempt ||
    null;

  const isQuestionSolveMode = result?.mode === "question_solve";
  const originalScore = result?.original?.hybrid_score;
  const auditedOnly = Boolean(result?.audited_only);
  const needsRegen = result?.needs_regeneration;
  const threshold = result?.threshold ?? 30;
  const hasQuestionContext = Boolean(problemStatement.trim() || questionAttachment);

  const canDiff = Boolean(result && !isQuestionSolveMode && !auditedOnly && needsRegen && activeAttempt?.code);

  useEffect(() => {
    if (!canDiff && diffMode) {
      setDiffMode(false);
    }
  }, [canDiff, diffMode]);

  useEffect(() => {
    const editor = leftEditorRef.current;
    const monaco = monacoRef.current;
    if (!editor || !monaco) return;

    const model = editor.getModel();
    if (!model) return;

    const lineCount = model.getLineCount();
    const shouldDecorate =
      Boolean(result) && !isQuestionSolveMode && code === auditedCode;
    const decorations = shouldDecorate
      ? flaggedLines
          .filter((item) => item && Number.isFinite(item.line))
          .map((item) => {
            const lineNum = Math.max(1, Math.min(lineCount, item.line));
            const isHigh = item.severity === "high";
            const label = isHigh ? "HIGH AI TELL" : "MEDIUM AI TELL";
            const message = `**${label} (Line ${lineNum})**\n\n${item.reason}`;

            return {
              range: new monaco.Range(lineNum, 1, lineNum, 1),
              options: {
                isWholeLine: true,
                className: isHigh ? "cj-line-high" : "cj-line-medium",
                glyphMarginClassName: isHigh ? "cj-glyph-high" : "cj-glyph-medium",
                hoverMessage: [{ value: message }],
                glyphMarginHoverMessage: [{ value: message }],
              },
            };
          })
      : [];

    if (!decorationsRef.current) {
      decorationsRef.current = editor.createDecorationsCollection(decorations);
    } else {
      decorationsRef.current.set(decorations);
    }
  }, [flaggedLines, code, auditedCode, result, isQuestionSolveMode]);

  useEffect(() => {
    const editor = leftEditorRef.current;
    if (!editor || !jumpRequest?.line) return;
    if (diffMode) setDiffMode(false);
    const model = editor.getModel();
    const maxLine = model ? model.getLineCount() : jumpRequest.line;
    const targetLine = Math.max(1, Math.min(maxLine, jumpRequest.line));

    editor.revealLineInCenter(targetLine);
    editor.setPosition({ lineNumber: targetLine, column: 1 });
    editor.focus();
  }, [jumpRequest, diffMode]);

  const handleLeftMount = (editor, monaco) => {
    leftEditorRef.current = editor;
    monacoRef.current = monaco;
    decorationsRef.current = editor.createDecorationsCollection([]);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      setShowProblem(true);
      onUploadQuestionFile(file);
    }
    e.target.value = "";
  };

  const rightCode = !result
    ? '// Click "Check Plag" to inspect AI risk, "Remove Plag" to generate a clean human rewrite, or attach/paste a Question and click "Solve Question".'
    : isQuestionSolveMode
    ? activeAttempt?.code || ""
    : auditedOnly
    ? needsRegen
      ? `// Source code scored ${originalScore}% (> ${threshold}% threshold).\n// Click "Remove Plag" in the top bar to generate a plagiarism-free compact rewrite.`
      : code
    : !needsRegen
    ? code
    : activeAttempt?.code || "";

  const canCopyRight = Boolean(result && (!auditedOnly || !needsRegen));

  const handleCopy = async () => {
    if (!rightCode || !canCopyRight) return;
    try {
      await navigator.clipboard.writeText(rightCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard write may be restricted
    }
  };

  const verification = activeAttempt?.verification;
  const sampleRun = verification?.sample_run;
  const equivRun = verification?.equivalence;

  if (diffMode && canDiff) {
    return (
      <section className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/75 overflow-hidden shadow-sm min-h-[450px] lg:h-[54vh]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3.5 py-2.5">
          <div className="flex items-center gap-2.5">
            <GitCompare className="h-4 w-4 text-emerald-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Diff Comparison — Source Code ({originalScore}%) vs Try {activeAttempt.attempt_number} ({activeAttempt.hybrid_score}%)
            </h2>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDiffMode(false)}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-700 transition cursor-pointer"
            >
              <Columns2 className="h-3.5 w-3.5 text-cyan-400" />
              <span>Split View</span>
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800 transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                  <span>Copy Clean</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-[340px]">
          <DiffEditor
            height="100%"
            theme="vs-dark"
            language={monacoLang}
            original={code}
            modified={rightCode}
            options={{
              ...EDITOR_OPTIONS,
              readOnly: true,
              renderSideBySide: true,
            }}
          />
        </div>
      </section>
    );
  }

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-3 min-h-[430px] lg:h-[52vh]">
      {/* LEFT PANE: Source Code & Question Upload */}
      <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <FileCode2 className="h-4 w-4 text-cyan-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              Source Code
            </h2>
            {typeof originalScore === "number" && (
              <span
                className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold ${getScoreBadgeClasses(
                  originalScore,
                  threshold
                )}`}
              >
                AI Risk: {originalScore}%
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.pdf,.png,.jpg,.jpeg,.webp"
              onChange={handleFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => setShowProblem((prev) => !prev)}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition cursor-pointer ${
                hasQuestionContext
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                  : "border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              {showProblem ? (
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
              )}
              <span>Question / Upload</span>
              {hasQuestionContext && (
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={extractingQuestion}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white disabled:opacity-50 transition cursor-pointer"
              title="Upload question (.txt, .md, .pdf, or image)"
            >
              {extractingQuestion ? (
                <Loader2 className="h-3 w-3 animate-spin text-emerald-400" />
              ) : (
                <Upload className="h-3 w-3 text-emerald-400" />
              )}
              <span>Upload</span>
            </button>

            <button
              type="button"
              onClick={onLoadSample}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white transition cursor-pointer"
              title={`Load sample ${language} code into the editor`}
            >
              <FlaskConical className="h-3 w-3 text-violet-400" />
              <span>Try Sample</span>
            </button>

            <button
              type="button"
              onClick={onClearCode}
              className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-400 hover:bg-slate-800 hover:text-rose-300 transition cursor-pointer"
              title="Clear editor"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {/* Collapsible Question / Prompt Drawer */}
        {showProblem && (
          <div className="border-b border-slate-800 bg-slate-950/60 p-2.5 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-[11px] font-medium text-slate-400">
                Problem / Question Prompt (prevents topic drift or powers Solve Question)
              </label>
              <div className="flex items-center gap-2">
                {questionAttachment && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-200">
                    <FileText className="h-3 w-3" />
                    <span className="max-w-[160px] truncate">
                      {questionAttachment.filename}
                    </span>
                    <button
                      type="button"
                      onClick={onRemoveQuestionFile}
                      className="rounded-full hover:bg-white/10 p-0.5 cursor-pointer"
                      title="Remove uploaded file"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={extractingQuestion}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] text-slate-300 hover:border-emerald-500/50 hover:text-emerald-200 transition cursor-pointer"
                >
                  {extractingQuestion ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Upload className="h-3 w-3 text-emerald-400" />
                  )}
                  <span>
                    {extractingQuestion ? "Extracting..." : "Attach .txt / .pdf / image"}
                  </span>
                </button>
              </div>
            </div>
            <textarea
              rows={3}
              value={problemStatement}
              onChange={(e) => onProblemStatementChange(e.target.value)}
              placeholder="Paste problem prompt, constraints, sample I/O, or attach a question file..."
              className="w-full resize-y rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none"
            />
          </div>
        )}

        <div className="relative flex-1 min-h-[280px]">
          {!code && (
            <div className="pointer-events-none absolute top-3 left-14 z-10 text-xs font-mono text-slate-500">
              Paste your {language} code here, or click &quot;Try Sample&quot; above...
            </div>
          )}
          <Editor
            height="100%"
            theme="vs-dark"
            language={monacoLang}
            value={code}
            onChange={(val) => onCodeChange(val ?? "")}
            onMount={handleLeftMount}
            options={EDITOR_OPTIONS}
          />
        </div>
      </div>

      {/* RIGHT PANE: Plag-Free Rewritten Code */}
      <div className="flex flex-col rounded-xl border border-slate-800 bg-slate-900/70 overflow-hidden shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-200">
              {isQuestionSolveMode ? "Question Solution" : "Plag-Free Rewritten Code"}
            </h2>

            {result && isQuestionSolveMode && activeAttempt && (
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-semibold ${getScoreBadgeClasses(
                  activeAttempt.hybrid_score,
                  threshold
                )}`}
              >
                Risk: {activeAttempt.hybrid_score}%
              </span>
            )}

            {result && !isQuestionSolveMode && !auditedOnly && needsRegen && activeAttempt && (
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-700 bg-slate-950 px-2.5 py-0.5 font-mono text-[11px] font-semibold">
                <span className="text-rose-300">{originalScore}%</span>
                <ArrowRight className="h-3 w-3 text-slate-500" />
                <span
                  className={
                    activeAttempt.hybrid_score <= threshold
                      ? "text-emerald-300"
                      : "text-amber-300"
                  }
                >
                  {activeAttempt.hybrid_score}%
                </span>
              </span>
            )}

            {result && !auditedOnly && needsRegen && (
              result.passed ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  Passed Try {result.passed_attempt}/{Math.max(3, attempts.length)}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                  <AlertCircle className="h-3 w-3" />
                  Best of {attempts.length}
                </span>
              )
            )}

            {result && !auditedOnly && verification && (
              verification.logic_ok ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300"
                  title={
                    sampleRun?.executed
                      ? `Passed ${sampleRun.passed_count}/${sampleRun.total_count} sample tests`
                      : equivRun?.checked
                      ? `Matched ${equivRun.passed_count}/${equivRun.total_count} equivalence tests`
                      : "Passed completeness & topic lock"
                  }
                >
                  <ShieldCheck className="h-3 w-3" />
                  {sampleRun?.executed && sampleRun.total_count > 0
                    ? `Samples ${sampleRun.passed_count}/${sampleRun.total_count}`
                    : equivRun?.checked
                    ? `I/O ${equivRun.passed_count}/${equivRun.total_count}`
                    : "Topic Locked"}
                </span>
              ) : (
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-rose-500/40 bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-300"
                  title={(verification.issues || []).join(" | ")}
                >
                  <AlertTriangle className="h-3 w-3" />
                  Logic Warning
                </span>
              )
            )}

            {result && auditedOnly && needsRegen && (
              <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-300">
                <AlertCircle className="h-3 w-3" />
                Ready to Rewrite
              </span>
            )}

            {result && !needsRegen && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                <CheckCircle2 className="h-3 w-3" />
                Already Clean
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {canDiff && (
              <button
                type="button"
                onClick={() => setDiffMode(true)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-800/80 px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800 hover:text-cyan-300 transition cursor-pointer"
                title="Compare Source vs Clean Code side-by-side"
              >
                <GitCompare className="h-3.5 w-3.5 text-cyan-400" />
                <span>Diff</span>
              </button>
            )}

            {result && !auditedOnly && needsRegen && (
              <button
                type="button"
                onClick={onRetryBetter}
                disabled={Boolean(runningAction)}
                title="Run another round targeting even lower AI risk and cleaner idioms"
                className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/45 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
              >
                {runningAction === "retry" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-300" />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5 text-emerald-300" />
                )}
                <span>{runningAction === "retry" ? "Retrying..." : "Retry Better"}</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopy}
              disabled={!canCopyRight}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                  <span>Copy Code</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Clickable Attempt History Strip */}
        {result && !auditedOnly && needsRegen && attempts.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-slate-800 bg-slate-950/70 px-3.5 py-2 text-[11px]">
            {!isQuestionSolveMode && (
              <button
                type="button"
                onClick={onInspectOriginal}
                className={`rounded-md px-2 py-1 font-mono font-medium border transition cursor-pointer ${
                  inspectTarget === "original"
                    ? "border-cyan-500/50 bg-cyan-500/15 text-cyan-200"
                    : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
                }`}
              >
                Original: {originalScore}%
              </button>
            )}

            {attempts.map((attempt, idx) => {
              const isSelected = activeAttempt?.attempt_number === attempt.attempt_number;
              const attemptOk = attempt.verification?.logic_ok !== false;
              const attemptPassed = attemptOk && attempt.hybrid_score <= threshold;
              const isBest =
                result.best_attempt?.attempt_number === attempt.attempt_number;

              return (
                <React.Fragment key={attempt.attempt_number}>
                  {(!isQuestionSolveMode || idx > 0) && (
                    <ArrowRight className="h-3 w-3 text-slate-600 shrink-0" />
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectAttempt(attempt.attempt_number)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono font-semibold border transition cursor-pointer ${
                      isSelected
                        ? "border-emerald-500/60 bg-emerald-500/20 text-emerald-200 shadow-sm"
                        : "border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-700 hover:text-white"
                    }`}
                    title={`Try ${attempt.attempt_number} · AI: ${attempt.ai_score}% · Style: ${attempt.style_score}% · Struct Sim: ${attempt.structural_similarity}%`}
                  >
                    <span>
                      Try {attempt.attempt_number}: {attempt.hybrid_score}%
                    </span>
                    {attemptPassed && (
                      <span className="text-emerald-400 font-bold">✓</span>
                    )}
                    {!attemptOk && (
                      <span className="text-rose-400 font-bold">!</span>
                    )}
                    {!attemptPassed && isBest && (
                      <span className="text-[10px] text-amber-400">(Best)</span>
                    )}
                  </button>
                </React.Fragment>
              );
            })}

            {activeAttempt && (
              <span className="ml-auto font-mono text-[11px] text-slate-400">
                {isQuestionSolveMode
                  ? `Prior Sim: ${activeAttempt.max_similarity ?? 0}%`
                  : `Orig Sim: ${activeAttempt.structural_similarity}%${
                      activeAttempt.max_similarity > activeAttempt.structural_similarity
                        ? ` · Prior: ${activeAttempt.max_similarity}%`
                        : ""
                    }`}
              </span>
            )}
          </div>
        )}

        {result && auditedOnly && needsRegen && (
          <div className="flex items-center justify-between gap-3 border-b border-amber-500/25 bg-amber-950/25 px-4 py-2.5 text-xs text-amber-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-400 shrink-0" />
              <span>
                <strong>Flagged ({originalScore}% &gt; {threshold}%):</strong> Click{" "}
                <strong>Remove Plag</strong> to generate a compact, plagiarism-free rewrite.
              </span>
            </div>
          </div>
        )}

        {result && !needsRegen && (
          <div className="flex items-center justify-between gap-3 border-b border-emerald-500/25 bg-emerald-950/30 px-4 py-2.5 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>
                <strong>Already Clean:</strong> Source code scored{" "}
                <span className="font-mono font-bold">{originalScore}%</span> (within{" "}
                <span className="font-mono font-bold">{threshold}%</span> limit).
              </span>
            </div>
          </div>
        )}

        <div className="flex-1 min-h-[280px]">
          <Editor
            height="100%"
            theme="vs-dark"
            language={monacoLang}
            value={rightCode}
            options={{
              ...EDITOR_OPTIONS,
              readOnly: true,
              domReadOnly: true,
            }}
          />
        </div>
      </div>
    </section>
  );
}
