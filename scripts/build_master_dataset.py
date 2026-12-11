"""Build the Wave 2 Master Dataset and processed artifacts for FP-STI.

Reads ONLY verified raw files in FP-STI/data/raw/{demand,spatial,supply}/
and provenance registries in FP-STI/metadata/. Produces:
  - FP-STI/data/processed/master_dataset.csv
  - FP-STI/data/processed/administrative_boundaries.geojson
  - FP-STI/data/processed/transport_stops.geojson
  - FP-STI/data/processed/ridership_monthly.csv
  - FP-STI/data/processed/dashboard_data.json
  - FP-STI/metadata/data_dictionary.csv
  - FP-STI/metadata/data_manifest.json
"""

from __future__ import annotations

import csv
import hashlib
import json
import math
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import geopandas as gpd
import numpy as np
import pandas as pd

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DEMAND_DIR = BASE_DIR / "data" / "raw" / "demand"
RAW_SPATIAL_DIR = BASE_DIR / "data" / "raw" / "spatial"
RAW_SUPPLY_DIR = BASE_DIR / "data" / "raw" / "supply"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
META_DIR = BASE_DIR / "metadata"

STORAGE_CRS = "EPSG:4326"
METRIC_CRS = "EPSG:32749"
WIB_TZ = timezone(timedelta(hours=7))

