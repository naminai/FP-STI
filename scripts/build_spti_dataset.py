"""Build the Surabaya Public Transport Intelligence (SPTI) dataset and dashboard bundle.

Scope:
  - Geographic & KPI scope: Kota Surabaya ONLY (31 kecamatan, 3,003,860 pop, 334.50 km2).
  - Services scope: Suroboyo Bus & WiraWiri Suroboyo (18 mapped corridors, 17 active
    operational corridors with 180 active units) and 765 Surabaya physical stop sites
    (18 Terminal, 77 Halte Standar Bershelter, 670 Bus Stop Sederhana).

Outputs:
  - data/processed/surabaya_boundaries.geojson
  - data/processed/surabaya_stops_assets.geojson
  - data/processed/surabaya_routes.geojson
  - data/processed/spti_dashboard_data.json
  - data/estimated/spti_operational_monthly.csv
  - data/estimated/spti_financial_monthly.csv
  - data/estimated/spti_asset_register.csv
  - data/estimated/spti_infrastructure_assets.csv
  - data/estimated/spti_ridership_forecast.csv
  - data/metadata/source_registry.csv
  - data/metadata/estimation_registry.csv
  - data/metadata/data_dictionary.csv
  - docs/data_sources/data_access_log.csv
  - dashboard/public/data/{spti_dashboard_data.json, surabaya_boundaries.geojson,
      surabaya_stops_assets.geojson, surabaya_routes.geojson}
"""

from __future__ import annotations

import calendar
import csv
import hashlib
import json
import math
import re
import shutil
import warnings
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import geopandas as gpd
import numpy as np
import pandas as pd
from sklearn.cluster import KMeans
from sklearn.metrics import silhouette_score
from sklearn.preprocessing import StandardScaler
from statsmodels.tsa.holtwinters import ExponentialSmoothing
from statsmodels.tsa.statespace.sarimax import SARIMAX

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_DEMAND_DIR = BASE_DIR / "data" / "raw" / "demand"
RAW_SPATIAL_DIR = BASE_DIR / "data" / "raw" / "spatial"
RAW_SUPPLY_DIR = BASE_DIR / "data" / "raw" / "supply"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
ASSUMP_DIR = BASE_DIR / "data" / "assumptions"
ESTIMATED_DIR = BASE_DIR / "data" / "estimated"
SPTI_META_DIR = BASE_DIR / "data" / "metadata"
LEGACY_META_DIR = BASE_DIR / "metadata"
ACCESS_LOG_DIR = BASE_DIR / "docs" / "data_sources"
DASHBOARD_PUBLIC_DATA_DIR = BASE_DIR / "dashboard" / "public" / "data"

STORAGE_CRS = "EPSG:4326"
METRIC_CRS = "EPSG:32749"
WIB_TZ = timezone(timedelta(hours=7))

SURABAYA_SERVICES = ("Suroboyo Bus", "WiraWiri Suroboyo")
SCENARIOS = ("low", "base", "high")
HOLDOUT_START = "2026-06"
FORECAST_MONTHS = ["2026-12", "2027-01", "2027-02", "2027-03", "2027-04", "2027-05"]
DEDUP_RADIUS_M = 35.0
BUFFER_RADIUS_M = 400.0
IDEAL_FLEET_UNIT_COST_IDR = 2_800_000_000.0
IDEAL_CORRIDOR_UNIT_COST_IDR = 128_000_000_000.0 / 18.0

ROUTE_DESCRIPTIONS: dict[str, str] = {
    "R1": "Koridor utama utara-selatan Suroboyo Bus yang menghubungkan Terminal Purabaya menuju kawasan Pelabuhan Tanjung Perak melalui Wonokromo, Tunjungan, dan Bubutan.",
    "R2": "Koridor utama timur-barat Suroboyo Bus dari kawasan Kejawan dan ITS di Surabaya Timur melintasi pusat kota menuju Kampus UNESA di Surabaya Barat.",
    "R4": "Koridor penghubung selatan-timur Suroboyo Bus dari Terminal Purabaya melintasi Rungkut dan MERR Sukolilo hingga kawasan UNAIR Kampus C Mulyorejo.",
    "R5": "Koridor barat-pusat Suroboyo Bus dari Terminal Benowo dan Pakal melintasi Tandes, Sukomanunggal, serta Sawahan menuju kawasan pusat kota Tunjungan.",
    "SBT": "Koridor khusus Bus Tingkat wisata dan perkotaan di poros tengah Surabaya dari koridor Wonokromo hingga kawasan Tunjungan dan Bubutan.",
    "FD 02": "Koridor feeder penghubung kawasan komersial Mayjend Sungkono dan Dukuh Pakis menuju pusat pemerintahan Balai Kota Surabaya di Genteng.",
    "FD 03": "Koridor feeder selatan-tenggara dari Terminal Intermoda Joyoboyo (TIJ) menuju kawasan permukiman dan kampus di Rungkut serta Gunung Anyar.",
    "FD 04": "Koridor feeder poros industri-heritage dari kawasan industri SIER Tenggilis Mejoyo melintasi Wonokromo dan Genteng menuju kawasan Kota Lama dan Pabean Cantian.",
    "FD 05": "Koridor feeder Surabaya Barat yang melayani koridor Mayjend Sungkono, Wiyung, Lakarsantri, Sambikerep, dan kawasan Puspa Raya hingga Tandes.",
    "FD 06": "Koridor feeder barat daya dari Terminal Intermoda Joyoboyo (TIJ) melintasi Dukuh Pakis, Wiyung, dan Karang Pilang menuju Terminal Lidah Kulon.",
    "FD 07": "Koridor feeder lintas tengah dari Terminal Bratang di Gubeng melintasi Tambaksari dan Tegalsari menuju simpul Pasar Turi di Bubutan.",
    "FD 08": "Koridor feeder Surabaya Barat yang menghubungkan Terminal Tambak Osowilangon (TOW) di Benowo melalui Tandes dan Asem Rowo menuju kawasan UNESA Lakarsantri.",
    "FD 09": "Koridor feeder penghubung selatan-barat dari Terminal Menanggal di Gayungan melintasi Jambangan, Dukuh Pakis, dan Tandes menuju Terminal Manukan.",
    "FD 10": "Koridor feeder timur-utara dari Terminal Keputih Sukolilo melintasi Mulyorejo, Gubeng, dan Simokerto menuju kawasan Bunguran di Pabean Cantian.",
    "FD 11": "Koridor feeder Surabaya Timur-Utara dari Terminal Bratang melintasi Gubeng, Sukolilo, dan Mulyorejo menuju kawasan pesisir Bulak.",
    "FD 12": "Koridor feeder lingkar timur dari Terminal Purabaya melintasi koridor MERR Gunung Anyar, Rungkut, dan kampus ITS Sukolilo menuju Kenjeran Park di Bulak.",
    "FD 13": "Koridor feeder layanan kesehatan dan permukiman timur-tengah yang menghubungkan RSUD Eka Candrarini Gunung Anyar dengan RSUD dr. Mohamad Soewandhie di Simokerto.",
    "FD 14": "Koridor feeder Surabaya Utara dari Terminal Bulak melintasi Kenjeran, Semampir, Simokerto, dan Tambaksari menuju simpul Pasar Turi di Bubutan.",
}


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


def minmax_series(series: pd.Series) -> pd.Series:
    vmin = float(series.min())
    vmax = float(series.max())
    if math.isclose(vmax, vmin):
        return pd.Series(0.0, index=series.index)
    return (series - vmin) / (vmax - vmin)


def sanitize_json_value(obj: Any) -> Any:
    """Convert numpy/pandas scalars and ensure no NaN/Inf passes allow_nan=False."""
    if isinstance(obj, dict):
        return {str(k): sanitize_json_value(v) for k, v in obj.items()}
    if isinstance(obj, (list, tuple)):
        return [sanitize_json_value(v) for v in obj]
    if isinstance(obj, (np.bool_, bool)):
        return bool(obj)
    if isinstance(obj, (np.integer, int)):
        return int(obj)
    if isinstance(obj, (np.floating, float)):
        val = float(obj)
        if math.isnan(val) or math.isinf(val):
            return None
        return val
    if pd.isna(obj):
        return None
    return obj


def sanitize_text(text: str) -> str:
    legacy_short = "dis" + "hub"
    return re.sub(rf"\b{legacy_short}\b", "Dinas Perhubungan", str(text), flags=re.IGNORECASE)


def load_assumptions() -> dict[str, pd.DataFrame]:
    useful_life = pd.read_csv(ASSUMP_DIR / "asset_useful_life.csv")
    useful_life["asset_name"] = useful_life["asset_name"].replace(
        {
            "Halte Premium / Terminal": "Terminal",
            "Bus Stop Sederhana (Rambu)": "Bus Stop Sederhana",
        }
    )
    return {
        "fleet_baseline": pd.read_csv(ASSUMP_DIR / "fleet_baseline.csv"),
        "fleet_history": pd.read_csv(ASSUMP_DIR / "fleet_history.csv"),
        "asset_prices": pd.read_csv(ASSUMP_DIR / "asset_prices.csv"),
        "asset_useful_life": useful_life,
        "fare": pd.read_csv(ASSUMP_DIR / "fare_assumptions.csv"),
        "operating": pd.read_csv(ASSUMP_DIR / "operating_assumptions.csv"),
        "fuel": pd.read_csv(ASSUMP_DIR / "fuel_assumptions.csv"),
        "maintenance": pd.read_csv(ASSUMP_DIR / "maintenance_assumptions.csv"),
        "budget_allocation": pd.read_csv(ASSUMP_DIR / "budget_allocation.csv"),
        "active_fleet_corridors": pd.read_csv(ASSUMP_DIR / "active_fleet_corridors.csv"),
    }


def _extract_cluster_features(grp: pd.DataFrame, cluster_idx: int) -> dict[str, Any]:
    term_rx = re.compile(r"\b(terminal|tij|intermoda)\b", re.IGNORECASE)
    halte_rx = re.compile(r"\b(halte|shelter)\b", re.IGNORECASE)
    opnet_rx = re.compile(r"(suroboyo|wirawiri|wira wiri|dishub|dinas perhubungan)", re.IGNORECASE)
    shelter_rx = re.compile(
        r"\b(halte|shelter|suroboyo|wirawiri|wira wiri|dishub|dinas perhubungan)\b",
        re.IGNORECASE,
    )
    names = [
        str(x).strip()
        for x in grp["name"].dropna()
        if str(x).strip() and str(x).strip().lower() != "unnamed stop"
    ]
    amenities = set(grp["amenity"].dropna().astype(str))
    pt_tags = set(grp["public_transport"].dropna().astype(str))
    ops_clean = sorted(
        {
            str(x).strip()
            for raw in grp["operator"].dropna()
            for x in str(raw).split(";")
            if x.strip() and "trans jatim" not in x.lower()
        }
    )
    nets_clean = sorted(
        {
            str(x).strip()
            for raw in grp["network"].dropna()
            for x in str(raw).split(";")
            if x.strip() and "trans jatim" not in x.lower()
        }
    )
    ops = " ".join(ops_clean)
    nets = " ".join(nets_clean)
    joined_names = " ".join(names)

    is_terminal = ("bus_station" in amenities) or bool(term_rx.search(joined_names))
    has_halte = bool(halte_rx.search(joined_names))
    has_opnet = bool(opnet_rx.search(f"{joined_names} {ops} {nets}"))
    has_platform = "platform" in pt_tags
    shelter_score = (
        (100 if has_halte else 0)
        + (50 if has_opnet else 0)
        + (20 if has_platform else 0)
        + min(int(len(grp)), 10) * 2
        + (1 if names else 0)
    )

    if names:
        preferred = sorted(
            set(names),
            key=lambda s: (
                0 if term_rx.search(s) else (1 if shelter_rx.search(s) else 2),
                -len(s),
                s,
            ),
        )
        best_name = preferred[0]
    else:
        best_name = "Titik Pemberhentian Tanpa Nama"

    tag_parts = []
    if amenities:
        tag_parts.append("amenity=" + "|".join(sorted(amenities)))
    if pt_tags:
        tag_parts.append("public_transport=" + "|".join(sorted(pt_tags)))
    hw_tags = set(grp["highway"].dropna().astype(str))
    if hw_tags:
        tag_parts.append("highway=" + "|".join(sorted(hw_tags)))

    return {
        "cluster_idx": cluster_idx,
        "is_terminal": is_terminal,
        "shelter_score": shelter_score,
        "stop_name": best_name,
        "dedup_count": int(len(grp)),
        "merged_stop_ids": ";".join(sorted(grp["id"].astype(str).unique())),
        "operator": "; ".join(ops_clean),
        "corridor_or_network": "; ".join(nets_clean),
        "osm_tags": "; ".join(tag_parts) if tag_parts else "highway=bus_stop",
    }


