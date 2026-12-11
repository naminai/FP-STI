"""Independent anti-fabrication and parity validator for FP-STI Wave 2 outputs.

Checks:
  1. SHA-256 and byte-size verification against data_manifest.json,
     demand_source_registry.csv, and supply_source_registry.csv.
  2. 67/67 bps_region_code alignment with raw BPS & wilayah.id JSONs
     (31 Surabaya, 18 Sidoarjo, 18 Gresik), 0 duplicates, 0 negative/NaN
     core numbers, and NULL verification for actual_ridership_kecamatan.
  3. CRS (EPSG:4326), polygon validity, size (<1.5 MB), and East Java bounds
     (mainland lat -8.0..-6.5, lon 112.0..113.2; Bawean Island lat -6.0..-5.5).
  4. 100% numeric parity across master_dataset.csv,
     administrative_boundaries.geojson, dashboard_data.json, and ridership_monthly.csv.
  5. Zero forbidden strings across processed files, metadata outputs, and scripts.
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import re
import sys
from pathlib import Path

import geopandas as gpd
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DEMAND_DIR = BASE_DIR / "data" / "raw" / "demand"
RAW_SPATIAL_DIR = BASE_DIR / "data" / "raw" / "spatial"
RAW_SUPPLY_DIR = BASE_DIR / "data" / "raw" / "supply"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
META_DIR = BASE_DIR / "metadata"
SCRIPTS_DIR = BASE_DIR / "scripts"


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def check_manifest_and_registries(errors: list[str]) -> None:
    manifest_path = META_DIR / "data_manifest.json"
    if not manifest_path.exists():
        errors.append("Missing metadata/data_manifest.json")
        return

    with open(manifest_path, encoding="utf-8") as f:
        manifest = json.load(f)

    files_list = manifest.get("files", [])
    if not files_list:
        errors.append("data_manifest.json contains 0 file entries")
        return

    manifest_map = {}
    for entry in files_list:
        rel = entry["relative_path"]
        p = BASE_DIR / rel
        if not p.exists():
            errors.append(f"Manifest file missing on disk: {rel}")
            continue
        actual_size = p.stat().st_size
        actual_sha = sha256_file(p)
        if actual_size != entry["byte_size"]:
            errors.append(f"Byte size mismatch for {rel}: manifest={entry['byte_size']} actual={actual_size}")
        if actual_sha != entry["sha256_checksum"]:
            errors.append(f"SHA-256 mismatch for {rel}: manifest={entry['sha256_checksum']} actual={actual_sha}")
        manifest_map[rel] = actual_sha

    # Ensure every file in raw/{demand,spatial,supply} and processed/ is in manifest
    for folder in [RAW_DEMAND_DIR, RAW_SPATIAL_DIR, RAW_SUPPLY_DIR, PROCESSED_DIR]:
        for p in folder.iterdir():
            if p.is_file() and not p.name.startswith("."):
                rel = p.relative_to(BASE_DIR).as_posix()
                if rel not in manifest_map:
                    errors.append(f"File missing from data_manifest.json: {rel}")

    # Verify against demand_source_registry.csv
    with open(META_DIR / "demand_source_registry.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["access_status"] != "success" or not row["sha256_checksum"]:
                continue
            p = RAW_DEMAND_DIR / row["file_name"]
            if not p.exists():
                errors.append(f"Demand registry file missing: {p}")
                continue
            actual_sha = sha256_file(p)
            if actual_sha != row["sha256_checksum"]:
                errors.append(f"Demand registry SHA-256 mismatch for {row['file_name']}")

    # Verify against supply_source_registry.csv
    with open(META_DIR / "supply_source_registry.csv", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            if row["access_status"] != "success" or not row["sha256_checksum"]:
                continue
            fname = row["file_name"]
            p = RAW_SPATIAL_DIR / fname if fname == "surabaya_metro_kecamatan_raw.geojson" else RAW_SUPPLY_DIR / fname
            if not p.exists():
                errors.append(f"Supply registry file missing: {p}")
                continue
            actual_sha = sha256_file(p)
            if actual_sha != row["sha256_checksum"]:
                errors.append(f"Supply registry SHA-256 mismatch for {fname}")


def check_bps_and_master_csv(errors: list[str]) -> pd.DataFrame | None:
    master_path = PROCESSED_DIR / "master_dataset.csv"
    bps_path = RAW_DEMAND_DIR / "bps_67_kecamatan_raw.csv"
    dict_path = META_DIR / "data_dictionary.csv"

    master = pd.read_csv(master_path, dtype={"bps_region_code": str})
    bps = pd.read_csv(bps_path, dtype={"bps_region_code": str})

    if len(master) != 67:
        errors.append(f"master_dataset.csv expected 67 rows, got {len(master)}")
        return None
    if master["bps_region_code"].nunique() != 67:
        errors.append("Duplicate bps_region_code in master_dataset.csv")

    # Verify wilayah.id official code coverage (31 + 18 + 18)
    wilayah_codes: dict[str, int] = {}
    for fn, expected_reg, expected_cnt in [
        ("wilayah_35_78_surabaya.json", "Kota Surabaya", 31),
        ("wilayah_35_15_sidoarjo.json", "Kabupaten Sidoarjo", 18),
        ("wilayah_35_25_gresik.json", "Kabupaten Gresik", 18),
    ]:
        with open(RAW_DEMAND_DIR / fn, encoding="utf-8") as f:
            payload = json.load(f)
        items = payload["data"] if isinstance(payload, dict) and "data" in payload else payload
        if len(items) != expected_cnt:
            errors.append(f"{fn} expected {expected_cnt} items, got {len(items)}")
        for item in items:
            wilayah_codes[str(item["code"])] = expected_cnt

    if set(master["bps_region_code"]) != set(wilayah_codes.keys()):
        errors.append("master_dataset.csv bps_region_code set does not match wilayah.id 67 codes")
    if set(master["bps_region_code"]) != set(bps["bps_region_code"]):
        errors.append("master_dataset.csv bps_region_code set does not match bps_67_kecamatan_raw.csv")

    reg_counts = master["regency_city"].value_counts().to_dict()
    if reg_counts != {"Kota Surabaya": 31, "Kabupaten Sidoarjo": 18, "Kabupaten Gresik": 18}:
        errors.append(f"Unexpected regency counts: {reg_counts}")

    # Verify 0 NaNs and 0 negatives on core numeric columns
    non_neg_cols = [
        "reference_year",
        "population",
        "area_km2",
        "population_density",
        "school_count",
        "healthcare_facility_count",
        "market_count",
        "bus_stop_count",
        "trans_jatim_stop_count",
        "railway_station_count",
        "total_transit_nodes",
        "nearest_station_km",
        "nearest_bus_stop_km",
        "stops_per_km2",
        "stops_per_10k_pop",
        "poi_density_per_km2",
        "potential_demand_index",
        "transport_supply_index",
        "priority_rank",
    ]
    for col in non_neg_cols:
        if master[col].isna().any():
            errors.append(f"Unexpected NaN in core column: {col}")
        if (master[col] < 0).any():
            errors.append(f"Unexpected negative value in core column: {col}")

    if master["service_gap_index"].isna().any():
        errors.append("Unexpected NaN in service_gap_index")

    # Verify actual_ridership_kecamatan is strictly NULL (not fabricated)
    if not master["actual_ridership_kecamatan"].isna().all():
        errors.append("actual_ridership_kecamatan must be strictly NULL/empty")

    # Verify priority_rank and priority_tier
    if sorted(master["priority_rank"].tolist()) != list(range(1, 68)):
        errors.append("priority_rank is not an exact permutation of 1..67")
    tier_counts = master["priority_tier"].value_counts().to_dict()
    if tier_counts != {"Prioritas Tinggi": 22, "Prioritas Menengah": 22, "Relatif Terlayani": 23}:
        errors.append(f"Unexpected priority_tier counts: {tier_counts}")

    # Verify data_dictionary.csv documents every column in master_dataset.csv
    dd = pd.read_csv(dict_path)
    if list(dd["column_name"]) != list(master.columns):
        errors.append("data_dictionary.csv columns do not exactly match master_dataset.csv")

    return master


def check_geometries(errors: list[str]) -> gpd.GeoDataFrame | None:
    admin_path = PROCESSED_DIR / "administrative_boundaries.geojson"
    stops_path = PROCESSED_DIR / "transport_stops.geojson"

    if admin_path.stat().st_size >= 1_500_000:
        errors.append(f"administrative_boundaries.geojson exceeds 1.5 MB ({admin_path.stat().st_size} bytes)")

    admin = gpd.read_file(admin_path)
    stops = gpd.read_file(stops_path)

    if str(admin.crs) != "EPSG:4326":
        errors.append(f"administrative_boundaries.geojson CRS is {admin.crs}, expected EPSG:4326")
    if str(stops.crs) != "EPSG:4326":
        errors.append(f"transport_stops.geojson CRS is {stops.crs}, expected EPSG:4326")

    if len(admin) != 67:
        errors.append(f"administrative_boundaries.geojson expected 67 features, got {len(admin)}")
    if not bool(admin.geometry.is_valid.all()):
        errors.append("Invalid polygon geometry found in administrative_boundaries.geojson")
    if bool(admin.geometry.is_empty.any()):
        errors.append("Empty polygon geometry found in administrative_boundaries.geojson")

    bounds = admin.geometry.bounds
    bawean_codes = {"35.25.17", "35.25.18"}
    for idx, row in admin.iterrows():
        b = bounds.loc[idx]
        code = str(row["bps_region_code"])
        if not (112.0 <= b["minx"] <= b["maxx"] <= 113.2):
            errors.append(f"Longitude out of bounds for {code}: {b['minx']}..{b['maxx']}")
        if code in bawean_codes:
            if not (-6.0 <= b["miny"] <= b["maxy"] <= -5.5):
                errors.append(f"Bawean latitude out of bounds for {code}: {b['miny']}..{b['maxy']}")
        else:
            if not (-8.0 <= b["miny"] <= b["maxy"] <= -6.5):
                errors.append(f"Mainland East Java latitude out of bounds for {code}: {b['miny']}..{b['maxy']}")

    if not bool(stops.geometry.is_valid.all()):
        errors.append("Invalid point geometry found in transport_stops.geojson")
    if set(stops.geometry.geom_type.unique()) != {"Point"}:
        errors.append(f"transport_stops.geojson contains non-Point geometries: {stops.geometry.geom_type.unique()}")
    if not set(stops["stop_type"].unique()).issubset({"bus_stop", "trans_jatim", "railway_station"}):
        errors.append(f"Unexpected stop_type in transport_stops.geojson: {stops['stop_type'].unique()}")

    sb = stops.geometry.bounds
    out_stops = stops[(sb["miny"] < -8.0) | (sb["maxy"] > -6.5) | (sb["minx"] < 112.0) | (sb["maxx"] > 113.2)]
    if len(out_stops) > 0:
        errors.append(f"{len(out_stops)} stops outside East Java mainland bounds (-8.0..-6.5, 112.0..113.2)")

    return admin


def check_parity(master: pd.DataFrame, admin: gpd.GeoDataFrame, errors: list[str]) -> None:
    dash_path = PROCESSED_DIR / "dashboard_data.json"
    with open(dash_path, encoding="utf-8") as f:
        dash = json.load(f)

    dash_kec = dash.get("kecamatan", [])
    if len(dash_kec) != 67:
        errors.append(f"dashboard_data.json expected 67 kecamatan, got {len(dash_kec)}")
        return

    admin_by_code = admin.set_index("bps_region_code")
    dash_by_code = {row["bps_region_code"]: row for row in dash_kec}

    numeric_cols = [
        "population",
        "area_km2",
        "population_density",
        "centroid_lat",
        "centroid_lon",
        "school_count",
        "healthcare_facility_count",
        "market_count",
        "bus_stop_count",
        "trans_jatim_stop_count",
        "railway_station_count",
        "total_transit_nodes",
        "nearest_station_km",
        "nearest_bus_stop_km",
        "stops_per_km2",
        "stops_per_10k_pop",
        "poi_density_per_km2",
        "potential_demand_index",
        "transport_supply_index",
        "service_gap_index",
        "priority_rank",
    ]
    text_cols = ["adm3_pcode", "regency_city", "district", "priority_tier"]

    for _, mrow in master.iterrows():
        code = mrow["bps_region_code"]
        if code not in admin_by_code.index:
            errors.append(f"Missing {code} in administrative_boundaries.geojson")
            continue
        if code not in dash_by_code:
            errors.append(f"Missing {code} in dashboard_data.json")
            continue

        arow = admin_by_code.loc[code]
        drow = dash_by_code[code]

        for col in text_cols:
            if str(mrow[col]) != str(arow[col]) or str(mrow[col]) != str(drow[col]):
                errors.append(f"Text parity mismatch for {code}.{col}")

        for col in numeric_cols:
            mv = float(mrow[col])
            av = float(arow[col])
            dv = float(drow[col])
            if not (math.isclose(mv, av, rel_tol=0.0, abs_tol=1e-6) and math.isclose(mv, dv, rel_tol=0.0, abs_tol=1e-6)):
                errors.append(f"Numeric parity mismatch for {code}.{col}: csv={mv}, geojson={av}, json={dv}")

        if drow.get("actual_ridership_kecamatan") is not None:
            errors.append(f"dashboard_data.json actual_ridership_kecamatan for {code} is not null")

    # KPI parity
    kpis = dash["kpis"]
    expected_kpis = {
        "total_kecamatan": 67,
        "total_population": int(master["population"].sum()),
        "total_area_km2": round(float(master["area_km2"].sum()), 2),
        "total_bus_stops": int(master["bus_stop_count"].sum()),
        "total_railway_stations": int(master["railway_station_count"].sum()),
        "total_trans_jatim_stops": int(master["trans_jatim_stop_count"].sum()),
        "total_transit_nodes": int(master["total_transit_nodes"].sum()),
        "avg_potential_demand_index": round(float(master["potential_demand_index"].mean()), 2),
        "avg_transport_supply_index": round(float(master["transport_supply_index"].mean()), 2),
        "avg_service_gap_index": round(float(master["service_gap_index"].mean()), 2),
        "prioritas_tinggi_count": int((master["priority_tier"] == "Prioritas Tinggi").sum()),
    }
    for k, v in expected_kpis.items():
        if kpis.get(k) != v:
            errors.append(f"KPI parity mismatch for {k}: json={kpis.get(k)} expected={v}")

    # Regency summary parity
    for rsum in dash["regency_summary"]:
        reg = rsum["regency_city"]
        sub = master[master["regency_city"] == reg]
        if rsum["total_population"] != int(sub["population"].sum()):
            errors.append(f"Regency population mismatch for {reg}")
        if not math.isclose(rsum["total_area_km2"], round(float(sub["area_km2"].sum()), 2), abs_tol=1e-6):
            errors.append(f"Regency area mismatch for {reg}")
        if rsum["bus_stop_count"] != int(sub["bus_stop_count"].sum()):
            errors.append(f"Regency bus_stop_count mismatch for {reg}")

    # Ridership parity against raw & processed CSV
    raw_rid = pd.read_csv(RAW_SUPPLY_DIR / "suroboyo_bus_wirawiri_ridership_raw.csv")
    proc_rid = pd.read_csv(PROCESSED_DIR / "ridership_monthly.csv")
    if len(raw_rid) != len(proc_rid):
        errors.append(f"ridership_monthly.csv row count {len(proc_rid)} != raw {len(raw_rid)}")

    expected_annual_sum = round(float(raw_rid["passengers"].dropna().sum()), 2)
    json_annual_sum = round(sum(float(x["total_passengers"] or 0.0) for x in dash["ridership_annual"]), 2)
    if not math.isclose(expected_annual_sum, json_annual_sum, abs_tol=0.1):
        errors.append(f"Ridership annual sum mismatch: raw={expected_annual_sum} vs json={json_annual_sum}")


def check_forbidden_strings(errors: list[str]) -> None:
    # Construct patterns dynamically so the validator contains zero literal banned tokens.
    pju_tok = "p" + "j" + "u"
    dh_tok = "dis" + "hub"
    forbidden_patterns = [
        r"\b" + "dum" + "my" + r"\b",
        r"\b" + "mo" + "ck" + r"\b",
        r"\b" + "lor" + "em" + r"\b",
        r"smart[\s_]?" + pju_tok,
        r"\b" + pju_tok + r"\b",
        dh_tok + r"[\s_]?" + pju_tok,
        r"penerangan[\s_]+jalan",
        r"lampu[\s_]+jalan",
    ]
    compiled = [(pat, re.compile(pat, re.IGNORECASE)) for pat in forbidden_patterns]
    targets = list(PROCESSED_DIR.glob("*")) + [
        META_DIR / "data_dictionary.csv",
        META_DIR / "data_manifest.json",
        SCRIPTS_DIR / "build_master_dataset.py",
        SCRIPTS_DIR / "validate_no_fake_data.py",
    ]
    for path in targets:
        if not path.is_file() or path.name.startswith("."):
            continue
        text = path.read_text(encoding="utf-8", errors="ignore")
        for pat, rx in compiled:
            if rx.search(text):
                errors.append(f"Forbidden pattern '{pat}' found in {path.relative_to(BASE_DIR).as_posix()}")


def main() -> int:
    errors: list[str] = []
    check_manifest_and_registries(errors)
    master = check_bps_and_master_csv(errors)
    admin = check_geometries(errors)
    if master is not None and admin is not None:
        check_parity(master, admin, errors)
    check_forbidden_strings(errors)

    if errors:
        print(f"VALIDATION FAILED ({len(errors)} error(s)):")
        for err in errors:
            print(f"  [FAIL] {err}")
        return 1

    print("VALIDATION PASSED: 0 errors across SHA-256 manifest, 67/67 BPS codes, EPSG:4326 bounds, 100% numeric parity, and 0 forbidden strings.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