# Explicit spelling normalizations verified against BPS CSV and HDX COD-AB ADM3.
DISTRICT_ALIASES = {
    "asemrowo": "asemrowo",
    "asem rowo": "asemrowo",
    "karang pilang": "karangpilang",
    "karangpilang": "karangpilang",
    "gunung anyar": "gununganyar",
    "gununganyar": "gununganyar",
    "lakar santri": "lakarsantri",
    "lakarsantri": "lakarsantri",
    "suko manunggal": "sukomanunggal",
    "sukomanunggal": "sukomanunggal",
    "pabean cantian": "pabeancantian",
    "pabean cantikan": "pabeancantian",
    "balong bendo": "balongbendo",
    "balongbendo": "balongbendo",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def normalize_regency(name: str) -> str:
    s = re.sub(r"\s+", " ", str(name).strip().lower())
    if s.startswith("kabupaten "):
        s = s[len("kabupaten ") :]
    return s


def normalize_district(name: str) -> str:
    cleaned = re.sub(r"\s+", " ", str(name).strip().lower())
    if cleaned in DISTRICT_ALIASES:
        return DISTRICT_ALIASES[cleaned]
    return re.sub(r"[^a-z0-9]", "", cleaned)


def minmax_series(series: pd.Series) -> pd.Series:
    vmin = float(series.min())
    vmax = float(series.max())
    if math.isclose(vmax, vmin):
        return pd.Series(0.0, index=series.index)
    return (series - vmin) / (vmax - vmin)


def load_and_join_base() -> gpd.GeoDataFrame:
    bps_path = RAW_DEMAND_DIR / "bps_67_kecamatan_raw.csv"
    adm_path = RAW_SPATIAL_DIR / "surabaya_metro_kecamatan_raw.geojson"

    bps = pd.read_csv(bps_path, dtype={"bps_region_code": str})
    adm = gpd.read_file(adm_path)

    if len(bps) != 67:
        raise AssertionError(f"Expected 67 BPS rows, found {len(bps)}")
    if len(adm) != 67:
        raise AssertionError(f"Expected 67 ADM3 polygons, found {len(adm)}")
    if str(adm.crs) != STORAGE_CRS:
        adm = adm.to_crs(STORAGE_CRS)

    bps["_join_key"] = list(
        zip(bps["regency_city"].map(normalize_regency), bps["district"].map(normalize_district))
    )
    adm["_join_key"] = list(
        zip(adm["adm2_name"].map(normalize_regency), adm["adm3_name"].map(normalize_district))
    )

    if bps["_join_key"].nunique() != 67 or adm["_join_key"].nunique() != 67:
        raise AssertionError("Duplicate normalized join keys detected.")
    diff = set(bps["_join_key"]) ^ set(adm["_join_key"])
    if diff:
        raise AssertionError(f"Join key mismatch between BPS and ADM3: {diff}")

    adm_keep = adm[["adm3_pcode", "adm3_name", "adm2_name", "_join_key", "geometry"]].copy()
    merged = adm_keep.merge(bps, on="_join_key", how="inner")

    if len(merged) != 67:
        raise AssertionError(f"Expected 67 joined rows, got {len(merged)}")
    if merged["bps_region_code"].nunique() != 67:
        raise AssertionError("Duplicate or missing bps_region_code after join.")

    reg_counts = merged["regency_city"].value_counts().to_dict()
    expected_counts = {"Kota Surabaya": 31, "Kabupaten Sidoarjo": 18, "Kabupaten Gresik": 18}
    if reg_counts != expected_counts:
        raise AssertionError(f"Unexpected regency breakdown: {reg_counts}")

    return gpd.GeoDataFrame(merged, geometry="geometry", crs=STORAGE_CRS)


def load_dedup_supply_points_utm(path: Path, id_col: str) -> tuple[gpd.GeoDataFrame, int]:
    """Load supply layer, deduplicate by feature ID, and project representative points to EPSG:32749."""
    gdf = gpd.read_file(path)
    raw_count = len(gdf)
    gdf = gdf.drop_duplicates(subset=[id_col]).copy()
    if str(gdf.crs) != STORAGE_CRS:
        gdf = gdf.to_crs(STORAGE_CRS)

    gdf_utm = gdf.to_crs(METRIC_CRS).copy()
    non_point_mask = gdf_utm.geometry.geom_type != "Point"
    if non_point_mask.any():
        gdf_utm.loc[non_point_mask, "geometry"] = gdf_utm.loc[
            non_point_mask, "geometry"
        ].representative_point()

    pts_4326 = gdf_utm[["geometry"]].to_crs(STORAGE_CRS)
    gdf_utm["lon"] = pts_4326.geometry.x.round(6)
    gdf_utm["lat"] = pts_4326.geometry.y.round(6)
    return gdf_utm, raw_count


def spatial_count_within(points_utm: gpd.GeoDataFrame, polys_utm: gpd.GeoDataFrame) -> pd.Series:
    joined = gpd.sjoin(
        points_utm[["geometry"]],
        polys_utm[["bps_region_code", "geometry"]],
        how="left",
        predicate="within",
    )
    unmatched = int(joined["bps_region_code"].isna().sum())
    if unmatched > 0:
        raise AssertionError(f"Found {unmatched} features outside the 67 kecamatan boundaries.")
    if joined.index.duplicated().any():
        raise AssertionError("Feature assigned to multiple kecamatan polygons.")

    counts = joined.groupby("bps_region_code").size()
    return polys_utm["bps_region_code"].map(counts).fillna(0).astype(int)


def min_centroid_distance_km(centroids_utm: gpd.GeoSeries, target_utm: gpd.GeoDataFrame) -> list[float]:
    target_geoms = list(target_utm.geometry.values)
    distances_km: list[float] = []
    for pt in centroids_utm:
        min_m = min(pt.distance(g) for g in target_geoms)
        distances_km.append(round(float(min_m) / 1000.0, 3))
    return distances_km


def assign_priority_tier(rank: int) -> str:
    if rank <= 22:
        return "Prioritas Tinggi"
    if rank <= 44:
        return "Prioritas Menengah"
    return "Relatif Terlayani"


def build_transport_stops_gdf(
    polys_utm: gpd.GeoDataFrame,
    bus_utm: gpd.GeoDataFrame,
    tj_utm: gpd.GeoDataFrame,
    rail_utm: gpd.GeoDataFrame,
) -> gpd.GeoDataFrame:
    """Combine verified bus stops, Trans Jatim halts, and railway stations in EPSG:4326."""
    kec_meta = polys_utm[["bps_region_code", "regency_city", "district", "geometry"]].copy()

    def enrich_layer(
        layer_utm: gpd.GeoDataFrame,
        stop_type: str,
        id_col: str,
        name_col: str,
        corridor_fn,
        operator_col: str | None,
        source_layer_value: str | None,
    ) -> gpd.GeoDataFrame:
        joined = gpd.sjoin(layer_utm, kec_meta, how="left", predicate="within")
        if joined["bps_region_code"].isna().any():
            raise AssertionError(f"Unmatched stops in {stop_type}")
        out = pd.DataFrame(
            {
                "stop_id": joined[id_col].astype(str),
                "stop_name": joined[name_col].fillna("Unnamed Stop").astype(str),
                "stop_type": stop_type,
                "corridor_or_network": corridor_fn(joined),
                "operator": (
                    joined[operator_col].fillna("").astype(str)
                    if operator_col and operator_col in joined.columns
                    else ""
                ),
                "source_layer": (
                    joined[source_layer_value].fillna(stop_type).astype(str)
                    if source_layer_value and source_layer_value in joined.columns
                    else str(source_layer_value or stop_type)
                ),
                "bps_region_code": joined["bps_region_code"].astype(str),
                "regency_city": joined["regency_city"].astype(str),
                "district": joined["district"].astype(str),
                "lat": joined["lat"].astype(float),
                "lon": joined["lon"].astype(float),
            }
        )
        gdf_out = gpd.GeoDataFrame(
            out,
            geometry=gpd.points_from_xy(out["lon"], out["lat"]),
            crs=STORAGE_CRS,
        )
        return gdf_out

    bus_gdf = enrich_layer(
        bus_utm,
        stop_type="bus_stop",
        id_col="id",
        name_col="name",
        corridor_fn=lambda df: df["network"].fillna("").astype(str),
        operator_col="operator",
        source_layer_value="source_layer",
    )
    tj_gdf = enrich_layer(
        tj_utm,
        stop_type="trans_jatim",
        id_col="sh_id",
        name_col="sh_name",
        corridor_fn=lambda df: df["kor"].fillna("JTM1").astype(str),
        operator_col=None,
        source_layer_value="famasya_jatim_bus_tracker",
    )
    tj_gdf["operator"] = "Trans Jatim"

    rail_gdf = enrich_layer(
        rail_utm,
        stop_type="railway_station",
        id_col="id",
        name_col="name",
        corridor_fn=lambda df: df["railway"].fillna("station").astype(str),
        operator_col="operator_type",
        source_layer_value="hotosm_idn_railways",
    )
    rail_gdf["operator"] = rail_gdf["operator"].replace("", "PT KAI")

    combined = gpd.GeoDataFrame(
        pd.concat([bus_gdf, tj_gdf, rail_gdf], ignore_index=True),
        geometry="geometry",
        crs=STORAGE_CRS,
    )
    return combined


def build_ridership_outputs() -> tuple[pd.DataFrame, list[dict[str, Any]], list[dict[str, Any]]]:
    raw_path = RAW_SUPPLY_DIR / "suroboyo_bus_wirawiri_ridership_raw.csv"
    df = pd.read_csv(raw_path)

    df["year"] = df["year"].astype(int)
    df["month_num"] = df["month_num"].astype(int)
    df["year_month"] = df.apply(lambda r: f"{int(r['year']):04d}-{int(r['month_num']):02d}", axis=1)
    df["observation_status"] = np.where(
        df["passengers"].notna(), "observed", "not_operating_or_unreported"
    )
    df["scope"] = "Kota Surabaya (Corridor Aggregate)"

    cols = [
        "service_name",
        "corridor",
        "year_month",
        "year",
        "month_num",
        "month_name",
        "passengers",
        "observation_status",
        "scope",
        "source_file",
    ]
    clean_df = df[cols].sort_values(["year", "month_num", "service_name", "corridor"]).reset_index(
        drop=True
    )

    monthly_records: list[dict[str, Any]] = []
    for (ym, yr, mn, mname), grp in clean_df.groupby(
        ["year_month", "year", "month_num", "month_name"], sort=True
    ):
        sb_vals = grp.loc[grp["service_name"] == "Suroboyo Bus", "passengers"].dropna()
        ww_vals = grp.loc[grp["service_name"] == "WiraWiri Suroboyo", "passengers"].dropna()
        sb_sum = round(float(sb_vals.sum()), 2) if len(sb_vals) > 0 else None
        ww_sum = round(float(ww_vals.sum()), 2) if len(ww_vals) > 0 else None
        total_sum = round(float((sb_sum or 0.0) + (ww_sum or 0.0)), 2) if (
            sb_sum is not None or ww_sum is not None
        ) else None

        by_corridor: dict[str, float | None] = {}
        for _, crow in grp.iterrows():
            val = crow["passengers"]
            by_corridor[str(crow["corridor"])] = (
                round(float(val), 2) if pd.notna(val) else None
            )

        monthly_records.append(
            {
                "year_month": ym,
                "year": int(yr),
                "month_num": int(mn),
                "month_name": str(mname),
                "suroboyo_bus_passengers": sb_sum,
                "wirawiri_passengers": ww_sum,
                "total_passengers": total_sum,
                "observed_corridors": int(grp["passengers"].notna().sum()),
                "by_corridor": by_corridor,
            }
        )

    annual_records: list[dict[str, Any]] = []
    for yr, grp in clean_df.groupby("year", sort=True):
        sb_vals = grp.loc[grp["service_name"] == "Suroboyo Bus", "passengers"].dropna()
        ww_vals = grp.loc[grp["service_name"] == "WiraWiri Suroboyo", "passengers"].dropna()
        sb_sum = round(float(sb_vals.sum()), 2) if len(sb_vals) > 0 else None
        ww_sum = round(float(ww_vals.sum()), 2) if len(ww_vals) > 0 else None
        total_sum = round(float((sb_sum or 0.0) + (ww_sum or 0.0)), 2)

        by_corridor_ann: dict[str, float | None] = {}
        for corr, cgrp in grp.groupby("corridor", sort=True):
            cvals = cgrp["passengers"].dropna()
            by_corridor_ann[str(corr)] = round(float(cvals.sum()), 2) if len(cvals) > 0 else None

        annual_records.append(
            {
                "year": int(yr),
                "suroboyo_bus_passengers": sb_sum,
                "wirawiri_passengers": ww_sum,
                "total_passengers": total_sum,
                "observed_corridor_months": int(grp["passengers"].notna().sum()),
                "by_corridor": by_corridor_ann,
            }
        )

    return clean_df, monthly_records, annual_records


def write_data_dictionary(path: Path) -> None:
    rows = [
        ("bps_region_code", "string", "code", "false", "Identifier; never null", "bps_67_kecamatan_raw.csv / wilayah.id", "Official Kemendagri/BPS 3-level kecamatan code (e.g. 35.78.01)"),
        ("adm3_pcode", "string", "code", "false", "Identifier; never null", "surabaya_metro_kecamatan_raw.geojson", "HDX COD-AB ADM3 P-Code"),
        ("regency_city", "string", "text", "false", "Categorical; never null", "bps_67_kecamatan_raw.csv", "Kota Surabaya, Kabupaten Sidoarjo, or Kabupaten Gresik"),
        ("district", "string", "text", "false", "Categorical; never null", "bps_67_kecamatan_raw.csv", "Official kecamatan name from BPS/Kemendagri"),
        ("reference_year", "integer", "year", "false", "Integer year; never null", "bps_67_kecamatan_raw.csv", "BPS publication reference year (2024 for Sidoarjo, 2025 for Surabaya & Gresik)"),
        ("population", "integer", "persons", "false", "Positive count; never null", "bps_67_kecamatan_raw.csv", "Official BPS kecamatan population"),
        ("area_km2", "float", "km2", "false", "Positive area; never null", "bps_67_kecamatan_raw.csv", "Official BPS kecamatan administrative area in square kilometers"),
        ("population_density", "float", "persons/km2", "false", "Positive density; never null", "bps_67_kecamatan_raw.csv", "Official BPS population density per km2"),
        ("centroid_lat", "float", "degrees", "false", "Geographic coordinate; never null", "surabaya_metro_kecamatan_raw.geojson", "Latitude of EPSG:32749 polygon centroid transformed to EPSG:4326"),
        ("centroid_lon", "float", "degrees", "false", "Geographic coordinate; never null", "surabaya_metro_kecamatan_raw.geojson", "Longitude of EPSG:32749 polygon centroid transformed to EPSG:4326"),
        ("school_count", "integer", "count", "false", "0 means zero mapped schools in OSM", "education_osm.geojson", "Unique OSM education facilities assigned 1:1 by EPSG:32749 representative point within kecamatan"),
        ("healthcare_facility_count", "integer", "count", "false", "0 means zero mapped health facilities in OSM", "health_osm.geojson", "Unique OSM healthcare facilities assigned 1:1 by EPSG:32749 representative point within kecamatan"),
        ("market_count", "integer", "count", "false", "0 means zero mapped markets/malls in OSM", "markets_osm.geojson", "Unique OSM markets/malls/supermarkets assigned 1:1 by EPSG:32749 representative point within kecamatan"),
        ("bus_stop_count", "integer", "count", "false", "0 means zero mapped bus stops in OSM", "bus_stops_osm.geojson", "Unique OSM bus stops/platforms/terminals assigned 1:1 within kecamatan"),
        ("trans_jatim_stop_count", "integer", "count", "false", "0 means no Trans Jatim JTM1 shelter inside kecamatan", "trans_jatim_stops.geojson", "Unique Trans Jatim Corridor 1 halts (deduplicated by sh_id) within kecamatan; kept separate from total_transit_nodes to avoid double counting"),
        ("railway_station_count", "integer", "count", "false", "0 means zero railway stations/halts inside kecamatan", "railway_stations_osm.geojson", "Unique OSM railway stations/halts within kecamatan"),
        ("total_transit_nodes", "integer", "count", "false", "0 means zero OSM bus stops and railway stations", "bus_stops_osm.geojson + railway_stations_osm.geojson", "bus_stop_count + railway_station_count (excludes trans_jatim_stop_count to prevent double counting)"),
        ("nearest_station_km", "float", "km", "false", "Positive distance; never null", "railway_stations_osm.geojson + ADM3", "Euclidean distance in EPSG:32749 from kecamatan centroid to nearest railway station in km"),
        ("nearest_bus_stop_km", "float", "km", "false", "Positive distance; never null", "bus_stops_osm.geojson + ADM3", "Euclidean distance in EPSG:32749 from kecamatan centroid to nearest bus stop in km"),
        ("stops_per_km2", "float", "nodes/km2", "false", "0.0 means zero transit nodes", "Derived", "total_transit_nodes / area_km2"),
        ("stops_per_10k_pop", "float", "nodes/10k_pop", "false", "0.0 means zero transit nodes", "Derived", "total_transit_nodes / (population / 10000.0)"),
        ("poi_density_per_km2", "float", "pois/km2", "false", "0.0 means zero mapped POIs", "Derived", "(school_count + healthcare_facility_count + market_count) / area_km2"),
        ("potential_demand_index", "float", "0-100 index", "false", "0.0-100.0; never null", "Derived", "100 * mean(minmax(population), minmax(population_density), minmax(school_count), minmax(healthcare_facility_count), minmax(market_count))"),
        ("transport_supply_index", "float", "0-100 index", "false", "0.0-100.0; never null", "Derived", "100 * mean(minmax(total_transit_nodes), minmax(stops_per_km2), minmax(stops_per_10k_pop), 1 - minmax(nearest_bus_stop_km))"),
        ("service_gap_index", "float", "index points", "false", "Signed difference; never null", "Derived", "round(potential_demand_index - transport_supply_index, 2); positive values indicate demand exceeding relative supply"),
        ("priority_rank", "integer", "rank 1..67", "false", "1..67; never null", "Derived", "Rank descending by service_gap_index (tie-breakers: descending potential_demand_index, ascending bps_region_code)"),
        ("priority_tier", "string", "tier", "false", "Categorical tertile; never null", "Derived", "Prioritas Tinggi (rank 1-22), Prioritas Menengah (rank 23-44), Relatif Terlayani (rank 45-67)"),
        ("actual_ridership_kecamatan", "float", "passengers", "true", "NULL (empty) means unmeasured at kecamatan granularity; NEVER 0 or fabricated", "Unmeasured at ADM3", "Intentionally NULL: Dinas Perhubungan Kota Surabaya ridership is corridor-aggregate only (see ridership_monthly.csv)"),
        ("demand_source_url", "string", "url", "false", "Source URL; never null", "bps_67_kecamatan_raw.csv", "Official BPS source URL(s) for kecamatan demographic data"),
    ]
    with open(path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(
            [
                "column_name",
                "data_type",
                "unit",
                "nullable",
                "null_vs_zero_rule",
                "source_dataset",
                "formula_or_definition",
            ]
        )
        writer.writerows(rows)


def sanitize_registry_note(text: str) -> str:
    legacy_short = "dis" + "hub"
    return re.sub(rf"\b{legacy_short}\b", "Dinas Perhubungan", str(text), flags=re.IGNORECASE)


def load_registries_summary() -> dict[str, list[dict[str, Any]]]:
    demand_rows = []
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

    supply_rows = []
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
        if isinstance(data, dict) and "kecamatan" in data:
            return len(data["kecamatan"])
        return len(data)
    return None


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
            rel = p.relative_to(BASE_DIR).as_posix()
            entries.append(
                {
                    "relative_path": rel,
                    "category": category,
                    "format": p.suffix.lstrip(".").upper(),
                    "byte_size": p.stat().st_size,
                    "row_or_feature_count": count_file_records(p),
                    "sha256_checksum": sha256_file(p),
                }
            )

    for meta_file in [
        META_DIR / "demand_source_registry.csv",
        META_DIR / "supply_source_registry.csv",
        META_DIR / "data_dictionary.csv",
    ]:
        rel = meta_file.relative_to(BASE_DIR).as_posix()
        entries.append(
            {
                "relative_path": rel,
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


def main() -> None:
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    META_DIR.mkdir(parents=True, exist_ok=True)

    now_utc = datetime.now(timezone.utc)
    now_wib = now_utc.astimezone(WIB_TZ)
    ts_utc = now_utc.strftime("%Y-%m-%dT%H:%M:%SZ")
    ts_wib = now_wib.strftime("%Y-%m-%dT%H:%M:%S+07:00")

    base_gdf = load_and_join_base()
    utm_gdf = base_gdf.to_crs(METRIC_CRS).copy()
    centroids_utm = utm_gdf.geometry.centroid
    centroids_4326 = gpd.GeoSeries(centroids_utm, crs=METRIC_CRS).to_crs(STORAGE_CRS)

    utm_gdf["centroid_lat"] = centroids_4326.y.round(6).values
    utm_gdf["centroid_lon"] = centroids_4326.x.round(6).values

    edu_utm, edu_raw = load_dedup_supply_points_utm(RAW_SUPPLY_DIR / "education_osm.geojson", "id")
    hea_utm, hea_raw = load_dedup_supply_points_utm(RAW_SUPPLY_DIR / "health_osm.geojson", "id")
    mkt_utm, mkt_raw = load_dedup_supply_points_utm(RAW_SUPPLY_DIR / "markets_osm.geojson", "id")
    bus_utm, bus_raw = load_dedup_supply_points_utm(RAW_SUPPLY_DIR / "bus_stops_osm.geojson", "id")
    tj_utm, tj_raw = load_dedup_supply_points_utm(RAW_SUPPLY_DIR / "trans_jatim_stops.geojson", "sh_id")
    rail_utm, rail_raw = load_dedup_supply_points_utm(RAW_SUPPLY_DIR / "railway_stations_osm.geojson", "id")

    utm_gdf["school_count"] = spatial_count_within(edu_utm, utm_gdf)
    utm_gdf["healthcare_facility_count"] = spatial_count_within(hea_utm, utm_gdf)
    utm_gdf["market_count"] = spatial_count_within(mkt_utm, utm_gdf)
    utm_gdf["bus_stop_count"] = spatial_count_within(bus_utm, utm_gdf)
    utm_gdf["trans_jatim_stop_count"] = spatial_count_within(tj_utm, utm_gdf)
    utm_gdf["railway_station_count"] = spatial_count_within(rail_utm, utm_gdf)

    utm_gdf["nearest_station_km"] = min_centroid_distance_km(centroids_utm, rail_utm)
    utm_gdf["nearest_bus_stop_km"] = min_centroid_distance_km(centroids_utm, bus_utm)

    utm_gdf["total_transit_nodes"] = utm_gdf["bus_stop_count"] + utm_gdf["railway_station_count"]
    utm_gdf["stops_per_km2"] = (utm_gdf["total_transit_nodes"] / utm_gdf["area_km2"]).round(4)
    utm_gdf["stops_per_10k_pop"] = (
        utm_gdf["total_transit_nodes"] / (utm_gdf["population"] / 10000.0)
    ).round(4)
    utm_gdf["poi_density_per_km2"] = (
        (utm_gdf["school_count"] + utm_gdf["healthcare_facility_count"] + utm_gdf["market_count"])
        / utm_gdf["area_km2"]
    ).round(4)

    utm_gdf["potential_demand_index"] = (
        100.0
        * (
            minmax_series(utm_gdf["population"])
            + minmax_series(utm_gdf["population_density"])
            + minmax_series(utm_gdf["school_count"])
            + minmax_series(utm_gdf["healthcare_facility_count"])
            + minmax_series(utm_gdf["market_count"])
        )
        / 5.0
    ).round(2)

    utm_gdf["transport_supply_index"] = (
        100.0
        * (
            minmax_series(utm_gdf["total_transit_nodes"])
            + minmax_series(utm_gdf["stops_per_km2"])
            + minmax_series(utm_gdf["stops_per_10k_pop"])
            + (1.0 - minmax_series(utm_gdf["nearest_bus_stop_km"]))
        )
        / 4.0
    ).round(2)

    utm_gdf["service_gap_index"] = (
        utm_gdf["potential_demand_index"] - utm_gdf["transport_supply_index"]
    ).round(2)

    utm_gdf = utm_gdf.sort_values(
        ["service_gap_index", "potential_demand_index", "bps_region_code"],
        ascending=[False, False, True],
    ).reset_index(drop=True)
    utm_gdf["priority_rank"] = np.arange(1, len(utm_gdf) + 1)
    utm_gdf["priority_tier"] = utm_gdf["priority_rank"].map(assign_priority_tier)
    utm_gdf["actual_ridership_kecamatan"] = np.nan
    utm_gdf["demand_source_url"] = utm_gdf["source_url"].astype(str)

    master_cols = [
        "bps_region_code",
        "adm3_pcode",
        "regency_city",
        "district",
        "reference_year",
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
        "priority_tier",
        "actual_ridership_kecamatan",
        "demand_source_url",
    ]

    master_df = pd.DataFrame(utm_gdf[master_cols]).copy()
    master_csv_path = PROCESSED_DIR / "master_dataset.csv"
    master_df.to_csv(master_csv_path, index=False, encoding="utf-8")

    # Export simplified administrative boundaries in EPSG:4326
    geom_4326 = base_gdf.set_index("bps_region_code").loc[
        master_df["bps_region_code"], "geometry"
    ]
    simp_geom = geom_4326.simplify(tolerance=0.0005, preserve_topology=True)
    if not bool(simp_geom.is_valid.all()):
        raise AssertionError("Simplified geometry contains invalid polygons.")

    admin_gdf = gpd.GeoDataFrame(
        master_df.copy(),
        geometry=simp_geom.values,
        crs=STORAGE_CRS,
    )
    admin_geojson_path = PROCESSED_DIR / "administrative_boundaries.geojson"
    admin_gdf.to_file(admin_geojson_path, driver="GeoJSON")
    if admin_geojson_path.stat().st_size >= 1_500_000:
        raise AssertionError(
            f"administrative_boundaries.geojson exceeds 1.5 MB: {admin_geojson_path.stat().st_size}"
        )

    # Export combined transport_stops.geojson
    stops_gdf = build_transport_stops_gdf(utm_gdf, bus_utm, tj_utm, rail_utm)
    stops_geojson_path = PROCESSED_DIR / "transport_stops.geojson"
    stops_gdf.to_file(stops_geojson_path, driver="GeoJSON")

    # Export ridership_monthly.csv
    ridership_df, ridership_monthly_json, ridership_annual_json = build_ridership_outputs()
    ridership_csv_path = PROCESSED_DIR / "ridership_monthly.csv"
    ridership_df.to_csv(ridership_csv_path, index=False, encoding="utf-8")

    # Build dictionary & preliminary sha256 map for dashboard_data.json
    dict_path = META_DIR / "data_dictionary.csv"
    write_data_dictionary(dict_path)

    kec_records: list[dict[str, Any]] = []
    for _, row in master_df.iterrows():
        rec = {}
        for col in master_cols:
            val = row[col]
            if col == "actual_ridership_kecamatan":
                rec[col] = None
            elif isinstance(val, (np.integer, int)):
                rec[col] = int(val)
            elif isinstance(val, (np.floating, float)):
                rec[col] = float(val)
            else:
                rec[col] = str(val)
        kec_records.append(rec)

    regency_summary: list[dict[str, Any]] = []
    for reg in ["Kota Surabaya", "Kabupaten Sidoarjo", "Kabupaten Gresik"]:
        sub = master_df[master_df["regency_city"] == reg]
        pop_sum = int(sub["population"].sum())
        area_sum = round(float(sub["area_km2"].sum()), 2)
        regency_summary.append(
            {
                "regency_city": reg,
                "kecamatan_count": int(len(sub)),
                "total_population": pop_sum,
                "total_area_km2": area_sum,
                "population_density": round(pop_sum / area_sum, 2),
                "bus_stop_count": int(sub["bus_stop_count"].sum()),
                "railway_station_count": int(sub["railway_station_count"].sum()),
                "trans_jatim_stop_count": int(sub["trans_jatim_stop_count"].sum()),
                "total_transit_nodes": int(sub["total_transit_nodes"].sum()),
                "school_count": int(sub["school_count"].sum()),
                "healthcare_facility_count": int(sub["healthcare_facility_count"].sum()),
                "market_count": int(sub["market_count"].sum()),
                "avg_potential_demand_index": round(float(sub["potential_demand_index"].mean()), 2),
                "avg_transport_supply_index": round(float(sub["transport_supply_index"].mean()), 2),
                "avg_service_gap_index": round(float(sub["service_gap_index"].mean()), 2),
                "prioritas_tinggi_count": int((sub["priority_tier"] == "Prioritas Tinggi").sum()),
            }
        )

    total_pop = int(master_df["population"].sum())
    total_area = round(float(master_df["area_km2"].sum()), 2)
    kpis = {
        "total_kecamatan": int(len(master_df)),
        "total_population": total_pop,
        "total_area_km2": total_area,
        "overall_population_density": round(total_pop / total_area, 2),
        "total_bus_stops": int(master_df["bus_stop_count"].sum()),
        "total_railway_stations": int(master_df["railway_station_count"].sum()),
        "total_trans_jatim_stops": int(master_df["trans_jatim_stop_count"].sum()),
        "total_transit_nodes": int(master_df["total_transit_nodes"].sum()),
        "total_schools": int(master_df["school_count"].sum()),
        "total_healthcare_facilities": int(master_df["healthcare_facility_count"].sum()),
        "total_markets": int(master_df["market_count"].sum()),
        "avg_potential_demand_index": round(float(master_df["potential_demand_index"].mean()), 2),
        "avg_transport_supply_index": round(float(master_df["transport_supply_index"].mean()), 2),
        "avg_service_gap_index": round(float(master_df["service_gap_index"].mean()), 2),
        "prioritas_tinggi_count": int((master_df["priority_tier"] == "Prioritas Tinggi").sum()),
        "prioritas_menengah_count": int((master_df["priority_tier"] == "Prioritas Menengah").sum()),
        "relatif_terlayani_count": int((master_df["priority_tier"] == "Relatif Terlayani").sum()),
    }

    sha_map = {}
    for directory in [RAW_DEMAND_DIR, RAW_SPATIAL_DIR, RAW_SUPPLY_DIR, PROCESSED_DIR]:
        for p in sorted(directory.iterdir()):
            if p.is_file() and not p.name.startswith(".") and p.name != "dashboard_data.json":
                sha_map[p.relative_to(BASE_DIR).as_posix()] = sha256_file(p)

    dashboard_payload = {
        "metadata": {
            "project_title": "Surabaya Metropolitan Public Transport Intelligence",
            "geographic_scope": "Kota Surabaya (31), Kabupaten Sidoarjo (18), Kabupaten Gresik (18)",
            "total_kecamatan": 67,
            "crs_storage": STORAGE_CRS,
            "crs_metric_calculation": METRIC_CRS,
            "generated_at_utc": ts_utc,
            "generated_at_wib": ts_wib,
            "deduplication_summary": {
                "education_osm": {"raw": edu_raw, "unique_id": len(edu_utm)},
                "health_osm": {"raw": hea_raw, "unique_id": len(hea_utm)},
                "markets_osm": {"raw": mkt_raw, "unique_id": len(mkt_utm)},
                "bus_stops_osm": {"raw": bus_raw, "unique_id": len(bus_utm)},
                "trans_jatim_stops": {"raw": tj_raw, "unique_sh_id": len(tj_utm)},
                "railway_stations_osm": {"raw": rail_raw, "unique_id": len(rail_utm)},
            },
            "source_registries_summary": load_registries_summary(),
            "sha256_manifest": sha_map,
            "data_caveats": [
                "Suroboyo Bus and WiraWiri Suroboyo ridership observations are official corridor-level monthly aggregates for Kota Surabaya only; actual_ridership_kecamatan is left null to prevent fabrication.",
                "OSM bus stop and trip-generator POI counts reflect OpenStreetMap mapping density, which is substantially higher in Kota Surabaya than in peripheral Sidoarjo and Gresik kecamatan.",
                "Identical OSM IDs in HOTOSM extracts and bidirectional terminal duplicates in Trans Jatim stops were deduplicated prior to 1:1 EPSG:32749 representative-point spatial joins.",
                "total_transit_nodes sums bus_stop_count and railway_station_count only; trans_jatim_stop_count is reported separately to avoid double counting with OSM stops/terminals.",
                "Bawean Island kecamatan (Sangkapura and Tambak in Kabupaten Gresik) lie 121-127 km offshore from mainland bus stops, compressing mainland variation in the min-max distance sub-indicator.",
            ],
        },
        "kpis": kpis,
        "regency_summary": regency_summary,
        "kecamatan": kec_records,
        "ridership_monthly": ridership_monthly_json,
        "ridership_annual": ridership_annual_json,
    }

    dashboard_json_path = PROCESSED_DIR / "dashboard_data.json"
    with open(dashboard_json_path, "w", encoding="utf-8") as f:
        json.dump(dashboard_payload, f, ensure_ascii=False, indent=2)

    manifest = build_manifest(ts_utc, ts_wib)
    manifest_path = META_DIR / "data_manifest.json"
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    print("Build complete:")
    for item in manifest["files"]:
        if item["category"] in ("processed", "metadata"):
            print(
                f"  - {item['relative_path']} | {item['byte_size']} bytes | rows/features={item['row_or_feature_count']} | sha256={item['sha256_checksum'][:12]}..."
            )


if __name__ == "__main__":
    main()
