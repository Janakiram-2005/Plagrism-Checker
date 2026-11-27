"""Stateless Vertex AI client using a local service account key file."""

from __future__ import annotations

import base64
import json
import os
import re
import time
from pathlib import Path
from typing import Any, Literal

import google.auth
from dotenv import load_dotenv
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from google.oauth2 import service_account
from pydantic import BaseModel, Field, ValidationError

from heuristics import compact_code_formatting

BACKEND_DIR = Path(__file__).resolve().parent
load_dotenv(BACKEND_DIR / ".env")

CLOUD_PLATFORM_SCOPE = "https://www.googleapis.com/auth/cloud-platform"
DEFAULT_LOCATION = "us-central1"
GLOBAL_LOCATION = "global"
DEFAULT_MODEL = "gemini-4-hydrogen"
MAX_OUTPUT_TOKENS = 65536
MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024


class MissingVertexKeyError(Exception):
    """Raised when backend/vertex-api-key.json has not been placed yet."""


class VertexClientError(Exception):
    """Raised when Vertex AI configuration or inference fails."""


class VertexAuthError(VertexClientError):
    """Raised on invalid service account JSON or 401/403 IAM permission failures."""


class VertexQuotaError(VertexClientError):
    """Raised when Vertex AI quota / rate limits (429 RESOURCE_EXHAUSTED) are exceeded."""


class VertexModelError(VertexClientError):
    """Raised when the requested Vertex AI model or region is unavailable (404 NOT_FOUND)."""


class VertexTruncationError(VertexClientError):
    """Raised when output hits MAX_TOKENS before finishing."""


class VertexSafetyError(VertexClientError):
    """Raised when Vertex AI blocks prompt or generation via safety/recitation filters."""


class VertexAttachmentError(VertexClientError):
    """Raised when an uploaded question attachment is malformed, unsupported, or oversized."""


class CategoryScoresSchema(BaseModel):
    syntax_boilerplate: int = Field(
        ge=0,
        le=100,
        description="0-100 AI risk score for textbook syntax, defensive guards, and template boilerplate.",
    )
    logic_predictability: int = Field(
        ge=0,
        le=100,
        description="0-100 AI risk score for overly canonical LLM phrasing of algorithms and control flow.",
    )
    comment_naming_tells: int = Field(
        ge=0,
        le=100,
        description="0-100 AI risk score for LLM-style comments, docstrings, and uniform enterprise naming.",
    )
    contest_realism: int = Field(
        ge=0,
        le=100,
        description="0-100 authenticity score where 100 means genuinely human timed-contest style and 0 means clearly synthetic AI output.",
    )


class FlaggedLineSchema(BaseModel):
    line: int = Field(ge=1, description="1-based line number in the submitted code.")
    severity: Literal["high", "medium"] = Field(description="Severity of the AI plagiarism tell.")
    reason: str = Field(description="Concise technical explanation of why this line appears AI-generated.")


class AuditResultSchema(BaseModel):
    ai_score: int = Field(
        ge=0,
        le=100,
        description="Overall 0-100 strict probability score that the code is AI-generated.",
    )
    category_scores: CategoryScoresSchema
    flagged_lines: list[FlaggedLineSchema] = Field(
        default_factory=list,
        description="Specific 1-based lines exhibiting AI plagiarism tells.",
    )
    mistakes_summary: str = Field(
        description="Concise forensic summary of AI tells, unnatural patterns, or why the code reads as human.",
    )
    preserves_topic: bool = Field(
        default=True,
        description="True if the code aligns with the problem statement/contract without topic drift or wrong complexity.",
    )
    topic_drift_reason: str = Field(
        default="",
        description="Empty string when preserves_topic is True; otherwise explain the algorithmic or I/O mismatch.",
    )


class CleanCodeResultSchema(BaseModel):
    clean_code: str = Field(
        description="Complete, immediately runnable code with zero markdown fences, zero truncation, and human contest idioms.",
    )
    why_it_changed: list[str] = Field(
        min_length=3,
        max_length=4,
        description="3-4 concise technical bullet points explaining structural/idiomatic changes and correctness.",
    )


class SampleTestSchema(BaseModel):
    input: str = Field(description="Raw stdin test input string.")
    expected_output: str = Field(description="Expected stdout output string.")


class ProblemContractSchema(BaseModel):
    title: str = Field(description="Short problem title.")
    extracted_text: str = Field(
        description="Clean plain-text summary/transcription of the problem statement and constraints.",
    )
    problem_summary: str = Field(
        description="1-3 sentence immutable task specification to prevent topic drift.",
    )
    input_format: str = Field(description="Exact stdin input layout.")
    output_format: str = Field(description="Exact stdout output layout.")
    constraints: str = Field(description="Input bounds and modulo/precision constraints.")
    expected_complexity: str = Field(description="Required asymptotic time and space complexity.")
    core_algorithm: str = Field(description="Expected algorithmic approach (e.g., Kadane O(N), Dijkstra, DP).")
    edge_cases: list[str] = Field(
        default_factory=list,
        description="Up to 5 critical boundary/edge cases.",
    )
    sample_tests: list[SampleTestSchema] = Field(
        default_factory=list,
        description="Sample input/output pairs explicitly given in the problem (empty if none).",
    )
    adversarial_inputs: list[str] = Field(
        default_factory=list,
        description="3-5 valid stdin test inputs covering basic, boundary, negative/zero, and tricky cases.",
    )


