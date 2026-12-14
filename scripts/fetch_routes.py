"""Fetch real transit route geometries and build transport_routes.geojson for FP-STI.

Retrieves live corridor geometries from:
  1. famasya/jatim-bus-tracker (Trans Jatim JTM1)
  2. DoubleA4/busmapsby (18 Suroboyo Bus & WiraWiri Suroboyo corridors)
  3. Overpass API relation 17519350 (Trans Jatim K2, optional graceful fallback)

Saves raw snapshots under data/raw/supply/, exports simplified EPSG:4326
GeoJSON to data/processed/transport_routes.geojson, computes EPSG:32749 route
lengths and kecamatan intersections, and upserts SRC_ROUTE_* provenance rows
into metadata/supply_source_registry.csv.
"""

from __future__ import annotations

import csv
import hashlib
import json
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import geopandas as gpd
from shapely.geometry import LineString, MultiLineString
from shapely.ops import linemerge

BASE_DIR = Path(__file__).resolve().parent.parent
RAW_SUPPLY_DIR = BASE_DIR / "data" / "raw" / "supply"
PROCESSED_DIR = BASE_DIR / "data" / "processed"
META_DIR = BASE_DIR / "metadata"

STORAGE_CRS = "EPSG:4326"
METRIC_CRS = "EPSG:32749"
WIB_TZ = timezone(timedelta(hours=7))

TRANSJATIM_URL = "https://raw.githubusercontent.com/famasya/jatim-bus-tracker/main/app/static/transj-routes.json"
BUSMAPSBY_URL = "https://raw.githubusercontent.com/DoubleA4/busmapsby/main/routedata.json"
OVERPASS_ENDPOINTS = (
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
)
TRANSJATIM_K2_RELATION_ID = 17519350

BUSMAPSBY_CODE_MAP = {
    "sbr1": "R1",
    "tmk2": "R2",
    "sbr4": "R4",
    "sbr5": "R5",
    "sbrt": "SBT",
}

REGISTRY_FIELDS = [
    "source_id",
    "institution",
    "dataset_name",
    "source_url",
    "accessed_at_utc",
    "accessed_at_wib",
    "http_status",
    "reference_period",
    "geographic_level",
    "file_name",
    "file_format",
    "records_retrieved",
    "sha256_checksum",
    "license",
    "access_status",
    "notes",
]


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def current_timestamps() -> tuple[str, str]:
    now_utc = datetime.now(timezone.utc)
    now_wib = now_utc.astimezone(WIB_TZ)
    return (
        now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        now_wib.strftime("%Y-%m-%dT%H:%M:%S+07:00"),
    )


