"""Google Sign-In verification, HMAC session cookies, and friend allowlist/quota storage."""

from __future__ import annotations

import base64
import datetime as dt
import hashlib
import hmac
import json
import os
import secrets
import threading
from pathlib import Path
from typing import Any
from urllib.parse import quote

import google.auth
import requests
from dotenv import load_dotenv
from google.auth.transport.requests import Request as GoogleAuthRequest
from google.oauth2 import id_token as google_id_token
from google.oauth2 import service_account

BACKEND_DIR = Path(__file__).resolve().parent
DATA_DIR = BACKEND_DIR / "data"
LOCAL_ALLOWLIST_PATH = DATA_DIR / "allowlist.json"
SESSION_COOKIE_NAME = "plagremover_session"
SESSION_TTL_SECONDS = 7 * 24 * 3600
CLOUD_SCOPE = "https://www.googleapis.com/auth/cloud-platform"

_STORE_LOCK = threading.Lock()
_EPHEMERAL_SECRET = secrets.token_hex(32)


class AuthError(Exception):
    """Base authentication/authorization failure."""


class AccessDeniedError(AuthError):
    """Raised when a signed-in user is not on the approved friends allowlist."""

    def __init__(self, message: str, email: str = "", can_request: bool = False, status: str = "unapproved") -> None:
        super().__init__(message)
        self.email = email
        self.can_request = can_request
        self.status = status


class QuotaExceededError(AuthError):
    """Raised when a friend exceeds their daily request quota."""


class AllowlistStoreError(Exception):
    """Raised when reading or writing the allowlist store (local or GCS) fails."""


def get_auth_config() -> dict[str, Any]:
    """Read auth, admin, and allowlist persistence settings from environment."""
    load_dotenv(BACKEND_DIR / ".env", override=False)
    admin_email = (os.getenv("ADMIN_EMAIL") or "msjanakiram2005@gmail.com").strip().lower()
    google_client_id = (os.getenv("GOOGLE_CLIENT_ID") or "").strip()
    session_secret = (os.getenv("SESSION_SECRET") or "").strip() or _EPHEMERAL_SECRET
    gcs_bucket = (os.getenv("ALLOWLIST_GCS_BUCKET") or "").strip()
    gcs_object = (os.getenv("ALLOWLIST_GCS_OBJECT") or "plagremover/allowlist.json").strip()
    try:
        default_quota = max(1, int(os.getenv("DEFAULT_DAILY_QUOTA") or "25"))
    except ValueError:
        default_quota = 25

    is_cloud_run = bool(os.getenv("K_SERVICE"))
    return {
        "admin_email": admin_email,
        "google_client_id": google_client_id,
        "session_secret": session_secret,
        "gcs_bucket": gcs_bucket,
        "gcs_object": gcs_object,
        "default_quota": default_quota,
        "is_cloud_run": is_cloud_run,
    }


def _today_utc() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")


def _now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat()


def _empty_store() -> dict[str, Any]:
    return {"friends": {}, "pending_requests": {}}


def _get_gcp_access_token() -> str:
    """Obtain an OAuth bearer token via vertex-api-key.json or Cloud Run ADC."""
    key_path = BACKEND_DIR / "vertex-api-key.json"
    if not key_path.is_file():
        secret_path = Path("/etc/secrets/vertex-api-key.json")
        if secret_path.is_file():
            key_path = secret_path

    if key_path.is_file():
        creds = service_account.Credentials.from_service_account_file(
            str(key_path),
            scopes=[CLOUD_SCOPE],
        )
    else:
        raw_env_json = (os.getenv("VERTEX_SERVICE_ACCOUNT_JSON") or "").strip()
        if raw_env_json:
            info = json.loads(raw_env_json if raw_env_json.startswith("{") else base64.b64decode(raw_env_json).decode("utf-8"))
            creds = service_account.Credentials.from_service_account_info(info, scopes=[CLOUD_SCOPE])
        else:
            creds, _ = google.auth.default(scopes=[CLOUD_SCOPE])

    creds.refresh(GoogleAuthRequest())
    return str(creds.token)