def get_key_path() -> Path:
    """Resolve local or mounted service account key path."""
    local_path = Path(__file__).resolve().parent / "vertex-api-key.json"
    if local_path.is_file():
        return local_path
    secret_path = Path("/etc/secrets/vertex-api-key.json")
    if secret_path.is_file():
        return secret_path
    return local_path


def is_key_present() -> bool:
    """Return True when a key file, env JSON, or Cloud Run ADC is available."""
    return bool(
        get_key_path().is_file()
        or (os.getenv("VERTEX_SERVICE_ACCOUNT_JSON") or "").strip()
        or os.getenv("K_SERVICE")
    )


def inspect_key_status() -> dict[str, Any]:
    """Validate Vertex AI credential availability locally or via Cloud Run IAM."""
    raw_env_json = (os.getenv("VERTEX_SERVICE_ACCOUNT_JSON") or "").strip()
    if raw_env_json:
        try:
            data = json.loads(
                raw_env_json if raw_env_json.startswith("{") else base64.b64decode(raw_env_json).decode("utf-8")
            )
            if isinstance(data, dict) and data.get("project_id") and data.get("private_key"):
                return {"key_found": True, "key_valid": True, "key_error": "", "auth_mode": "env_json"}
        except Exception as exc:
            return {"key_found": True, "key_valid": False, "key_error": f"Invalid VERTEX_SERVICE_ACCOUNT_JSON: {exc}", "auth_mode": "env_json"}

    key_path = get_key_path()
    if not key_path.is_file():
        if os.getenv("K_SERVICE"):
            return {"key_found": True, "key_valid": True, "key_error": "", "auth_mode": "cloud_run_adc"}
        return {
            "key_found": False,
            "key_valid": False,
            "key_error": "vertex-api-key.json not found in backend/.",
            "auth_mode": "missing",
        }
    try:
        data = json.loads(key_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return {
            "key_found": True,
            "key_valid": False,
            "key_error": f"Invalid JSON in vertex-api-key.json: {exc}",
            "auth_mode": "key_file",
        }

    if not isinstance(data, dict):
        return {
            "key_found": True,
            "key_valid": False,
            "key_error": "vertex-api-key.json must contain a JSON object.",
            "auth_mode": "key_file",
        }

    missing = [
        k for k in ("type", "project_id", "private_key", "client_email")
        if not str(data.get(k) or "").strip()
    ]
    if missing:
        return {
            "key_found": True,
            "key_valid": False,
            "key_error": f"Missing required service account fields: {', '.join(missing)}.",
            "auth_mode": "key_file",
        }
    if str(data.get("type")).strip() != "service_account":
        return {
            "key_found": True,
            "key_valid": False,
            "key_error": "JSON key 'type' must be 'service_account'.",
            "auth_mode": "key_file",
        }

    return {"key_found": True, "key_valid": True, "key_error": "", "auth_mode": "key_file"}


def _build_thinking_config(model_name: str, level: str) -> types.ThinkingConfig | None:
    """Apply thinking_level for Gemini 3/4 models so reasoning doesn't exhaust output tokens."""
    if model_name.startswith("gemini-3") or model_name.startswith("gemini-4"):
        return types.ThinkingConfig(thinking_level=level)
    return None


def probe_vertex_connection() -> dict[str, Any]:
    """Perform a lightweight live ping against the configured Vertex AI model."""
    t0 = time.monotonic()
    try:
        client, model_name, location = _build_client_for_location()
        probe_cfg = types.GenerateContentConfig(
            temperature=0.0,
            max_output_tokens=2048,
            thinking_config=_build_thinking_config(model_name, "LOW"),
        )
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents="Reply with OK",
                config=probe_cfg,
            )
        except Exception as exc:
            if location != GLOBAL_LOCATION and _is_not_found_error(exc):
                location = GLOBAL_LOCATION
                client, model_name, _ = _build_client_for_location(GLOBAL_LOCATION)
                resp = client.models.generate_content(
                    model=model_name,
                    contents="Reply with OK",
                    config=probe_cfg,
                )
            elif "thinking" in str(exc).lower():
                probe_cfg.thinking_config = None
                resp = client.models.generate_content(
                    model=model_name,
                    contents="Reply with OK",
                    config=probe_cfg,
                )
            else:
                raise
        _validate_response_finish_reason(resp)
        return {
            "api_ok": True,
            "location": location,
            "model": model_name,
            "latency_ms": round((time.monotonic() - t0) * 1000),
            "error": "",
        }
    except MissingVertexKeyError as exc:
        return {"api_ok": False, "latency_ms": round((time.monotonic() - t0) * 1000), "error": str(exc)}
    except Exception as exc:
        mapped = _translate_vertex_exception(exc, get_runtime_config()["model_name"], get_runtime_config()["location"])
        return {"api_ok": False, "latency_ms": round((time.monotonic() - t0) * 1000), "error": str(mapped)}


