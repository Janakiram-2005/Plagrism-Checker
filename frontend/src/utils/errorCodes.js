/**
 * Structured API error mapping for PlagRemover AI.
 */

export class ApiError extends Error {
  constructor(code, message, status = 500, details = null) {
    super(message);
    this.name = "ApiError";
    this.code = code || "UNKNOWN_ERROR";
    this.status = status;
    this.details = details;
  }
}

const CODE_HINTS = {
  UNAUTHORIZED: "Your session expired or you are not signed in. Please sign in with Google.",
  AUTH_NOT_CONFIGURED: "GOOGLE_CLIENT_ID is not configured on this server.",
  AUTH_ERROR: "Google Sign-In verification failed. Please sign in again.",
  ACCESS_DENIED: "Your Gmail account is not approved or is currently paused by the admin.",
  ADMIN_FORBIDDEN: "Admin privileges are required to view or manage /admin.",
  QUOTA_EXCEEDED: "Daily usage limit reached. Ask the admin to increase your daily quota.",
  INVALID_REQUEST: "Please verify your code, threshold, or question input.",
  INVALID_ATTACHMENT: "Check your uploaded file format (.txt, .md, .pdf, .png, .jpg, .webp) and 10 MB max size.",
  PAYLOAD_TOO_LARGE: "Payload exceeded the 16 MB request limit.",
  MISSING_VERTEX_KEY: "Vertex AI credentials are missing on the backend.",
  VERTEX_AUTH_ERROR: "Vertex AI rejected credentials or lacks the 'Vertex AI User' IAM role.",
  VERTEX_QUOTA_ERROR: "Vertex AI rate limit hit. Wait a few seconds and retry.",
  VERTEX_MODEL_ERROR: "Configured Vertex AI model/location is unavailable (use global for gemini-4-hydrogen).",
  VERTEX_TRUNCATED: "Model output hit the token limit before finishing. Try Retry Better or shorten input.",
  VERTEX_SAFETY_BLOCKED: "Generation stopped by Vertex AI safety/recitation filters.",
  VERTEX_ERROR: "Upstream Vertex AI call failed. Please try again.",
  STORE_ERROR: "Failed to read or write the friends allowlist store.",
  BACKEND_OFFLINE: "Backend server unreachable on port 5000.",
  INTERNAL_ERROR: "Unexpected server error occurred.",
};

export function normalizeApiError(err, fallbackStatus = 500) {
  if (err instanceof ApiError) {
    return {
      code: err.code,
      status: err.status,
      message: err.message || CODE_HINTS[err.code] || "Request failed.",
      hint: CODE_HINTS[err.code] || "",
    };
  }
  const code = err?.code || (fallbackStatus >= 500 ? "BACKEND_OFFLINE" : "UNKNOWN_ERROR");
  return {
    code,
    status: fallbackStatus,
    message: err?.message || CODE_HINTS[code] || "Request failed.",
    hint: CODE_HINTS[code] || "",
  };
}

export async function parseJsonErrorResponse(response) {
  const rawText = await response.text().catch(() => "");
  let data = {};
  try {
    data = rawText ? JSON.parse(rawText) : {};
  } catch {
    data = {};
  }
  const code =
    data.code ||
    (response.status === 401
      ? "UNAUTHORIZED"
      : response.status === 403
      ? "ACCESS_DENIED"
      : response.status === 413
      ? "PAYLOAD_TOO_LARGE"
      : response.status === 429
      ? "QUOTA_EXCEEDED"
      : response.status >= 500 && !data.error
      ? "BACKEND_OFFLINE"
      : "UNKNOWN_ERROR");

  const msg = data.error || CODE_HINTS[code] || `Request failed (${response.status})`;
  return new ApiError(code, msg, response.status, data);
}
