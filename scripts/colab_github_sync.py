"""GitHub and Vercel synchronization helpers for Google Colab CRISP-DM workflows.

Uses Python standard library networking so Google Colab notebooks can run without
extra package installations, while optionally returning pandas or GeoPandas objects.
"""

from __future__ import annotations

import base64
import csv
import io
import json
import math
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

DEFAULT_OWNER = "naminai"
DEFAULT_REPO = "FP-STI"
DEFAULT_BRANCH = "main"
DEFAULT_VERCEL_URL = "https://dashboard-sti.vercel.app"
DEFAULT_BACKUP_VERCEL_URL = "https://fp-sti.vercel.app"

TOKEN_PATTERNS = (
    re.compile(r"ghp_[A-Za-z0-9_]*"),
    re.compile(r"github_pat_[A-Za-z0-9_]*"),
)

MODEL_REQUIRED_COLS = ("bps_region_code", "cluster_id", "cluster_label")
PRIORITY_REQUIRED_COLS = (
    "bps_region_code",
    "final_priority_rank",
    "final_priority_tier",
    "recommended_intervention",
)


def get_github_token(explicit_token: str | None = None) -> str | None:
    """Resolve a GitHub token from explicit argument, environment, or Colab userdata."""
    if isinstance(explicit_token, str) and explicit_token.strip():
        return explicit_token.strip()

    env_token = os.environ.get("GITHUB_TOKEN", "").strip()
    if env_token:
        return env_token

    try:
        from google.colab import userdata  # type: ignore

        colab_token = userdata.get("GITHUB_TOKEN")
        if isinstance(colab_token, str) and colab_token.strip():
            return colab_token.strip()
    except Exception:
        return None

    return None