def _read_store_unlocked() -> dict[str, Any]:
    cfg = get_auth_config()
    if cfg["gcs_bucket"]:
        try:
            token = _get_gcp_access_token()
            obj_encoded = quote(cfg["gcs_object"], safe="")
            url = f"https://storage.googleapis.com/storage/v1/b/{cfg['gcs_bucket']}/o/{obj_encoded}?alt=media"
            resp = requests.get(url, headers={"Authorization": f"Bearer {token}"}, timeout=10)
            if resp.status_code == 404:
                return _empty_store()
            resp.raise_for_status()
            data = resp.json()
        except Exception as exc:
            raise AllowlistStoreError(
                f"Failed to read allowlist from GCS bucket '{cfg['gcs_bucket']}': {exc}"
            ) from exc
    else:
        if not LOCAL_ALLOWLIST_PATH.is_file():
            return _empty_store()
        try:
            data = json.loads(LOCAL_ALLOWLIST_PATH.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError) as exc:
            raise AllowlistStoreError(f"Failed to read local allowlist JSON: {exc}") from exc

    if not isinstance(data, dict):
        return _empty_store()
    data.setdefault("friends", {})
    data.setdefault("pending_requests", {})
    return data


def _write_store_unlocked(data: dict[str, Any]) -> None:
    cfg = get_auth_config()
    payload = json.dumps(data, indent=2)
    if cfg["gcs_bucket"]:
        try:
            token = _get_gcp_access_token()
            obj_encoded = quote(cfg["gcs_object"], safe="")
            url = f"https://storage.googleapis.com/upload/storage/v1/b/{cfg['gcs_bucket']}/o?uploadType=media&name={obj_encoded}"
            resp = requests.post(
                url,
                data=payload.encode("utf-8"),
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/json",
                },
                timeout=10,
            )
            resp.raise_for_status()
        except Exception as exc:
            raise AllowlistStoreError(
                f"Failed to write allowlist to GCS bucket '{cfg['gcs_bucket']}': {exc}"
            ) from exc
    else:
        try:
            DATA_DIR.mkdir(parents=True, exist_ok=True)
            LOCAL_ALLOWLIST_PATH.write_text(payload, encoding="utf-8")
        except OSError as exc:
            raise AllowlistStoreError(f"Failed to write local allowlist JSON: {exc}") from exc


def verify_google_token(token_str: str) -> dict[str, Any]:
    """Cryptographically verify a Google Sign-In ID token and return profile claims."""
    cfg = get_auth_config()
    client_id = cfg["google_client_id"]
    if not client_id:
        raise AuthError("GOOGLE_CLIENT_ID is not configured on the server.")
    if not token_str or not isinstance(token_str, str):
        raise AuthError("Missing Google ID token.")

    try:
        info = google_id_token.verify_oauth2_token(
            token_str.strip(),
            GoogleAuthRequest(),
            client_id,
        )
    except Exception as exc:
        raise AuthError(f"Invalid or expired Google sign-in token: {exc}") from exc

    email = str(info.get("email") or "").strip().lower()
    if not email or not info.get("email_verified"):
        raise AuthError("Google account email must be verified.")

    return {
        "email": email,
        "name": str(info.get("name") or email.split("@")[0]).strip(),
        "picture": str(info.get("picture") or "").strip(),
    }


def _sign_payload(raw_b64: str, secret: str) -> str:
    sig = hmac.new(secret.encode("utf-8"), raw_b64.encode("ascii"), hashlib.sha256).digest()
    return base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")


def create_session_token(user: dict[str, Any]) -> str:
    """Create an HMAC-signed session cookie payload."""
    cfg = get_auth_config()
    body = {
        "email": user["email"],
        "name": user.get("name", ""),
        "picture": user.get("picture", ""),
        "role": user.get("role", "friend"),
        "exp": int(dt.datetime.now(dt.timezone.utc).timestamp()) + SESSION_TTL_SECONDS,
    }
    raw_b64 = base64.urlsafe_b64encode(json.dumps(body).encode("utf-8")).decode("ascii").rstrip("=")
    sig = _sign_payload(raw_b64, cfg["session_secret"])
    return f"{raw_b64}.{sig}"