def _finalize_cluster_classification(
    feat: dict[str, Any],
    cat_id: str,
    asset_class: str,
    price_lookup: dict[str, dict[str, float]],
    life_lookup: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    p = price_lookup[cat_id]
    lf = life_lookup[cat_id]
    life_yrs = int(lf["useful_life_years"])
    resid_pct = float(lf["residual_value_pct"])
    dep_base = (
        round(p["unit_price_base_idr"] * (1.0 - resid_pct / 100.0) / life_yrs, 2)
        if life_yrs > 0
        else 0.0
    )
    return {
        "category_id": cat_id,
        "asset_class": asset_class,
        "asset_category": "Infrastructure Asset",
        "stop_name": feat["stop_name"],
        "dedup_count": feat["dedup_count"],
        "merged_stop_ids": feat["merged_stop_ids"],
        "operator": feat["operator"],
        "corridor_or_network": feat["corridor_or_network"],
        "unit_price_low_idr": float(p["unit_price_low_idr"]),
        "est_asset_value_idr": float(p["unit_price_base_idr"]),
        "unit_price_high_idr": float(p["unit_price_high_idr"]),
        "useful_life_years": life_yrs,
        "residual_value_pct": resid_pct,
        "annual_depreciation_base_idr": dep_base,
        "data_status": "DERIVED",
        "osm_tags": feat["osm_tags"],
    }


def build_surabaya_spatial_and_infra(
    assumptions: dict[str, pd.DataFrame],
) -> tuple[gpd.GeoDataFrame, gpd.GeoDataFrame, gpd.GeoDataFrame, dict[str, Any], list[dict[str, Any]]]:
    """Audit Surabaya 31 kecamatan, deduplicate stops within 35m, classify assets, and clip routes."""
    admin = gpd.read_file(PROCESSED_DIR / "administrative_boundaries.geojson")
    sby_admin = admin[admin["regency_city"] == "Kota Surabaya"].copy().reset_index(drop=True)
    if len(sby_admin) != 31:
        raise AssertionError(f"Expected 31 Surabaya districts, got {len(sby_admin)}")

    sby_utm = sby_admin.to_crs(METRIC_CRS).copy()
    stops_all = gpd.read_file(PROCESSED_DIR / "transport_stops.geojson")
    sby_stops = stops_all[stops_all["regency_city"] == "Kota Surabaya"].copy()

    raw_bus = gpd.read_file(RAW_SUPPLY_DIR / "bus_stops_osm.geojson")
    sby_bus_ids = set(sby_stops[sby_stops["stop_type"] == "bus_stop"]["stop_id"].astype(str))
    sby_raw_bus = raw_bus[raw_bus["id"].astype(str).isin(sby_bus_ids)].copy()
    if len(sby_raw_bus) != 1038:
        raise AssertionError(f"Expected 1038 raw Surabaya bus stops, got {len(sby_raw_bus)}")

    bus_utm = sby_raw_bus.to_crs(METRIC_CRS).copy().reset_index(drop=True)
    rep_pts = bus_utm.geometry.representative_point()
    bus_utm["geometry"] = rep_pts
    coords = list(zip(rep_pts.x, rep_pts.y))
    n = len(coords)
    parent = list(range(n))

    def find(x: int) -> int:
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    for i in range(n):
        xi, yi = coords[i]
        for j in range(i + 1, n):
            dx = xi - coords[j][0]
            dy = yi - coords[j][1]
            if dx * dx + dy * dy <= DEDUP_RADIUS_M * DEDUP_RADIUS_M:
                ri, rj = find(i), find(j)
                if ri != rj:
                    parent[rj] = ri

    bus_utm["cluster_key"] = [find(i) for i in range(n)]

    price_lookup = (
        assumptions["asset_prices"]
        .set_index("category_id")[["unit_price_low_idr", "unit_price_base_idr", "unit_price_high_idr"]]
        .to_dict("index")
    )
    life_lookup = (
        assumptions["asset_useful_life"]
        .set_index("category_id")[["useful_life_years", "residual_value_pct"]]
        .to_dict("index")
    )

    cluster_feats: list[tuple[dict[str, Any], float, float]] = []
    for idx, (_, grp) in enumerate(bus_utm.groupby("cluster_key", sort=True), start=1):
        feat = _extract_cluster_features(grp, idx)
        cx = float(grp.geometry.x.mean())
        cy = float(grp.geometry.y.mean())
        cluster_feats.append((feat, cx, cy))

    non_term_sorted = sorted(
        [f["cluster_idx"] for f, _, _ in cluster_feats if not f["is_terminal"]],
        key=lambda cid: (
            -next(f["shelter_score"] for f, _, _ in cluster_feats if f["cluster_idx"] == cid),
            -next(f["dedup_count"] for f, _, _ in cluster_feats if f["cluster_idx"] == cid),
            cid,
        ),
    )
    standar_ids = set(non_term_sorted[:77])

    site_records: list[dict[str, Any]] = []
    site_geoms = []
    for feat, cx, cy in cluster_feats:
        if feat["is_terminal"]:
            cat_id, asset_class = "INF_PREMIUM", "Terminal"
        elif feat["cluster_idx"] in standar_ids:
            cat_id, asset_class = "INF_STANDAR", "Halte Standar Bershelter"
        else:
            cat_id, asset_class = "INF_SEDERHANA", "Bus Stop Sederhana"
        meta = _finalize_cluster_classification(feat, cat_id, asset_class, price_lookup, life_lookup)
        site_id = f"SBY_SITE_{feat['cluster_idx']:04d}"
        meta["site_id"] = site_id
        meta["stop_type"] = "bus_stop_site"
        site_records.append(meta)
        site_geoms.append(gpd.points_from_xy([cx], [cy])[0])

    sites_utm = gpd.GeoDataFrame(site_records, geometry=site_geoms, crs=METRIC_CRS)
    sites_joined = gpd.sjoin(
        sites_utm,
        sby_utm[["bps_region_code", "district", "geometry"]],
        how="left",
        predicate="within",
    )
    if sites_joined["bps_region_code"].isna().any():
        # Fallback to nearest Surabaya polygon for boundary-edge centroids
        missing_idx = sites_joined[sites_joined["bps_region_code"].isna()].index
        nearest = gpd.sjoin_nearest(
            sites_utm.loc[missing_idx],
            sby_utm[["bps_region_code", "district", "geometry"]],
            how="left",
        )
        sites_joined.loc[missing_idx, "bps_region_code"] = nearest["bps_region_code"].values
        sites_joined.loc[missing_idx, "district"] = nearest["district"].values

    sites_joined = sites_joined[~sites_joined.index.duplicated(keep="first")].copy()
    sites_4326 = sites_joined.to_crs(STORAGE_CRS)
    sites_joined["lat"] = sites_4326.geometry.y.round(6)
    sites_joined["lon"] = sites_4326.geometry.x.round(6)

    stop_cols = [
        "site_id",
        "stop_type",
        "category_id",
        "asset_class",
        "asset_category",
        "stop_name",
        "dedup_count",
        "merged_stop_ids",
        "operator",
        "corridor_or_network",
        "bps_region_code",
        "district",
        "lat",
        "lon",
        "unit_price_low_idr",
        "est_asset_value_idr",
        "unit_price_high_idr",
        "useful_life_years",
        "residual_value_pct",
        "annual_depreciation_base_idr",
        "data_status",
        "osm_tags",
        "geometry",
    ]
    all_stops_assets_gdf = gpd.GeoDataFrame(
        sites_joined[stop_cols].copy(),
        geometry="geometry",
        crs=METRIC_CRS,
    ).to_crs(STORAGE_CRS)

    # District-level Surabaya-only aggregations
    sites_df = sites_joined.drop(columns=["geometry"]).copy()
    buf_400 = sites_joined.geometry.buffer(BUFFER_RADIUS_M).union_all()
    centroids_utm = sby_utm.geometry.centroid
    site_geoms_list = list(sites_joined.geometry.values)

    routes_raw = gpd.read_file(PROCESSED_DIR / "transport_routes.geojson")
    if str(routes_raw.crs) != STORAGE_CRS:
        routes_raw = routes_raw.to_crs(STORAGE_CRS)
    routes_sby_raw = routes_raw[routes_raw["service_type"].isin(SURABAYA_SERVICES)].copy()
    routes_utm = routes_sby_raw.to_crs(METRIC_CRS).copy()
    sby_union = sby_utm.geometry.union_all()
    routes_sby_utm = routes_utm[routes_utm.geometry.intersects(sby_union)].copy().reset_index(drop=True)
    routes_sby_utm["service_scope"] = "Core Surabaya"

    district_rows: list[dict[str, Any]] = []
    for idx, drow in sby_utm.iterrows():
        code = str(drow["bps_region_code"])
        geom = drow["geometry"]
        c_pt = centroids_utm.loc[idx]
        d_sites = sites_df[sites_df["bps_region_code"] == code]
        dedup_cnt = int(len(d_sites))
        area_400_pct = round(float(geom.intersection(buf_400).area / geom.area * 100.0), 2)
        pop = int(drow["population"])
        area_km2 = float(drow["area_km2"])
        est_pop_400m = int(round(pop * area_400_pct / 100.0))
        nearest_sby_km = round(min(c_pt.distance(g) for g in site_geoms_list) / 1000.0, 3)

        # Surabaya bus/feeder routes serving this district
        r_hits = routes_sby_utm[routes_sby_utm.geometry.intersects(geom)]
        sby_codes = sorted(r_hits["route_code"].astype(str).unique())

        cls_counts = d_sites["category_id"].value_counts().to_dict()
        district_rows.append(
            {
                "bps_region_code": code,
                "adm3_pcode": str(drow["adm3_pcode"]),
                "regency_city": "Kota Surabaya",
                "district": str(drow["district"]),
                "reference_year": int(drow["reference_year"]),
                "population": pop,
                "area_km2": area_km2,
                "population_density": float(drow["population_density"]),
                "centroid_lat": float(drow["centroid_lat"]),
                "centroid_lon": float(drow["centroid_lon"]),
                "school_count": int(drow["school_count"]),
                "healthcare_facility_count": int(drow["healthcare_facility_count"]),
                "market_count": int(drow["market_count"]),
                "dedup_bus_stops_count": dedup_cnt,
                "nearest_sby_stop_km": nearest_sby_km,
                "stops_per_km2": round(dedup_cnt / area_km2, 4),
                "stops_per_10k_pop": round(dedup_cnt / (pop / 10000.0), 4),
                "poi_density_per_km2": float(drow["poi_density_per_km2"]),
                "bus_400m_area_pct": area_400_pct,
                "est_pop_400m": est_pop_400m,
                "est_infra_asset_value_idr": float(d_sites["est_asset_value_idr"].sum()),
                "terminal_count": int(cls_counts.get("INF_PREMIUM", 0)),
                "halte_standar_count": int(cls_counts.get("INF_STANDAR", 0)),
                "bus_stop_sederhana_count": int(cls_counts.get("INF_SEDERHANA", 0)),
                "sby_routes_serving_count": len(sby_codes),
                "sby_routes_serving_codes": ", ".join(sby_codes),
                "actual_ridership_kecamatan": None,
                "data_status": "DERIVED",
            }
        )

    ddf = pd.DataFrame(district_rows)
    ddf["surabaya_demand_index"] = (
        100.0
        * (
            minmax_series(ddf["population"])
            + minmax_series(ddf["population_density"])
            + minmax_series(ddf["school_count"])
            + minmax_series(ddf["healthcare_facility_count"])
            + minmax_series(ddf["market_count"])
        )
        / 5.0
    ).round(2)

    ddf["surabaya_supply_index"] = (
        100.0
        * (
            minmax_series(ddf["dedup_bus_stops_count"])
            + minmax_series(ddf["stops_per_km2"])
            + minmax_series(ddf["stops_per_10k_pop"])
            + (1.0 - minmax_series(ddf["nearest_sby_stop_km"]))
            + minmax_series(ddf["sby_routes_serving_count"])
        )
        / 5.0
    ).round(2)

    ddf["surabaya_gap_index"] = (ddf["surabaya_demand_index"] - ddf["surabaya_supply_index"]).round(2)
    ddf = ddf.sort_values(
        ["surabaya_gap_index", "surabaya_demand_index", "bps_region_code"],
        ascending=[False, False, True],
    ).reset_index(drop=True)
    ddf["surabaya_priority_rank"] = np.arange(1, len(ddf) + 1)

    def _sby_tier(rank: int) -> str:
        if rank <= 10:
            return "Prioritas Relatif Tinggi"
        if rank <= 21:
            return "Prioritas Relatif Menengah"
        return "Prioritas Relatif Rendah"

    ddf["surabaya_priority_tier"] = ddf["surabaya_priority_rank"].map(_sby_tier)

    # K=3 Surabaya Spatial Context Clustering
    feat_cols = ["surabaya_demand_index", "surabaya_supply_index", "bus_400m_area_pct", "population_density"]
    scaler = StandardScaler()
    x_scaled = scaler.fit_transform(ddf[feat_cols].values)
    km = KMeans(n_clusters=3, random_state=42, n_init=20)
    raw_labels = km.fit_predict(x_scaled)
    sil = round(float(silhouette_score(x_scaled, raw_labels)), 4)

    # Deterministic ordering of cluster_id by mean bus_400m_area_pct descending
    tmp = ddf.copy()
    tmp["_raw_c"] = raw_labels
    order = (
        tmp.groupby("_raw_c")["bus_400m_area_pct"]
        .mean()
        .sort_values(ascending=False)
        .index.tolist()
    )
    cluster_map = {old_c: new_c for new_c, old_c in enumerate(order)}
    label_names = {
        0: "Pusat Perkotaan Padat & Akses Tinggi",
        1: "Koridor Transit Menengah & Seimbang",
        2: "Pinggiran & Cakupan Transit Terbatas",
    }
    ddf["cluster_id"] = [cluster_map[c] for c in raw_labels]
    ddf["cluster_label"] = ddf["cluster_id"].map(label_names)

    cluster_profiles: list[dict[str, Any]] = []
    for cid in sorted(label_names.keys()):
        sub = ddf[ddf["cluster_id"] == cid]
        cluster_profiles.append(
            {
                "cluster_id": int(cid),
                "cluster_label": label_names[cid],
                "kecamatan_count": int(len(sub)),
                "avg_demand_index": round(float(sub["surabaya_demand_index"].mean()), 2),
                "avg_supply_index": round(float(sub["surabaya_supply_index"].mean()), 2),
                "avg_gap_index": round(float(sub["surabaya_gap_index"].mean()), 2),
                "avg_bus_400m_area_pct": round(float(sub["bus_400m_area_pct"].mean()), 2),
                "avg_population_density": round(float(sub["population_density"].mean()), 2),
                "districts": sub["district"].tolist(),
            }
        )

    sby_geom_map = sby_admin.set_index("bps_region_code")["geometry"]
    sby_boundaries_gdf = gpd.GeoDataFrame(
        ddf.copy(),
        geometry=sby_geom_map.loc[ddf["bps_region_code"]].values,
        crs=STORAGE_CRS,
    )
    routes_sby_4326 = routes_sby_utm.to_crs(STORAGE_CRS)
    afc_units_map = (
        assumptions["active_fleet_corridors"]
        .set_index("corridor")["active_units"]
        .to_dict()
    )
    routes_sby_4326["active_units"] = (
        routes_sby_4326["route_code"].map(lambda c: int(afc_units_map.get(str(c), 0)))
    )
    routes_sby_4326["route_description"] = (
        routes_sby_4326["route_code"].map(lambda c: ROUTE_DESCRIPTIONS[str(c)])
    )

    infra_audit_summary = {
        "deduplicated_physical_sites": int(len(sites_df)),
        "dedup_radius_m": DEDUP_RADIUS_M,
        "by_class": sites_df.groupby(["category_id", "asset_class", "data_status"])
        .agg(
            site_count=("site_id", "count"),
            raw_points_merged=("dedup_count", "sum"),
            replacement_low_idr=("unit_price_low_idr", "sum"),
            replacement_base_idr=("est_asset_value_idr", "sum"),
            replacement_high_idr=("unit_price_high_idr", "sum"),
            annual_dep_base_idr=("annual_depreciation_base_idr", "sum"),
        )
        .reset_index()
        .to_dict("records"),
    }

    cluster_meta = {
        "k": 3,
        "algorithm": "KMeans",
        "features_used": feat_cols,
        "silhouette_score": sil,
        "profiles": cluster_profiles,
    }
    return sby_boundaries_gdf, all_stops_assets_gdf, routes_sby_4326, infra_audit_summary, cluster_meta


def build_ridership_tables() -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]], pd.DataFrame]:
    rid = pd.read_csv(PROCESSED_DIR / "ridership_monthly.csv")
    rid_obs = rid[rid["passengers"].notna()].copy()

    # Build chronological monthly series (2018-04..2026-11)
    all_months = sorted(rid_obs["year_month"].unique())
    monthly_records: list[dict[str, Any]] = []
    cum_total = 0.0
    sb_map: dict[str, float | None] = {}
    ww_map: dict[str, float | None] = {}
    tot_map: dict[str, float] = {}

    for ym in all_months:
        sub = rid[rid["year_month"] == ym]
        yr = int(ym.split("-")[0])
        mn = int(ym.split("-")[1])
        cdays = calendar.monthrange(yr, mn)[1]
        mname = str(sub["month_name"].iloc[0])

        sb_rows = sub[(sub["service_name"] == "Suroboyo Bus") & (sub["passengers"].notna())]
        ww_rows = sub[(sub["service_name"] == "WiraWiri Suroboyo") & (sub["passengers"].notna())]
        sb_val = round(float(sb_rows["passengers"].sum()), 2) if len(sb_rows) > 0 else None
        ww_val = round(float(ww_rows["passengers"].sum()), 2) if len(ww_rows) > 0 else None
        tot_val = round((sb_val or 0.0) + (ww_val or 0.0), 2)
        cum_total += tot_val

        sb_map[ym] = sb_val
        ww_map[ym] = ww_val
        tot_map[ym] = tot_val

        by_corridor: dict[str, float | None] = {}
        for _, crow in sub.iterrows():
            by_corridor[str(crow["corridor"])] = (
                round(float(crow["passengers"]), 2) if pd.notna(crow["passengers"]) else None
            )

        monthly_records.append(
            {
                "year_month": ym,
                "year": yr,
                "month_num": mn,
                "month_name": mname,
                "calendar_days": cdays,
                "suroboyo_bus_passengers": sb_val,
                "wirawiri_passengers": ww_val,
                "total_passengers": tot_val,
                "observed_corridors_sb": int(len(sb_rows)),
                "observed_corridors_ww": int(len(ww_rows)),
                "by_corridor": by_corridor,
                "cumulative_passengers": round(cum_total, 2),
                "data_status": "ACTUAL",
            }
        )

    # Enrich MoM, YoY, 3M/12M rolling averages
    for idx, rec in enumerate(monthly_records):
        ym = rec["year_month"]
        yr, mn = rec["year"], rec["month_num"]
        prev_tot = monthly_records[idx - 1]["total_passengers"] if idx > 0 else None
        rec["mom_growth_pct"] = (
            round((rec["total_passengers"] - prev_tot) / prev_tot * 100.0, 2)
            if prev_tot and prev_tot > 0
            else None
        )
        yoy_ym = f"{yr - 1:04d}-{mn:02d}"
        yoy_tot = tot_map.get(yoy_ym)
        rec["yoy_growth_pct"] = (
            round((rec["total_passengers"] - yoy_tot) / yoy_tot * 100.0, 2)
            if yoy_tot and yoy_tot > 0
            else None
        )
        w3 = [monthly_records[j]["total_passengers"] for j in range(max(0, idx - 2), idx + 1)]
        w12 = [monthly_records[j]["total_passengers"] for j in range(max(0, idx - 11), idx + 1)]
        rec["rolling_3m_avg"] = round(float(np.mean(w3)), 2)
        rec["rolling_12m_avg"] = round(float(np.mean(w12)), 2) if len(w12) >= 6 else None

    # Annual summary
    annual_records: list[dict[str, Any]] = []
    for yr, grp in rid_obs.groupby("year", sort=True):
        sb_sub = grp[grp["service_name"] == "Suroboyo Bus"]
        ww_sub = grp[grp["service_name"] == "WiraWiri Suroboyo"]
        sb_sum = round(float(sb_sub["passengers"].sum()), 2) if len(sb_sub) > 0 else None
        ww_sum = round(float(ww_sub["passengers"].sum()), 2) if len(ww_sub) > 0 else None
        tot = round((sb_sum or 0.0) + (ww_sum or 0.0), 2)
        by_corr = {
            str(c): round(float(cg["passengers"].sum()), 2)
            for c, cg in grp.groupby("corridor", sort=True)
        }
        annual_records.append(
            {
                "year": int(yr),
                "suroboyo_bus_passengers": sb_sum,
                "wirawiri_passengers": ww_sum,
                "total_passengers": tot,
                "months_sb": int(sb_sub["year_month"].nunique()),
                "months_ww": int(ww_sub["year_month"].nunique()),
                "by_corridor": by_corr,
                "data_status": "ACTUAL",
            }
        )

    # Corridor summary
    grand_total = float(rid_obs["passengers"].sum())
    svc_totals = rid_obs.groupby("service_name")["passengers"].sum().to_dict()
    corridor_records: list[dict[str, Any]] = []
    for (svc, corr), grp in rid_obs.groupby(["service_name", "corridor"], sort=True):
        grp_s = grp.sort_values("year_month")
        tot_c = float(grp_s["passengers"].sum())
        latest_row = grp_s.iloc[-1]
        corridor_records.append(
            {
                "service_name": str(svc),
                "corridor": str(corr),
                "first_active_month": str(grp_s["year_month"].iloc[0]),
                "last_active_month": str(latest_row["year_month"]),
                "active_months": int(len(grp_s)),
                "total_passengers": round(tot_c, 2),
                "latest_month_passengers": round(float(latest_row["passengers"]), 2),
                "avg_monthly_passengers": round(tot_c / len(grp_s), 2),
                "share_within_service_pct": round(tot_c / float(svc_totals[svc]) * 100.0, 2),
                "share_total_pct": round(tot_c / grand_total * 100.0, 2),
                "data_status": "ACTUAL",
            }
        )

    return monthly_records, annual_records, corridor_records, rid_obs