def get_runtime_config() -> dict[str, str]:
    """Return active Vertex AI location and model name from environment defaults."""
    load_dotenv(BACKEND_DIR / ".env", override=False)
    model_name = (os.getenv("MODEL_NAME") or DEFAULT_MODEL).strip() or DEFAULT_MODEL
    env_location = (os.getenv("GOOGLE_CLOUD_LOCATION") or "").strip()
    if env_location:
        location = env_location
    elif model_name.startswith("gemini-3") or model_name.startswith("gemini-4"):
        location = GLOBAL_LOCATION
    else:
        location = DEFAULT_LOCATION
    return {"location": location, "model_name": model_name}


def _build_client_for_location(location_override: str | None = None) -> tuple[genai.Client, str, str]:
    """Build a fresh Vertex AI genai.Client via service-account JSON or Cloud Run ADC."""
    cfg = get_runtime_config()
    location = location_override or cfg["location"]
    env_project = (os.getenv("GOOGLE_CLOUD_PROJECT") or "").strip()
    key_path = get_key_path()
    raw_env_json = (os.getenv("VERTEX_SERVICE_ACCOUNT_JSON") or "").strip()

    credentials = None
    project_id = env_project

    if key_path.is_file():
        try:
            key_data = json.loads(key_path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise VertexClientError(f"Failed to read vertex-api-key.json: {exc}") from exc
        project_id = project_id or str(key_data.get("project_id") or "").strip()
        credentials = service_account.Credentials.from_service_account_file(
            str(key_path),
            scopes=[CLOUD_PLATFORM_SCOPE],
        )
    elif raw_env_json:
        try:
            key_data = json.loads(
                raw_env_json if raw_env_json.startswith("{") else base64.b64decode(raw_env_json).decode("utf-8")
            )
            project_id = project_id or str(key_data.get("project_id") or "").strip()
            credentials = service_account.Credentials.from_service_account_info(
                key_data,
                scopes=[CLOUD_PLATFORM_SCOPE],
            )
        except Exception as exc:
            raise VertexClientError(f"Invalid VERTEX_SERVICE_ACCOUNT_JSON: {exc}") from exc
    elif os.getenv("K_SERVICE"):
        try:
            credentials, adc_project = google.auth.default(scopes=[CLOUD_PLATFORM_SCOPE])
            project_id = project_id or str(adc_project or "").strip()
        except Exception as exc:
            raise VertexClientError(f"Cloud Run ADC initialization failed: {exc}") from exc
    else:
        raise MissingVertexKeyError(
            "vertex-api-key.json was not found. Please paste your GCP service account JSON file at backend/vertex-api-key.json."
        )

    if not project_id:
        raise VertexClientError(
            "No GCP project_id resolved. Set GOOGLE_CLOUD_PROJECT or include project_id in vertex-api-key.json."
        )

    try:
        client = genai.Client(
            vertexai=True,
            project=project_id,
            location=location,
            credentials=credentials,
        )
    except Exception as exc:
        raise VertexClientError(f"Failed to initialize Vertex AI client: {exc}") from exc

    return client, cfg["model_name"], location


def _build_contents_with_attachment(
    prompt: str,
    question_attachment: dict[str, Any] | None = None,
) -> str | list[Any]:
    """Combine prompt with an optional text, PDF, or image question attachment."""
    if not question_attachment or not isinstance(question_attachment, dict):
        return prompt

    b64_data = str(question_attachment.get("data_base64") or "").strip()
    if not b64_data:
        return prompt

    if "," in b64_data and b64_data.startswith("data:"):
        b64_data = b64_data.split(",", 1)[1]

    try:
        raw_bytes = base64.b64decode(b64_data, validate=True)
    except Exception as exc:
        raise VertexAttachmentError(f"Invalid uploaded question file encoding: {exc}") from exc

    if len(raw_bytes) > MAX_ATTACHMENT_BYTES:
        raise VertexAttachmentError("Uploaded question file exceeds the 10 MB limit.")

    filename = str(question_attachment.get("filename") or "question").strip()
    mime_type = str(question_attachment.get("mime_type") or "").strip().lower()
    lower_name = filename.lower()

    if mime_type.startswith("text/") or lower_name.endswith((".txt", ".md", ".csv")):
        decoded_text = raw_bytes.decode("utf-8", errors="replace").strip()
        return f"{prompt}\n\nUploaded Question File ({filename}):\n{decoded_text}"

    allowed_binary = {
        "application/pdf",
        "image/png",
        "image/jpeg",
        "image/jpg",
        "image/webp",
    }
    if mime_type == "image/jpg":
        mime_type = "image/jpeg"
    if not mime_type:
        if lower_name.endswith(".pdf"):
            mime_type = "application/pdf"
        elif lower_name.endswith(".png"):
            mime_type = "image/png"
        elif lower_name.endswith((".jpg", ".jpeg")):
            mime_type = "image/jpeg"
        elif lower_name.endswith(".webp"):
            mime_type = "image/webp"

    if mime_type not in allowed_binary:
        raise VertexAttachmentError(
            f"Unsupported question attachment type ({mime_type or filename}). Use .txt, .md, .pdf, .png, .jpg, or .webp."
        )

    part = types.Part.from_bytes(data=raw_bytes, mime_type=mime_type)
    return [part, prompt]


def _validate_response_finish_reason(response: Any) -> None:
    """Raise a descriptive VertexClientError if Gemini truncated or blocked the output."""
    prompt_feedback = getattr(response, "prompt_feedback", None)
    block_reason = str(getattr(prompt_feedback, "block_reason", "") or "").upper()
    if block_reason and block_reason != "BLOCK_REASON_UNSPECIFIED":
        raise VertexSafetyError(f"Vertex AI blocked the prompt ({block_reason}).")

    candidates = getattr(response, "candidates", None) or []
    if not candidates:
        raise VertexClientError("Vertex AI returned zero candidate responses.")

    finish_reason = str(getattr(candidates[0], "finish_reason", "") or "").upper()
    if "MAX_TOKENS" in finish_reason:
        raise VertexTruncationError(
            "Vertex AI output hit the token limit and was truncated before completing the full program."
        )
    if any(tag in finish_reason for tag in ("SAFETY", "RECITATION", "BLOCKLIST", "PROHIBITED", "SPII")):
        raise VertexSafetyError(
            f"Vertex AI stopped generation due to policy filter ({finish_reason})."
        )


def _extract_json_fallback(raw_text: str) -> str:
    """Strip markdown fences or stray prose surrounding a JSON object."""
    cleaned = _strip_markdown_fences(raw_text)
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    if start != -1 and end != -1 and end > start:
        return cleaned[start : end + 1]
    return cleaned


def _parse_structured_response(response: Any, schema_cls: type[BaseModel]) -> dict[str, Any]:
    """Extract and validate structured Pydantic output from a genai response."""
    _validate_response_finish_reason(response)
    parsed = getattr(response, "parsed", None)
    if parsed is not None:
        if isinstance(parsed, BaseModel):
            return parsed.model_dump()
        return schema_cls.model_validate(parsed).model_dump()

    raw_text = (getattr(response, "text", None) or "").strip()
    if not raw_text:
        raise VertexClientError("Vertex AI returned an empty response payload.")
    try:
        return schema_cls.model_validate_json(raw_text).model_dump()
    except (ValidationError, ValueError):
        recovered = _extract_json_fallback(raw_text)
        return schema_cls.model_validate_json(recovered).model_dump()


def _is_not_found_error(exc: Exception) -> bool:
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    msg = str(exc).upper()
    return code == 404 or "404" in msg or "NOT_FOUND" in msg


def _is_transient_error(exc: Exception) -> bool:
    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    msg = str(exc).upper()
    if code in (429, 500, 502, 503, 504):
        return True
    transient_tokens = (
        "429",
        "500",
        "502",
        "503",
        "504",
        "RESOURCE_EXHAUSTED",
        "UNAVAILABLE",
        "DEADLINE_EXCEEDED",
        "INTERNAL",
        "TIMED OUT",
        "TIMEOUT",
        "CONNECTIONRESET",
        "CONNECTIONABORTED",
    )
    return any(tok in msg for tok in transient_tokens)


def _translate_vertex_exception(exc: Exception, model_name: str, location: str) -> VertexClientError:
    """Convert raw Google GenAI / OAuth errors into clear, actionable exceptions."""
    if isinstance(exc, VertexClientError):
        return exc

    code = getattr(exc, "code", None) or getattr(exc, "status_code", None)
    msg = str(exc)
    upper = msg.upper()

    if code in (401, 403) or any(t in upper for t in ("PERMISSION_DENIED", "UNAUTHENTICATED", "INVALID_GRANT", "INVALID JWT")):
        return VertexAuthError(
            f"Vertex AI authentication/permission error ({code or 'AUTH'}). Ensure your service account in backend/vertex-api-key.json has the 'Vertex AI User' role and valid credentials. Details: {msg[:260]}"
        )
    if code == 429 or "RESOURCE_EXHAUSTED" in upper or "QUOTA" in upper:
        return VertexQuotaError(
            f"Vertex AI quota or rate limit exceeded for {model_name} ({location}). Please wait a few seconds and retry. Details: {msg[:220]}"
        )
    if _is_not_found_error(exc):
        return VertexModelError(
            f"Model '{model_name}' was not found or is unavailable in location '{location}'. For gemini-4-hydrogen, use GOOGLE_CLOUD_LOCATION=global in backend/.env. Details: {msg[:220]}"
        )
    if isinstance(exc, (ValidationError, json.JSONDecodeError)):
        return VertexClientError(
            f"Vertex AI returned malformed JSON that failed schema validation: {exc}"
        )
    if isinstance(exc, genai_errors.APIError):
        return VertexClientError(f"Vertex AI API error ({code or 'API'}): {msg[:280]}")
    return VertexClientError(f"Vertex AI request failed: {msg[:280]}")


def _generate_with_location_fallback(
    contents: str | list[Any],
    config: types.GenerateContentConfig,
    schema_cls: type[BaseModel],
) -> dict[str, Any]:
    """Run stateless generate_content with global fallback, thinking fallback, and transient retries."""
    client, model_name, location = _build_client_for_location()
    active_location = location
    last_exc: Exception | None = None

    for retry_idx in range(3):
        try:
            response = client.models.generate_content(
                model=model_name,
                contents=contents,
                config=config,
            )
            return _parse_structured_response(response, schema_cls)
        except Exception as exc:
            last_exc = exc
            # Fallback to global endpoint once if regional endpoint does not host model
            if active_location != GLOBAL_LOCATION and _is_not_found_error(exc):
                active_location = GLOBAL_LOCATION
                client, model_name, _ = _build_client_for_location(GLOBAL_LOCATION)
                continue

            # If thinking_level is unsupported by a custom model, clear it and retry immediately
            if getattr(config, "thinking_config", None) is not None and "thinking" in str(exc).lower():
                config.thinking_config = None
                continue

            # If output truncated from excess thinking, downgrade thinking level to LOW and retry
            if isinstance(exc, VertexTruncationError) and retry_idx < 2:
                if model_name.startswith("gemini-3") or model_name.startswith("gemini-4"):
                    config.thinking_config = types.ThinkingConfig(thinking_level="LOW")
                config.max_output_tokens = MAX_OUTPUT_TOKENS
                continue

            # Retry transient 429/503/network or rare schema hiccups with short backoff
            is_schema_hiccup = isinstance(exc, (ValidationError, json.JSONDecodeError))
            if retry_idx < 2 and (_is_transient_error(exc) or is_schema_hiccup):
                time.sleep(1.0 * (retry_idx + 1))
                continue

            raise _translate_vertex_exception(exc, model_name, active_location) from exc

    raise _translate_vertex_exception(last_exc or RuntimeError("Unknown error"), model_name, active_location)


def _format_numbered_code(code: str) -> str:
    """Prefix each source line with its 1-based line number for accurate line flagging."""
    lines = code.splitlines() or [""]
    width = len(str(len(lines)))
    return "\n".join(f"{idx:>{width}} | {line}" for idx, line in enumerate(lines, start=1))


def _strip_markdown_fences(text: str) -> str:
    """Remove accidental markdown code fences from generated code."""
    stripped = text.strip()
    fence_match = re.match(r"^```[A-Za-z0-9_+-]*\s*\n([\s\S]*?)\n?```\s*$", stripped)
    if fence_match:
        return fence_match.group(1).strip("\n")
    return stripped


def _safe_int(value: Any, default: int = 1) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def _clamp_score(value: Any) -> int:
    try:
        return max(0, min(100, int(round(float(value)))))
    except (TypeError, ValueError):
        return 0


def extract_problem_contract(
    problem_statement: str = "",
    question_attachment: dict[str, Any] | None = None,
    original_code: str = "",
) -> dict[str, Any]:
    """Lock problem specification, constraints, sample tests, and adversarial inputs."""
    problem_block = problem_statement.strip() if problem_statement and problem_statement.strip() else "(None pasted; check uploaded file or infer strictly from the original submission.)"
    code_block = original_code.strip() if original_code and original_code.strip() else "(Not provided — synthesize contract purely from the question.)"

    prompt = f"""Extract an exact, immutable competitive programming specification ("Problem Contract") from the problem statement, uploaded file (if attached), and/or submitted code.

Goals:
1. Prevent topic diversion: lock the exact mathematical/algorithmic task, input/output format, constraints, expected complexity, and critical edge cases.
2. Transcribe any uploaded PDF/image question cleanly into `extracted_text` (or clean summary if text was already pasted).
3. Extract explicit sample tests (`sample_tests`) if present in the question.
4. Generate 3–5 concrete, valid stdin strings in `adversarial_inputs` matching the exact stdin format (covering normal, small/1-element, negative/zero, and edge cases) so an automated test runner can compare original vs rewritten code. If the code does not read stdin at all, return an empty list for `adversarial_inputs`.

Problem Statement Text:
{problem_block}

Submitted Reference Code (if any):
{code_block}
"""

    contents = _build_contents_with_attachment(prompt, question_attachment)
    model_name = get_runtime_config()["model_name"]
    config = types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=ProblemContractSchema,
        temperature=0.1,
        max_output_tokens=MAX_OUTPUT_TOKENS,
        thinking_config=_build_thinking_config(model_name, "LOW"),
    )

    try:
        result = _generate_with_location_fallback(contents, config, ProblemContractSchema)
    except (MissingVertexKeyError, VertexClientError):
        raise
    except Exception as exc:
        raise VertexClientError(f"Vertex AI extract_problem_contract failed: {exc}") from exc

    result["edge_cases"] = [str(x).strip() for x in (result.get("edge_cases") or []) if str(x).strip()][:5]
    result["adversarial_inputs"] = [str(x) for x in (result.get("adversarial_inputs") or []) if str(x).strip()][:5]
    result["sample_tests"] = [
        {"input": str(t.get("input") or ""), "expected_output": str(t.get("expected_output") or "")}
        for t in (result.get("sample_tests") or [])
        if str(t.get("input") or "").strip()
    ][:5]
    return result


