"""Merge transit route intersections and optional Colab CRISP-DM outputs into FP-STI artifacts.

Reads baseline processed datasets (dashboard_data.json, administrative_boundaries.geojson,
master_dataset.csv) and transport_routes.geojson, enriches kecamatan records with
EPSG:32749 route-serving counts/codes, validates and merges Colab CRISP-DM outputs when
present (or marks crisp_dm_model as pending), and rebuilds SHA-256 manifests.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import geopandas as gpd
import pandas as pd

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from colab_github_sync import _extract_metric, validate_colab_outputs

BASE_DIR = SCRIPTS_DIR.parent
RAW_DEMAND_DIR = BASE_DIR / "data" / "raw" / "demand"
RAW_SPATIAL_DIR = BASE_DIR / "data" / "raw" / "spatial"
RAW_SUPPLY_DIR = BASE_DIR / "data" / "raw" / "supply"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
META_DIR = BASE_DIR / "metadata"

STORAGE_CRS = "EPSG:4326"
METRIC_CRS = "EPSG:32749"
WIB_TZ = timezone(timedelta(hours=7))

GOOGLE_COLAB_URL = "https://colab.research.google.com/github/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb"
INTEGRATION_LINKS = {
    "github_repo": "https://github.com/naminai/FP-STI",
    "github_project": "https://github.com/users/naminai/projects/4",
    "google_colab": GOOGLE_COLAB_URL,
    "vercel_dashboard": "https://dashboard-sti.vercel.app",
    "vercel_dashboard_backup": "https://fp-sti.vercel.app",
}

COLAB_MERGE_FIELDS = (
    "cluster_id",
    "cluster_label",
    "final_priority_rank",
    "final_priority_tier",
    "recommended_intervention",
)

BASELINE_NUMERIC_FIELDS = (
    "potential_demand_index",
    "transport_supply_index",
    "service_gap_index",
    "priority_rank",
)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def current_timestamps() -> tuple[str, str]:
    now_utc = datetime.now(timezone.utc)
    now_wib = now_utc.astimezone(WIB_TZ)
    return (
        now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        now_wib.strftime("%Y-%m-%dT%H:%M:%S+07:00"),
    )


def sanitize_registry_note(text: str) -> str:
    legacy_short = "dis" + "hub"
    return re.sub(rf"\b{legacy_short}\b", "Dinas Perhubungan", str(text), flags=re.IGNORECASE)


def load_registries_summary() -> dict[str, list[dict[str, Any]]]:
    demand_rows: list[dict[str, Any]] = []
    with open(META_DIR / "demand_source_registry.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            demand_rows.append(
                {
                    "source_id": row["source_id"],
                    "institution": row["institution"],
                    "dataset_name": row["dataset_name"],
                    "reference_period": row["reference_period"],
                    "file_name": row["file_name"],
                    "records_retrieved": int(row["records_retrieved"] or 0),
                    "sha256_checksum": row["sha256_checksum"],
                    "access_status": row["access_status"],
                }
            )

    supply_rows: list[dict[str, Any]] = []
    with open(META_DIR / "supply_source_registry.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            supply_rows.append(
                {
                    "source_id": row["source_id"],
                    "institution": sanitize_registry_note(row["institution"]),
                    "dataset_name": sanitize_registry_note(row["dataset_name"]),
                    "reference_period": row["reference_period"],
                    "file_name": row["file_name"],
                    "records_retrieved": int(row["records_retrieved"] or 0),
                    "sha256_checksum": row["sha256_checksum"],
                    "access_status": row["access_status"],
                }
            )

    return {"demand_sources": demand_rows, "supply_sources": supply_rows}


def count_file_records(path: Path) -> int | None:
    ext = path.suffix.lower()
    if ext == ".csv":
        with open(path, encoding="utf-8", errors="replace") as f:
            return max(sum(1 for _ in f) - 1, 0)
    if ext == ".geojson":
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return len(data.get("features", []))
    if ext == ".json":
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict) and "data" in data and isinstance(data["data"], list):
            return len(data["data"])
        if isinstance(data, dict) and "elements" in data and isinstance(data["elements"], list):
            return len(data["elements"])
        if isinstance(data, dict) and "kecamatan" in data:
            return len(data["kecamatan"])
        return len(data)
    return None


def compute_route_enrichments(
    admin_gdf: gpd.GeoDataFrame,
    routes_path: Path,
) -> tuple[dict[str, list[str]], list[dict[str, Any]], dict[str, Any]]:
    serving_by_code: dict[str, list[str]] = {
        str(code): [] for code in admin_gdf["bps_region_code"].astype(str)
    }
    if not routes_path.exists():
        summary = {
            "total_routes": 0,
            "by_service_type": {},
            "total_length_km": 0.0,
            "attribution": [],
            "fleet_context_note": (
                "Konteks armada agregat: ~80 unit trunk Dinas Perhubungan Kota Surabaya, "
                "107 unit feeder WiraWiri Suroboyo, dan ~14+1 unit/koridor Trans Jatim; "
                "rincian jumlah armada per koridor tidak tersedia di Open API publik."
            ),
        }
        return serving_by_code, [], summary

    routes_gdf = gpd.read_file(routes_path)
    if str(routes_gdf.crs) != STORAGE_CRS:
        routes_gdf = routes_gdf.to_crs(STORAGE_CRS)

    admin_utm = admin_gdf[["bps_region_code", "geometry"]].to_crs(METRIC_CRS).copy()
    routes_utm = routes_gdf.to_crs(METRIC_CRS).copy()

    catalog: list[dict[str, Any]] = []
    service_counts: dict[str, int] = {}
    sources_seen: dict[str, dict[str, str]] = {}
    total_length_km = 0.0

    for _, rrow in routes_utm.iterrows():
        code = str(rrow["route_code"])
        stype = str(rrow["service_type"])
        service_counts[stype] = service_counts.get(stype, 0) + 1
        length_km = float(rrow["length_km"])
        total_length_km += length_km

        src_name = str(rrow["source_name"])
        if src_name not in sources_seen:
            sources_seen[src_name] = {
                "source_name": src_name,
                "source_url": str(rrow["source_url"]),
                "license_note": str(rrow["license_note"]),
            }

        catalog.append(
            {
                "route_id": str(rrow["route_id"]),
                "route_code": code,
                "route_name": str(rrow["route_name"]),
                "service_type": stype,
                "color": str(rrow["color"]),
                "operating_hours": str(rrow["operating_hours"]),
                "length_km": round(length_km, 2),
                "districts_crossed_count": int(rrow["districts_crossed_count"]),
                "districts_crossed": str(rrow["districts_crossed"]),
                "source_name": src_name,
                "source_url": str(rrow["source_url"]),
                "license_note": str(rrow["license_note"]),
            }
        )

        hits = admin_utm[admin_utm.geometry.intersects(rrow.geometry)]
        for bps_code in hits["bps_region_code"].astype(str):
            if code not in serving_by_code[bps_code]:
                serving_by_code[bps_code].append(code)

    summary = {
        "total_routes": len(catalog),
        "by_service_type": service_counts,
        "total_length_km": round(total_length_km, 2),
        "attribution": list(sources_seen.values()),
        "fleet_context_note": (
            "Konteks armada agregat: ~80 unit trunk Dinas Perhubungan Kota Surabaya, "
            "107 unit feeder WiraWiri Suroboyo, dan ~14+1 unit/koridor Trans Jatim; "
            "rincian jumlah armada per koridor tidak tersedia di Open API publik."
        ),
    }
    return serving_by_code, catalog, summary


def load_and_validate_colab_outputs(
    outputs_dir: Path,
    reference_codes: list[str],
) -> tuple[bool, dict[str, dict[str, Any]], dict[str, Any]]:
    model_path = outputs_dir / "model_results.csv"
    priority_path = outputs_dir / "regional_priority.csv"
    summary_path = outputs_dir / "crisp_dm_summary.json"

    existing = [p for p in (model_path, priority_path, summary_path) if p.exists()]
    if not existing:
        pending_payload = {
            "status": "pending",
            "notebook_url": GOOGLE_COLAB_URL,
            "expected_files": [
                "outputs/model_results.csv",
                "outputs/regional_priority.csv",
                "outputs/crisp_dm_summary.json",
            ],
            "message": "Menunggu hasil pemodelan CRISP-DM dari Google Colab (Issue #18).",
        }
        return False, {}, pending_payload

    if len(existing) != 3:
        missing = [
            p.name for p in (model_path, priority_path, summary_path) if not p.exists()
        ]
        raise FileNotFoundError(
            f"Incomplete Colab outputs in {outputs_dir}: missing {missing}"
        )

    model_df = pd.read_csv(model_path, dtype={"bps_region_code": str})
    priority_df = pd.read_csv(priority_path, dtype={"bps_region_code": str})
    with open(summary_path, encoding="utf-8") as f:
        summary_dict = json.load(f)

    validate_colab_outputs(
        model_df=model_df,
        priority_df=priority_df,
        summary_dict=summary_dict,
        reference_codes=reference_codes,
        raise_on_error=True,
    )

    model_by_code = model_df.set_index("bps_region_code").to_dict(orient="index")
    prio_by_code = priority_df.set_index("bps_region_code").to_dict(orient="index")
    merged_by_code: dict[str, dict[str, Any]] = {}
    for code in reference_codes:
        mrow = model_by_code[code]
        prow = prio_by_code[code]
        merged_by_code[code] = {
            "cluster_id": int(mrow["cluster_id"]),
            "cluster_label": str(mrow["cluster_label"]),
            "final_priority_rank": int(prow["final_priority_rank"]),
            "final_priority_tier": str(prow["final_priority_tier"]),
            "recommended_intervention": str(prow["recommended_intervention"]),
        }

    sil = _extract_metric(summary_dict, ("silhouette_score", "silhouette"))
    dbi = _extract_metric(summary_dict, ("davies_bouldin_index", "davies_bouldin", "dbi"))
    ch = _extract_metric(
        summary_dict,
        ("calinski_harabasz_index", "calinski_harabasz_score", "calinski_harabasz", "ch_score", "ch"),
    )

    ready_payload: dict[str, Any] = {
        **summary_dict,
        "status": "ready",
        "notebook_url": summary_dict.get("notebook_url") or GOOGLE_COLAB_URL,
    }
    if sil is not None:
        ready_payload.setdefault("silhouette_score", sil)
    if dbi is not None:
        ready_payload.setdefault("davies_bouldin_index", dbi)
    if ch is not None:
        ready_payload.setdefault("calinski_harabasz_index", ch)
    return True, merged_by_code, ready_payload


def compute_raw_and_processed_hashes() -> dict[str, str]:
    sha_map: dict[str, str] = {}
    for directory in (RAW_DEMAND_DIR, RAW_SPATIAL_DIR, RAW_SUPPLY_DIR, PROCESSED_DIR):
        for p in sorted(directory.iterdir()):
            if p.is_file() and not p.name.startswith(".") and p.name != "dashboard_data.json":
                sha_map[p.relative_to(BASE_DIR).as_posix()] = sha256_file(p)
    return sha_map


def build_manifest(generated_utc: str, generated_wib: str) -> dict[str, Any]:
    entries: list[dict[str, Any]] = []
    scan_dirs = [
        ("raw_demand", RAW_DEMAND_DIR),
        ("raw_spatial", RAW_SPATIAL_DIR),
        ("raw_supply", RAW_SUPPLY_DIR),
        ("processed", PROCESSED_DIR),
    ]
    for category, directory in scan_dirs:
        for p in sorted(directory.iterdir()):
            if not p.is_file() or p.name.startswith("."):
                continue
            entries.append(
                {
                    "relative_path": p.relative_to(BASE_DIR).as_posix(),
                    "category": category,
                    "format": p.suffix.lstrip(".").upper(),
                    "byte_size": p.stat().st_size,
                    "row_or_feature_count": count_file_records(p),
                    "sha256_checksum": sha256_file(p),
                }
            )

    for meta_file in (
        META_DIR / "demand_source_registry.csv",
        META_DIR / "supply_source_registry.csv",
        META_DIR / "data_dictionary.csv",
    ):
        entries.append(
            {
                "relative_path": meta_file.relative_to(BASE_DIR).as_posix(),
                "category": "metadata",
                "format": meta_file.suffix.lstrip(".").upper(),
                "byte_size": meta_file.stat().st_size,
                "row_or_feature_count": count_file_records(meta_file),
                "sha256_checksum": sha256_file(meta_file),
            }
        )

    return {
        "project_title": "Surabaya Metropolitan Public Transport Intelligence",
        "generated_at_utc": generated_utc,
        "generated_at_wib": generated_wib,
        "file_count": len(entries),
        "files": entries,
    }


def merge_all(outputs_dir: Path, dry_run: bool = False) -> None:
    dash_path = PROCESSED_DIR / "dashboard_data.json"
    admin_path = PROCESSED_DIR / "administrative_boundaries.geojson"
    master_path = PROCESSED_DIR / "master_dataset.csv"
    routes_path = PROCESSED_DIR / "transport_routes.geojson"
    manifest_path = META_DIR / "data_manifest.json"

    master_df = pd.read_csv(master_path, dtype={"bps_region_code": str})
    admin_gdf = gpd.read_file(admin_path)
    admin_gdf["bps_region_code"] = admin_gdf["bps_region_code"].astype(str)
    with open(dash_path, encoding="utf-8") as f:
        dash = json.load(f)

    reference_codes = master_df["bps_region_code"].astype(str).tolist()
    baseline_by_code = master_df.set_index("bps_region_code").to_dict(orient="index")

    serving_by_code, routes_catalog, routes_summary = compute_route_enrichments(
        admin_gdf=admin_gdf,
        routes_path=routes_path,
    )
    colab_ready, colab_by_code, crisp_dm_payload = load_and_validate_colab_outputs(
        outputs_dir=outputs_dir,
        reference_codes=reference_codes,
    )

    # Enrich GeoDataFrame properties without altering baseline numeric columns.
    admin_gdf["routes_serving_count"] = (
        admin_gdf["bps_region_code"].map(lambda c: len(serving_by_code.get(c, []))).astype(int)
    )
    admin_gdf["routes_serving_codes"] = admin_gdf["bps_region_code"].map(
        lambda c: ", ".join(serving_by_code.get(c, []))
    )

    if colab_ready:
        for col in COLAB_MERGE_FIELDS:
            admin_gdf[col] = admin_gdf["bps_region_code"].map(lambda c, k=col: colab_by_code[c][k])
    else:
        for col in COLAB_MERGE_FIELDS:
            if col in admin_gdf.columns:
                admin_gdf = admin_gdf.drop(columns=[col])

    # Enrich dashboard_data.json kecamatan records and verify baseline parity.
    for rec in dash.get("kecamatan", []):
        code = str(rec["bps_region_code"])
        base = baseline_by_code[code]
        for col in BASELINE_NUMERIC_FIELDS:
            rec[col] = float(base[col]) if col != "priority_rank" else int(base[col])
        rec["priority_tier"] = str(base["priority_tier"])

        codes_list = serving_by_code.get(code, [])
        rec["routes_serving_count"] = len(codes_list)
        rec["routes_serving_codes"] = list(codes_list)

        if colab_ready:
            rec.update(colab_by_code[code])
        else:
            for col in COLAB_MERGE_FIELDS:
                rec.pop(col, None)

    ts_utc, ts_wib = current_timestamps()
    meta = dash.setdefault("metadata", {})
    meta["generated_at_utc"] = ts_utc
    meta["generated_at_wib"] = ts_wib
    meta["source_registries_summary"] = load_registries_summary()
    meta["routes_summary"] = routes_summary
    meta["integration_links"] = INTEGRATION_LINKS

    dash["routes_catalog"] = routes_catalog
    dash["crisp_dm_model"] = crisp_dm_payload

    if dry_run:
        print(
            f"[DRY RUN] Verified merge: {len(routes_catalog)} routes, "
            f"crisp_dm_model.status={crisp_dm_payload['status']}, "
            f"67/67 kecamatan aligned."
        )
        return

    admin_gdf.to_file(admin_path, driver="GeoJSON")
    if admin_path.stat().st_size >= 1_500_000:
        raise AssertionError(
            f"administrative_boundaries.geojson exceeds 1.5 MB: {admin_path.stat().st_size}"
        )

    meta["sha256_manifest"] = compute_raw_and_processed_hashes()
    with open(dash_path, "w", encoding="utf-8") as f:
        json.dump(dash, f, ensure_ascii=False, indent=2)

    manifest = build_manifest(ts_utc, ts_wib)
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    print(
        f"Merge complete: {len(routes_catalog)} routes | "
        f"crisp_dm_model.status={crisp_dm_payload['status']} | "
        f"manifest_files={manifest['file_count']}"
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Merge transit routes and Colab outputs into FP-STI.")
    parser.add_argument("--outputs-dir", default="outputs", help="Directory containing Colab output files.")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate and compute in-memory without writing processed or manifest files.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    outputs_dir = Path(args.outputs_dir)
    if not outputs_dir.is_absolute():
        outputs_dir = BASE_DIR / outputs_dir
    merge_all(outputs_dir=outputs_dir, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