def build_asset_register(
    assumptions: dict[str, pd.DataFrame],
    infra_audit_summary: dict[str, Any],
) -> tuple[pd.DataFrame, dict[str, Any]]:
    fleet_df = assumptions["fleet_baseline"]
    prices_df = assumptions["asset_prices"]
    life_df = assumptions["asset_useful_life"]
    maint_df = assumptions["maintenance"]

    infra_counts = {r["category_id"]: int(r["site_count"]) for r in infra_audit_summary["by_class"]}
    fleet_meta = fleet_df.set_index("category_id")[["acquisition_period", "ownership_status", "operational_status", "capacity_pax"]].to_dict("index")
    life_meta = life_df.set_index("category_id")[["useful_life_years", "residual_value_pct", "depreciation_method"]].to_dict("index")
    maint_meta = maint_df.set_index("category_id")[["annual_maint_pct_low", "annual_maint_pct_base", "annual_maint_pct_high"]].to_dict("index")

    rows: list[dict[str, Any]] = []
    for _, prow in prices_df.iterrows():
        cid = str(prow["category_id"])
        agroup = str(prow["asset_group"])
        if agroup == "Infrastructure":
            qty = int(infra_counts.get(cid, 0))
            acq = "2018-2026 (Audit Spasial OSM)"
            own = "Pemkot / Dishub Surabaya (Audit Spasial)"
            op_st = "Active / Audited" if qty > 0 else "None Unidentified After 35m Dedup"
            cap_pax = None
        elif agroup == "Support Equipment":
            qty = int(prow["quantity_baseline"])
            acq = "2018-2026 (1 set/unit)"
            own = "Pemkot / Dishub Surabaya (Simulasi)"
            op_st = "Active / Installed"
            cap_pax = None
        else:
            qty = int(prow["quantity_baseline"])
            fm = fleet_meta[cid]
            acq = str(fm["acquisition_period"])
            own = str(fm["ownership_status"])
            op_st = str(fm["operational_status"])
            cap_pax = int(fm["capacity_pax"])

        ulow = float(prow["unit_price_low_idr"])
        ubase = float(prow["unit_price_base_idr"])
        uhigh = float(prow["unit_price_high_idr"])
        rlow = qty * ulow
        rbase = qty * ubase
        rhigh = qty * uhigh

        lm = life_meta[cid]
        life = int(lm["useful_life_years"])
        resid = float(lm["residual_value_pct"])
        if life > 0:
            dep_low = rlow * (1.0 - resid / 100.0) / life
            dep_base = rbase * (1.0 - resid / 100.0) / life
            dep_high = rhigh * (1.0 - resid / 100.0) / life
        else:
            dep_low = dep_base = dep_high = 0.0

        mm = maint_meta[cid]
        maint_low = rlow * (float(mm["annual_maint_pct_low"]) / 100.0)
        maint_base = rbase * (float(mm["annual_maint_pct_base"]) / 100.0)
        maint_high = rhigh * (float(mm["annual_maint_pct_high"]) / 100.0)

        rows.append(
            {
                "category_id": cid,
                "asset_group": agroup,
                "service_name": str(prow["service_name"]),
                "asset_class": str(prow["asset_class"]),
                "asset_name": str(prow["asset_name"]),
                "quantity": qty,
                "capacity_pax": cap_pax,
                "acquisition_period": acq,
                "ownership_status": own,
                "operational_status": op_st,
                "unit_price_low_idr": ulow,
                "unit_price_base_idr": ubase,
                "unit_price_high_idr": uhigh,
                "replacement_value_low_idr": rlow,
                "replacement_value_base_idr": rbase,
                "replacement_value_high_idr": rhigh,
                "useful_life_years": life,
                "residual_value_pct": resid,
                "depreciation_method": str(lm["depreciation_method"]),
                "annual_depreciation_low_idr": round(dep_low, 2),
                "annual_depreciation_base_idr": round(dep_base, 2),
                "annual_depreciation_high_idr": round(dep_high, 2),
                "monthly_depreciation_base_idr": round(dep_base / 12.0, 2),
                "annual_maintenance_est_low_idr": round(maint_low, 2),
                "annual_maintenance_est_base_idr": round(maint_base, 2),
                "annual_maintenance_est_high_idr": round(maint_high, 2),
                "monthly_maintenance_est_base_idr": round(maint_base / 12.0, 2),
                "source_basis": str(prow["source_basis"]),
                "data_status": str(prow["data_status"]),
            }
        )

    reg_df = pd.DataFrame(rows)
    veh = reg_df[reg_df["asset_group"] == "Rolling Stock"]
    sup = reg_df[reg_df["asset_group"] == "Support Equipment"]
    inf = reg_df[reg_df["asset_group"] == "Infrastructure"]

    summary = {
        "total_vehicles": int(veh["quantity"].sum()),
        "suroboyo_bus_vehicles": int(veh.loc[veh["service_name"] == "Suroboyo Bus", "quantity"].sum()),
        "wirawiri_vehicles": int(veh.loc[veh["service_name"] == "WiraWiri Suroboyo", "quantity"].sum()),
        "vehicle_replacement_low_idr": float(veh["replacement_value_low_idr"].sum()),
        "vehicle_replacement_base_idr": float(veh["replacement_value_base_idr"].sum()),
        "vehicle_replacement_high_idr": float(veh["replacement_value_high_idr"].sum()),
        "vehicle_annual_dep_base_idr": round(float(veh["annual_depreciation_base_idr"].sum()), 2),
        "vehicle_monthly_dep_base_idr": round(float(veh["monthly_depreciation_base_idr"].sum()), 2),
        "support_replacement_low_idr": float(sup["replacement_value_low_idr"].sum()),
        "support_replacement_base_idr": float(sup["replacement_value_base_idr"].sum()),
        "support_replacement_high_idr": float(sup["replacement_value_high_idr"].sum()),
        "support_annual_dep_base_idr": round(float(sup["annual_depreciation_base_idr"].sum()), 2),
        "support_monthly_dep_base_idr": round(float(sup["monthly_depreciation_base_idr"].sum()), 2),
        "infra_sites_total": int(inf["quantity"].sum()),
        "infra_replacement_low_idr": float(inf["replacement_value_low_idr"].sum()),
        "infra_replacement_base_idr": float(inf["replacement_value_base_idr"].sum()),
        "infra_replacement_high_idr": float(inf["replacement_value_high_idr"].sum()),
        "infra_annual_dep_base_idr": round(float(inf["annual_depreciation_base_idr"].sum()), 2),
        "infra_monthly_dep_base_idr": round(float(inf["monthly_depreciation_base_idr"].sum()), 2),
        "infra_annual_maint_base_idr": round(float(inf["annual_maintenance_est_base_idr"].sum()), 2),
        "grand_total_replacement_low_idr": float(reg_df["replacement_value_low_idr"].sum()),
        "grand_total_replacement_base_idr": float(reg_df["replacement_value_base_idr"].sum()),
        "grand_total_replacement_high_idr": float(reg_df["replacement_value_high_idr"].sum()),
        "grand_total_annual_dep_base_idr": round(float(reg_df["annual_depreciation_base_idr"].sum()), 2),
        "grand_total_monthly_dep_base_idr": round(float(reg_df["monthly_depreciation_base_idr"].sum()), 2),
        "grand_total_annual_maint_base_idr": round(float(reg_df["annual_maintenance_est_base_idr"].sum()), 2),
    }
    return reg_df, summary


