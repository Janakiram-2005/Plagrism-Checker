import React, { useCallback, useEffect, useRef, useState } from "react";
import TopBar from "./components/TopBar.jsx";
import CodePanes from "./components/CodePanes.jsx";
import AuditPanel from "./components/AuditPanel.jsx";
import { AlertOctagon, X } from "lucide-react";

const SAVED_RISK_STORAGE_KEY = "codejudge_saved_max_risk";

function loadSavedThreshold() {
  try {
    const raw = localStorage.getItem(SAVED_RISK_STORAGE_KEY);
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 10 && parsed <= 60) {
        return Math.round(parsed);
      }
    }
  } catch {
    // Ignore storage access errors
  }
  return 30;
}

const SAMPLE_SNIPPETS = {
  "C++": `#include <iostream>
#include <vector>
#include <stdexcept>
#include <algorithm>

/**
 * Computes the maximum subarray sum using Kadane's Algorithm.
 * @param inputNumbers The input vector of integers.
 * @return The maximum contiguous subarray sum.
 */
long long calculateMaximumSubarraySum(const std::vector<int>& inputNumbers) {
    // Step 1: Defensive check for empty input array
    if (inputNumbers.empty()) {
        throw std::invalid_argument("Input array must not be empty.");
    }

    // Step 2: Initialize tracking variables
    long long currentSubarraySum = inputNumbers[0];
    long long globalMaximumSum = inputNumbers[0];

    // Step 3: Iterate through remaining elements to update running maximums
    for (size_t index = 1; index < inputNumbers.size(); ++index) {
        currentSubarraySum = std::max(
            static_cast<long long>(inputNumbers[index]),
            currentSubarraySum + inputNumbers[index]
        );
        globalMaximumSum = std::max(globalMaximumSum, currentSubarraySum);
    }

    // Step 4: Return the computed optimal result
    return globalMaximumSum;
}

int main() {
    std::ios_base::sync_with_stdio(false);
    std::cin.tie(nullptr);

    int arraySize;
    if (!(std::cin >> arraySize)) {
        return 0;
    }

    std::vector<int> inputNumbers(arraySize);
    for (int i = 0; i < arraySize; ++i) {
        std::cin >> inputNumbers[i];
    }

    std::cout << calculateMaximumSubarraySum(inputNumbers) << "\\n";
    return 0;
}
`,
  Python: `from typing import List


def calculate_maximum_subarray_sum(input_numbers: List[int]) -> int:
    """
    Computes the maximum contiguous subarray sum using Kadane's Algorithm.

    Args:
        input_numbers: A non-empty list of integers.

    Returns:
        The maximum sum of any contiguous subarray.

    Raises:
        ValueError: If input_numbers is empty or not a list.
    """
    # Step 1: Defensive validation rare in timed contests
    if not isinstance(input_numbers, list) or len(input_numbers) == 0:
        raise ValueError("Input list must be a non-empty list of integers.")

    # Step 2: Initialize running and global maximum variables
    current_subarray_sum = input_numbers[0]
    global_maximum_sum = input_numbers[0]

    # Step 3: Iterate through elements to maintain optimal subarray
    for index in range(1, len(input_numbers)):
        current_subarray_sum = max(
            input_numbers[index],
            current_subarray_sum + input_numbers[index],
        )
        global_maximum_sum = max(global_maximum_sum, current_subarray_sum)

    # Step 4: Return final result
    return global_maximum_sum


if __name__ == "__main__":
    import sys

    data = sys.stdin.read().split()
    if data:
        n = int(data[0])
        nums = [int(x) for x in data[1 : 1 + n]]
        print(calculate_maximum_subarray_sum(nums))
`,
  Java: `import java.util.*;

public class Main {
    /**
     * Computes the maximum contiguous subarray sum using Kadane's Algorithm.
     * @param inputNumbers Input array of integers
     * @return Maximum subarray sum
     */
    public static long calculateMaximumSubarraySum(int[] inputNumbers) {
        // Step 1: Defensive validation
        if (inputNumbers == null || inputNumbers.length == 0) {
            throw new IllegalArgumentException("Input array cannot be empty.");
        }

        // Step 2: Initialize state variables
        long currentSubarraySum = inputNumbers[0];
        long globalMaximumSum = inputNumbers[0];

        // Step 3: Traverse the array
        for (int index = 1; index < inputNumbers.length; index++) {
            currentSubarraySum = Math.max(inputNumbers[index], currentSubarraySum + inputNumbers[index]);
            globalMaximumSum = Math.max(globalMaximumSum, currentSubarraySum);
        }

        return globalMaximumSum;
    }

    public static void main(String[] args) {
        Scanner scanner = new Scanner(System.in);
        if (!scanner.hasNextInt()) return;
        int arraySize = scanner.nextInt();
        int[] inputNumbers = new int[arraySize];
        for (int i = 0; i < arraySize; i++) {
            inputNumbers[i] = scanner.nextInt();
        }
        System.out.println(calculateMaximumSubarraySum(inputNumbers));
    }
}
`,
  JavaScript: `/**
 * Computes the maximum contiguous subarray sum using Kadane's Algorithm.
 * @param {number[]} inputNumbers
 * @returns {number}
 */
function calculateMaximumSubarraySum(inputNumbers) {
  // Step 1: Validate input array
  if (!Array.isArray(inputNumbers) || inputNumbers.length === 0) {
    throw new Error("Input array must not be empty.");
  }

  // Step 2: Initialize running and global sums
  let currentSubarraySum = inputNumbers[0];
  let globalMaximumSum = inputNumbers[0];

  // Step 3: Iterate through array
  for (let index = 1; index < inputNumbers.length; index++) {
    currentSubarraySum = Math.max(
      inputNumbers[index],
      currentSubarraySum + inputNumbers[index]
    );
    globalMaximumSum = Math.max(globalMaximumSum, currentSubarraySum);
  }

  return globalMaximumSum;
}

const fs = require("fs");
const tokens = fs.readFileSync(0, "utf8").trim().split(/\\s+/);
if (tokens.length > 0 && tokens[0] !== "") {
  const n = Number(tokens[0]);
  const arr = tokens.slice(1, 1 + n).map(Number);
  console.log(calculateMaximumSubarraySum(arr));
}
`,
  C: `#include <stdio.h>
#include <stdlib.h>

/* Computes the maximum contiguous subarray sum using Kadane's Algorithm. */
long long calculateMaximumSubarraySum(const int *inputNumbers, int arraySize) {
    /* Step 1: Validate array size */
    if (inputNumbers == NULL || arraySize <= 0) {
        return 0;
    }

    /* Step 2: Initialize running and global maximums */
    long long currentSubarraySum = inputNumbers[0];
    long long globalMaximumSum = inputNumbers[0];

    /* Step 3: Iterate through remaining elements */
    for (int index = 1; index < arraySize; ++index) {
        long long val = inputNumbers[index];
        currentSubarraySum = (val > currentSubarraySum + val) ? val : (currentSubarraySum + val);
        if (currentSubarraySum > globalMaximumSum) {
            globalMaximumSum = currentSubarraySum;
        }
    }

    return globalMaximumSum;
}

int main(void) {
    int arraySize;
    if (scanf("%d", &arraySize) != 1 || arraySize <= 0) {
        return 0;
    }
    int *inputNumbers = (int *)malloc((size_t)arraySize * sizeof(int));
    for (int i = 0; i < arraySize; ++i) {
        scanf("%d", &inputNumbers[i]);
    }
    printf("%lld\\n", calculateMaximumSubarraySum(inputNumbers, arraySize));
    free(inputNumbers);
    return 0;
}
`,
};