def parse_session_token(cookie_val: str | None) -> dict[str, Any] | None:
    """Validate an HMAC-signed session cookie and return claims or None."""
    if not cookie_val or "." not in cookie_val:
        return None
    raw_b64, sig = cookie_val.split(".", 1)
    cfg = get_auth_config()
    expected = _sign_payload(raw_b64, cfg["session_secret"])
    if not hmac.compare_digest(sig, expected):
        return None
    try:
        padded = raw_b64 + "=" * (-len(raw_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
    except Exception:
        return None
    if int(payload.get("exp", 0)) < int(dt.datetime.now(dt.timezone.utc).timestamp()):
        return None
    return payload


def authorize_user_profile(profile: dict[str, Any]) -> dict[str, Any]:
    """Check whether a verified Google profile is admin or an active allowlisted friend."""
    cfg = get_auth_config()
    email = profile["email"].strip().lower()
    if email == cfg["admin_email"]:
        return {
            "email": email,
            "name": profile.get("name") or "Admin",
            "picture": profile.get("picture") or "",
            "role": "admin",
        }

    with _STORE_LOCK:
        store = _read_store_unlocked()
        friend = store["friends"].get(email)
        if not friend:
            pending = email in store["pending_requests"]
            raise AccessDeniedError(
                f"{email} is not approved yet. Ask the admin to grant access.",
                email=email,
                can_request=not pending,
                status="pending" if pending else "unapproved",
            )
        if friend.get("status") != "active":
            raise AccessDeniedError(
                f"Access for {email} is currently paused by the admin.",
                email=email,
                can_request=False,
                status="paused",
            )
        # Update friend display metadata silently
        friend["last_login_at"] = _now_iso()
        if profile.get("name"):
            friend["name"] = friend.get("name") or profile["name"]
        if profile.get("picture"):
            friend["picture"] = profile["picture"]
        _write_store_unlocked(store)

    return {
        "email": email,
        "name": friend.get("name") or profile.get("name") or email,
        "picture": profile.get("picture") or friend.get("picture") or "",
        "role": "friend",
    }


def resolve_current_user(cookie_val: str | None) -> dict[str, Any] | None:
    """Resolve and re-validate current session user against live allowlist state."""
    claims = parse_session_token(cookie_val)
    if not claims:
        return None
    email = str(claims.get("email") or "").strip().lower()
    cfg = get_auth_config()
    if email == cfg["admin_email"]:
        return {
            "email": email,
            "name": claims.get("name") or "Admin",
            "picture": claims.get("picture") or "",
            "role": "admin",
        }
    with _STORE_LOCK:
        store = _read_store_unlocked()
        friend = store["friends"].get(email)
        if not friend or friend.get("status") != "active":
            return None
        today = _today_utc()
        used_today = friend.get("used_today", 0) if friend.get("usage_date") == today else 0
        return {
            "email": email,
            "name": friend.get("name") or claims.get("name") or email,
            "picture": claims.get("picture") or friend.get("picture") or "",
            "role": "friend",
            "daily_limit": friend.get("daily_limit", cfg["default_quota"]),
            "used_today": used_today,
        }


def submit_access_request(profile: dict[str, Any], note: str = "") -> dict[str, Any]:
    """Record a pending friend access request for admin review."""
    email = profile["email"].strip().lower()
    with _STORE_LOCK:
        store = _read_store_unlocked()
        if email in store["friends"]:
            return {"status": store["friends"][email].get("status", "active")}
        store["pending_requests"][email] = {
            "email": email,
            "name": profile.get("name") or email.split("@")[0],
            "picture": profile.get("picture") or "",
            "note": note.strip()[:200],
            "requested_at": _now_iso(),
        }
        _write_store_unlocked(store)
    return {"status": "pending"}


def consume_user_quota(email: str) -> None:
    """Increment and enforce per-friend daily request limit (admin is unlimited)."""
    cfg = get_auth_config()
    norm_email = email.strip().lower()
    if norm_email == cfg["admin_email"] or norm_email == "local-admin@localhost":
        return

    with _STORE_LOCK:
        store = _read_store_unlocked()
        friend = store["friends"].get(norm_email)
        if not friend or friend.get("status") != "active":
            raise AccessDeniedError("Access revoked or paused by admin.", email=norm_email)

        today = _today_utc()
        if friend.get("usage_date") != today:
            friend["usage_date"] = today
            friend["used_today"] = 0

        limit = int(friend.get("daily_limit") or cfg["default_quota"])
        used = int(friend.get("used_today") or 0)
        if used >= limit:
            raise QuotaExceededError(
                f"Daily limit reached ({used}/{limit} runs today). Ask the admin to raise your limit."
            )

        friend["used_today"] = used + 1
        friend["total_runs"] = int(friend.get("total_runs") or 0) + 1
        friend["last_used_at"] = _now_iso()
        _write_store_unlocked(store)


def list_admin_state() -> dict[str, Any]:
    """Return all allowlisted friends, pending requests, and summary stats for Admin UI."""
    cfg = get_auth_config()
    today = _today_utc()
    with _STORE_LOCK:
        store = _read_store_unlocked()
        friends = []
        total_today = 0
        for email, entry in sorted(store["friends"].items()):
            used_today = int(entry.get("used_today") or 0) if entry.get("usage_date") == today else 0
            total_today += used_today
            friends.append(
                {
                    "email": email,
                    "name": entry.get("name") or email.split("@")[0],
                    "picture": entry.get("picture") or "",
                    "status": entry.get("status") or "active",
                    "daily_limit": int(entry.get("daily_limit") or cfg["default_quota"]),
                    "used_today": used_today,
                    "total_runs": int(entry.get("total_runs") or 0),
                    "added_at": entry.get("added_at") or "",
                    "last_used_at": entry.get("last_used_at") or "",
                }
            )
        pending = sorted(
            store["pending_requests"].values(),
            key=lambda x: x.get("requested_at", ""),
            reverse=True,
        )

    return {
        "admin_email": cfg["admin_email"],
        "storage_mode": "gcs" if cfg["gcs_bucket"] else "local_json",
        "friends": friends,
        "pending_requests": pending,
        "stats": {
            "total_friends": len(friends),
            "active_friends": sum(1 for f in friends if f["status"] == "active"),
            "pending_count": len(pending),
            "runs_today": total_today,
        },
    }


def upsert_friend(email: str, name: str = "", daily_limit: int | None = None) -> dict[str, Any]:
    """Add or approve a friend's Gmail and remove any matching pending request."""
    norm_email = email.strip().lower()
    if "@" not in norm_email or "." not in norm_email.split("@")[-1]:
        raise ValueError("Please enter a valid email address.")
    cfg = get_auth_config()
    if norm_email == cfg["admin_email"]:
        raise ValueError("Admin email already has permanent full access.")

    limit = max(1, min(1000, int(daily_limit or cfg["default_quota"])))
    with _STORE_LOCK:
        store = _read_store_unlocked()
        pending_entry = store["pending_requests"].pop(norm_email, None) or {}
        existing = store["friends"].get(norm_email) or {}
        store["friends"][norm_email] = {
            "email": norm_email,
            "name": (name or "").strip() or existing.get("name") or pending_entry.get("name") or norm_email.split("@")[0],
            "picture": existing.get("picture") or pending_entry.get("picture") or "",
            "status": "active",
            "daily_limit": limit,
            "usage_date": existing.get("usage_date") or _today_utc(),
            "used_today": int(existing.get("used_today") or 0),
            "total_runs": int(existing.get("total_runs") or 0),
            "added_at": existing.get("added_at") or _now_iso(),
            "last_used_at": existing.get("last_used_at") or "",
        }
        _write_store_unlocked(store)
    return store["friends"][norm_email]


def update_friend(email: str, status: str | None = None, daily_limit: int | None = None, name: str | None = None) -> dict[str, Any]:
    """Toggle a friend's active/paused status or update their daily quota."""
    norm_email = email.strip().lower()
    with _STORE_LOCK:
        store = _read_store_unlocked()
        friend = store["friends"].get(norm_email)
        if not friend:
            raise KeyError(f"Friend '{norm_email}' not found.")
        if status is not None:
            if status not in ("active", "paused"):
                raise ValueError("status must be 'active' or 'paused'.")
            friend["status"] = status
        if daily_limit is not None:
            friend["daily_limit"] = max(1, min(1000, int(daily_limit)))
        if name is not None and name.strip():
            friend["name"] = name.strip()
        _write_store_unlocked(store)
    return friend


def delete_friend(email: str) -> bool:
    """Remove a friend from the allowlist."""
    norm_email = email.strip().lower()
    with _STORE_LOCK:
        store = _read_store_unlocked()
        existed = norm_email in store["friends"]
        store["friends"].pop(norm_email, None)
        if existed:
            _write_store_unlocked(store)
        return existed


def dismiss_pending_request(email: str) -> bool:
    """Remove a pending access request."""
    norm_email = email.strip().lower()
    with _STORE_LOCK:
        store = _read_store_unlocked()
        existed = norm_email in store["pending_requests"]
        store["pending_requests"].pop(norm_email, None)
        if existed:
            _write_store_unlocked(store)
        return existed