def fetch_url_bytes(url: str, data: bytes | None = None, timeout: int = 25) -> tuple[int, bytes]:
    req = urllib.request.Request(
        url,
        data=data,
        headers={"User-Agent": "FP-STI-Route-Fetcher/1.0"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        status = getattr(resp, "status", 200) or 200
        return int(status), resp.read()


def normalize_hex_color(color: str | None, default: str = "#2563eb") -> str:
    if not color:
        return default
    c = str(color).strip()
    if not c.startswith("#"):
        c = f"#{c}"
    return c if len(c) in (4, 7) else default


def resolve_busmapsby_code(key: str, entry: dict[str, Any]) -> str:
    if key in BUSMAPSBY_CODE_MAP:
        return BUSMAPSBY_CODE_MAP[key]
    if key.startswith("fd") and key[2:].isdigit():
        return f"FD {int(key[2:]):02d}"
    return str(entry.get("name") or key).strip().upper()


def parse_transjatim_jtm1(raw_bytes: bytes) -> list[dict[str, Any]]:
    payload = json.loads(raw_bytes.decode("utf-8"))
    if not isinstance(payload, list) or not payload:
        raise ValueError("transj-routes.json returned unexpected structure.")

    features: list[dict[str, Any]] = []
    for item in payload:
        track = str(item.get("track", "JTM1")).strip() or "JTM1"
        raw_coords = item.get("coordinate", [])
        # Source coordinates are [lat, lon]; GeoJSON requires [lon, lat].
        coords = [(float(pt[1]), float(pt[0])) for pt in raw_coords if len(pt) >= 2]
        if len(coords) < 2:
            continue
        geom = LineString(coords)
        features.append(
            {
                "route_id": f"TJ_{track}",
                "route_code": track,
                "route_name": f"{track} - Koridor 1 Trans Jatim (Sidoarjo - Surabaya - Gresik)",
                "service_type": "Trans Jatim",
                "color": "#16a34a",
                "operating_hours": "05:00 - 21:00",
                "source_name": "Community Open Transit Dataset (famasya/jatim-bus-tracker)",
                "source_url": TRANSJATIM_URL,
                "license_note": "Open Source GitHub Repository (Public)",
                "geometry": geom,
            }
        )
    return features


def parse_busmapsby_routes(raw_bytes: bytes) -> list[dict[str, Any]]:
    payload = json.loads(raw_bytes.decode("utf-8"))
    if not isinstance(payload, dict) or not payload:
        raise ValueError("routedata.json returned unexpected structure.")

    features: list[dict[str, Any]] = []
    for key, entry in payload.items():
        if not isinstance(entry, dict):
            continue
        datarute = entry.get("datarute", [])
        coords = [
            (float(pt["lon"]), float(pt["lat"]))
            for pt in datarute
            if isinstance(pt, dict) and "lat" in pt and "lon" in pt
        ]
        if len(coords) < 2:
            continue

        is_feeder = bool(entry.get("feeder")) or key.startswith("fd")
        service_type = "WiraWiri Suroboyo" if is_feeder else "Suroboyo Bus"
        route_code = resolve_busmapsby_code(key, entry)
        prefix = "WW" if is_feeder else "SB"
        title = str(entry.get("title") or route_code).strip()

        features.append(
            {
                "route_id": f"{prefix}_{route_code.replace(' ', '')}",
                "route_code": route_code,
                "route_name": f"{route_code} - {title}",
                "service_type": service_type,
                "color": normalize_hex_color(entry.get("color")),
                "operating_hours": str(entry.get("hours") or "05:30 - 21:00").strip(),
                "source_name": "Community Open Transit Dataset (DoubleA4/busmapsby)",
                "source_url": BUSMAPSBY_URL,
                "license_note": "Open Source GitHub Repository (Public)",
                "geometry": LineString(coords),
            }
        )
    return features


def probe_overpass_k2() -> tuple[bytes | None, str | None, int | None, dict[str, Any] | None]:
    query = f"[out:json][timeout:25];relation({TRANSJATIM_K2_RELATION_ID});out body;>;out skel qt;"
    body = urllib.parse.urlencode({"data": query}).encode("utf-8")

    for endpoint in OVERPASS_ENDPOINTS:
        try:
            status, raw_bytes = fetch_url_bytes(endpoint, data=body, timeout=25)
            payload = json.loads(raw_bytes.decode("utf-8"))
            elements = payload.get("elements", [])
            nodes = {
                e["id"]: (float(e["lon"]), float(e["lat"]))
                for e in elements
                if e.get("type") == "node" and "lat" in e and "lon" in e
            }
            ways = {
                e["id"]: e.get("nodes", [])
                for e in elements
                if e.get("type") == "way"
            }
            relations = [e for e in elements if e.get("type") == "relation"]
            if not relations:
                continue

            rel = relations[0]
            lines: list[LineString] = []
            for member in rel.get("members", []):
                if member.get("type") == "way" and member.get("ref") in ways:
                    coords = [nodes[nid] for nid in ways[member["ref"]] if nid in nodes]
                    if len(coords) >= 2:
                        lines.append(LineString(coords))

            if not lines:
                continue

            merged = linemerge(lines)
            if merged.is_empty or not merged.is_valid:
                merged = MultiLineString(lines)
            if merged.is_empty or not merged.is_valid:
                continue

            tags = rel.get("tags", {})
            route_feature = {
                "route_id": "TJ_K2",
                "route_code": "K2",
                "route_name": f"K2 - {tags.get('name', 'Koridor 2 Trans Jatim (Mojokerto - Dukuh Menanggal)')}",
                "service_type": "Trans Jatim",
                "color": "#0d9488",
                "operating_hours": str(tags.get("opening_hours") or "04:00 - 21:00").strip(),
                "source_name": "OpenStreetMap Overpass API (Relation 17519350)",
                "source_url": endpoint,
                "license_note": "Open Database License (ODC-ODbL)",
                "geometry": merged,
            }
            return raw_bytes, endpoint, status, route_feature
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError, ValueError):
            continue

    return None, None, None, None


def enrich_and_simplify_routes(
    raw_routes: list[dict[str, Any]],
    admin_path: Path,
) -> gpd.GeoDataFrame:
    admin_gdf = gpd.read_file(admin_path)
    if str(admin_gdf.crs) != STORAGE_CRS:
        admin_gdf = admin_gdf.to_crs(STORAGE_CRS)
    admin_utm = admin_gdf[["bps_region_code", "district", "geometry"]].to_crs(METRIC_CRS).copy()

    rows_4326: list[dict[str, Any]] = []
    for route in raw_routes:
        geom = route["geometry"]
        simplified = geom.simplify(tolerance=0.0001, preserve_topology=True)
        if simplified.is_empty or not simplified.is_valid:
            simplified = geom

        geom_utm = gpd.GeoSeries([simplified], crs=STORAGE_CRS).to_crs(METRIC_CRS).iloc[0]
        length_km = round(float(geom_utm.length) / 1000.0, 2)

        crossed = admin_utm[admin_utm.geometry.intersects(geom_utm)]
        district_names = sorted(crossed["district"].astype(str).unique().tolist())

        rows_4326.append(
            {
                "route_id": route["route_id"],
                "route_code": route["route_code"],
                "route_name": route["route_name"],
                "service_type": route["service_type"],
                "color": route["color"],
                "operating_hours": route["operating_hours"],
                "length_km": length_km,
                "districts_crossed_count": int(len(district_names)),
                "districts_crossed": ", ".join(district_names),
                "source_name": route["source_name"],
                "source_url": route["source_url"],
                "license_note": route["license_note"],
                "geometry": simplified,
            }
        )

    service_order = {"Suroboyo Bus": 0, "WiraWiri Suroboyo": 1, "Trans Jatim": 2}
    rows_4326.sort(key=lambda r: (service_order.get(r["service_type"], 9), r["route_code"]))

    return gpd.GeoDataFrame(rows_4326, geometry="geometry", crs=STORAGE_CRS)


def upsert_supply_registry(registry_path: Path, new_rows: list[dict[str, Any]]) -> None:
    existing_rows: list[dict[str, str]] = []
    if registry_path.exists():
        with open(registry_path, encoding="utf-8", newline="") as f:
            existing_rows = list(csv.DictReader(f))

    incoming_by_id = {row["source_id"]: row for row in new_rows}
    updated_rows: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for row in existing_rows:
        sid = row["source_id"]
        if sid in incoming_by_id:
            updated_rows.append(incoming_by_id[sid])
            seen_ids.add(sid)
        else:
            updated_rows.append(row)

    for row in new_rows:
        if row["source_id"] not in seen_ids:
            updated_rows.append(row)

    with open(registry_path, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=REGISTRY_FIELDS)
        writer.writeheader()
        for row in updated_rows:
            writer.writerow({field: row.get(field, "") for field in REGISTRY_FIELDS})


def main() -> None:
    RAW_SUPPLY_DIR.mkdir(parents=True, exist_ok=True)
    PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    META_DIR.mkdir(parents=True, exist_ok=True)

    registry_updates: list[dict[str, Any]] = []
    collected_routes: list[dict[str, Any]] = []

    status_tj, tj_bytes = fetch_url_bytes(TRANSJATIM_URL, timeout=25)
    ts_utc, ts_wib = current_timestamps()
    tj_raw_path = RAW_SUPPLY_DIR / "routes_transjatim_raw.json"
    tj_raw_path.write_bytes(tj_bytes)
    tj_routes = parse_transjatim_jtm1(tj_bytes)
    collected_routes.extend(tj_routes)
    registry_updates.append(
        {
            "source_id": "SRC_ROUTE_01",
            "institution": "Community Open Transit Dataset (famasya/jatim-bus-tracker)",
            "dataset_name": "Trans Jatim Corridor 1 Polyline Trajectory (JTM1)",
            "source_url": TRANSJATIM_URL,
            "accessed_at_utc": ts_utc,
            "accessed_at_wib": ts_wib,
            "http_status": status_tj,
            "reference_period": "2023-2024",
            "geographic_level": "Metropolitan Corridor (Sidoarjo-Surabaya-Gresik)",
            "file_name": tj_raw_path.name,
            "file_format": "JSON",
            "records_retrieved": len(tj_routes),
            "sha256_checksum": sha256_bytes(tj_bytes),
            "license": "Open Source GitHub Repository (Public)",
            "access_status": "success",
            "notes": "Swapped source [lat, lon] coordinate pairs (639 points) to GeoJSON [lon, lat] EPSG:4326.",
        }
    )

    status_bm, bm_bytes = fetch_url_bytes(BUSMAPSBY_URL, timeout=25)
    ts_utc, ts_wib = current_timestamps()
    bm_raw_path = RAW_SUPPLY_DIR / "routes_surabaya_busmapsby_raw.json"
    bm_raw_path.write_bytes(bm_bytes)
    bm_routes = parse_busmapsby_routes(bm_bytes)
    collected_routes.extend(bm_routes)
    registry_updates.append(
        {
            "source_id": "SRC_ROUTE_02",
            "institution": "Community Open Transit Dataset (DoubleA4/busmapsby)",
            "dataset_name": "Surabaya Bus & WiraWiri Suroboyo Route Geometries (18 Corridors)",
            "source_url": BUSMAPSBY_URL,
            "accessed_at_utc": ts_utc,
            "accessed_at_wib": ts_wib,
            "http_status": status_bm,
            "reference_period": "2024-2025",
            "geographic_level": "Kota Surabaya & Boundary Corridors",
            "file_name": bm_raw_path.name,
            "file_format": "JSON",
            "records_retrieved": len(bm_routes),
            "sha256_checksum": sha256_bytes(bm_bytes),
            "license": "Open Source GitHub Repository (Public)",
            "access_status": "success",
            "notes": "Parsed 18 corridors (R1, R2, R4, R5, SBT, FD 02-FD 14) from datarute {lat, lon} objects.",
        }
    )

    k2_bytes, k2_endpoint, k2_status, k2_route = probe_overpass_k2()
    if k2_bytes and k2_endpoint and k2_route:
        ts_utc, ts_wib = current_timestamps()
        k2_raw_path = RAW_SUPPLY_DIR / "routes_osm_transjatim_k2_raw.json"
        k2_raw_path.write_bytes(k2_bytes)
        collected_routes.append(k2_route)
        registry_updates.append(
            {
                "source_id": "SRC_ROUTE_03",
                "institution": "OpenStreetMap Overpass API",
                "dataset_name": "Trans Jatim Corridor 2 Route Relation (OSM 17519350)",
                "source_url": k2_endpoint,
                "accessed_at_utc": ts_utc,
                "accessed_at_wib": ts_wib,
                "http_status": k2_status,
                "reference_period": ts_utc[:10],
                "geographic_level": "Metropolitan Corridor (Mojokerto-Sidoarjo-Surabaya)",
                "file_name": k2_raw_path.name,
                "file_format": "JSON",
                "records_retrieved": 1,
                "sha256_checksum": sha256_bytes(k2_bytes),
                "license": "Open Database License (ODC-ODbL)",
                "access_status": "success",
                "notes": "Assembled OSM relation 17519350 way members via shapely linemerge into MultiLineString.",
            }
        )
    else:
        print("Notice: Overpass probe for Trans Jatim K2 timed out or returned no valid geometry; skipped.")

    admin_path = PROCESSED_DIR / "administrative_boundaries.geojson"
    routes_gdf = enrich_and_simplify_routes(collected_routes, admin_path=admin_path)

    out_geojson = PROCESSED_DIR / "transport_routes.geojson"
    routes_gdf.to_file(out_geojson, driver="GeoJSON")
    size_bytes = out_geojson.stat().st_size
    if size_bytes >= 1_500_000:
        raise AssertionError(f"transport_routes.geojson exceeds 1.5 MB ({size_bytes} bytes)")

    upsert_supply_registry(META_DIR / "supply_source_registry.csv", registry_updates)

    print(
        f"Routes build complete: {len(routes_gdf)} corridors -> {out_geojson.name} "
        f"({size_bytes} bytes)"
    )
    print(routes_gdf["service_type"].value_counts().to_dict())


if __name__ == "__main__":
    main()