def _github_headers(token: str | None = None, accept: str = "application/vnd.github+json") -> dict[str, str]:
    headers = {
        "User-Agent": "FP-STI-Colab-Sync/1.0",
        "Accept": accept,
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def _fetch_repo_text(
    repo_path: str,
    owner: str = DEFAULT_OWNER,
    repo: str = DEFAULT_REPO,
    branch: str = DEFAULT_BRANCH,
    token: str | None = None,
    timeout: int = 30,
) -> str:
    """Fetch a repository file via raw.githubusercontent.com or GitHub Contents API."""
    clean_path = repo_path.lstrip("/")
    resolved_token = get_github_token(token)

    if resolved_token:
        encoded_path = urllib.parse.quote(clean_path, safe="/")
        api_url = (
            f"https://api.github.com/repos/{owner}/{repo}/contents/{encoded_path}"
            f"?ref={urllib.parse.quote(branch)}"
        )
        req = urllib.request.Request(
            api_url,
            headers=_github_headers(resolved_token, accept="application/vnd.github.raw+json"),
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw_bytes = resp.read()
        text = raw_bytes.decode("utf-8")
        # GitHub may return JSON metadata with base64 content depending on proxy headers.
        if text.lstrip().startswith("{") and '"encoding"' in text and '"content"' in text:
            try:
                payload = json.loads(text)
                if isinstance(payload, dict) and payload.get("encoding") == "base64":
                    decoded = base64.b64decode(payload["content"])
                    return decoded.decode("utf-8")
            except json.JSONDecodeError:
                pass
        return text

    raw_url = f"https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{clean_path}"
    req = urllib.request.Request(raw_url, headers={"User-Agent": "FP-STI-Colab-Sync/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8")


def load_csv_from_github(
    repo_path: str = "data/processed/master_dataset.csv",
    owner: str = DEFAULT_OWNER,
    repo: str = DEFAULT_REPO,
    branch: str = DEFAULT_BRANCH,
    token: str | None = None,
) -> Any:
    """Download a CSV from GitHub as a pandas DataFrame with bps_region_code as str."""
    text = _fetch_repo_text(repo_path=repo_path, owner=owner, repo=repo, branch=branch, token=token)
    try:
        import pandas as pd
    except ImportError:
        return list(csv.DictReader(io.StringIO(text)))

    return pd.read_csv(io.StringIO(text), dtype={"bps_region_code": str})


def load_geojson_from_github(
    repo_path: str = "data/processed/administrative_boundaries.geojson",
    owner: str = DEFAULT_OWNER,
    repo: str = DEFAULT_REPO,
    branch: str = DEFAULT_BRANCH,
    token: str | None = None,
    as_gdf: bool = False,
) -> Any:
    """Download a GeoJSON from GitHub as a parsed dict or GeoDataFrame."""
    text = _fetch_repo_text(repo_path=repo_path, owner=owner, repo=repo, branch=branch, token=token)
    data = json.loads(text)
    if not as_gdf:
        return data

    import geopandas as gpd

    features = data.get("features", [])
    gdf = gpd.GeoDataFrame.from_features(features, crs="EPSG:4326")
    if "bps_region_code" in gdf.columns:
        gdf["bps_region_code"] = gdf["bps_region_code"].astype(str)
    return gdf


def _to_records(table: Any) -> tuple[list[str], list[dict[str, Any]]]:
    """Normalize a pandas DataFrame or list of dicts into (columns, records)."""
    if hasattr(table, "columns") and hasattr(table, "to_dict"):
        cols = [str(c) for c in table.columns]
        return cols, table.to_dict(orient="records")
    if isinstance(table, list):
        cols = list(table[0].keys()) if table else []
        return cols, table
    raise TypeError("Expected a pandas DataFrame or list of row dicts.")


def _is_missing(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, float) and math.isnan(value):
        return True
    if isinstance(value, str) and not value.strip():
        return True
    # Catch pandas NA/NaT scalars without requiring pandas import.
    if type(value).__name__ in ("NAType", "NaTType"):
        return True
    return False


def _has_leaked_token(text: str) -> bool:
    return any(rx.search(text) for rx in TOKEN_PATTERNS)


def _extract_metric(summary_dict: dict[str, Any], aliases: tuple[str, ...]) -> float | None:
    containers: list[dict[str, Any]] = [summary_dict]
    for nested_key in ("metrics", "evaluation_metrics", "clustering_metrics", "model_metrics"):
        nested = summary_dict.get(nested_key)
        if isinstance(nested, dict):
            containers.append(nested)

    for container in containers:
        for key in aliases:
            if key in container and container[key] is not None:
                return float(container[key])
    return None


def _check_table_contract(
    name: str,
    table: Any,
    required_cols: tuple[str, ...],
    ref_set: set[str],
    errors: list[str],
) -> None:
    cols, records = _to_records(table)
    missing_cols = [c for c in required_cols if c not in cols]
    if missing_cols:
        errors.append(f"{name} missing required columns: {missing_cols}")
        return

    if len(records) != len(ref_set):
        errors.append(f"{name} expected {len(ref_set)} rows, got {len(records)}")

    seen_codes: list[str] = []
    for idx, row in enumerate(records):
        for col in required_cols:
            val = row.get(col)
            if _is_missing(val):
                errors.append(f"{name} row {idx} has missing/NaN value in '{col}'")
            elif _has_leaked_token(str(val)):
                errors.append(f"{name} row {idx} column '{col}' contains a leaked GitHub token")
        code = row.get("bps_region_code")
        if not _is_missing(code):
            seen_codes.append(str(code).strip())

    if len(set(seen_codes)) != len(seen_codes):
        errors.append(f"{name} contains duplicate bps_region_code entries")
    if set(seen_codes) != ref_set:
        missing = sorted(ref_set - set(seen_codes))
        extra = sorted(set(seen_codes) - ref_set)
        errors.append(f"{name} bps_region_code mismatch (missing={missing[:5]}, extra={extra[:5]})")


def validate_colab_outputs(
    model_df: Any,
    priority_df: Any,
    summary_dict: dict[str, Any],
    reference_codes: list[str] | set[str] | tuple[str, ...],
    raise_on_error: bool = True,
) -> dict[str, Any]:
    """Validate Colab CRISP-DM outputs against the 67-kecamatan and metric contract."""
    errors: list[str] = []
    ref_set = {str(c).strip() for c in reference_codes if str(c).strip()}
    if len(ref_set) != 67:
        errors.append(f"reference_codes must contain 67 unique codes, got {len(ref_set)}")

    _check_table_contract("model_results", model_df, MODEL_REQUIRED_COLS, ref_set, errors)
    _check_table_contract("regional_priority", priority_df, PRIORITY_REQUIRED_COLS, ref_set, errors)

    if not isinstance(summary_dict, dict) or not summary_dict:
        errors.append("crisp_dm_summary.json must be a non-empty JSON object")
    else:
        serialized = json.dumps(summary_dict, ensure_ascii=False, default=str)
        if _has_leaked_token(serialized):
            errors.append("crisp_dm_summary.json contains a leaked GitHub token")

        sil = _extract_metric(summary_dict, ("silhouette_score", "silhouette"))
        dbi = _extract_metric(summary_dict, ("davies_bouldin_index", "davies_bouldin", "dbi"))
        ch = _extract_metric(
            summary_dict,
            ("calinski_harabasz_score", "calinski_harabasz_index", "calinski_harabasz", "ch_score", "ch"),
        )

        if sil is None or not math.isfinite(sil) or not (-1.0 <= sil <= 1.0):
            errors.append(f"Invalid silhouette score (expected -1..1): {sil}")
        if dbi is None or not math.isfinite(dbi) or dbi < 0.0:
            errors.append(f"Invalid Davies-Bouldin index (expected >= 0): {dbi}")
        if ch is None or not math.isfinite(ch) or ch < 0.0:
            errors.append(f"Invalid Calinski-Harabasz score (expected >= 0): {ch}")

    if errors and raise_on_error:
        raise ValueError("Colab output validation failed:\n- " + "\n- ".join(errors))

    return {"valid": len(errors) == 0, "errors": errors, "checked_codes": len(ref_set)}


def _get_existing_sha(
    api_url: str,
    branch: str,
    token: str,
    timeout: int = 30,
) -> str | None:
    url = f"{api_url}?ref={urllib.parse.quote(branch)}"
    req = urllib.request.Request(url, headers=_github_headers(token))
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            payload = json.loads(resp.read().decode("utf-8"))
        return payload.get("sha") if isinstance(payload, dict) else None
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return None
        raise


def push_file_to_github(
    local_path: str | Path,
    repo_path: str,
    commit_message: str,
    owner: str = DEFAULT_OWNER,
    repo: str = DEFAULT_REPO,
    branch: str = DEFAULT_BRANCH,
    token: str | None = None,
    timeout: int = 30,
) -> dict[str, Any]:
    """Commit and push a local file to GitHub Contents API, retrying once on HTTP 409."""
    resolved_token = get_github_token(token)
    if not resolved_token:
        raise RuntimeError(
            "GITHUB_TOKEN not found. Set Colab Secret 'GITHUB_TOKEN', environment variable "
            "GITHUB_TOKEN, or pass token=... explicitly."
        )

    src = Path(local_path)
    raw_bytes = src.read_bytes()
    decoded_preview = raw_bytes.decode("utf-8", errors="ignore")
    if _has_leaked_token(decoded_preview):
        raise ValueError(f"Refusing to push {src.name}: potential GitHub token detected in file content.")

    encoded_path = urllib.parse.quote(repo_path.lstrip("/"), safe="/")
    api_url = f"https://api.github.com/repos/{owner}/{repo}/contents/{encoded_path}"
    b64_content = base64.b64encode(raw_bytes).decode("ascii")

    for attempt in range(2):
        sha = _get_existing_sha(api_url, branch=branch, token=resolved_token, timeout=timeout)
        body: dict[str, Any] = {
            "message": commit_message,
            "content": b64_content,
            "branch": branch,
        }
        if sha:
            body["sha"] = sha

        req = urllib.request.Request(
            api_url,
            data=json.dumps(body).encode("utf-8"),
            method="PUT",
            headers={**_github_headers(resolved_token), "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 409 and attempt == 0:
                continue
            detail = exc.read().decode("utf-8", errors="ignore")
            raise RuntimeError(f"GitHub API PUT failed ({exc.code}) for {repo_path}: {detail}") from exc

    raise RuntimeError(f"Failed to push {repo_path} after conflict retry.")


def _sha_matches(commit_sha: Any, full_sha: Any, expected_sha: str) -> bool:
    exp = str(expected_sha).strip()
    if not exp:
        return False
    for candidate in (commit_sha, full_sha):
        if not candidate:
            continue
        cand = str(candidate).strip()
        if cand == exp or cand.startswith(exp) or exp.startswith(cand):
            return True
    return False


def _query_vercel_target(
    vercel_url: str,
    expected_sha: str | None = None,
    timeout: int = 20,
) -> tuple[dict[str, Any], dict[str, Any]]:
    base = vercel_url.rstrip("/")
    url = f"{base}/api/transit-data?meta=1"
    req = urllib.request.Request(url, headers={"User-Agent": "FP-STI-Colab-Sync/1.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        payload = json.loads(resp.read().decode("utf-8"))

    sync_meta = payload.get("sync") if isinstance(payload.get("sync"), dict) else {}
    mode = sync_meta.get("mode") if "mode" in sync_meta else payload.get("mode")
    commit_sha = sync_meta.get("commitSha") if "commitSha" in sync_meta else payload.get("commitSha")
    full_sha = sync_meta.get("fullSha") if "fullSha" in sync_meta else payload.get("fullSha")
    sha_match: bool | None = _sha_matches(commit_sha, full_sha, expected_sha) if expected_sha else None
    status_label = (
        ("MATCH" if sha_match else f"MISMATCH (expected {expected_sha})")
        if expected_sha
        else "UNCHECKED"
    )
    summary = {
        "url": base,
        "ok": True,
        "mode": mode,
        "commitSha": commit_sha,
        "fullSha": full_sha,
        "matched": sha_match,
        "status": status_label,
        "sync": sync_meta,
    }
    return payload, summary


def verify_vercel_sync(
    vercel_url: str = DEFAULT_VERCEL_URL,
    expected_sha: str | None = None,
    backup_vercel_url: str | None = DEFAULT_BACKUP_VERCEL_URL,
    timeout: int = 20,
) -> dict[str, Any]:
    """Query live Vercel /api/transit-data?meta=1 endpoints and report sync status."""
    primary_payload, primary_summary = _query_vercel_target(
        vercel_url=vercel_url,
        expected_sha=expected_sha,
        timeout=timeout,
    )

    backup_clean = backup_vercel_url.strip().rstrip("/") if isinstance(backup_vercel_url, str) else ""
    check_backup = bool(backup_clean) and backup_clean != primary_summary["url"]

    if not check_backup:
        print(
            f"Vercel sync: mode={primary_summary['mode']} | "
            f"commitSha={primary_summary['commitSha']} | status={primary_summary['status']}"
        )
        result = dict(primary_payload)
        result["mode"] = primary_summary["mode"]
        result["commitSha"] = primary_summary["commitSha"]
        result["matched"] = primary_summary["matched"]
        result["primary"] = primary_summary
        result["backup"] = None
        if primary_summary["matched"] is not None:
            result["sha_match"] = primary_summary["matched"]
        return result

    print(
        f"Vercel sync [primary] ({primary_summary['url']}): "
        f"mode={primary_summary['mode']} | commitSha={primary_summary['commitSha']} | "
        f"status={primary_summary['status']}"
    )

    try:
        _, backup_summary = _query_vercel_target(
            vercel_url=backup_clean,
            expected_sha=expected_sha,
            timeout=timeout,
        )
        print(
            f"Vercel sync [backup]  ({backup_summary['url']}): "
            f"mode={backup_summary['mode']} | commitSha={backup_summary['commitSha']} | "
            f"status={backup_summary['status']}"
        )
    except Exception as exc:
        backup_summary = {
            "url": backup_clean,
            "ok": False,
            "mode": None,
            "commitSha": None,
            "fullSha": None,
            "matched": False if expected_sha else None,
            "status": f"ERROR ({exc})",
            "error": str(exc),
        }
        print(f"Vercel sync [backup]  ({backup_clean}): ERROR ({exc})")

    result = dict(primary_payload)
    result["mode"] = primary_summary["mode"]
    result["commitSha"] = primary_summary["commitSha"]
    result["matched"] = primary_summary["matched"]
    result["primary"] = primary_summary
    result["backup"] = backup_summary
    if primary_summary["matched"] is not None:
        result["sha_match"] = primary_summary["matched"]
    return result