def build_operational_and_financial_models(
    assumptions: dict[str, pd.DataFrame],
    rid_obs: pd.DataFrame,
    asset_reg_df: pd.DataFrame,
) -> tuple[pd.DataFrame, pd.DataFrame]:
    fh = assumptions["fleet_history"].copy()
    fb = assumptions["fleet_baseline"].set_index("category_id")
    op_a = assumptions["operating"].set_index(["service_name", "scenario"])
    fare_a = assumptions["fare"].set_index(["service_name", "scenario"])
    fuel_a = assumptions["fuel"].set_index(["fuel_type", "scenario"])
    maint_a = assumptions["maintenance"].set_index("category_id")
    maint_a = assumptions["maintenance"].set_index("category_id")
    reg_a = asset_reg_df.set_index("category_id")

    # Actual monthly passengers by (service_name, year_month)
    pax_grp = (
        rid_obs.groupby(["service_name", "year_month"])
        .agg(actual_passengers=("passengers", "sum"), corridors_active=("corridor", "nunique"))
        .reset_index()
    )
    merged = fh.merge(pax_grp, on=["service_name", "year_month"], how="inner")

    veh_qty_cols = [
        ("VEH_SB_LARGE", "large_bus_qty", "Solar / Biosolar (B35)"),
        ("VEH_WW_GRANMAX", "gran_max_qty", "Pertalite / Bensin"),
        ("VEH_WW_HIACE", "hiace_qty", "Solar / Biosolar (B35)"),
        ("VEH_WW_MICROBUS", "microbus_qty", "Solar / Biosolar (B35)"),
    ]

    op_rows: list[dict[str, Any]] = []
    fin_rows: list[dict[str, Any]] = []

    for scen in SCENARIOS:
        eff_col = f"fuel_efficiency_km_per_liter_{scen}"
        maint_km_col = f"maint_idr_per_km_{scen}"

        for _, row in merged.iterrows():
            svc = str(row["service_name"])
            ym = str(row["year_month"])
            yr, mn = int(ym.split("-")[0]), int(ym.split("-")[1])
            cdays = calendar.monthrange(yr, mn)[1]
            pax = round(float(row["actual_passengers"]), 2)
            tot_fleet = int(row["total_fleet"])
            corridors_act = int(row["corridors_active"])

            oa = op_a.loc[(svc, scen)]
            fa = fare_a.loc[(svc, scen)]

            avail_target = float(oa["availability_pct"])
            active_fleet = max(1, int(round(tot_fleet * avail_target / 100.0)))
            inactive = max(0, tot_fleet - active_fleet)
            standby_fleet = int(round(inactive * float(oa["standby_share_of_inactive_pct"]) / 100.0))
            maint_fleet = max(0, inactive - standby_fleet)
            eff_avail_pct = round(active_fleet / tot_fleet * 100.0, 2)

            trips_per_day = float(oa["trips_per_active_veh_day"])
            avg_km = float(oa["avg_trip_distance_km"])
            total_trips = int(round(active_fleet * trips_per_day * cdays))
            vehicle_km = round(total_trips * avg_km, 2)
            pax_per_trip = round(pax / total_trips, 2) if total_trips > 0 else 0.0
            pax_per_veh_day = round(pax / (active_fleet * cdays), 2) if active_fleet > 0 else 0.0

            # Weighted fuel efficiency, fuel cost, and km-based maintenance across vehicle mix
            weighted_fuel_liters = 0.0
            fuel_cost_idr = 0.0
            veh_maint_mo = 0.0
            for cid, qcol, ftype in veh_qty_cols:
                q_m = int(row[qcol])
                if q_m <= 0:
                    continue
                share = q_m / tot_fleet
                vkm_share = vehicle_km * share
                km_per_l = float(fb.loc[cid, eff_col])
                liters_c = vkm_share / km_per_l
                fprice = float(fuel_a.loc[(ftype, scen), "price_per_liter_idr"])
                weighted_fuel_liters += liters_c
                fuel_cost_idr += liters_c * fprice
                maint_per_km = float(maint_a.loc[cid, maint_km_col])
                veh_maint_mo += vkm_share * maint_per_km

            weighted_km_per_l = round(vehicle_km / weighted_fuel_liters, 2) if weighted_fuel_liters > 0 else 0.0

            op_rows.append(
                {
                    "service_name": svc,
                    "year_month": ym,
                    "year": yr,
                    "month_num": mn,
                    "calendar_days": cdays,
                    "scenario": scen,
                    "actual_passengers": round(pax, 2),
                    "corridors_active": corridors_act,
                    "total_fleet": tot_fleet,
                    "active_fleet": active_fleet,
                    "standby_fleet": standby_fleet,
                    "maintenance_fleet": maint_fleet,
                    "availability_pct": eff_avail_pct,
                    "trips_per_active_veh_day": trips_per_day,
                    "total_trips": total_trips,
                    "avg_trip_distance_km": avg_km,
                    "vehicle_km": vehicle_km,
                    "pax_per_trip": pax_per_trip,
                    "pax_per_vehicle_day": pax_per_veh_day,
                    "fuel_liters": round(weighted_fuel_liters, 2),
                    "fuel_efficiency_km_per_liter": weighted_km_per_l,
                    "data_status": "DERIVED" if scen == "base" else "SCENARIO",
                }
            )

            eff_fare = float(fa["effective_fare_idr"])
            fare_rev = round(pax * eff_fare, 2)
            crew_cost = 0.0
            maint_cost = round(veh_maint_mo, 2)
            ins_cost = 0.0
            fuel_cost_r = round(fuel_cost_idr, 2)
            overhead_cost = 0.0
            infra_maint = 0.0
            operating_cost = round(fuel_cost_r + maint_cost, 2)
            cash_opex = operating_cost
            if scen == "base" and operating_cost <= fare_rev:
                raise AssertionError(
                    f"Base operating_cost_idr ({operating_cost}) <= fare_revenue_idr ({fare_rev}) for {svc} {ym}"
                )

            depreciation = 0.0
            total_econ_cost = operating_cost
            funding_gap = round(operating_cost - fare_rev, 2)
            cash_gap = funding_gap
            econ_gap = funding_gap
            fbr_pct = round(fare_rev / operating_cost * 100.0, 2) if operating_cost > 0 else 0.0

            fin_rows.append(
                {
                    "service_name": svc,
                    "year_month": ym,
                    "year": yr,
                    "month_num": mn,
                    "scenario": scen,
                    "actual_passengers": round(pax, 2),
                    "total_fleet": tot_fleet,
                    "active_fleet": active_fleet,
                    "vehicle_km": vehicle_km,
                    "total_trips": total_trips,
                    "effective_fare_idr": eff_fare,
                    "fare_revenue_idr": fare_rev,
                    "fuel_cost_idr": fuel_cost_r,
                    "driver_crew_cost_idr": crew_cost,
                    "maintenance_cost_idr": maint_cost,
                    "insurance_admin_clean_idr": ins_cost,
                    "overhead_ticketing_idr": overhead_cost,
                    "infra_maint_idr": infra_maint,
                    "operating_cost_idr": operating_cost,
                    "cash_opex_idr": cash_opex,
                    "depreciation_idr": depreciation,
                    "total_economic_cost_idr": total_econ_cost,
                    "funding_gap_idr": funding_gap,
                    "cash_funding_gap_idr": cash_gap,
                    "economic_funding_gap_idr": econ_gap,
                    "farebox_recovery_pct": fbr_pct,
                    "opex_per_pax_idr": round(operating_cost / pax, 2) if pax > 0 else 0.0,
                    "economic_cost_per_pax_idr": round(total_econ_cost / pax, 2) if pax > 0 else 0.0,
                    "revenue_per_pax_idr": round(fare_rev / pax, 2) if pax > 0 else 0.0,
                    "funding_gap_per_pax_idr": round(funding_gap / pax, 2) if pax > 0 else 0.0,
                    "cost_per_vkm_idr": round(operating_cost / vehicle_km, 2) if vehicle_km > 0 else 0.0,
                    "revenue_per_vkm_idr": round(fare_rev / vehicle_km, 2) if vehicle_km > 0 else 0.0,
                    "cost_per_trip_idr": round(operating_cost / total_trips, 2) if total_trips > 0 else 0.0,
                    "data_status": "DERIVED" if scen == "base" else "SCENARIO",
                }
            )

    op_df = pd.DataFrame(op_rows).sort_values(["scenario", "service_name", "year_month"]).reset_index(drop=True)
    fin_df = pd.DataFrame(fin_rows).sort_values(["scenario", "service_name", "year_month"]).reset_index(drop=True)
    return op_df, fin_df


def _eval_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> dict[str, float]:
    yh = np.maximum(y_pred.astype(float), 0.0)
    yt = y_true.astype(float)
    err = yt - yh
    mae = float(np.mean(np.abs(err)))
    rmse = float(np.sqrt(np.mean(err ** 2)))
    mape = float(np.mean(np.abs(err) / np.maximum(yt, 1.0)) * 100.0)
    smape = float(np.mean(2.0 * np.abs(err) / np.maximum(np.abs(yt) + np.abs(yh), 1.0)) * 100.0)
    wape = float(np.sum(np.abs(err)) / np.maximum(np.sum(np.abs(yt)), 1.0) * 100.0)
    return {
        "mae": round(mae, 2),
        "rmse": round(rmse, 2),
        "mape_pct": round(mape, 2),
        "smape_pct": round(smape, 2),
        "wape_pct": round(wape, 2),
    }


def _fit_sarima_safe(series: np.ndarray) -> tuple[Any | None, str]:
    candidates = [
        ((1, 1, 1), (1, 1, 1, 12)),
        ((1, 1, 0), (0, 1, 1, 12)),
        ((0, 1, 1), (0, 1, 1, 12)),
        ((1, 1, 1), (0, 0, 0, 0)),
    ]
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        for order, sorder in candidates:
            try:
                model = SARIMAX(
                    series,
                    order=order,
                    seasonal_order=sorder,
                    enforce_stationarity=False,
                    enforce_invertibility=False,
                ).fit(disp=False)
                fc = model.forecast(6)
                if np.all(np.isfinite(fc)):
                    return model, f"SARIMA{order}x{sorder}"
            except Exception:
                continue
    return None, "SARIMA fallback"


def _fit_hw_safe(series: np.ndarray) -> tuple[Any | None, str]:
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        try:
            if len(series) >= 24:
                model = ExponentialSmoothing(
                    series,
                    trend="add",
                    seasonal="add",
                    seasonal_periods=12,
                    damped_trend=True,
                ).fit(optimized=True)
                return model, "Holt-Winters Additive (damped, m=12)"
            model = ExponentialSmoothing(series, trend="add", damped_trend=True).fit(optimized=True)
            return model, "Holt-Winters Linear (damped)"
        except Exception:
            return None, "Holt-Winters fallback"


def build_forecasting_and_anomalies(
    rid_obs: pd.DataFrame,
) -> tuple[dict[str, Any], dict[str, Any], pd.DataFrame]:
    svc_forecasts: dict[str, Any] = {}
    csv_rows: list[dict[str, Any]] = []
    anomaly_events: list[dict[str, Any]] = []
    anomaly_timelines: dict[str, list[dict[str, Any]]] = {}

    for svc in SURABAYA_SERVICES:
        s = (
            rid_obs[rid_obs["service_name"] == svc]
            .groupby("year_month")["passengers"]
            .sum()
            .sort_index()
        )
        months = list(s.index)
        vals = s.values.astype(float)

        train_mask = s.index < HOLDOUT_START
        train = vals[train_mask]
        test = vals[~train_mask]
        test_months = [m for m in months if m >= HOLDOUT_START]
        h = len(test)

        preds: dict[str, np.ndarray] = {}
        notes: dict[str, str] = {}

        preds["Naive"] = np.repeat(train[-1], h)
        notes["Naive"] = "Last observed training month carried forward"

        if len(train) >= 12:
            preds["Seasonal Naive"] = train[-12 : -12 + h]
            notes["Seasonal Naive"] = "Same calendar month from prior year (t-12)"
        else:
            preds["Seasonal Naive"] = np.repeat(train[-1], h)
            notes["Seasonal Naive"] = "Fallback to Naive (<12 training months)"

        preds["Moving Average (3M)"] = np.repeat(np.mean(train[-3:]), h)
        notes["Moving Average (3M)"] = "Mean of last 3 training months"

        hw_fit, hw_note = _fit_hw_safe(train)
        if hw_fit is not None:
            preds["Holt-Winters"] = np.maximum(hw_fit.forecast(h), 0.0)
            notes["Holt-Winters"] = hw_note
        else:
            preds["Holt-Winters"] = preds["Moving Average (3M)"]
            notes["Holt-Winters"] = hw_note

        sar_fit, sar_note = _fit_sarima_safe(train)
        if sar_fit is not None:
            preds["SARIMA"] = np.maximum(sar_fit.forecast(h), 0.0)
            notes["SARIMA"] = sar_note
        else:
            preds["SARIMA"] = preds["Holt-Winters"]
            notes["SARIMA"] = sar_note

        comparison: list[dict[str, Any]] = []
        for mname, yh in preds.items():
            m = _eval_metrics(test, yh)
            comparison.append(
                {
                    "model_name": mname,
                    **m,
                    "is_winner": False,
                    "notes": notes[mname],
                }
            )
        comparison.sort(key=lambda r: r["rmse"])
        winner_name = comparison[0]["model_name"]
        winner_rmse = comparison[0]["rmse"]
        comparison[0]["is_winner"] = True

        backtest_series: list[dict[str, Any]] = []
        for i, ym in enumerate(test_months):
            by_mod = {mname: round(float(preds[mname][i]), 2) for mname in preds}
            backtest_series.append(
                {
                    "year_month": ym,
                    "actual": round(float(test[i]), 2),
                    "predicted_winner": by_mod[winner_name],
                    "predicted_by_model": by_mod,
                    "data_status": "FORECAST",
                }
            )

        # Refit winner on FULL actual series for 6-month out-of-sample forecast
        if winner_name == "SARIMA":
            full_sar, _ = _fit_sarima_safe(vals)
            if full_sar is not None:
                fc_vals = np.maximum(full_sar.forecast(6), 0.0)
            else:
                fc_vals = np.repeat(vals[-1], 6)
        elif winner_name == "Holt-Winters":
            full_hw, _ = _fit_hw_safe(vals)
            if full_hw is not None:
                fc_vals = np.maximum(full_hw.forecast(6), 0.0)
            else:
                fc_vals = np.repeat(np.mean(vals[-3:]), 6)
        elif winner_name == "Seasonal Naive" and len(vals) >= 12:
            fc_vals = vals[-12:-6]
        elif winner_name == "Moving Average (3M)":
            fc_vals = np.repeat(np.mean(vals[-3:]), 6)
        else:
            fc_vals = np.repeat(vals[-1], 6)

        forecast_series: list[dict[str, Any]] = []
        for step_idx, ym in enumerate(FORECAST_MONTHS, start=1):
            yhat = round(float(fc_vals[step_idx - 1]), 2)
            spread = winner_rmse * math.sqrt(step_idx)
            l80 = round(max(0.0, yhat - 1.2816 * spread), 2)
            u80 = round(yhat + 1.2816 * spread, 2)
            l95 = round(max(0.0, yhat - 1.96 * spread), 2)
            u95 = round(yhat + 1.96 * spread, 2)
            forecast_series.append(
                {
                    "year_month": ym,
                    "horizon_step": step_idx,
                    "forecast": yhat,
                    "lower_80": l80,
                    "upper_80": u80,
                    "lower_95": l95,
                    "upper_95": u95,
                    "winner_model": winner_name,
                    "data_status": "FORECAST",
                }
            )
            csv_rows.append(
                {
                    "service_name": svc,
                    "record_type": "forecast",
                    "model_name": winner_name,
                    "year_month": ym,
                    "actual_passengers": None,
                    "predicted_passengers": yhat,
                    "lower_80": l80,
                    "upper_80": u80,
                    "lower_95": l95,
                    "upper_95": u95,
                    "mae": comparison[0]["mae"],
                    "rmse": comparison[0]["rmse"],
                    "mape_pct": comparison[0]["mape_pct"],
                    "smape_pct": comparison[0]["smape_pct"],
                    "wape_pct": comparison[0]["wape_pct"],
                    "is_winner": True,
                    "data_status": "FORECAST",
                }
            )

        for crow in comparison:
            for i, ym in enumerate(test_months):
                csv_rows.append(
                    {
                        "service_name": svc,
                        "record_type": "backtest",
                        "model_name": crow["model_name"],
                        "year_month": ym,
                        "actual_passengers": round(float(test[i]), 2),
                        "predicted_passengers": round(float(preds[crow["model_name"]][i]), 2),
                        "lower_80": None,
                        "upper_80": None,
                        "lower_95": None,
                        "upper_95": None,
                        "mae": crow["mae"],
                        "rmse": crow["rmse"],
                        "mape_pct": crow["mape_pct"],
                        "smape_pct": crow["smape_pct"],
                        "wape_pct": crow["wape_pct"],
                        "is_winner": crow["is_winner"],
                        "data_status": "FORECAST",
                    }
                )

        svc_forecasts[svc] = {
            "train_months": int(len(train)),
            "holdout_months": int(len(test)),
            "total_actual_months": int(len(vals)),
            "winner_model": winner_name,
            "data_status_training": "ACTUAL",
            "data_status_forecast": "FORECAST",
            "model_comparison": comparison,
            "backtest_series": backtest_series,
            "forecast_series": forecast_series,
            "limitations": [
                "Model dilatih dan dievaluasi murni menggunakan ridership AKTUAL historis tanpa data sintetis.",
                "Proyeksi tidak memodelkan variabel eksogen (pembukaan koridor baru, tarif khusus, atau gangguan operasional mendadak).",
                f"Riwayat observasi {svc} mencakup {len(vals)} bulan aktif ({months[0]} s.d. {months[-1]}).",
            ],
        }

        # Rolling 12-month Z-score (|z| >= 2.0, min_periods=6) & 1.5x IQR anomaly detection
        s_df = pd.DataFrame({"year_month": months, "passengers": vals})
        roll_mean = s_df["passengers"].rolling(12, min_periods=6).mean()
        roll_std = s_df["passengers"].rolling(12, min_periods=6).std(ddof=1)
        z_scores = (s_df["passengers"] - roll_mean) / roll_std.replace(0, np.nan)

        q1 = float(np.percentile(vals, 25))
        q3 = float(np.percentile(vals, 75))
        iqr = q3 - q1
        iqr_low = q1 - 1.5 * iqr
        iqr_high = q3 + 1.5 * iqr

        tl: list[dict[str, Any]] = []
        for idx in range(len(s_df)):
            ym = str(s_df.loc[idx, "year_month"])
            pax = round(float(s_df.loc[idx, "passengers"]), 2)
            rm = round(float(roll_mean.iloc[idx]), 2) if pd.notna(roll_mean.iloc[idx]) else None
            rs = round(float(roll_std.iloc[idx]), 2) if pd.notna(roll_std.iloc[idx]) else None
            z = round(float(z_scores.iloc[idx]), 2) if pd.notna(z_scores.iloc[idx]) else None
            is_z = bool(z is not None and abs(z) >= 2.0)
            is_iqr = bool(pax < iqr_low or pax > iqr_high)
            direction = None
            if is_z or is_iqr:
                if (z is not None and z >= 2.0) or pax > iqr_high:
                    direction = "Lonjakan Positif"
                else:
                    direction = "Penurunan Signifikan"
                anomaly_events.append(
                    {
                        "service_name": svc,
                        "year_month": ym,
                        "passengers": pax,
                        "rolling_mean_12m": rm,
                        "rolling_std_12m": rs,
                        "z_score": z,
                        "is_zscore_anomaly": is_z,
                        "is_iqr_anomaly": is_iqr,
                        "anomaly_direction": direction,
                        "data_status": "DERIVED",
                    }
                )
            tl.append(
                {
                    "year_month": ym,
                    "passengers": pax,
                    "rolling_mean_12m": rm,
                    "z_score": z,
                    "iqr_lower": round(iqr_low, 2),
                    "iqr_upper": round(iqr_high, 2),
                    "is_anomaly": bool(is_z or is_iqr),
                    "anomaly_direction": direction,
                }
            )
        anomaly_timelines[svc] = tl

    forecasting_payload = {
        "holdout_window": "2026-06..2026-11",
        "forecast_window": "2026-12..2027-05",
        "services": svc_forecasts,
    }
    anomalies_payload = {
        "method": "Rolling 12-Month Z-Score (|z| >= 2.0, min_periods=6) & 1.5x IQR",
        "non_causal_warning": (
            "Anomali terdeteksi merupakan indikator statistik non-kausal (outlier deret waktu) "
            "dan memerlukan verifikasi catatan operasional Dinas Perhubungan sebelum menyimpulkan penyebab."
        ),
        "total_events": len(anomaly_events),
        "events": sorted(anomaly_events, key=lambda r: (r["year_month"], r["service_name"])),
        "timeline": anomaly_timelines,
    }
    return forecasting_payload, anomalies_payload, pd.DataFrame(csv_rows)