def audit_code(
    code: str,
    language: str,
    problem_statement: str = "",
    problem_contract: dict[str, Any] | None = None,
    question_attachment: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Run a strict, stateless forensic competitive-programming plagiarism and topic-alignment audit."""
    total_lines = max(1, len(code.splitlines()))
    numbered_code = _format_numbered_code(code)
    problem_block = problem_statement.strip() if problem_statement and problem_statement.strip() else "Not provided."
    contract_block = json.dumps(problem_contract, indent=2) if problem_contract else "Not extracted."

    prompt = f"""You are a strict AI code plagiarism detector and structural analyzer.

Evaluate the submitted {language} code strictly for signs that it was generated by an LLM (ChatGPT, Claude, Gemini, Copilot) rather than written naturally by a human developer/competitive programmer.

Look closely for:
1. Textbook structure & boilerplate: redundant input validation, custom exception throws, excessive helper wrappers, formal docstrings, unused imports, overly defensive null/empty checks. (Note: on genuinely long 100+ line algorithms like segment trees or graph solvers, do NOT penalize normal helper structs/functions as boilerplate unless they contain defensive enterprise validation.)
2. Logic predictability: hyper-canonical LLM phrasing, textbook step-by-step decomposition, over-engineered abstractions where compact inline logic is natural.
3. Comment & naming tells: high comment-to-code ratio, "Step 1 / Initialize / Edge case / Time Complexity" comments, uniformly verbose multi-word enterprise identifiers instead of terse human names (like i, j, n, m, dp, ans, cur, l, r).
4. Human realism: judge whether the flow, idioms, formatting, and compactness match genuine human-written code (100 = unmistakably human code, 0 = unmistakably synthetic AI output). Treat ChatGPT-style vertical blank-line paragraphing between short 1–3 line setup/loop steps and overly tidy textbook spacing as negative realism signals.
5. Topic & Constraint Alignment: when a Problem Statement, uploaded question, or Problem Contract is present, set `preserves_topic=false` and explain in `topic_drift_reason` if the code solves a different problem, drops required I/O, or violates time/space bounds. Otherwise set `preserves_topic=true` and `topic_drift_reason=""`.

Rules:
- Be skeptical. If code looks suspiciously clean, pedagogical, or textbook-structured, score ai_score high.
- Line numbers in `flagged_lines` MUST be exact 1-based line numbers from the numbered listing below (between 1 and {total_lines}). Flag 1 to 6 of the strongest offending lines when risk > 25 (empty list only if genuinely clean).

Language: {language}
Problem Statement:
{problem_block}

Locked Problem Contract:
{contract_block}

Numbered Code to Audit:
{numbered_code}
"""

    # Only attach multimodal binary if contract wasn't already extracted from it
    contents = prompt if problem_contract else _build_contents_with_attachment(prompt, question_attachment)
    model_name = get_runtime_config()["model_name"]
    config = types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=AuditResultSchema,
        temperature=0.1,
        max_output_tokens=MAX_OUTPUT_TOKENS,
        thinking_config=_build_thinking_config(model_name, "LOW"),
    )

    try:
        result = _generate_with_location_fallback(contents, config, AuditResultSchema)
    except (MissingVertexKeyError, VertexClientError):
        raise
    except Exception as exc:
        raise VertexClientError(f"Vertex AI audit_code failed: {exc}") from exc

    result["ai_score"] = _clamp_score(result.get("ai_score"))
    cats = result.get("category_scores") or {}
    result["category_scores"] = {
        "syntax_boilerplate": _clamp_score(cats.get("syntax_boilerplate")),
        "logic_predictability": _clamp_score(cats.get("logic_predictability")),
        "comment_naming_tells": _clamp_score(cats.get("comment_naming_tells")),
        "contest_realism": _clamp_score(cats.get("contest_realism")),
    }

    normalized_flags: list[dict[str, Any]] = []
    seen_lines: set[int] = set()
    for item in result.get("flagged_lines") or []:
        line_num = max(1, min(total_lines, _safe_int(item.get("line"), 1)))
        if line_num in seen_lines:
            continue
        seen_lines.add(line_num)
        severity = item.get("severity", "medium")
        if severity not in ("high", "medium"):
            severity = "medium"
        reason = str(item.get("reason") or "").strip() or "AI-typical pattern detected."
        normalized_flags.append({"line": line_num, "severity": severity, "reason": reason})

    result["flagged_lines"] = normalized_flags
    result["mistakes_summary"] = str(result.get("mistakes_summary") or "").strip()
    result["preserves_topic"] = bool(result.get("preserves_topic", True))
    result["topic_drift_reason"] = str(result.get("topic_drift_reason") or "").strip()
    return result


def generate_clean_code(
    original_code: str,
    language: str,
    problem_statement: str,
    audit_feedback: dict[str, Any],
    attempt_number: int,
    previous_attempt: str | None = None,
    previous_mistakes: str | None = None,
    problem_contract: dict[str, Any] | None = None,
    equivalence_feedback: str | None = None,
    retry_better: bool = False,
) -> dict[str, Any]:
    """Rewrite submission into a complete, compact, human-idiomatic teaching version."""
    problem_block = problem_statement.strip() if problem_statement and problem_statement.strip() else "Not provided."
    contract_block = json.dumps(problem_contract, indent=2) if problem_contract else "Follow original submission semantics strictly."
    feedback_json = json.dumps(audit_feedback, indent=2)

    retry_block = ""
    if attempt_number > 1 or retry_better:
        equiv_note = (
            f"\nCRITICAL LOGIC / RUNTIME FAILURE TO FIX FIRST:\n{equivalence_feedback}\n"
            if equivalence_feedback
            else ""
        )
        better_note = (
            "\nQUALITY UPGRADE MODE: The judge requested an EVEN BETTER, cleaner, lower-risk human contest solution than all previous attempts. Choose a fresh, more natural algorithm phrasing/control-flow while staying 100% equivalent.\n"
            if retry_better
            else ""
        )
        retry_block = f"""
RETRY DIRECTIVE (Attempt {attempt_number}):
Your previous rewrite needs improvement or failed the verification/style target.
Previous Attempt Code:
{previous_attempt or "(none)"}

Feedback / Why Previous Attempt Needs Improvement (MUST ADDRESS):
{previous_mistakes or "(no summary provided)"}
{equiv_note}{better_note}
Change structure/idioms relative to BOTH the original submission and prior attempts WITHOUT ever violating the Locked Problem Contract or I/O semantics!
"""

    prompt = f"""You are an expert code refactoring engine rewriting AI-like code into a clean, plagiarism-free, compact human-idiomatic implementation.

NON-NEGOTIABLE RULES:
1. TOPIC LOCK — ZERO DIVERSION: Strictly preserve exact I/O behavior, edge cases, and asymptotic time/space complexity specified in the Locked Problem Contract and original code. Never alter the algorithm's output semantics.
2. COMPLETE CODE — ZERO TRUNCATION: Even for long 150–400+ line solutions, output the ENTIRE runnable file with all structs, helpers, imports, and `main()`/I/O. NEVER emit `// ... rest of code` or omit functions.
3. STRUCTURAL REDESIGN (NOT RENAMING): Change actual control flow, data-structure expression, and language idioms — NEVER merely rename variables. Inline single-use wrappers, swap verbose conditionals for idiomatic patterns, and avoid oscillating back to prior attempt structures.
4. STRIP AI TELLS: Remove ALL verbose LLM comments, docstrings, "Step 1 / Complexity" banners, type-annotation bloat, and defensive boilerplate (`isinstance`, `raise ValueError`, redundant null/empty checks, try/catch).
5. COMPACT HUMAN FORMATTING: ZERO blank lines inside functions, loops, or conditionals; use 2-space indentation; use crisp human identifiers (`n`, `m`, `dp`, `ans`, `cur`, `l`, `r`, `adj`); in C/C++/Java/JS use tight spacing (`for(int i=0;i<n;i++)`, `if(cur<0)`, `cin>>x;`, `long long s=0,mn=0,ans=LLONG_MIN;`).
6. Output raw, immediately runnable {language} code in `clean_code` with NO markdown fences (no ```).
7. Output 3–4 concise summary bullet points in `why_it_changed` describing the structural rewrites.

Language: {language}
Problem Statement:
{problem_block}

Locked Problem Contract:
{contract_block}

Latest Audit Feedback to Address:
{feedback_json}
{retry_block}
Original Source Code:
{original_code}
"""

    temperature = 0.35 if (attempt_number == 1 and not retry_better) else 0.55
    model_name = get_runtime_config()["model_name"]
    gen_level = (os.getenv("GENERATION_THINKING_LEVEL") or ("LOW" if os.getenv("K_SERVICE") else "MEDIUM")).strip().upper()
    config = types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=CleanCodeResultSchema,
        temperature=temperature,
        max_output_tokens=MAX_OUTPUT_TOKENS,
        thinking_config=_build_thinking_config(model_name, gen_level),
    )

    try:
        result = _generate_with_location_fallback(prompt, config, CleanCodeResultSchema)
    except (MissingVertexKeyError, VertexClientError):
        raise
    except Exception as exc:
        raise VertexClientError(f"Vertex AI generate_clean_code failed: {exc}") from exc

    clean_code = compact_code_formatting(
        _strip_markdown_fences(str(result.get("clean_code") or "")),
        language,
    )
    bullets = [str(b).strip() for b in (result.get("why_it_changed") or []) if str(b).strip()]
    return {
        "clean_code": clean_code,
        "why_it_changed": bullets[:4],
    }


def solve_from_question(
    problem_statement: str,
    language: str,
    problem_contract: dict[str, Any],
    attempt_number: int = 1,
    previous_attempt: str | None = None,
    previous_mistakes: str | None = None,
    equivalence_feedback: str | None = None,
    question_attachment: dict[str, Any] | None = None,
    retry_better: bool = False,
) -> dict[str, Any]:
    """Synthesize a complete, compact, plagiarism-free human-idiomatic solution directly from a question."""
    problem_block = problem_statement.strip() if problem_statement and problem_statement.strip() else problem_contract.get("extracted_text", "")
    contract_block = json.dumps(problem_contract, indent=2)

    retry_block = ""
    if attempt_number > 1 or retry_better:
        equiv_note = (
            f"\nCRITICAL SAMPLE TEST / LOGIC FAILURE TO FIX FIRST:\n{equivalence_feedback}\n"
            if equivalence_feedback
            else ""
        )
        better_note = (
            "\nQUALITY UPGRADE MODE: The judge requested an EVEN BETTER, cleaner, lower-risk human contest solution than prior attempts while keeping 100% sample-test correctness.\n"
            if retry_better
            else ""
        )
        retry_block = f"""
RETRY DIRECTIVE (Attempt {attempt_number}):
Previous Attempt Code:
{previous_attempt or "(none)"}

Feedback / Why Previous Attempt Needs Improvement:
{previous_mistakes or "(no summary provided)"}
{equiv_note}{better_note}
Rewrite using a fresh human-idiomatic contest structure while passing EVERY sample test and constraint!
"""

    prompt = f"""You are an International Master competitive programmer writing a complete, clean, plagiarism-free, human-idiomatic {language} solution directly from the problem statement.

NON-NEGOTIABLE RULES:
1. COMPLETE RUNNABLE FULL PROGRAM: Include all headers/imports, fast I/O, helper functions/structs if needed, and `main()` / stdin-stdout reading & printing. ZERO omissions or placeholders.
2. STRICTLY MATCH PROBLEM CONTRACT: Handle every constraint, modular arithmetic, data type (`long long` / 64-bit if overflow is possible), edge case, and exact output formatting.
3. HUMAN CONTEST IDIOMS (LOW AI RISK): Write crisp, natural competitive-programming code (e.g., `n`, `m`, `dp`, `ans`, `cur`, `l`, `r`, `g`). Zero docstrings, zero tutorial comments, zero `Step 1` annotations, zero defensive `isinstance`/`raise ValueError` boilerplate.
4. COMPACT FORMATTING: ZERO blank lines inside functions, loops, or conditionals; 2-space indentation; tight contest spacing in C/C++/Java/JS (`for(int i=0;i<n;i++)`, `cin>>x;`, `long long ans=0;`).
5. Output raw {language} code in `clean_code` with NO markdown fences, plus 3–4 concise teaching bullets in `why_it_changed` explaining the algorithm, complexity, and edge cases handled.

Language: {language}
Problem Statement:
{problem_block}

Locked Problem Contract:
{contract_block}
{retry_block}
"""

    contents = _build_contents_with_attachment(prompt, question_attachment)
    temperature = 0.3 if (attempt_number == 1 and not retry_better) else 0.5
    model_name = get_runtime_config()["model_name"]
    gen_level = (os.getenv("GENERATION_THINKING_LEVEL") or ("LOW" if os.getenv("K_SERVICE") else "MEDIUM")).strip().upper()
    config = types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=CleanCodeResultSchema,
        temperature=temperature,
        max_output_tokens=MAX_OUTPUT_TOKENS,
        thinking_config=_build_thinking_config(model_name, gen_level),
    )

    try:
        result = _generate_with_location_fallback(contents, config, CleanCodeResultSchema)
    except (MissingVertexKeyError, VertexClientError):
        raise
    except Exception as exc:
        raise VertexClientError(f"Vertex AI solve_from_question failed: {exc}") from exc

    clean_code = compact_code_formatting(
        _strip_markdown_fences(str(result.get("clean_code") or "")),
        language,
    )
    bullets = [str(b).strip() for b in (result.get("why_it_changed") or []) if str(b).strip()]
    return {
        "clean_code": clean_code,
        "why_it_changed": bullets[:4],
    }