export default function App() {
  const [language, setLanguage] = useState("C++");
  const [code, setCode] = useState(SAMPLE_SNIPPETS["C++"]);
  const [problemStatement, setProblemStatement] = useState("");
  const [questionAttachment, setQuestionAttachment] = useState(null);
  const [extractingQuestion, setExtractingQuestion] = useState(false);
  const [threshold, setThreshold] = useState(() => loadSavedThreshold());
  const [savedThreshold, setSavedThreshold] = useState(() => loadSavedThreshold());
  const [riskJustSaved, setRiskJustSaved] = useState(false);

  const abortControllerRef = useRef(null);
  const readerRef = useRef(null);
  const activeRequestIdRef = useRef(null);

  const [health, setHealth] = useState(null);
  const [healthChecking, setHealthChecking] = useState(false);

  const [runningAction, setRunningAction] = useState(null);
  const [pipelineStatus, setPipelineStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [result, setResult] = useState(null);
  const [auditedCode, setAuditedCode] = useState("");
  const [selectedAttemptNumber, setSelectedAttemptNumber] = useState(null);
  const [inspectTarget, setInspectTarget] = useState("original");
  const [jumpRequest, setJumpRequest] = useState(null);

  const fetchHealth = useCallback(async (probe = false) => {
    setHealthChecking(true);
    try {
      const res = await fetch(probe ? "/api/health?probe=1" : "/api/health");
      if (!res.ok) throw new Error("Health endpoint returned error");
      const data = await res.json();
      setHealth(data);
      if (probe && data.api_probe && !data.api_probe.api_ok) {
        setErrorMsg(`Vertex AI probe failed: ${data.api_probe.error}`);
      } else if (probe && data.api_probe?.api_ok) {
        setErrorMsg("");
        setPipelineStatus(
          `Vertex AI verified live (${data.api_probe.model} @ ${data.api_probe.location} · ${data.api_probe.latency_ms}ms).`
        );
      }
    } catch {
      setHealth({ status: "offline", key_found: false, key_valid: false });
    } finally {
      setHealthChecking(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
    const timer = setInterval(fetchHealth, 6000);
    return () => clearInterval(timer);
  }, [fetchHealth]);

  const handleLanguageChange = (nextLang) => {
    const isUsingAnySample = Object.values(SAMPLE_SNIPPETS).some(
      (sample) => sample.trim() === code.trim()
    );
    setLanguage(nextLang);
    if (!code.trim() || isUsingAnySample) {
      setCode(SAMPLE_SNIPPETS[nextLang] || "");
      setResult(null);
      setErrorMsg("");
      setPipelineStatus("");
    }
  };

  const handleLoadSample = () => {
    setCode(SAMPLE_SNIPPETS[language] || SAMPLE_SNIPPETS["C++"]);
    setResult(null);
    setErrorMsg("");
    setPipelineStatus("");
  };

  const handleClearCode = () => {
    setCode("");
    setResult(null);
    setErrorMsg("");
    setPipelineStatus("");
  };

  const applyFinalResult = (finalResult, submittedCode) => {
    setResult(finalResult);
    setAuditedCode(submittedCode);
    setInspectTarget(finalResult.mode === "question_solve" ? "attempt" : "original");
    setSelectedAttemptNumber(finalResult?.best_attempt?.attempt_number ?? null);

    if (finalResult.mode === "question_solve") {
      if (finalResult.passed) {
        setPipelineStatus(
          `Solved & verified from question on Try ${finalResult.passed_attempt}/${finalResult.attempts?.length || 3} (Risk: ${finalResult.best_attempt.hybrid_score}%).`
        );
      } else {
        setPipelineStatus(
          `Generated ${finalResult.attempts?.length || 3} candidates from question — selected best (${finalResult.best_attempt.hybrid_score}%).`
        );
      }
    } else if (finalResult.audited_only) {
      if (finalResult.needs_regeneration) {
        setPipelineStatus(
          `Audit complete: ${finalResult.original.hybrid_score}% (> ${finalResult.threshold}% threshold). Ready to Regenerate Clean.`
        );
      } else {
        setPipelineStatus(
          `Audit complete: ${finalResult.original.hybrid_score}% (<= ${finalResult.threshold}% threshold — Already Clean).`
        );
      }
    } else if (!finalResult.needs_regeneration) {
      setPipelineStatus(
        `Original code passed at ${finalResult.original.hybrid_score}% (<= ${finalResult.threshold}% threshold).`
      );
    } else if (finalResult.passed) {
      setPipelineStatus(
        `Passed & verified on Try ${finalResult.passed_attempt}/${finalResult.attempts?.length || 3}: risk reduced from ${finalResult.original.hybrid_score}% to ${finalResult.best_attempt.hybrid_score}%.`
      );
    } else {
      setPipelineStatus(
        `Completed ${finalResult.attempts?.length || 3} attempts — selected best verified candidate (${finalResult.best_attempt.hybrid_score}%).`
      );
    }
  };

  const handleSaveThreshold = () => {
    try {
      localStorage.setItem(SAVED_RISK_STORAGE_KEY, String(threshold));
    } catch {
      // Ignore storage access errors
    }
    setSavedThreshold(threshold);
    setRiskJustSaved(true);
    setPipelineStatus(`Saved Max Allowed Risk threshold: ${threshold}%.`);
    setTimeout(() => setRiskJustSaved(false), 1800);
  };

  const handleCancelRun = () => {
    const reqId = activeRequestIdRef.current;
    if (reqId) {
      fetch("/api/cancel", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id: reqId }),
      }).catch(() => {});
    }
    try {
      readerRef.current?.cancel();
    } catch {
      // Ignore reader cancel errors
    }
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    readerRef.current = null;
    activeRequestIdRef.current = null;
    setRunningAction(null);
    setErrorMsg("");
    setPipelineStatus("Operation cancelled by judge.");
  };

  const runStreamPipeline = async (action, endpoint, requestBody, requireCode = true) => {
    if ((requireCode && !code.trim()) || runningAction) return;

    const requestId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `req-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    activeRequestIdRef.current = requestId;

    setRunningAction(action);
    setErrorMsg("");
    if (action === "check" || action === "solve") {
      setResult(null);
    }
    setPipelineStatus("Connecting to local CodeJudge pipeline...");

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...requestBody, request_id: requestId }),
        signal: controller.signal,
      });

      const contentType = response.headers.get("content-type") || "";

      if (!response.ok || !contentType.includes("text/event-stream")) {
        const rawText = await response.text().catch(() => "");
        let errData = {};
        try {
          errData = rawText ? JSON.parse(rawText) : {};
        } catch {
          errData = {};
        }
        const fallbackMsg =
          response.status >= 500 && !errData.error
            ? "Backend server error or Flask is not running on port 5000 (start with: cd backend; .venv\\Scripts\\python.exe app.py)."
            : `Request failed with status ${response.status}`;
        throw new Error(errData.error || fallbackMsg);
      }

      const submittedCode = code;
      const reader = response.body.getReader();
      readerRef.current = reader;
      const decoder = new TextDecoder();
      let buffer = "";
      let completed = false;
      let cancelledByServer = false;

      const processEvents = (chunks) => {
        for (const rawEvent of chunks) {
          const dataLine = rawEvent
            .split(/\r?\n/)
            .find((line) => line.startsWith("data:"));
          if (!dataLine) continue;

          const payload = JSON.parse(dataLine.slice(5).trim());
          if (payload.event === "status") {
            setPipelineStatus(payload.message);
          } else if (payload.event === "cancelled") {
            cancelledByServer = true;
            setPipelineStatus(payload.message || "Operation cancelled by judge.");
          } else if (payload.event === "error") {
            throw new Error(payload.error || "Pipeline error occurred.");
          } else if (payload.event === "complete") {
            completed = true;
            applyFinalResult(payload.result, submittedCode);
          }
        }
      };

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          buffer += decoder.decode();
          if (buffer.trim()) {
            processEvents(buffer.split(/\r?\n\r?\n/));
          }
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split(/\r?\n\r?\n/);
        buffer = events.pop() || "";
        processEvents(events);
      }

      if (!completed && !cancelledByServer) {
        throw new Error("Stream ended before returning final result.");
      }
    } catch (err) {
      if (err?.name === "AbortError") {
        setPipelineStatus("Operation cancelled by judge.");
      } else {
        setErrorMsg(err.message || "Failed to execute pipeline.");
        setPipelineStatus("");
        fetchHealth();
      }
    } finally {
      abortControllerRef.current = null;
      readerRef.current = null;
      activeRequestIdRef.current = null;
      setRunningAction(null);
    }
  };

  const handleCheckCode = () => {
    runStreamPipeline("check", "/api/audit/stream", {
      code,
      language,
      problem_statement: problemStatement,
      question_attachment: questionAttachment,
      threshold,
    });
  };

  const handleRegenerateCode = () => {
    const hasFreshAudit = Boolean(
      result && result.mode !== "question_solve" && code === auditedCode && result.original
    );
    runStreamPipeline("regenerate", "/api/regenerate/stream", {
      code,
      language,
      problem_statement: problemStatement,
      question_attachment: questionAttachment,
      threshold,
      existing_original: hasFreshAudit ? result.original : null,
      existing_contract: hasFreshAudit ? result.contract : null,
      force: Boolean(hasFreshAudit && result.audited_only),
    });
  };

  const handleSolveFromQuestion = () => {
    if (!problemStatement.trim() && !questionAttachment) return;
    runStreamPipeline(
      "solve",
      "/api/solve-from-question/stream",
      {
        language,
        problem_statement: problemStatement,
        question_attachment: questionAttachment,
        threshold,
      },
      false
    );
  };

  const handleRetryBetter = () => {
    if (!result || runningAction) return;
    if (result.mode === "question_solve") {
      runStreamPipeline(
        "retry",
        "/api/solve-from-question/stream",
        {
          language,
          problem_statement: problemStatement,
          question_attachment: questionAttachment,
          threshold,
          existing_contract: result.contract,
          previous_attempts: result.attempts || [],
          retry_for_better: true,
        },
        false
      );
      return;
    }

    runStreamPipeline("retry", "/api/regenerate/stream", {
      code,
      language,
      problem_statement: problemStatement,
      question_attachment: questionAttachment,
      threshold,
      existing_original: result.original,
      existing_contract: result.contract,
      previous_attempts: result.attempts || [],
      retry_for_better: true,
      force: true,
    });
  };

  const handleUploadQuestionFile = (file) => {
    if (!file) return;
    setErrorMsg("");

    const lower = file.name.toLowerCase();
    const isText = file.type.startsWith("text/") || lower.endsWith(".txt") || lower.endsWith(".md");
    const reader = new FileReader();

    reader.onload = async () => {
      if (isText) {
        const textContent = String(reader.result || "").trim();
        setProblemStatement(textContent);
        setQuestionAttachment(null);
        setPipelineStatus(`Loaded question text from ${file.name}.`);
        return;
      }

      const dataUrl = String(reader.result || "");
      const attachment = {
        filename: file.name,
        mime_type: file.type || (lower.endsWith(".pdf") ? "application/pdf" : "image/png"),
        data_base64: dataUrl,
      };
      setQuestionAttachment(attachment);
      setExtractingQuestion(true);
      setPipelineStatus(`Extracting problem text from ${file.name}...`);

      try {
        const resp = await fetch("/api/extract-question", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            problem_statement: problemStatement,
            question_attachment: attachment,
          }),
        });
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data.error || "Failed to parse uploaded question file.");
        }
        if (data.extracted_text) {
          setProblemStatement(data.extracted_text);
        }
        setPipelineStatus(`Parsed ${file.name} — ready to Check Code or Solve Question.`);
      } catch (err) {
        setErrorMsg(err.message || "Failed to parse uploaded question file.");
        setPipelineStatus("");
      } finally {
        setExtractingQuestion(false);
      }
    };

    if (isText) {
      reader.readAsText(file);
    } else {
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveQuestionFile = () => {
    setQuestionAttachment(null);
  };

  const handleSelectAttempt = (attemptNum) => {
    setSelectedAttemptNumber(attemptNum);
  };

  const handleInspectOriginal = () => {
    setInspectTarget("original");
  };

  const handleJumpToLine = (line) => {
    setJumpRequest({ line, nonce: Date.now() });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <TopBar
        health={health}
        healthChecking={healthChecking}
        onRefreshHealth={() => fetchHealth(true)}
        language={language}
        onLanguageChange={handleLanguageChange}
        threshold={threshold}
        savedThreshold={savedThreshold}
        riskJustSaved={riskJustSaved}
        onThresholdChange={setThreshold}
        onSaveThreshold={handleSaveThreshold}
        runningAction={runningAction}
        pipelineStatus={pipelineStatus}
        canRunCode={Boolean(code.trim())}
        canSolveQuestion={Boolean(problemStatement.trim() || questionAttachment)}
        onCheckCode={handleCheckCode}
        onCancelRun={handleCancelRun}
        onRegenerateCode={handleRegenerateCode}
        onSolveFromQuestion={handleSolveFromQuestion}
      />

      <main className="mx-auto w-full max-w-[1800px] flex-1 p-3 sm:p-4 space-y-3">
        {errorMsg && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
            <div className="flex items-start gap-2.5">
              <AlertOctagon className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-semibold text-rose-100">Audit Error</p>
                <p>{errorMsg}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg("")}
              className="rounded p-1 text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <CodePanes
          code={code}
          auditedCode={auditedCode}
          onCodeChange={setCode}
          language={language}
          problemStatement={problemStatement}
          onProblemStatementChange={setProblemStatement}
          questionAttachment={questionAttachment}
          extractingQuestion={extractingQuestion}
          onUploadQuestionFile={handleUploadQuestionFile}
          onRemoveQuestionFile={handleRemoveQuestionFile}
          onLoadSample={handleLoadSample}
          onClearCode={handleClearCode}
          result={result}
          selectedAttemptNumber={selectedAttemptNumber}
          onSelectAttempt={handleSelectAttempt}
          onInspectOriginal={handleInspectOriginal}
          inspectTarget={inspectTarget}
          jumpRequest={jumpRequest}
          runningAction={runningAction}
          onRetryBetter={handleRetryBetter}
        />

        <AuditPanel
          result={result}
          inspectTarget={inspectTarget}
          onInspectTargetChange={setInspectTarget}
          selectedAttemptNumber={selectedAttemptNumber}
          onJumpToLine={handleJumpToLine}
        />
      </main>
    </div>
  );
}
