import React, { useCallback, useEffect, useRef, useState } from "react";
import TopBar from "./components/TopBar.jsx";
import CodePanes from "./components/CodePanes.jsx";
import AuditPanel from "./components/AuditPanel.jsx";
import AuthGate from "./components/AuthGate.jsx";
import AdminPanel from "./components/AdminPanel.jsx";
import { ApiError, normalizeApiError, parseJsonErrorResponse } from "./utils/errorCodes.js";
import { AlertOctagon, X, Loader2, ShieldAlert, ArrowLeft } from "lucide-react";

function getViewFromPathname() {
  return window.location.pathname.toLowerCase().startsWith("/admin")
    ? "admin"
    : "workspace";
}

const SAVED_RISK_STORAGE_KEY = "plagremover_saved_max_risk";

function loadSavedThreshold() {
  try {
    const raw =
      localStorage.getItem(SAVED_RISK_STORAGE_KEY) ||
      localStorage.getItem("codejudge_saved_max_risk");
    if (raw !== null) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed >= 10 && parsed <= 60) {
        return Math.round(parsed);
      }
    }
  } catch {
    // Ignore storage errors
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
    # Step 1: Defensive validation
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
  const [authLoading, setAuthLoading] = useState(true);
  const [authState, setAuthState] = useState({
    auth_required: true,
    local_dev_mode: false,
    google_client_id: "",
    user: null,
  });
  const [authError, setAuthError] = useState("");
  const [deniedInfo, setDeniedInfo] = useState(null);
  const [requestingAccess, setRequestingAccess] = useState(false);
  const [requestSentMsg, setRequestSentMsg] = useState("");

  const [activeView, setActiveView] = useState(() => getViewFromPathname());
  const [adminState, setAdminState] = useState(null);
  const [adminLoading, setAdminLoading] = useState(false);

  const [language, setLanguage] = useState("C++");
  const [code, setCode] = useState("");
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
  const [errorState, setErrorState] = useState(null);

  const [result, setResult] = useState(null);
  const [auditedCode, setAuditedCode] = useState("");
  const [selectedAttemptNumber, setSelectedAttemptNumber] = useState(null);
  const [inspectTarget, setInspectTarget] = useState("original");
  const [jumpRequest, setJumpRequest] = useState(null);

  const fetchSession = useCallback(async () => {
    try {
      const res = await fetch("/api/auth/session", { credentials: "include" });
      if (!res.ok) throw new Error("Session check failed");
      const data = await res.json();
      setAuthState(data);
    } catch {
      // Keep current authState if server offline
    } finally {
      setAuthLoading(false);
    }
  }, []);

  const navigateView = useCallback((nextView) => {
    const targetPath = nextView === "admin" ? "/admin" : "/";
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, "", targetPath);
    }
    setActiveView(nextView);
    setErrorState(null);
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setActiveView(getViewFromPathname());
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const handleApiFailure = useCallback(
    (err, fallbackStatus = 500) => {
      const normalized = normalizeApiError(err, fallbackStatus);
      setErrorState(normalized);

      if (normalized.code === "UNAUTHORIZED" || normalized.code === "AUTH_NOT_CONFIGURED") {
        fetchSession();
      } else if (normalized.code === "QUOTA_EXCEEDED") {
        fetchSession();
      } else if (normalized.code === "ACCESS_DENIED") {
        setAuthState((prev) => ({ ...prev, user: null }));
        fetchSession();
      }
      return normalized;
    },
    [fetchSession]
  );

  const fetchAdminUsers = useCallback(async () => {
    setAdminLoading(true);
    try {
      const res = await fetch("/api/admin/users", { credentials: "include" });
      if (!res.ok) {
        throw await parseJsonErrorResponse(res);
      }
      const data = await res.json();
      setAdminState(data);
    } catch (err) {
      handleApiFailure(err);
    } finally {
      setAdminLoading(false);
    }
  }, [handleApiFailure]);

  const fetchHealth = useCallback(
    async (probe = false) => {
      setHealthChecking(true);
      try {
        const res = await fetch(probe ? "/api/health?probe=1" : "/api/health", {
          credentials: "include",
        });
        if (!res.ok) {
          throw await parseJsonErrorResponse(res);
        }
        const data = await res.json();
        setHealth(data);
        if (probe && data.api_probe && !data.api_probe.api_ok) {
          setErrorState({
            code: "VERTEX_ERROR",
            status: 502,
            message: `Vertex AI probe failed: ${data.api_probe.error}`,
          });
        } else if (probe && data.api_probe?.api_ok) {
          setErrorState(null);
          setPipelineStatus(
            `Vertex AI verified live (${data.api_probe.model} @ ${data.api_probe.location} · ${data.api_probe.latency_ms}ms).`
          );
        }
      } catch (err) {
        if (probe) {
          handleApiFailure(err);
        } else {
          setHealth({ status: "offline", key_found: false, key_valid: false });
        }
      } finally {
        setHealthChecking(false);
      }
    },
    [handleApiFailure]
  );

  useEffect(() => {
    fetchSession();
    fetchHealth(false);
    const timer = setInterval(() => fetchHealth(false), 12000);
    return () => clearInterval(timer);
  }, [fetchSession, fetchHealth]);

  useEffect(() => {
    if (authState.user?.role === "admin") {
      fetchAdminUsers();
    }
  }, [authState.user, fetchAdminUsers]);

  const handleGoogleCredential = useCallback(async (idToken) => {
    setAuthError("");
    setRequestSentMsg("");
    setDeniedInfo(null);
    try {
      const res = await fetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ id_token: idToken }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403 && data.code === "ACCESS_DENIED") {
          setDeniedInfo({ ...data, id_token: idToken });
        } else {
          setAuthError(data.error || "Google Sign-In failed.");
        }
        return;
      }
      setAuthState((prev) => ({ ...prev, user: data.user }));
      setDeniedInfo(null);
    } catch {
      setAuthError("Unable to reach authentication server.");
    }
  }, []);

  const handleRequestAccess = async (idToken, note) => {
    setRequestingAccess(true);
    setAuthError("");
    try {
      const res = await fetch("/api/auth/request-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id_token: idToken, note }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to send request.");
      setRequestSentMsg(
        `Request submitted for ${data.email}. Once approved by the admin, sign in again.`
      );
      setDeniedInfo((prev) =>
        prev ? { ...prev, can_request_access: false, access_status: "pending" } : prev
      );
    } catch (err) {
      setAuthError(err.message);
    } finally {
      setRequestingAccess(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST", credentials: "include" }).catch(() => {});
    setAuthState((prev) => ({ ...prev, user: null }));
    setAdminState(null);
    navigateView("workspace");
    setResult(null);
    setErrorState(null);
  };

  const handleAddFriend = async (payload) => {
    setErrorState(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw await parseJsonErrorResponse(res);
      const data = await res.json();
      setAdminState(data.state);
      return true;
    } catch (err) {
      handleApiFailure(err);
      return false;
    }
  };

  const handleToggleFriendStatus = async (email, status) => {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(email)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status }),
      });
      if (!res.ok) throw await parseJsonErrorResponse(res);
      const data = await res.json();
      setAdminState(data.state);
    } catch (err) {
      handleApiFailure(err);
    }
  };

  const handleUpdateFriendLimit = async (email, daily_limit) => {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(email)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ daily_limit }),
      });
      if (!res.ok) throw await parseJsonErrorResponse(res);
      const data = await res.json();
      setAdminState(data.state);
    } catch (err) {
      handleApiFailure(err);
    }
  };

  const handleRemoveFriend = async (email) => {
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(email)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw await parseJsonErrorResponse(res);
      const data = await res.json();
      setAdminState(data.state);
    } catch (err) {
      handleApiFailure(err);
    }
  };

  const handleDismissRequest = async (email) => {
    try {
      const res = await fetch(`/api/admin/requests/${encodeURIComponent(email)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw await parseJsonErrorResponse(res);
      const data = await res.json();
      setAdminState(data.state);
    } catch (err) {
      handleApiFailure(err);
    }
  };

  const handleLanguageChange = (nextLang) => {
    const isUsingAnySample =
      Boolean(code.trim()) &&
      Object.values(SAMPLE_SNIPPETS).some((sample) => sample.trim() === code.trim());
    setLanguage(nextLang);
    if (isUsingAnySample) {
      setCode(SAMPLE_SNIPPETS[nextLang] || "");
      setResult(null);
      setErrorState(null);
      setPipelineStatus("");
    }
  };

  const handleLoadSample = () => {
    setCode(SAMPLE_SNIPPETS[language] || SAMPLE_SNIPPETS["C++"]);
    setResult(null);
    setErrorState(null);
    setPipelineStatus(`Loaded ${language} sample code. Click "Check Plag" or "Remove Plag".`);
  };

  const handleClearCode = () => {
    setCode("");
    setResult(null);
    setErrorState(null);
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
          `Scan complete: ${finalResult.original.hybrid_score}% (> ${finalResult.threshold}% threshold). Ready to Remove Plag.`
        );
      } else {
        setPipelineStatus(
          `Scan complete: ${finalResult.original.hybrid_score}% (<= ${finalResult.threshold}% threshold — Already Clean).`
        );
      }
    } else if (!finalResult.needs_regeneration) {
      setPipelineStatus(
        `Source code passed at ${finalResult.original.hybrid_score}% (<= ${finalResult.threshold}% threshold).`
      );
    } else if (finalResult.passed) {
      setPipelineStatus(
        `Passed & verified on Try ${finalResult.passed_attempt}/${finalResult.attempts?.length || 3}: risk reduced from ${finalResult.original.hybrid_score}% to ${finalResult.best_attempt.hybrid_score}%.`
      );
    } else {
      setPipelineStatus(
        `Completed ${finalResult.attempts?.length || 3} attempts — selected best verified rewrite (${finalResult.best_attempt.hybrid_score}%).`
      );
    }
    fetchSession();
  };

  const handleSaveThreshold = () => {
    try {
      localStorage.setItem(SAVED_RISK_STORAGE_KEY, String(threshold));
    } catch {
      // Ignore storage errors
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
        credentials: "include",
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
    setErrorState(null);
    setPipelineStatus("Operation cancelled.");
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
    setErrorState(null);
    if (action === "check" || action === "solve") {
      setResult(null);
    }
    setPipelineStatus("Connecting to PlagRemover pipeline...");

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ...requestBody, request_id: requestId }),
        signal: controller.signal,
      });

      const contentType = response.headers.get("content-type") || "";

      if (!response.ok || !contentType.includes("text/event-stream")) {
        throw await parseJsonErrorResponse(response);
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
            setPipelineStatus(payload.message || "Operation cancelled.");
          } else if (payload.event === "error") {
            throw new ApiError(
              payload.code || "VERTEX_ERROR",
              payload.error || "Pipeline error occurred.",
              502
            );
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
        throw new ApiError("STREAM_INTERRUPTED", "Stream ended before returning final result.", 502);
      }
    } catch (err) {
      if (err?.name === "AbortError") {
        setPipelineStatus("Operation cancelled.");
      } else {
        handleApiFailure(err);
        setPipelineStatus("");
        fetchHealth(false);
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
    setErrorState(null);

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
          credentials: "include",
          body: JSON.stringify({
            problem_statement: problemStatement,
            question_attachment: attachment,
          }),
        });
        if (!resp.ok) {
          throw await parseJsonErrorResponse(resp);
        }
        const data = await resp.json();
        if (data.extracted_text) {
          setProblemStatement(data.extracted_text);
        }
        setPipelineStatus(`Parsed ${file.name} — ready for Check Plag or Solve Question.`);
      } catch (err) {
        handleApiFailure(err);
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

  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center gap-2 text-xs">
        <Loader2 className="h-4 w-4 animate-spin text-emerald-400" />
        <span>Loading PlagRemover AI...</span>
      </div>
    );
  }

  if (authState.auth_required && !authState.user) {
    return (
      <AuthGate
        googleClientId={authState.google_client_id}
        authError={authError}
        deniedInfo={deniedInfo}
        onGoogleCredential={handleGoogleCredential}
        onRequestAccess={handleRequestAccess}
        onResetDenied={() => {
          setDeniedInfo(null);
          setAuthError("");
          setRequestSentMsg("");
        }}
        requestingAccess={requestingAccess}
        requestSentMsg={requestSentMsg}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-950 text-slate-100">
      <TopBar
        health={health}
        healthChecking={healthChecking}
        onRefreshHealth={() => fetchHealth(true)}
        user={authState.user}
        localDevMode={authState.local_dev_mode}
        activeView={activeView}
        onChangeView={navigateView}
        pendingRequestsCount={adminState?.stats?.pending_count || 0}
        onLogout={handleLogout}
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
        {errorState && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200">
            <div className="flex items-start gap-2.5">
              <AlertOctagon className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-rose-100">Request Error</p>
                  <span className="rounded bg-rose-500/20 border border-rose-500/40 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-200">
                    {errorState.code}
                  </span>
                </div>
                <p>{errorState.message}</p>
                {errorState.hint && errorState.hint !== errorState.message && (
                  <p className="text-[11px] text-rose-300/80">{errorState.hint}</p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setErrorState(null)}
              className="rounded p-1 text-rose-300 hover:bg-rose-500/20 transition cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeView === "admin" ? (
          authState.user?.role === "admin" ? (
            <AdminPanel
              adminState={adminState}
              loading={adminLoading}
              onRefresh={fetchAdminUsers}
              onAddFriend={handleAddFriend}
              onToggleStatus={handleToggleFriendStatus}
              onUpdateLimit={handleUpdateFriendLimit}
              onRemoveFriend={handleRemoveFriend}
              onDismissRequest={handleDismissRequest}
            />
          ) : (
            <div className="mx-auto max-w-lg rounded-2xl border border-rose-500/35 bg-slate-900/85 p-6 text-center space-y-3">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-400">
                <ShieldAlert className="h-6 w-6" />
              </div>
              <div className="space-y-1">
                <span className="inline-block rounded bg-rose-500/20 border border-rose-500/40 px-2 py-0.5 font-mono text-[11px] font-bold text-rose-200">
                  ADMIN_FORBIDDEN (403)
                </span>
                <h2 className="text-base font-bold text-white">
                  Admin Access Required
                </h2>
                <p className="text-xs text-slate-400">
                  The <code className="font-mono text-slate-200">/admin</code> page is restricted to the configured Admin Gmail account.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateView("workspace")}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-700 transition cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back to Rewriter</span>
              </button>
            </div>
          )
        ) : (
          <>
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
              onRemoveQuestionFile={() => setQuestionAttachment(null)}
              onLoadSample={handleLoadSample}
              onClearCode={handleClearCode}
              result={result}
              selectedAttemptNumber={selectedAttemptNumber}
              onSelectAttempt={setSelectedAttemptNumber}
              onInspectOriginal={() => setInspectTarget("original")}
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
              onJumpToLine={(line) => setJumpRequest({ line, nonce: Date.now() })}
            />
          </>
        )}
      </main>
    </div>
  );
}