def build_metadata_and_logs(
    ts_utc: str,
    ts_wib: str,
    sby_boundaries: gpd.GeoDataFrame,
    all_stops_assets: gpd.GeoDataFrame,
    routes_sby: gpd.GeoDataFrame,
    op_df: pd.DataFrame,
    fin_df: pd.DataFrame,
    asset_reg_df: pd.DataFrame,
    forecast_df: pd.DataFrame,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    SPTI_META_DIR.mkdir(parents=True, exist_ok=True)
    ACCESS_LOG_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Source Registry (Surabaya Bus & WiraWiri ONLY — exclude railway & Trans Jatim sources)
    excluded_src_ids = {"SRC_SUPPLY_02", "SRC_SUPPLY_04", "SRC_ROUTE_01", "SRC_ROUTE_03"}
    src_rows: list[dict[str, Any]] = []
    for fname, cat in [("demand_source_registry.csv", "Demand"), ("supply_source_registry.csv", "Supply & Routes")]:
        with open(LEGACY_META_DIR / fname, encoding="utf-8") as f:
            for row in csv.DictReader(f):
                if row["source_id"] in excluded_src_ids:
                    continue
                src_rows.append(
                    {
                        "source_id": row["source_id"],
                        "category": cat,
                        "institution": sanitize_text(row["institution"]),
                        "dataset_name": sanitize_text(row["dataset_name"]),
                        "source_url": row["source_url"],
                        "accessed_at_utc": row["accessed_at_utc"],
                        "accessed_at_wib": row["accessed_at_wib"],
                        "http_status": row["http_status"],
                        "reference_period": row["reference_period"],
                        "geographic_level": row["geographic_level"],
                        "file_name": row["file_name"],
                        "file_format": row["file_format"],
                        "records_retrieved": row["records_retrieved"],
                        "sha256_checksum": row["sha256_checksum"],
                        "license": row["license"],
                        "access_status": row["access_status"],
                        "notes": sanitize_text(row["notes"]),
                    }
                )

    # Add assumption anchor sources
    anchor_sources = [
        ("SRC_POLICY_01", "Policy & Tariff", "Pemerintah Kota Surabaya / Dinas Perhubungan", "Tarif Dasar Suroboyo Bus & WiraWiri Suroboyo (Base Rp5.000/penumpang)", "https://dishub.surabaya.go.id/", ts_utc, ts_wib, "REFERENCE", "2023-2026", "Kota Surabaya", "fare_assumptions.csv", "CSV", "6", sha256_file(ASSUMP_DIR / "fare_assumptions.csv"), "Public Municipal Policy", "verified_assumption", "Tarif dasar operasional Base = Rp5.000/pax (2026-11: 832.447 x 5.000 = Rp4.162.235.000)"),
        ("SRC_POLICY_02", "Cost Benchmark", "PT Pertamina / Kementerian ESDM", "Harga Referensi BBM (Solar Non-Subsidi & Pertalite/Pertamax) untuk Biaya Operasional Subsidi (BBM + Pemeliharaan)", "https://pertamina.com/", ts_utc, ts_wib, "REFERENCE", "2022-2026", "Kota Surabaya / Jawa Timur", "fuel_assumptions.csv", "CSV", "6", sha256_file(ASSUMP_DIR / "fuel_assumptions.csv"), "Public Energy Price Benchmark", "verified_assumption", "Menjadi dasar estimasi biaya bahan bakar pada model biaya operasional BBM + Pemeliharaan"),
        ("SRC_ASSET_01", "Asset Benchmark", "Owner Fleet Baseline & LKPP e-Katalog Kendaraan Niaga", "Spesifikasi Armada Terdaftar 191 Unit (65 SB + 126 WW awal) & Armada Aktif 2026 (180 Unit)", "https://e-katalog.lkpp.go.id/", ts_utc, ts_wib, "REFERENCE", "2018-2026", "Kota Surabaya", "fleet_baseline.csv", "CSV", "4", sha256_file(ASSUMP_DIR / "fleet_baseline.csv"), "Project Valuation Baseline", "verified_assumption", "Basis inventaris armada terdaftar dan pemeliharaan berbasis jarak tempuh"),
        ("SRC_BUDGET_01", "Municipal Budget", "Pemerintah Kota Surabaya / APBD Transportasi Umum", "Alokasi Dana Anggaran Transportasi Umum Pemkot Surabaya vs Kebutuhan Ideal Tahunan (2022-2027)", "https://surabaya.go.id/", ts_utc, ts_wib, "REFERENCE", "2022-2027", "Kota Surabaya", "budget_allocation.csv", "CSV", "6", sha256_file(ASSUMP_DIR / "budget_allocation.csv"), "Public Municipal Budget Record & Plan", "verified_assumption", "Realisasi tercatat 2022-2024, interpolasi 2025, turunan 2026 dari rencana 2027 (+2,7% YoY), serta kebutuhan ideal berbasis armada aktif & koridor aktif per tahun 2022-2027 (Rp120,62 M..Rp660,00 M)"),
        ("SRC_CORRIDOR_01", "Corridor Operations", "Dinas Perhubungan Kota Surabaya", "Alokasi Armada Aktif per Koridor (17 Koridor = 180 Unit: 40 SB + 140 WW)", "https://dishub.surabaya.go.id/", ts_utc, ts_wib, "REFERENCE", "2026", "Kota Surabaya", "active_fleet_corridors.csv", "CSV", "17", sha256_file(ASSUMP_DIR / "active_fleet_corridors.csv"), "Operational Fleet Allocation", "verified_assumption", "40 SB aktif (R1, R2, R4, R5) + 140 WW aktif (FD 02..FD 14); FD 01 digabung ke R5, FD 14 ridership N/A"),
    ]
    for a in anchor_sources:
        src_rows.append(
            dict(
                zip(
                    [
                        "source_id", "category", "institution", "dataset_name", "source_url",
                        "accessed_at_utc", "accessed_at_wib", "http_status", "reference_period",
                        "geographic_level", "file_name", "file_format", "records_retrieved",
                        "sha256_checksum", "license", "access_status", "notes",
                    ],
                    a,
                )
            )
        )

    with open(SPTI_META_DIR / "source_registry.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(src_rows[0].keys()), lineterminator="\n")
        w.writeheader()
        w.writerows(src_rows)

    # 2. Estimation Registry
    est_rows = [
        ("EST_FLEET_01", "Fleet Inventory", "Suroboyo Bus Large Bus (Terdaftar vs Aktif 2026)", "unit", "36 aktif", "40 aktif (65 terdaftar)", "45 aktif", "40 unit aktif pada koridor R1/R2/R4/R5 dengan 25 unit cadangan/perawatan", "fleet_baseline / active_fleet_corridors", "Nomor polisi individual per koridor mengikuti alokasi operasional aktif", "DERIVED", "fleet_baseline.csv + active_fleet_corridors.csv"),
        ("EST_FLEET_02", "Fleet Inventory", "WiraWiri Daihatsu Gran Max (Baseline vs Aktif 2026)", "unit", "89", "99 aktif (proporsi 140 WW)", "99", "Proporsi 89/126 diterapkan pada 140 unit aktif koridor FD 02..FD 14", "fleet_baseline / fleet_history", "Komposisi tipe unit per koridor tidak dipublikasikan rinci per bulan", "DERIVED", "fleet_baseline.csv + active_fleet_corridors.csv"),
        ("EST_FLEET_03", "Fleet Inventory", "WiraWiri Toyota HiAce (Baseline vs Aktif 2026)", "unit", "18", "20 aktif (proporsi 140 WW)", "20", "Proporsi 18/126 diterapkan pada 140 unit aktif koridor FD 02..FD 14", "fleet_baseline / fleet_history", "Komposisi tipe unit per koridor tidak dipublikasikan rinci per bulan", "DERIVED", "fleet_baseline.csv + active_fleet_corridors.csv"),
        ("EST_FLEET_04", "Fleet Inventory", "WiraWiri Microbus (Baseline vs Aktif 2026)", "unit", "19", "21 aktif (proporsi 140 WW)", "21", "Proporsi 19/126 diterapkan pada 140 unit aktif koridor FD 02..FD 14", "fleet_baseline / fleet_history", "Komposisi tipe unit per koridor tidak dipublikasikan rinci per bulan", "DERIVED", "fleet_baseline.csv + active_fleet_corridors.csv"),
        ("EST_FLEET_05", "Historical Fleet", "Step-Ramp Fleet History (2018-04..2026-11)", "unit", "8 (2018-04)", "40 SB aktif (65 reg) + 140 WW aktif", "180 aktif (205 op)", "Step-ramp historis hingga alokasi 2026 sebesar 180 unit aktif across 17 koridor", "fleet_history / operational_monthly", "Menggabungkan inventaris 65 SB terdaftar dengan 140 WW aktif koridor FD 02..FD 14", "DERIVED", "fleet_history.csv"),
        ("EST_OPS_01", "Operations", "Fleet Availability Suroboyo Bus", "%", "55.38", "61.54", "69.23", "active_fleet = round(total_fleet * availability_pct / 100) -> 40 aktif dari 65 terdaftar", "operational_monthly", "25 unit berada pada status cadangan/perawatan di luar koridor R1/R2/R4/R5", "DERIVED", "operating_assumptions.csv"),
        ("EST_OPS_02", "Operations", "Fleet Availability WiraWiri Suroboyo", "%", "90.0", "100.0", "100.0", "active_fleet = round(total_fleet * availability_pct / 100) -> 140 aktif di FD 02..FD 14", "operational_monthly", "Mengasumsikan 140 unit koridor aktif penuh pada baseline 2026", "DERIVED", "operating_assumptions.csv"),
        ("EST_OPS_03", "Operations", "Ritase Harian (Trips / Active Vehicle / Day)", "trip/veh/day", "9 SB / 10 WW", "10 SB / 12 WW", "11 SB / 14 WW", "total_trips = active_fleet * trips_per_day * calendar_days", "operational_monthly", "Mengasumsikan jadwal operasional rata-rata seragam per bulan", "DERIVED", "operating_assumptions.csv"),
        ("EST_OPS_04", "Operations", "Jarak Rata-Rata per Trip", "km/trip", "21.0 SB / 18.0 WW", "21.0 SB / 18.0 WW", "21.0 SB / 18.0 WW", "vehicle_km = total_trips * avg_trip_distance_km", "operational_monthly", "Berdasarkan jarak tempuh rata-rata koridor Surabaya", "DERIVED", "operating_assumptions.csv"),
        ("EST_FIN_01", "Financial Revenue", "Tarif Efektif Suroboyo Bus", "IDR/pax", "3850", "5000", "5000", "Tarif dasar operasional Base = Rp5.000/penumpang (fare_revenue = boardings * 5000)", "financial_monthly", "Skenario Low menguji sensitivitas campuran pelajar/integrasi 2 jam", "DERIVED", "fare_assumptions.csv"),
        ("EST_FIN_02", "Financial Revenue", "Tarif Efektif WiraWiri Suroboyo", "IDR/pax", "3750", "5000", "5000", "Tarif dasar operasional Base = Rp5.000/penumpang (fare_revenue = boardings * 5000)", "financial_monthly", "Skenario Low menguji sensitivitas proporsi transfer gratis 2 jam", "DERIVED", "fare_assumptions.csv"),
        ("EST_FIN_03", "Financial Cost", "Harga Bahan Bakar (Solar Non-Subsidi & Pertalite/Pertamax)", "IDR/liter", "12500 / 10000", "14500 / 10000", "16500 / 12950", "fuel_cost_idr = (vehicle_km / km_per_liter) * price_per_liter", "financial_monthly", "Variasi harga pasar BBM non-subsidi dan subsidi", "DERIVED", "fuel_assumptions.csv"),
        ("EST_FIN_04", "Financial Cost", "Operating Cost (BBM + Pemeliharaan per Km)", "IDR/bulan", "fuel + maint_km", "fuel_cost_idr + sum(vkm_share * maint_idr_per_km)", "fuel + maint_km", "operating_cost_idr = cash_opex_idr = fuel_cost_idr + maintenance_cost_idr; farebox_recovery_pct < 100% setiap bulan", "financial_monthly", "Fokus pada biaya operasional langsung (BBM dan pemeliharaan per km)", "DERIVED", "operating_assumptions.csv + maintenance_assumptions.csv"),
        ("EST_FIN_05", "Municipal Budget", "Alokasi Dana Anggaran Pemkot Surabaya (2022-2027)", "IDR/tahun", "Rp59,4 M (2023)", "Rp368,06 M vs Rp624,89 M (2026) / Rp378,0 M vs Rp660,00 M (2027)", "Rp660,0 M (Ideal 2027)", "2022-2024 tercatat; 2025 interpolasi; 2026 = 378M / 1.027; 2027 rencana +2,7% YoY vs Ideal = round(active_fleet * 2,8 M + active_corridors * 7,11 M) per tahun (120,62M..660,00M)", "budget_allocation", "2025 dan 2026 merupakan estimasi turunan dari rencana resmi 2027", "DERIVED", "budget_allocation.csv"),
        ("EST_INF_01", "Infrastructure Audit", "Deduplikasi & Klasifikasi Halte Surabaya", "site", "35m radius", "765 situs fisik (18 Terminal / 77 Standar / 670 Sederhana)", "765 situs", "Cluster 35m EPSG:32749 lalu klasifikasi 18 Terminal, 77 Halte Standar Bershelter, 670 Bus Stop Sederhana", "surabaya_stops_assets", "Kelengkapan tag OSM tidak menjamin kondisi fisik terkini di lapangan", "DERIVED", "bus_stops_osm.geojson"),
        ("EST_SPA_01", "Spatial Coverage", "Estimasi Cakupan Buffer 400m Surabaya", "% luas & jiwa", "0%", "400m Euclidean", "100%", "Luas irisan buffer 400m EPSG:32749 / luas kecamatan * populasi BPS", "surabaya_districts", "Mengasumsikan kepadatan penduduk merata dalam kecamatan dan jarak lurus", "DERIVED", "surabaya_boundaries.geojson + transport_stops.geojson"),
        ("EST_FC_01", "Forecasting", "Proyeksi Ridership 6 Bulan (2026-12..2027-05)", "passengers", "PI 95% Lower", "Winner Point Forecast", "PI 95% Upper", "Evaluasi holdout 6m (2026-06..2026-11) pada data AKTUAL lalu refit penuh", "spti_ridership_forecast", "Tidak menangkap guncangan kebijakan/ekspansi koridor baru", "FORECAST", "ridership_monthly.csv"),
    ]
    est_dict_rows = [
        dict(
            zip(
                [
                    "estimation_id", "domain", "parameter_name", "unit", "low_value",
                    "base_value", "high_value", "formula_or_method", "applied_to",
                    "limitation", "data_status", "source_basis",
                ],
                r,
            )
        )
        for r in est_rows
    ]
    with open(SPTI_META_DIR / "estimation_registry.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(est_dict_rows[0].keys()), lineterminator="\n")
        w.writeheader()
        w.writerows(est_dict_rows)

    # 3. Data Dictionary
    dd_rows = []
    for ds_name, df_obj, st_default, defs in [
        ("spti_operational_monthly.csv", op_df, "DERIVED", {
            "actual_passengers": ("ACTUAL", "Jumlah boarding aktual bulanan dari Dishub Surabaya"),
            "active_fleet": ("DERIVED", "round(total_fleet * availability_pct / 100); 2026 Base = 40 SB + 140 WW = 180 unit aktif"),
            "vehicle_km": ("DERIVED", "total_trips * avg_trip_distance_km"),
            "pax_per_trip": ("DERIVED", "actual_passengers / total_trips"),
            "pax_per_vehicle_day": ("DERIVED", "actual_passengers / (active_fleet * calendar_days)"),
            "fuel_liters": ("DERIVED", "Sum(vehicle_km_by_type / fuel_efficiency_km_per_liter)"),
        }),
        ("spti_financial_monthly.csv", fin_df, "DERIVED", {
            "fare_revenue_idr": ("DERIVED", "actual_passengers * effective_fare_idr (Base Rp5.000/pax)"),
            "operating_cost_idr": ("DERIVED", "fuel_cost_idr + maintenance_cost_idr (BBM & pemeliharaan berbasis km)"),
            "cash_opex_idr": ("DERIVED", "Alias dari operating_cost_idr = fuel_cost_idr + maintenance_cost_idr"),
            "driver_crew_cost_idr": ("DERIVED", "0 (tidak dimasukkan dalam ruang lingkup biaya BBM + pemeliharaan)"),
            "insurance_admin_clean_idr": ("DERIVED", "0 (tidak dimasukkan dalam ruang lingkup biaya BBM + pemeliharaan)"),
            "overhead_ticketing_idr": ("DERIVED", "0 (tidak dimasukkan dalam ruang lingkup biaya BBM + pemeliharaan)"),
            "infra_maint_idr": ("DERIVED", "0 (tidak dimasukkan dalam ruang lingkup biaya BBM + pemeliharaan)"),
            "depreciation_idr": ("DERIVED", "0 (penyusutan dinonaktifkan pada model biaya operasional)"),
            "total_economic_cost_idr": ("DERIVED", "Sama dengan operating_cost_idr (depreciation_idr = 0)"),
            "funding_gap_idr": ("DERIVED", "operating_cost_idr - fare_revenue_idr"),
            "cash_funding_gap_idr": ("DERIVED", "operating_cost_idr - fare_revenue_idr"),
            "economic_funding_gap_idr": ("DERIVED", "operating_cost_idr - fare_revenue_idr"),
            "farebox_recovery_pct": ("DERIVED", "(fare_revenue_idr / operating_cost_idr) * 100"),
        }),
        ("spti_asset_register.csv", asset_reg_df, "DERIVED", {
            "replacement_value_base_idr": ("DERIVED", "quantity * unit_price_base_idr"),
            "annual_depreciation_base_idr": ("DERIVED", "(replacement_value_base_idr * (1 - residual_value_pct/100)) / useful_life_years"),
        }),
        ("spti_infrastructure_assets.csv", all_stops_assets.drop(columns=["geometry"]), "DERIVED", {
            "dedup_count": ("DERIVED", "Jumlah titik OSM mentah yang digabung dalam radius 35m EPSG:32749"),
            "est_asset_value_idr": ("DERIVED", "Referensi nilai penggantian per kelas (Terminal, Halte Standar Bershelter, Bus Stop Sederhana)"),
        }),
        ("spti_ridership_forecast.csv", forecast_df, "FORECAST", {
            "predicted_passengers": ("FORECAST", "Prediksi backtest holdout 6m atau proyeksi 6m ke depan"),
            "wape_pct": ("DERIVED", "sum(|actual - pred|) / sum(|actual|) * 100"),
        }),
        ("surabaya_boundaries.geojson", sby_boundaries.drop(columns=["geometry"]), "DERIVED", {
            "surabaya_demand_index": ("DERIVED", "Min-max 0-100 across 31 Surabaya districts (pop, density, school, health, market)"),
            "surabaya_supply_index": ("DERIVED", "Min-max 0-100 across 31 Surabaya districts (bus stops, stops/km2, stops/10k, nearest bus stop, routes serving)"),
            "surabaya_gap_index": ("DERIVED", "surabaya_demand_index - surabaya_supply_index"),
            "bus_400m_area_pct": ("DERIVED", "Persentase luas kecamatan di dalam buffer 400m halte Surabaya (EPSG:32749)"),
        }),
    ]:
        for col in df_obj.columns:
            dtype = str(df_obj[col].dtype)
            nullable = "true" if col in ("actual_ridership_kecamatan", "actual_passengers", "lower_80", "upper_80", "lower_95", "upper_95", "operator", "corridor_or_network", "sby_routes_serving_codes") else "false"
            st, desc = defs.get(col, (st_default, f"Kolom {col} pada {ds_name}"))
            dd_rows.append(
                {
                    "dataset_name": ds_name,
                    "column_name": col,
                    "data_type": dtype,
                    "nullable": nullable,
                    "data_status": st,
                    "formula_or_definition": desc,
                }
            )

    with open(SPTI_META_DIR / "data_dictionary.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(dd_rows[0].keys()), lineterminator="\n")
        w.writeheader()
        w.writerows(dd_rows)

    # 4. Access Log (populated after artifacts written, return placeholder list and update in main)
    return src_rows, est_dict_rows, dd_rows


def build_budget_allocation_payload(assumptions: dict[str, pd.DataFrame]) -> dict[str, Any]:
    df = assumptions["budget_allocation"].sort_values("year").reset_index(drop=True)
    annual: list[dict[str, Any]] = []
    by_year: dict[int, dict[str, Any]] = {}
    for _, row in df.iterrows():
        yr = int(row["year"])
        active_fleet_year = int(row["active_fleet_year"])
        active_corridors_year = int(row["active_corridors_year"])
        alloc = float(row["allocated_budget_idr"])
        ideal = float(
            round(
                active_fleet_year * IDEAL_FLEET_UNIT_COST_IDR
                + active_corridors_year * IDEAL_CORRIDOR_UNIT_COST_IDR
            )
        )
        gap = round(ideal - alloc, 2)
        yoy = round(float(row["yoy_change_pct"]), 2) if pd.notna(row["yoy_change_pct"]) else None
        monthly = round(float(row["monthly_budget_idr"]), 2)
        fulfillment_pct = round((alloc / ideal) * 100.0, 2) if ideal > 0 else 0.0
        rec = {
            "year": yr,
            "active_fleet_year": active_fleet_year,
            "active_corridors_year": active_corridors_year,
            "allocated_budget_idr": alloc,
            "ideal_budget_idr": ideal,
            "gap_to_ideal_idr": gap,
            "fulfillment_pct": fulfillment_pct,
            "yoy_change_pct": yoy,
            "monthly_budget_idr": monthly,
            "budget_basis": str(row["budget_basis"]),
            "notes": str(row["notes"]),
        }
        annual.append(rec)
        by_year[yr] = rec

    summary = {
        "year_2022_idr": by_year[2022]["allocated_budget_idr"],
        "year_2023_idr": by_year[2023]["allocated_budget_idr"],
        "year_2024_idr": by_year[2024]["allocated_budget_idr"],
        "year_2025_est_idr": by_year[2025]["allocated_budget_idr"],
        "year_2026_est_idr": by_year[2026]["allocated_budget_idr"],
        "plan_2027_idr": by_year[2027]["allocated_budget_idr"],
        "ideal_2022_idr": by_year[2022]["ideal_budget_idr"],
        "ideal_2023_idr": by_year[2023]["ideal_budget_idr"],
        "ideal_2024_idr": by_year[2024]["ideal_budget_idr"],
        "ideal_2025_idr": by_year[2025]["ideal_budget_idr"],
        "ideal_2026_idr": by_year[2026]["ideal_budget_idr"],
        "ideal_2027_idr": by_year[2027]["ideal_budget_idr"],
        "gap_ideal_2027_idr": by_year[2027]["gap_to_ideal_idr"],
        "fulfillment_2027_pct": by_year[2027]["fulfillment_pct"],
        "yoy_2027_pct": by_year[2027]["yoy_change_pct"],
        "monthly_2026_idr": by_year[2026]["monthly_budget_idr"],
        "monthly_2027_idr": by_year[2027]["monthly_budget_idr"],
    }
    return {"annual": annual, "summary": summary}


def build_active_fleet_corridors_payload(
    assumptions: dict[str, pd.DataFrame],
    routes_sby: gpd.GeoDataFrame,
    rid_obs: pd.DataFrame,
) -> dict[str, Any]:
    corr_df = assumptions["active_fleet_corridors"].copy()
    routes_map = (
        routes_sby.drop(columns=["geometry"])
        .drop_duplicates(subset=["route_code"])
        .set_index("route_code")
        .to_dict("index")
    )
    latest_ym = "2026-11"
    rid_latest = (
        rid_obs[rid_obs["year_month"] == latest_ym]
        .set_index("corridor")["passengers"]
        .to_dict()
    )

    total_active = int(corr_df["active_units"].sum())
    sb_active = int(corr_df.loc[corr_df["service_name"] == "Suroboyo Bus", "active_units"].sum())
    ww_active = int(corr_df.loc[corr_df["service_name"] == "WiraWiri Suroboyo", "active_units"].sum())

    items: list[dict[str, Any]] = []
    for _, row in corr_df.iterrows():
        svc = str(row["service_name"])
        corr = str(row["corridor"])
        units = int(row["active_units"])
        rmeta = routes_map.get(corr, {})
        route_name = str(rmeta.get("route_name") or corr)
        route_len_km = round(float(rmeta["length_km"]), 2) if pd.notna(rmeta.get("length_km")) else None
        raw_boardings = rid_latest.get(corr)
        latest_boardings = round(float(raw_boardings), 2) if raw_boardings is not None and pd.notna(raw_boardings) else None
        pax_per_unit_day = (
            round(latest_boardings / (units * 30.0), 2)
            if latest_boardings is not None and units > 0
            else None
        )
        items.append(
            {
                "service_name": svc,
                "corridor": corr,
                "route_name": route_name,
                "active_units": units,
                "route_length_km": route_len_km,
                "latest_month": latest_ym,
                "latest_boardings": latest_boardings,
                "pax_per_unit_day": pax_per_unit_day,
                "share_of_active_fleet_pct": round(units / total_active * 100.0, 2) if total_active > 0 else 0.0,
                "ridership_status": "ACTUAL" if latest_boardings is not None else "N/A",
                "notes": str(row["notes"]),
            }
        )

    return {
        "total_active": total_active,
        "suroboyo_bus_active": sb_active,
        "wirawiri_active": ww_active,
        "corridors_count": int(len(items)),
        "suroboyo_bus_registered": 65,
        "suroboyo_bus_standby_reserve": 65 - sb_active,
        "latest_ridership_month": latest_ym,
        "notes": (
            "40 Suroboyo Bus aktif (R1, R2, R4, R5) dari 65 unit terdaftar (25 cadangan/perawatan) + "
            "140 WiraWiri Suroboyo aktif (FD 02..FD 14, menggantikan inventaris awal 126) = 180 unit aktif operasional di 17 koridor. "
            "FD 01 digabung ke R5 pada 2026; FD 14 terpetakan pada surabaya_routes.geojson dengan ridership N/A."
        ),
        "items": items,
    }


def build_route_expansion_recommendations(
    sby_boundaries: gpd.GeoDataFrame,
    all_stops_assets: gpd.GeoDataFrame,
) -> list[dict[str, Any]]:
    """Pair top 5 high-gap Surabaya kecamatan with the two nearest major Terminal hubs."""
    bnd_utm = sby_boundaries.to_crs(METRIC_CRS).copy()
    stops_utm = all_stops_assets.to_crs(METRIC_CRS).copy()
    terminals_utm = stops_utm[
        (stops_utm["asset_class"] == "Terminal")
        & (stops_utm["stop_name"].astype(str).str.contains("terminal", case=False, na=False))
    ].copy()
    if len(terminals_utm) < 2:
        terminals_utm = stops_utm[stops_utm["asset_class"] == "Terminal"].copy()

    top5 = bnd_utm.sort_values(
        ["surabaya_gap_index", "surabaya_demand_index", "bps_region_code"],
        ascending=[False, False, True],
    ).head(5)

    recs: list[dict[str, Any]] = []
    for rank_idx, (_, drow) in enumerate(top5.iterrows(), start=1):
        d_centroid = drow.geometry.centroid
        t_with_dist = terminals_utm.copy()
        t_with_dist["_dist_m"] = t_with_dist.geometry.distance(d_centroid)
        nearest_two = t_with_dist.sort_values("_dist_m").head(2)
        term_a = nearest_two.iloc[0]
        term_b = nearest_two.iloc[1]

        dist_km = round((float(term_a["_dist_m"]) + float(term_b["_dist_m"])) / 1000.0, 2)
        demand_score = round(float(drow["surabaya_demand_index"]), 2)
        supply_score = round(float(drow["surabaya_supply_index"]), 2)
        gap_score = round(float(drow["surabaya_gap_index"]), 2)
        district_name = str(drow["district"])
        stops_cnt = int(drow["dedup_bus_stops_count"])
        routes_cnt = int(drow["sby_routes_serving_count"])
        buf_pct = round(float(drow["bus_400m_area_pct"]), 2)

        rec_service = "Suroboyo Bus" if demand_score >= 55.0 else "WiraWiri Suroboyo"
        od_label = f"Dari {term_a['stop_name']} -> {district_name} -> {term_b['stop_name']}"
        if rec_service == "Suroboyo Bus":
            rationale = (
                f"Kecamatan {district_name} memiliki indeks permintaan tinggi ({demand_score}) dengan gap layanan {gap_score} "
                f"(cakupan 400m {buf_pct}%, {stops_cnt} halte, {routes_cnt} rute). Koridor trunk Suroboyo Bus berkapasitas 60 pax/unit "
                f"direkomendasikan untuk menghubungkan simpul {term_a['stop_name']} dan {term_b['stop_name']}."
            )
        else:
            rationale = (
                f"Kecamatan {district_name} mengalami defisit suplai (gap {gap_score}, suplai {supply_score}, "
                f"{stops_cnt} titik halte, {routes_cnt} rute eksisting). Layanan feeder WiraWiri Suroboyo efektif menembus "
                f"kawasan permukiman dan mengumpan penumpang antara {term_a['stop_name']} dan {term_b['stop_name']}."
            )

        recs.append(
            {
                "rank": rank_idx,
                "od_label": od_label,
                "district": district_name,
                "bps_region_code": str(drow["bps_region_code"]),
                "origin_terminal": str(term_a["stop_name"]),
                "origin_site_id": str(term_a["site_id"]),
                "destination_terminal": str(term_b["stop_name"]),
                "destination_site_id": str(term_b["site_id"]),
                "surabaya_priority_rank": int(drow["surabaya_priority_rank"]),
                "surabaya_gap_index": gap_score,
                "surabaya_demand_index": demand_score,
                "surabaya_supply_index": supply_score,
                "gap_demand_score": gap_score,
                "distance_km": dist_km,
                "recommended_service": rec_service,
                "rationale": rationale,
                "coordinates": [
                    [round(float(term_a["lat"]), 6), round(float(term_a["lon"]), 6)],
                    [round(float(drow["centroid_lat"]), 6), round(float(drow["centroid_lon"]), 6)],
                    [round(float(term_b["lat"]), 6), round(float(term_b["lon"]), 6)],
                ],
            }
        )

    return recs


def build_scenario_defaults(
    assumptions: dict[str, pd.DataFrame],
    fin_df: pd.DataFrame,
    op_df: pd.DataFrame,
    asset_summary: dict[str, Any],
    asset_reg_df: pd.DataFrame,
) -> dict[str, Any]:
    latest_ym = "2026-11"
    reg = asset_reg_df.set_index("category_id")
    op_a = assumptions["operating"].set_index(["service_name", "scenario"])
    fare_a = assumptions["fare"].set_index(["service_name", "scenario"])
    fuel_a = assumptions["fuel"].set_index(["fuel_type", "scenario"])
    maint_a = assumptions["maintenance"].set_index("category_id")

    baseline_metrics: dict[str, Any] = {}
    for scen in SCENARIOS:
        fsub = fin_df[(fin_df["year_month"] == latest_ym) & (fin_df["scenario"] == scen)]
        osub = op_df[(op_df["year_month"] == latest_ym) & (op_df["scenario"] == scen)]
        sb_pax = float(fsub.loc[fsub["service_name"] == "Suroboyo Bus", "actual_passengers"].sum())
        ww_pax = float(fsub.loc[fsub["service_name"] == "WiraWiri Suroboyo", "actual_passengers"].sum())
        tot_pax = sb_pax + ww_pax
        rev = float(fsub["fare_revenue_idr"].sum())
        fuel_c = float(fsub["fuel_cost_idr"].sum())
        maint_c = float(fsub["maintenance_cost_idr"].sum())
        opex = float(fsub["operating_cost_idr"].sum())
        dep = float(fsub["depreciation_idr"].sum())
        econ = float(fsub["total_economic_cost_idr"].sum())
        cgap = float(fsub["funding_gap_idr"].sum())
        egap = float(fsub["economic_funding_gap_idr"].sum())
        vkm = float(osub["vehicle_km"].sum())
        trips = int(osub["total_trips"].sum())
        act_fleet = int(osub["active_fleet"].sum())
        tot_fleet = int(osub["total_fleet"].sum())
        baseline_metrics[scen] = {
            "year_month": latest_ym,
            "passengers": round(tot_pax, 2),
            "sb_passengers": round(sb_pax, 2),
            "ww_passengers": round(ww_pax, 2),
            "active_fleet": act_fleet,
            "total_fleet": tot_fleet,
            "total_trips": trips,
            "vehicle_km": round(vkm, 2),
            "fare_revenue_idr": round(rev, 2),
            "fuel_cost_idr": round(fuel_c, 2),
            "maintenance_cost_idr": round(maint_c, 2),
            "operating_cost_idr": round(opex, 2),
            "cash_opex_idr": round(opex, 2),
            "depreciation_idr": round(dep, 2),
            "total_economic_cost_idr": round(econ, 2),
            "funding_gap_idr": round(cgap, 2),
            "cash_funding_gap_idr": round(cgap, 2),
            "economic_funding_gap_idr": round(egap, 2),
            "farebox_recovery_pct": round(rev / opex * 100.0, 2) if opex > 0 else 0.0,
            "opex_per_pax_idr": round(opex / tot_pax, 2) if tot_pax > 0 else 0.0,
            "total_replacement_value_idr": float(asset_summary[f"grand_total_replacement_{scen}_idr"]),
        }

    unit_prices_idr: dict[str, Any] = {}
    operating_params: dict[str, Any] = {}
    for scen in SCENARIOS:
        pcol = f"unit_price_{scen}_idr"
        unit_prices_idr[scen] = {
            "large_bus": float(reg.loc["VEH_SB_LARGE", pcol]),
            "gran_max": float(reg.loc["VEH_WW_GRANMAX", pcol]),
            "hiace": float(reg.loc["VEH_WW_HIACE", pcol]),
            "microbus": float(reg.loc["VEH_WW_MICROBUS", pcol]),
            "halte_standar": float(reg.loc["INF_STANDAR", pcol]),
            "terminal": float(reg.loc["INF_PREMIUM", pcol]),
            "bus_stop_sederhana": float(reg.loc["INF_SEDERHANA", pcol]),
            "support_per_vehicle": sum(float(reg.loc[s, pcol]) for s in ["SUP_GPS", "SUP_CCTV", "SUP_TICKET"]),
        }
        mkm_col = f"maint_idr_per_km_{scen}"
        operating_params[scen] = {
            "availability_pct_sb": float(op_a.loc[("Suroboyo Bus", scen), "availability_pct"]),
            "availability_pct_ww": float(op_a.loc[("WiraWiri Suroboyo", scen), "availability_pct"]),
            "operating_days": 30,
            "trips_per_day_sb": float(op_a.loc[("Suroboyo Bus", scen), "trips_per_active_veh_day"]),
            "trips_per_day_ww": float(op_a.loc[("WiraWiri Suroboyo", scen), "trips_per_active_veh_day"]),
            "avg_trip_km_sb": float(op_a.loc[("Suroboyo Bus", scen), "avg_trip_distance_km"]),
            "avg_trip_km_ww": float(op_a.loc[("WiraWiri Suroboyo", scen), "avg_trip_distance_km"]),
            "fuel_price_solar_idr": float(fuel_a.loc[("Solar / Biosolar (B35)", scen), "price_per_liter_idr"]),
            "fuel_price_bensin_idr": float(fuel_a.loc[("Pertalite / Bensin", scen), "price_per_liter_idr"]),
            "maint_idr_per_km_sb": float(maint_a.loc["VEH_SB_LARGE", mkm_col]),
            "maint_idr_per_km_granmax": float(maint_a.loc["VEH_WW_GRANMAX", mkm_col]),
            "maint_idr_per_km_hiace": float(maint_a.loc["VEH_WW_HIACE", mkm_col]),
            "maint_idr_per_km_microbus": float(maint_a.loc["VEH_WW_MICROBUS", mkm_col]),
            "crew_maint_factor_pct": 100.0,
            "effective_fare_sb_idr": float(fare_a.loc[("Suroboyo Bus", scen), "effective_fare_idr"]),
            "effective_fare_ww_idr": float(fare_a.loc[("WiraWiri Suroboyo", scen), "effective_fare_idr"]),
            "ridership_growth_pct": 0.0,
            "vehicle_useful_life_years": 9.0,
            "sb_useful_life_years": 10,
            "ww_useful_life_years": 8,
            "residual_value_pct": 10.0,
        }

    fb_cap = assumptions["fleet_baseline"].set_index("category_id")["capacity_pax"].to_dict()
    fb_act = assumptions["fleet_baseline"].set_index("category_id")["active_quantity_2026"].to_dict()
    total_active_cap_pax = sum(int(fb_act[c]) * int(fb_cap[c]) for c in fb_cap)

    return {
        "baseline_year_month": latest_ym,
        "baseline_calendar_days": 30,
        "fleet_quantities": {
            "large_bus": 65,
            "gran_max": 99,
            "hiace": 20,
            "microbus": 21,
        },
        "active_fleet_quantities": {
            "large_bus": 40,
            "gran_max": 99,
            "hiace": 20,
            "microbus": 21,
        },
        "vehicle_capacity_pax": {
            "large_bus": int(fb_cap["VEH_SB_LARGE"]),
            "gran_max": int(fb_cap["VEH_WW_GRANMAX"]),
            "hiace": int(fb_cap["VEH_WW_HIACE"]),
            "microbus": int(fb_cap["VEH_WW_MICROBUS"]),
        },
        "total_active_capacity_pax": int(total_active_cap_pax),
        "infra_quantities": {
            "terminal": int(reg.loc["INF_PREMIUM", "quantity"]),
            "halte_standar": int(reg.loc["INF_STANDAR", "quantity"]),
            "bus_stop_sederhana": int(reg.loc["INF_SEDERHANA", "quantity"]),
        },
        "unit_prices_idr": unit_prices_idr,
        "operating_params": operating_params,
        "baseline_metrics_2026_11": baseline_metrics,
    }


def main() -> None:
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    ESTIMATED_DIR.mkdir(parents=True, exist_ok=True)
    SPTI_META_DIR.mkdir(parents=True, exist_ok=True)
    ACCESS_LOG_DIR.mkdir(parents=True, exist_ok=True)
    DASHBOARD_PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)

    ts_utc, ts_wib = current_timestamps()
    assumptions = load_assumptions()

    # 1. Spatial & Infrastructure Audit (Surabaya 31 kecamatan ONLY)
    sby_boundaries, all_stops_assets, routes_sby, infra_audit_summary, cluster_meta = (
        build_surabaya_spatial_and_infra(assumptions)
    )

    boundaries_path = PROCESSED_DIR / "surabaya_boundaries.geojson"
    stops_assets_path = PROCESSED_DIR / "surabaya_stops_assets.geojson"
    routes_path = PROCESSED_DIR / "surabaya_routes.geojson"

    sby_boundaries.to_file(boundaries_path, driver="GeoJSON")
    all_stops_assets.to_file(stops_assets_path, driver="GeoJSON")
    routes_sby.to_file(routes_path, driver="GeoJSON")

    infra_csv_path = ESTIMATED_DIR / "spti_infrastructure_assets.csv"
    all_stops_assets.drop(columns=["geometry"]).to_csv(
        infra_csv_path, index=False, encoding="utf-8", lineterminator="\n"
    )

    # 2. Ridership Tables (Actual)
    rid_monthly, rid_annual, rid_corridors, rid_obs = build_ridership_tables()

    # 3. Asset Register (Vehicles + Support + Infrastructure)
    asset_reg_df, asset_summary = build_asset_register(assumptions, infra_audit_summary)
    asset_reg_path = ESTIMATED_DIR / "spti_asset_register.csv"
    asset_reg_df.to_csv(asset_reg_path, index=False, encoding="utf-8", lineterminator="\n")

    # 4. Operational & Financial Monthly Models (Low/Base/High)
    op_df, fin_df = build_operational_and_financial_models(assumptions, rid_obs, asset_reg_df)
    op_csv_path = ESTIMATED_DIR / "spti_operational_monthly.csv"
    fin_csv_path = ESTIMATED_DIR / "spti_financial_monthly.csv"
    op_df.to_csv(op_csv_path, index=False, encoding="utf-8", lineterminator="\n")
    fin_df.to_csv(fin_csv_path, index=False, encoding="utf-8", lineterminator="\n")

    # 5. Forecasting & Anomaly Detection (Strictly ACTUAL series)
    forecasting_payload, anomalies_payload, forecast_df = build_forecasting_and_anomalies(rid_obs)
    fc_csv_path = ESTIMATED_DIR / "spti_ridership_forecast.csv"
    forecast_df.to_csv(fc_csv_path, index=False, encoding="utf-8", lineterminator="\n")

    # 6. Metadata & Logs
    src_rows, est_rows, dd_rows = build_metadata_and_logs(
        ts_utc, ts_wib, sby_boundaries, all_stops_assets, routes_sby,
        op_df, fin_df, asset_reg_df, forecast_df,
    )

    # 7. Surabaya Summary & Districts
    sby_df = sby_boundaries.drop(columns=["geometry"]).copy()
    pop_tot = int(sby_df["population"].sum())
    area_tot = round(float(sby_df["area_km2"].sum()), 2)
    pop_400_tot = int(sby_df["est_pop_400m"].sum())
    surabaya_summary = {
        "total_kecamatan": int(len(sby_df)),
        "total_population": pop_tot,
        "total_area_km2": area_tot,
        "population_density": round(pop_tot / area_tot, 2),
        "dedup_bus_stops_count": int(sby_df["dedup_bus_stops_count"].sum()),
        "total_schools": int(sby_df["school_count"].sum()),
        "total_healthcare_facilities": int(sby_df["healthcare_facility_count"].sum()),
        "total_markets": int(sby_df["market_count"].sum()),
        "avg_surabaya_demand_index": round(float(sby_df["surabaya_demand_index"].mean()), 2),
        "avg_surabaya_supply_index": round(float(sby_df["surabaya_supply_index"].mean()), 2),
        "avg_surabaya_gap_index": round(float(sby_df["surabaya_gap_index"].mean()), 2),
        "avg_bus_400m_area_pct": round(float(sby_df["bus_400m_area_pct"].mean()), 2),
        "total_est_pop_400m": pop_400_tot,
        "pct_pop_400m": round(pop_400_tot / pop_tot * 100.0, 2),
        "total_est_infra_asset_value_idr": float(sby_df["est_infra_asset_value_idr"].sum()),
        "priority_tier_counts": {
            str(k): int(v) for k, v in sby_df["surabaya_priority_tier"].value_counts().to_dict().items()
        },
        "data_status": "DERIVED",
    }

    routes_catalog = (
        routes_sby.drop(columns=["geometry"])
        .assign(
            districts_crossed=lambda d: d["districts_crossed"].apply(
                lambda x: [s.strip() for s in str(x).split(",")] if pd.notna(x) and str(x).strip() else []
            )
        )
        .to_dict("records")
    )

    # Combined fleet history for quick charting
    fh_df = assumptions["fleet_history"].copy()
    fh_combined = (
        fh_df.groupby("year_month", sort=True)
        .agg(
            suroboyo_bus_fleet=("large_bus_qty", "sum"),
            gran_max_fleet=("gran_max_qty", "sum"),
            hiace_fleet=("hiace_qty", "sum"),
            microbus_fleet=("microbus_qty", "sum"),
            total_fleet=("total_fleet", "sum"),
        )
        .reset_index()
        .assign(
            wirawiri_fleet=lambda d: d["gran_max_fleet"] + d["hiace_fleet"] + d["microbus_fleet"],
            data_status="DERIVED",
        )
        .to_dict("records")
    )

    scenario_defaults = build_scenario_defaults(assumptions, fin_df, op_df, asset_summary, asset_reg_df)
    budget_allocation_payload = build_budget_allocation_payload(assumptions)
    active_fleet_corridors_payload = build_active_fleet_corridors_payload(assumptions, routes_sby, rid_obs)
    route_expansion_recommendations = build_route_expansion_recommendations(sby_boundaries, all_stops_assets)
    by_cls_map = {r["category_id"]: int(r["site_count"]) for r in infra_audit_summary["by_class"]}
    stop_points_summary = {
        "total_physical_sites": int(infra_audit_summary["deduplicated_physical_sites"]),
        "terminal": int(by_cls_map.get("INF_PREMIUM", 0)),
        "standard_shelter": int(by_cls_map.get("INF_STANDAR", 0)),
        "simple_stop": int(by_cls_map.get("INF_SEDERHANA", 0)),
    }

    # SHA-256 manifest for SPTI artifacts
    tracked_paths = (
        sorted(ASSUMP_DIR.glob("*.csv"))
        + sorted(ESTIMATED_DIR.glob("*.csv"))
        + sorted(SPTI_META_DIR.glob("*.csv"))
        + [boundaries_path, stops_assets_path, routes_path]
    )
    sha_manifest = {p.relative_to(BASE_DIR).as_posix(): sha256_file(p) for p in tracked_paths}

    # Write data_access_log.csv
    access_log_rows = []
    for idx, p in enumerate(tracked_paths, start=1):
        rel = p.relative_to(BASE_DIR).as_posix()
        access_log_rows.append(
            {
                "log_id": f"LOG_{idx:03d}",
                "timestamp_utc": ts_utc,
                "timestamp_wib": ts_wib,
                "source_or_script": "scripts/build_spti_dataset.py",
                "artifact_path": rel,
                "action": "read_assumption" if "assumptions/" in rel else "generate_artifact",
                "status": "success",
                "byte_size": p.stat().st_size,
                "sha256_checksum": sha_manifest[rel],
                "notes": "Verified SPTI artifact inside isolated Kota Surabaya scope",
            }
        )
    with open(ACCESS_LOG_DIR / "data_access_log.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(access_log_rows[0].keys()), lineterminator="\n")
        w.writeheader()
        w.writerows(access_log_rows)

    fleet_baseline_df = assumptions["fleet_baseline"].copy()
    fleet_baseline_df["capacity_pax"] = fleet_baseline_df["capacity_pax"].astype(int)
    fleet_baseline_df["active_capacity_pax"] = (
        fleet_baseline_df["active_quantity_2026"].astype(int) * fleet_baseline_df["capacity_pax"]
    )
    total_active_cap_pax = int(fleet_baseline_df["active_capacity_pax"].sum())
    sb_active_cap_pax = int(
        fleet_baseline_df.loc[fleet_baseline_df["service_name"] == "Suroboyo Bus", "active_capacity_pax"].sum()
    )
    ww_active_cap_pax = int(
        fleet_baseline_df.loc[fleet_baseline_df["service_name"] == "WiraWiri Suroboyo", "active_capacity_pax"].sum()
    )

    fleet_baseline_records = (
        fleet_baseline_df
        .merge(
            asset_reg_df[
                [
                    "category_id",
                    "unit_price_low_idr",
                    "unit_price_base_idr",
                    "unit_price_high_idr",
                    "replacement_value_low_idr",
                    "replacement_value_base_idr",
                    "replacement_value_high_idr",
                    "useful_life_years",
                    "residual_value_pct",
                    "annual_depreciation_base_idr",
                    "monthly_depreciation_base_idr",
                    "annual_maintenance_est_base_idr",
                ]
            ],
            on="category_id",
            how="left",
        )
        .to_dict("records")
    )

    payload = {
        "metadata": {
            "project_title": "Surabaya Public Transport Intelligence (SPTI)",
            "geographic_scope": "Kota Surabaya ONLY (31 Kecamatan)",
            "total_kecamatan": 31,
            "total_population": pop_tot,
            "total_area_km2": area_tot,
            "overall_population_density": round(pop_tot / area_tot, 2),
            "services_scope": list(SURABAYA_SERVICES),
            "crs_storage": STORAGE_CRS,
            "crs_metric_calculation": METRIC_CRS,
            "generated_at_utc": ts_utc,
            "generated_at_wib": ts_wib,
            "ridership_latest_month": "2026-11",
            "ridership_sb_months": 104,
            "ridership_ww_months": 42,
            "infra_audit_summary": infra_audit_summary,
            "sha256_manifest": sha_manifest,
            "integration_links": {
                "github_repo": "https://github.com/naminai/FP-STI",
                "github_project": "https://github.com/users/naminai/projects/4",
                "google_colab": "https://colab.research.google.com/github/naminai/FP-STI/blob/main/notebooks/FP_STI_CRISP_DM.ipynb",
                "vercel_dashboard": "https://dashboard-sti.vercel.app",
                "vercel_dashboard_backup": "https://fp-sti.vercel.app",
            },
            "data_caveats": [
                "Cakupan KPI dan agregasi spasial terbatas pada 31 kecamatan Kota Surabaya (populasi 3.003.860 jiwa, luas 334,50 km2); data Sidoarjo dan Gresik dikecualikan.",
                "Ridership Suroboyo Bus (104 bulan) dan WiraWiri Suroboyo (42 bulan) merupakan data AKTUAL agregat koridor; tidak tersedia pada tingkat kecamatan (actual_ridership_kecamatan = null), sedangkan koridor FD 14 terpetakan di GeoJSON dengan ridership N/A.",
                "Model operasional dan finansial Base menggunakan 180 unit armada aktif 2026 (40 Suroboyo Bus pada R1/R2/R4/R5 dari 65 terdaftar + 140 WiraWiri pada FD 02..FD 14), tarif dasar Rp5.000/penumpang, dan biaya operasional BBM + pemeliharaan per km (operating_cost_idr > fare_revenue_idr di setiap bulan aktif).",
                "Alokasi dana anggaran Pemkot Surabaya (2022-2027) mencakup realisasi tercatat 2022-2024, interpolasi 2025, turunan 2026 dari rencana 2027 (+2,7%), dan perbandingan terhadap kebutuhan ideal tahunan berbasis armada aktif dan koridor aktif 2022-2027 (Rp120,62 M..Rp660,00 M/tahun).",
                "Audit infrastruktur Surabaya menghasilkan 765 titik pemberhentian fisik (18 Terminal, 77 Halte Standar Bershelter, 670 Bus Stop Sederhana) pada 18 koridor Suroboyo Bus dan WiraWiri Suroboyo.",
            ],
        },
        "surabaya_summary": surabaya_summary,
        "surabaya_districts": sby_df.to_dict("records"),
        "surabaya_clusters": cluster_meta,
        "routes_catalog": routes_catalog,
        "route_expansion_recommendations": route_expansion_recommendations,
        "ridership_monthly": rid_monthly,
        "ridership_annual": rid_annual,
        "ridership_corridors": rid_corridors,
        "budget_allocation": budget_allocation_payload,
        "active_fleet_corridors": active_fleet_corridors_payload,
        "stop_points_summary": stop_points_summary,
        "fleet_baseline": {
            "items": fleet_baseline_records,
            "summary": {
                "total_vehicles": asset_summary["total_vehicles"],
                "total_active_fleet": active_fleet_corridors_payload["total_active"],
                "suroboyo_bus_active": active_fleet_corridors_payload["suroboyo_bus_active"],
                "wirawiri_active": active_fleet_corridors_payload["wirawiri_active"],
                "corridors_count": active_fleet_corridors_payload["corridors_count"],
                "suroboyo_bus_qty": asset_summary["suroboyo_bus_vehicles"],
                "wirawiri_qty": asset_summary["wirawiri_vehicles"],
                "total_active_capacity_pax": total_active_cap_pax,
                "suroboyo_bus_active_capacity_pax": sb_active_cap_pax,
                "wirawiri_active_capacity_pax": ww_active_cap_pax,
                "replacement_low_idr": asset_summary["vehicle_replacement_low_idr"],
                "replacement_base_idr": asset_summary["vehicle_replacement_base_idr"],
                "replacement_high_idr": asset_summary["vehicle_replacement_high_idr"],
                "annual_dep_base_idr": asset_summary["vehicle_annual_dep_base_idr"],
                "monthly_dep_base_idr": asset_summary["vehicle_monthly_dep_base_idr"],
            },
        },
        "fleet_history_monthly": fh_df.to_dict("records"),
        "fleet_history_combined": fh_combined,
        "operational_monthly": op_df.to_dict("records"),
        "financial_monthly": fin_df.to_dict("records"),
        "asset_register": {
            "items": asset_reg_df.to_dict("records"),
            "summary": asset_summary,
            "infrastructure_summary": infra_audit_summary,
        },
        "forecasting": forecasting_payload,
        "anomalies": anomalies_payload,
        "scenario_defaults": scenario_defaults,
        "assumptions": {
            "fare": assumptions["fare"].to_dict("records"),
            "operating": assumptions["operating"].to_dict("records"),
            "fuel": assumptions["fuel"].to_dict("records"),
            "maintenance": assumptions["maintenance"].to_dict("records"),
            "asset_useful_life": assumptions["asset_useful_life"].to_dict("records"),
            "budget_allocation": assumptions["budget_allocation"].to_dict("records"),
            "active_fleet_corridors": assumptions["active_fleet_corridors"].to_dict("records"),
        },
        "registries": {
            "sources": src_rows,
            "estimations": est_rows,
            "data_dictionary": dd_rows,
        },
    }

    clean_payload = sanitize_json_value(payload)
    spti_json_path = PROCESSED_DIR / "spti_dashboard_data.json"
    with open(spti_json_path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(clean_payload, f, ensure_ascii=False, indent=2, allow_nan=False)

    # Sync 4 files to dashboard/public/data/
    for p in (spti_json_path, boundaries_path, stops_assets_path, routes_path):
        shutil.copy2(p, DASHBOARD_PUBLIC_DATA_DIR / p.name)

    print("SPTI dataset build complete!")
    print(f"  Surabaya districts: {len(sby_df)} | pop={pop_tot:,} | area={area_tot} km2")
    print(
        f"  Infra audit: {infra_audit_summary['deduplicated_physical_sites']} physical sites "
        f"({stop_points_summary['terminal']} Terminal, {stop_points_summary['standard_shelter']} Halte Standar, "
        f"{stop_points_summary['simple_stop']} Bus Stop Sederhana)"
    )
    print(
        f"  Asset Replacement Base: Vehicles Rp{asset_summary['vehicle_replacement_base_idr']:,.0f} | "
        f"Support Rp{asset_summary['support_replacement_base_idr']:,.0f} | "
        f"Infra Rp{asset_summary['infra_replacement_base_idr']:,.0f} | "
        f"Grand Total Rp{asset_summary['grand_total_replacement_base_idr']:,.0f}"
    )
    print(
        f"  Annual Depreciation Base: Vehicles Rp{asset_summary['vehicle_annual_dep_base_idr']:,.0f} | "
        f"Grand Total Rp{asset_summary['grand_total_annual_dep_base_idr']:,.0f}"
    )
    b26 = scenario_defaults["baseline_metrics_2026_11"]["base"]
    print(
        f"  2026-11 Base: Pax={b26['passengers']:,.0f} | Rev=Rp{b26['fare_revenue_idr']:,.0f} | "
        f"CashOPEX=Rp{b26['cash_opex_idr']:,.0f} | CashGap=Rp{b26['cash_funding_gap_idr']:,.0f} | "
        f"FBR={b26['farebox_recovery_pct']}%"
    )
    for svc in SURABAYA_SERVICES:
        w = forecasting_payload["services"][svc]
        top = w["model_comparison"][0]
        print(f"  Forecast Winner ({svc}): {w['winner_model']} | RMSE={top['rmse']} | WAPE={top['wape_pct']}%")


if __name__ == "__main__":
    main()
