"""
Fetch and verify official spatial boundaries and public transport supply layers
for Surabaya Metropolitan Area (Kota Surabaya, Kab. Sidoarjo, Kab. Gresik).

Outputs:
- FP-STI/data/raw/spatial/surabaya_metro_kecamatan_raw.geojson
- FP-STI/data/raw/supply/railway_stations_osm.geojson
- FP-STI/data/raw/supply/bus_stops_osm.geojson
- FP-STI/data/raw/supply/trans_jatim_stops.geojson
- FP-STI/data/raw/supply/markets_osm.geojson
- FP-STI/data/raw/supply/education_osm.geojson
- FP-STI/data/raw/supply/health_osm.geojson
- FP-STI/data/raw/supply/suroboyo_bus_wirawiri_ridership_raw.csv
- FP-STI/metadata/supply_source_registry.csv
"""

from __future__ import annotations

import csv
import hashlib
import json
import os
import re
import struct
import tempfile
import time
import zipfile
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import geopandas as gpd
import openpyxl
import pandas as pd
import requests
from shapely.geometry import Point

BASE_DIR = Path(__file__).resolve().parent.parent
SPATIAL_DIR = BASE_DIR / "data" / "raw" / "spatial"
SUPPLY_DIR = BASE_DIR / "data" / "raw" / "supply"
META_DIR = BASE_DIR / "metadata"
CACHE_DIR = Path(tempfile.gettempdir()) / "fp_sti_cache"

USER_AGENT = "FP-STI-Surabaya-Metro-Transit-Research/1.0 (https://github.com/naminai/FP-STI)"
WIB_TZ = timezone(timedelta(hours=7))

PROSPECTIVE_DIR = Path(r"D:\kuliah\Semester_1\Sistem dan Teknologi Informasi\FINAL PROJECT\sumber_data_prospektif")
SB_XLSX = PROSPECTIVE_DIR / "Data PNP SB 2018-2026.xlsx"
WW_XLSX = PROSPECTIVE_DIR / "DATA PNP WIRA-WIRI 2023-2026.xlsx"

MONTH_MAP = {
    "januari": (1, "Januari"),
    "februari": (2, "Februari"),
    "maret": (3, "Maret"),
    "april": (4, "April"),
    "mei": (5, "Mei"),
    "juni": (6, "Juni"),
    "juli": (7, "Juli"),
    "agustus": (8, "Agustus"),
    "september": (9, "September"),
    "oktober": (10, "Oktober"),
    "november": (11, "November"),
    "desember": (12, "Desember"),
}


def now_timestamps() -> tuple[str, str]:
    utc_now = datetime.now(timezone.utc)
    wib_now = utc_now.astimezone(WIB_TZ)
    return (
        utc_now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        wib_now.strftime("%Y-%m-%dT%H:%M:%S+07:00"),
    )


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def hdx_package_resources(package_id: str) -> tuple[dict, list[dict], int]:
    url = f"https://data.humdata.org/api/3/action/package_show?id={package_id}"
    r = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=30)
    r.raise_for_status()
    res = r.json()["result"]
    return res, res.get("resources", []), r.status_code


def parallel_range_download(url: str, dest: Path, workers: int = 16) -> int:
    """Download a file via parallel HTTP Range requests when supported, else stream."""
    with requests.get(url, stream=True, headers={"User-Agent": USER_AGENT}, timeout=30) as r:
        r.raise_for_status()
        status = r.status_code
        final_url = r.url
        accept_ranges = r.headers.get("Accept-Ranges", "").lower()
        total = int(r.headers.get("Content-Length", "0") or 0)

    if dest.exists() and total > 0 and dest.stat().st_size == total:
        return status

    if accept_ranges == "bytes" and total > 4 * 1024 * 1024:
        chunk_size = 2 * 1024 * 1024
        ranges = [(s, min(s + chunk_size - 1, total - 1)) for s in range(0, total, chunk_size)]

        def fetch_chunk(rg: tuple[int, int]) -> bytes:
            s, e = rg
            for _ in range(4):
                resp = requests.get(
                    final_url,
                    headers={"Range": f"bytes={s}-{e}", "User-Agent": USER_AGENT},
                    timeout=60,
                )
                if resp.status_code == 206 and len(resp.content) == (e - s + 1):
                    return resp.content
            raise RuntimeError(f"Range fetch failed for {rg} on {final_url}")

        with ThreadPoolExecutor(max_workers=workers) as ex:
            parts = list(ex.map(fetch_chunk, ranges))

        tmp = dest.with_suffix(dest.suffix + ".part")
        with open(tmp, "wb") as f:
            for p in parts:
                f.write(p)
        os.replace(tmp, dest)
        return status

    tmp = dest.with_suffix(dest.suffix + ".part")
    with requests.get(final_url, stream=True, headers={"User-Agent": USER_AGENT}, timeout=120) as r:
        r.raise_for_status()
        with open(tmp, "wb") as f:
            for chunk in r.iter_content(chunk_size=1024 * 1024):
                if chunk:
                    f.write(chunk)
    os.replace(tmp, dest)
    return status


def extract_zip_member_via_range(url: str, member_name: str, dest: Path, workers: int = 16) -> int:
    """Extract a single deflate-compressed member from a remote ZIP via HTTP Range."""
    import zlib

    with requests.get(url, stream=True, headers={"User-Agent": USER_AGENT}, timeout=30) as r:
        r.raise_for_status()
        status = r.status_code
        final_url = r.url
        total = int(r.headers["Content-Length"])

    if dest.exists() and dest.stat().st_size > 0:
        return status

    tail_len = min(65536, total)
    tail = requests.get(
        final_url,
        headers={"Range": f"bytes={total - tail_len}-{total - 1}", "User-Agent": USER_AGENT},
        timeout=30,
    ).content
    idx = tail.rfind(b"PK\x05\x06")
    if idx == -1:
        raise RuntimeError("EOCD signature not found in remote ZIP")
    cd_size, cd_offset = struct.unpack("<II", tail[idx + 12 : idx + 20])
    cd = requests.get(
        final_url,
        headers={"Range": f"bytes={cd_offset}-{cd_offset + cd_size - 1}", "User-Agent": USER_AGENT},
        timeout=30,
    ).content

    pos = 0
    target = None
    while pos < len(cd) and cd[pos : pos + 4] == b"PK\x01\x02":
        comp_method = struct.unpack("<H", cd[pos + 10 : pos + 12])[0]
        comp_size = struct.unpack("<I", cd[pos + 20 : pos + 24])[0]
        fn_len, ex_len, cm_len = struct.unpack("<HHH", cd[pos + 28 : pos + 34])
        local_off = struct.unpack("<I", cd[pos + 42 : pos + 46])[0]
        fname = cd[pos + 46 : pos + 46 + fn_len].decode("utf-8", errors="replace")
        if fname == member_name:
            target = (local_off, comp_size, comp_method)
            break
        pos += 46 + fn_len + ex_len + cm_len

    if target is None:
        raise FileNotFoundError(f"{member_name} not found in remote ZIP")

    local_off, comp_size, comp_method = target
    lh = requests.get(
        final_url,
        headers={"Range": f"bytes={local_off}-{local_off + 29}", "User-Agent": USER_AGENT},
        timeout=30,
    ).content
    lh_fn_len, lh_ex_len = struct.unpack("<HH", lh[26:30])
    data_start = local_off + 30 + lh_fn_len + lh_ex_len
    data_end = data_start + comp_size - 1

    chunk_size = 2 * 1024 * 1024
    ranges = [(s, min(s + chunk_size - 1, data_end)) for s in range(data_start, data_end + 1, chunk_size)]

    def fetch_part(rg: tuple[int, int]) -> bytes:
        s, e = rg
        for _ in range(4):
            resp = requests.get(
                final_url,
                headers={"Range": f"bytes={s}-{e}", "User-Agent": USER_AGENT},
                timeout=60,
            )
            if resp.status_code == 206 and len(resp.content) == (e - s + 1):
                return resp.content
        raise RuntimeError(f"Range fetch failed for {rg}")

    with ThreadPoolExecutor(max_workers=workers) as ex:
        raw_bytes = b"".join(ex.map(fetch_part, ranges))

    tmp = dest.with_suffix(dest.suffix + ".part")
    with open(tmp, "wb") as f:
        if comp_method == 8:
            f.write(zlib.decompress(raw_bytes, -zlib.MAX_WBITS))
        elif comp_method == 0:
            f.write(raw_bytes)
        else:
            raise ValueError(f"Unsupported ZIP compression method: {comp_method}")
    os.replace(tmp, dest)
    return status


def fetch_adm3_boundaries() -> tuple[gpd.GeoDataFrame, dict]:
    pkg, resources, _ = hdx_package_resources("cod-ab-idn")
    geojson_res = next(r for r in resources if r["name"] == "idn_admin_boundaries.geojson.zip")
    source_url = geojson_res["url"]

    adm3_cache = CACHE_DIR / "idn_admin3.geojson"
    http_status = extract_zip_member_via_range(source_url, "idn_admin3.geojson", adm3_cache)
    ts_utc, ts_wib = now_timestamps()

    gdf = gpd.read_file(
        adm3_cache,
        where="adm1_name = 'Jawa Timur' AND adm2_name IN ('Kota Surabaya', 'Sidoarjo', 'Gresik')",
    )
    gdf = gdf.to_crs("EPSG:4326")
    if len(gdf) != 67:
        raise AssertionError(f"Expected 67 kecamatan, got {len(gdf)}")
    counts = gdf["adm2_name"].value_counts().to_dict()
    if counts != {"Kota Surabaya": 31, "Sidoarjo": 18, "Gresik": 18}:
        raise AssertionError(f"Unexpected kecamatan breakdown: {counts}")

    out_path = SPATIAL_DIR / "surabaya_metro_kecamatan_raw.geojson"
    gdf.to_file(out_path, driver="GeoJSON")
    meta = {
        "source_id": "SRC_SUPPLY_01",
        "institution": "UN OCHA / HDX (BPS-BNPB COD-AB)",
        "dataset_name": "Indonesia - Subnational Administrative Boundaries (ADM3 Kecamatan)",
        "source_url": source_url,
        "accessed_at_utc": ts_utc,
        "accessed_at_wib": ts_wib,
        "http_status": http_status,
        "reference_period": str(pkg.get("dataset_date", "2024-2025")),
        "geographic_level": "Kecamatan (ADM3)",
        "file_name": out_path.name,
        "file_format": "GeoJSON",
        "records_retrieved": len(gdf),
        "sha256_checksum": sha256_file(out_path),
        "license": pkg.get("license_title", "CC BY-IGO"),
        "access_status": "success",
        "notes": "Extracted idn_admin3.geojson (EPSG:4326) filtered to Kota Surabaya (31), Sidoarjo (18), Gresik (18) incl. Bawean Island.",
    }
    return gdf, meta


def clip_hotosm_layer(
    pkg_id: str,
    zip_cache_name: str,
    inner_geojson_name: str,
    bbox: tuple[float, float, float, float],
    union_geom,
) -> tuple[gpd.GeoDataFrame, dict, str, str, int]:
    pkg, resources, _ = hdx_package_resources(pkg_id)
    res = next(r for r in resources if r.get("format", "").lower() == "geojson")
    url = res["url"]
    zp = CACHE_DIR / zip_cache_name
    http_status = parallel_range_download(url, zp)
    ts_utc, ts_wib = now_timestamps()

    gdf = gpd.read_file(f"/vsizip/{zp}/{inner_geojson_name}", bbox=bbox)
    gdf = gdf.to_crs("EPSG:4326")
    clipped = gdf[gdf.intersects(union_geom)].copy()
    return clipped, pkg, url, f"{ts_utc}|{ts_wib}", http_status


def fetch_overpass_bus_stops(union_geom) -> tuple[gpd.GeoDataFrame, str, str, str, int]:
    endpoints = [
        "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
        "https://lz4.overpass-api.de/api/interpreter",
        "https://z.overpass-api.de/api/interpreter",
    ]
    query = (
        "[out:json][timeout:60];("
        'node["highway"="bus_stop"](-7.65,112.2,-5.7,113.0);'
        'way["highway"="bus_stop"](-7.65,112.2,-5.7,113.0);'
        'node["public_transport"~"^(platform|stop_position)$"](-7.65,112.2,-5.7,113.0);'
        'way["public_transport"~"^(platform|stop_position)$"](-7.65,112.2,-5.7,113.0);'
        'nwr["amenity"="bus_station"](-7.65,112.2,-5.7,113.0);'
        ");out center tags;"
    )
    cache_file = CACHE_DIR / "overpass_bus_stops.json"
    data = None
    used_ep = endpoints[0]
    http_status = 200
    ts_utc, ts_wib = now_timestamps()

    if cache_file.exists() and cache_file.stat().st_size > 1000:
        with open(cache_file, "r", encoding="utf-8") as f:
            data = json.load(f)
    else:
        last_err = None
        for ep in endpoints:
            for attempt in range(3):
                try:
                    r = requests.post(
                        ep,
                        data={"data": query},
                        headers={"User-Agent": USER_AGENT},
                        timeout=60,
                    )
                    if r.ok and r.text.lstrip().startswith("{"):
                        data = r.json()
                        used_ep = ep
                        http_status = r.status_code
                        ts_utc, ts_wib = now_timestamps()
                        with open(cache_file, "w", encoding="utf-8") as f:
                            json.dump(data, f)
                        break
                    last_err = f"{ep} HTTP {r.status_code} ({r.text[:120]})"
                except Exception as exc:
                    last_err = exc
                time.sleep(3 * (attempt + 1))
            if data is not None:
                break
        if data is None:
            raise RuntimeError(f"All Overpass endpoints failed: {last_err}")

    rows = []
    for el in data.get("elements", []):
        tags = el.get("tags", {})
        if not (
            tags.get("highway") == "bus_stop"
            or tags.get("amenity") == "bus_station"
            or (
                tags.get("public_transport") in ("platform", "stop_position")
                and not tags.get("railway")
                and not tags.get("ferry")
            )
        ):
            continue
        lat = el.get("lat") if "lat" in el else el.get("center", {}).get("lat")
        lon = el.get("lon") if "lon" in el else el.get("center", {}).get("lon")
        if lat is None or lon is None:
            continue
        rows.append(
            {
                "id": f"{el['type']}/{el['id']}",
                "name": tags.get("name"),
                "highway": tags.get("highway"),
                "public_transport": tags.get("public_transport"),
                "amenity": tags.get("amenity"),
                "operator": tags.get("operator"),
                "network": tags.get("network"),
                "source_layer": "osm_overpass",
                "geometry": Point(lon, lat),
            }
        )
    gdf = gpd.GeoDataFrame(rows, crs="EPSG:4326")
    clipped = gdf[gdf.intersects(union_geom)].copy()
    return clipped, used_ep, ts_utc, ts_wib, http_status


def fetch_trans_jatim_stops(union_geom) -> tuple[gpd.GeoDataFrame, dict]:
    url = "https://raw.githubusercontent.com/famasya/jatim-bus-tracker/main/app/static/transj-bus-stops.json"
    r = requests.get(url, headers={"User-Agent": USER_AGENT}, timeout=30)
    r.raise_for_status()
    ts_utc, ts_wib = now_timestamps()
    items = r.json()
    gdf = gpd.GeoDataFrame(
        items,
        geometry=[Point(x["sh_lng"], x["sh_lat"]) for x in items],
        crs="EPSG:4326",
    )
    clipped = gdf[gdf.intersects(union_geom)].copy()
    out_path = SUPPLY_DIR / "trans_jatim_stops.geojson"
    clipped.to_file(out_path, driver="GeoJSON")
    meta = {
        "source_id": "SRC_SUPPLY_04",
        "institution": "Community Open Transit Dataset (famasya/jatim-bus-tracker)",
        "dataset_name": "Trans Jatim Corridor 1 Halte Stops (JTM1 Sidoarjo-Surabaya-Gresik)",
        "source_url": url,
        "accessed_at_utc": ts_utc,
        "accessed_at_wib": ts_wib,
        "http_status": r.status_code,
        "reference_period": "2023-2024",
        "geographic_level": "Point Stop (Metropolitan Corridor)",
        "file_name": out_path.name,
        "file_format": "GeoJSON",
        "records_retrieved": len(clipped),
        "sha256_checksum": sha256_file(out_path),
        "license": "Open Source GitHub Repository (Public)",
        "access_status": "success",
        "notes": f"Verified {len(clipped)}/{len(gdf)} Trans Jatim JTM1 bus stops intersecting the 67-kecamatan union.",
    }
    return clipped, meta


def check_bisangkot_repo() -> dict:
    url = "https://raw.githubusercontent.com/altilunium/bisangkot/main/javaroute_overpass_jit3_s3.js"
    r = requests.head(url, headers={"User-Agent": USER_AGENT}, allow_redirects=True, timeout=20)
    ts_utc, ts_wib = now_timestamps()
    return {
        "source_id": "SRC_SUPPLY_05",
        "institution": "Community Open Transit Repo (altilunium/bisangkot)",
        "dataset_name": "Bisangkot OpenStreetMap Bus/Angkot Route Dump (checked & skipped)",
        "source_url": url,
        "accessed_at_utc": ts_utc,
        "accessed_at_wib": ts_wib,
        "http_status": r.status_code,
        "reference_period": "2023",
        "geographic_level": "Java-wide JS route dump",
        "file_name": "N/A (skipped)",
        "file_format": "JS / GeoJSON",
        "records_retrieved": 0,
        "sha256_checksum": "",
        "license": "OpenStreetMap-derived (ODbL)",
        "access_status": "skipped_redundant",
        "notes": "Inspected repo: 14des_en.geojson covers MY/SG; javaroute_overpass_jit3_s3.js is an unclipped 20MB Java Overpass route dump redundant with direct OSM/Overpass & HOTOSM stop layers.",
    }


def parse_suroboyo_bus_xlsx(path: Path) -> list[dict]:
    wb = openpyxl.load_workbook(path, data_only=True)
    rows: list[dict] = []
    for sheet in wb.sheetnames:
        ws = wb[sheet]
        corridor = sheet.strip()
        for r in range(1, ws.max_row + 1):
            for c in range(1, ws.max_column + 1):
                val = ws.cell(r, c).value
                if isinstance(val, str) and val.strip().lower() == "bulan":
                    year_cell = ws.cell(r + 1, c + 1).value
                    if year_cell is None:
                        continue
                    year = int(year_cell)
                    for mr in range(r + 1, min(r + 13, ws.max_row + 1)):
                        m_raw = ws.cell(mr, c).value
                        if not isinstance(m_raw, str):
                            continue
                        m_key = m_raw.strip().lower()
                        if m_key not in MONTH_MAP:
                            continue
                        m_num, m_name = MONTH_MAP[m_key]
                        p_raw = ws.cell(mr, c + 2).value
                        if p_raw is None or (isinstance(p_raw, str) and p_raw.strip() in ("-", "")):
                            passengers = ""
                        elif isinstance(p_raw, (int, float)):
                            passengers = int(p_raw) if float(p_raw).is_integer() else round(float(p_raw), 6)
                        else:
                            passengers = ""
                        rows.append(
                            {
                                "service_name": "Suroboyo Bus",
                                "corridor": corridor,
                                "year": year,
                                "month_num": m_num,
                                "month_name": m_name,
                                "passengers": passengers,
                                "source_file": path.name,
                            }
                        )
    return rows


def parse_wirawiri_xlsx(path: Path) -> list[dict]:
    wb = openpyxl.load_workbook(path, data_only=True)
    rows: list[dict] = []
    for sheet in wb.sheetnames:
        ws = wb[sheet]
        for r in range(1, ws.max_row + 1):
            row_vals = [ws.cell(r, c).value for c in range(1, ws.max_column + 1)]
            row_text = " ".join(str(v) for v in row_vals if v is not None)
            m_year = re.search(r"(?:PNP\s+WW|WW\s+BTS|WW\s+SWAKALOKA).*?(20\d{2})", row_text, re.I)
            if not m_year:
                continue
            year = int(m_year.group(1))
            header_row = r + 2
            corridor_cols: list[tuple[int, str]] = []
            for c in range(1, ws.max_column + 1):
                hv = ws.cell(header_row, c).value
                if isinstance(hv, str) and hv.strip().upper().startswith("FD "):
                    corridor_cols.append((c, hv.strip().upper()))
            if not corridor_cols:
                continue

            month_col = 1 if isinstance(ws.cell(header_row + 1, 1).value, str) else 2
            for mr in range(header_row + 1, min(header_row + 13, ws.max_row + 1)):
                m_raw = ws.cell(mr, month_col).value
                if not isinstance(m_raw, str):
                    continue
                m_key = m_raw.strip().lower()
                if m_key not in MONTH_MAP:
                    continue
                m_num, m_name = MONTH_MAP[m_key]
                for c, corridor in corridor_cols:
                    p_raw = ws.cell(mr, c).value
                    if p_raw is None or (isinstance(p_raw, str) and p_raw.strip() in ("-", "")):
                        passengers = ""
                    elif isinstance(p_raw, (int, float)):
                        passengers = int(p_raw) if float(p_raw).is_integer() else round(float(p_raw), 6)
                    else:
                        passengers = ""
                    rows.append(
                        {
                            "service_name": "WiraWiri Suroboyo",
                            "corridor": corridor,
                            "year": year,
                            "month_num": m_num,
                            "month_name": m_name,
                            "passengers": passengers,
                            "source_file": path.name,
                        }
                    )
    return rows


def build_ridership_csv() -> tuple[pd.DataFrame, list[dict]]:
    ts_utc, ts_wib = now_timestamps()
    sb_rows = parse_suroboyo_bus_xlsx(SB_XLSX)
    ww_rows = parse_wirawiri_xlsx(WW_XLSX)
    all_rows = sb_rows + ww_rows
    df = pd.DataFrame(
        all_rows,
        columns=["service_name", "corridor", "year", "month_num", "month_name", "passengers", "source_file"],
    )
    out_path = SUPPLY_DIR / "suroboyo_bus_wirawiri_ridership_raw.csv"
    df.to_csv(out_path, index=False)
    checksum = sha256_file(out_path)

    sb_non_null = sum(1 for r in sb_rows if r["passengers"] != "")
    ww_non_null = sum(1 for r in ww_rows if r["passengers"] != "")
    metas = [
        {
            "source_id": "SRC_SUPPLY_09",
            "institution": "Dinas Perhubungan Kota Surabaya (UPTD Pengelolaan Transportasi Umum)",
            "dataset_name": "Suroboyo Bus Monthly Ridership (R1, R2, R4, R5) 2018-2026",
            "source_url": str(SB_XLSX),
            "accessed_at_utc": ts_utc,
            "accessed_at_wib": ts_wib,
            "http_status": "LOCAL_FILE",
            "reference_period": "2018-01 to 2026-11",
            "geographic_level": "Kota Surabaya (Corridor Aggregate - NOT per-kecamatan)",
            "file_name": out_path.name,
            "file_format": "CSV",
            "records_retrieved": len(sb_rows),
            "sha256_checksum": checksum,
            "license": "Official Dishub Surabaya Prospective Data (Internal Academic Use)",
            "access_status": "success",
            "notes": f"Parsed {len(sb_rows)} corridor-month rows ({sb_non_null} numeric, '-' kept blank). Aggregate monthly corridor totals for Kota Surabaya only (not disaggregated to kecamatan).",
        },
        {
            "source_id": "SRC_SUPPLY_10",
            "institution": "Dinas Perhubungan Kota Surabaya (UPTD Pengelolaan Transportasi Umum)",
            "dataset_name": "WiraWiri Suroboyo Feeder Monthly Ridership (FD 01-FD 13) 2023-2026",
            "source_url": str(WW_XLSX),
            "accessed_at_utc": ts_utc,
            "accessed_at_wib": ts_wib,
            "http_status": "LOCAL_FILE",
            "reference_period": "2023-06 to 2026-11",
            "geographic_level": "Kota Surabaya (Corridor Aggregate - NOT per-kecamatan)",
            "file_name": out_path.name,
            "file_format": "CSV",
            "records_retrieved": len(ww_rows),
            "sha256_checksum": checksum,
            "license": "Official Dishub Surabaya Prospective Data (Internal Academic Use)",
            "access_status": "success",
            "notes": f"Parsed {len(ww_rows)} corridor-month rows ({ww_non_null} numeric, '-' kept blank; FD 01 transitioned to R5 in 2026, FD 12/FD 13 added in 2026). Aggregate monthly corridor totals for Kota Surabaya only.",
        },
    ]
    return df, metas


def main() -> None:
    SPATIAL_DIR.mkdir(parents=True, exist_ok=True)
    SUPPLY_DIR.mkdir(parents=True, exist_ok=True)
    META_DIR.mkdir(parents=True, exist_ok=True)
    CACHE_DIR.mkdir(parents=True, exist_ok=True)

    registry: list[dict] = []

    # 1. Official 67 ADM3 Kecamatan polygons
    adm3, meta_adm3 = fetch_adm3_boundaries()
    registry.append(meta_adm3)
    union_geom = adm3.union_all() if hasattr(adm3, "union_all") else adm3.unary_union
    bbox = tuple(float(v) for v in adm3.total_bounds)
    print(f"[1] ADM3 polygons saved: {len(adm3)} features")

    # 2a. Railway stations (HOTOSM)
    rail_clip, pkg_rw, url_rw, ts_rw, st_rw = clip_hotosm_layer(
        "hotosm_idn_railways", "railways.zip", "railways.geojson", bbox, union_geom
    )
    stations = rail_clip[rail_clip["railway"].isin(["station", "halt"])].copy()
    rw_path = SUPPLY_DIR / "railway_stations_osm.geojson"
    stations.to_file(rw_path, driver="GeoJSON")
    ts_u, ts_w = ts_rw.split("|")
    registry.append(
        {
            "source_id": "SRC_SUPPLY_02",
            "institution": "HOTOSM / OpenStreetMap via HDX S3",
            "dataset_name": "HOTOSM Indonesia Railways (Stations & Halts Clipped to 67 Kecamatan)",
            "source_url": url_rw,
            "accessed_at_utc": ts_u,
            "accessed_at_wib": ts_w,
            "http_status": st_rw,
            "reference_period": str(pkg_rw.get("dataset_date", "2026")),
            "geographic_level": "Point/Polygon Station (67-Kecamatan Clip)",
            "file_name": rw_path.name,
            "file_format": "GeoJSON",
            "records_retrieved": len(stations),
            "sha256_checksum": sha256_file(rw_path),
            "license": pkg_rw.get("license_title", "ODC-ODbL"),
            "access_status": "success",
            "notes": f"Filtered railway in ('station','halt') from {len(rail_clip)} clipped railway features.",
        }
    )
    print(f"[2a] Railway stations saved: {len(stations)} features")

    # 2b. Points of Interest (HOTOSM) -> bus_station + markets/commercial POIs
    poi_clip, pkg_poi, url_poi, ts_poi, st_poi = clip_hotosm_layer(
        "hotosm_idn_points_of_interest", "poi.zip", "points_of_interest.geojson", bbox, union_geom
    )
    ts_poi_u, ts_poi_w = ts_poi.split("|")

    hotosm_bus = poi_clip[poi_clip["amenity"] == "bus_station"].copy()
    hotosm_bus["highway"] = None
    hotosm_bus["public_transport"] = None
    hotosm_bus["operator"] = None
    hotosm_bus["network"] = None
    hotosm_bus["source_layer"] = "hotosm_poi"
    hotosm_bus_cols = ["id", "name", "highway", "public_transport", "amenity", "operator", "network", "source_layer", "geometry"]

    overpass_bus, op_url, op_u, op_w, op_st = fetch_overpass_bus_stops(union_geom)
    combined_bus = pd.concat([hotosm_bus[hotosm_bus_cols], overpass_bus[hotosm_bus_cols]], ignore_index=True)
    combined_bus = gpd.GeoDataFrame(combined_bus, geometry="geometry", crs="EPSG:4326")
    # Prefer HOTOSM row if same OSM id exists in both, keeping all unique Overpass bus_stop/platform rows
    combined_bus = combined_bus.drop_duplicates(subset=["id"], keep="first").reset_index(drop=True)
    bus_path = SUPPLY_DIR / "bus_stops_osm.geojson"
    combined_bus.to_file(bus_path, driver="GeoJSON")
    bus_sha = sha256_file(bus_path)

    registry.append(
        {
            "source_id": "SRC_SUPPLY_03A",
            "institution": "HOTOSM / OpenStreetMap via HDX S3",
            "dataset_name": "HOTOSM Indonesia POIs (Bus Stations/Terminals Clipped to 67 Kecamatan)",
            "source_url": url_poi,
            "accessed_at_utc": ts_poi_u,
            "accessed_at_wib": ts_poi_w,
            "http_status": st_poi,
            "reference_period": str(pkg_poi.get("dataset_date", "2026")),
            "geographic_level": "Point/Polygon Stop (67-Kecamatan Clip)",
            "file_name": bus_path.name,
            "file_format": "GeoJSON",
            "records_retrieved": len(hotosm_bus),
            "sha256_checksum": bus_sha,
            "license": pkg_poi.get("license_title", "ODC-ODbL"),
            "access_status": "success",
            "notes": f"HOTOSM POI schema carries amenity=bus_station ({len(hotosm_bus)} clipped) without highway=bus_stop; merged & deduplicated by OSM id with SRC_SUPPLY_03B into {len(combined_bus)} total stops.",
        }
    )
    registry.append(
        {
            "source_id": "SRC_SUPPLY_03B",
            "institution": "OpenStreetMap Overpass API",
            "dataset_name": "OSM Public Transport Bus Stops & Platforms (67-Kecamatan Clip)",
            "source_url": op_url,
            "accessed_at_utc": op_u,
            "accessed_at_wib": op_w,
            "http_status": op_st,
            "reference_period": op_u[:10],
            "geographic_level": "Point Stop (67-Kecamatan Clip)",
            "file_name": bus_path.name,
            "file_format": "GeoJSON",
            "records_retrieved": len(overpass_bus),
            "sha256_checksum": bus_sha,
            "license": "ODC-ODbL (OpenStreetMap)",
            "access_status": "success",
            "notes": f"Live Overpass query for highway=bus_stop, public_transport=platform|stop_position (excl. rail/ferry), amenity=bus_station; merged with HOTOSM ({len(combined_bus)} deduplicated stops).",
        }
    )
    print(f"[2b] Bus stops saved: {len(combined_bus)} features (HOTOSM={len(hotosm_bus)}, Overpass={len(overpass_bus)})")

    # Markets & commercial trip-generators
    markets = poi_clip[
        (poi_clip["amenity"] == "marketplace")
        | (poi_clip["shop"].isin(["mall", "supermarket", "department_store"]))
    ].copy()
    mkt_path = SUPPLY_DIR / "markets_osm.geojson"
    markets.to_file(mkt_path, driver="GeoJSON")
    registry.append(
        {
            "source_id": "SRC_SUPPLY_06",
            "institution": "HOTOSM / OpenStreetMap via HDX S3",
            "dataset_name": "HOTOSM Indonesia POIs (Markets, Malls, Supermarkets Clipped to 67 Kecamatan)",
            "source_url": url_poi,
            "accessed_at_utc": ts_poi_u,
            "accessed_at_wib": ts_poi_w,
            "http_status": st_poi,
            "reference_period": str(pkg_poi.get("dataset_date", "2026")),
            "geographic_level": "Point/Polygon POI (67-Kecamatan Clip)",
            "file_name": mkt_path.name,
            "file_format": "GeoJSON",
            "records_retrieved": len(markets),
            "sha256_checksum": sha256_file(mkt_path),
            "license": pkg_poi.get("license_title", "ODC-ODbL"),
            "access_status": "success",
            "notes": "Filtered amenity='marketplace' or shop in ('mall','supermarket','department_store') from clipped HOTOSM POIs.",
        }
    )
    print(f"[2c] Markets/commercial POIs saved: {len(markets)} features")

    # 2d. Education & Health facilities
    edu_clip, pkg_edu, url_edu, ts_edu, st_edu = clip_hotosm_layer(
        "hotosm_idn_education_facilities", "education.zip", "education_facilities.geojson", bbox, union_geom
    )
    edu_path = SUPPLY_DIR / "education_osm.geojson"
    edu_clip.to_file(edu_path, driver="GeoJSON")
    ts_edu_u, ts_edu_w = ts_edu.split("|")
    registry.append(
        {
            "source_id": "SRC_SUPPLY_07",
            "institution": "HOTOSM / OpenStreetMap via HDX S3",
            "dataset_name": "HOTOSM Indonesia Education Facilities (Clipped to 67 Kecamatan)",
            "source_url": url_edu,
            "accessed_at_utc": ts_edu_u,
            "accessed_at_wib": ts_edu_w,
            "http_status": st_edu,
            "reference_period": str(pkg_edu.get("dataset_date", "2026")),
            "geographic_level": "Point/Polygon POI (67-Kecamatan Clip)",
            "file_name": edu_path.name,
            "file_format": "GeoJSON",
            "records_retrieved": len(edu_clip),
            "sha256_checksum": sha256_file(edu_path),
            "license": pkg_edu.get("license_title", "ODC-ODbL"),
            "access_status": "success",
            "notes": "Clipped to 67-kecamatan union (Surabaya, Sidoarjo, Gresik).",
        }
    )
    print(f"[2d] Education POIs saved: {len(edu_clip)} features")

    hlth_clip, pkg_hlth, url_hlth, ts_hlth, st_hlth = clip_hotosm_layer(
        "hotosm_idn_health_facilities", "health.zip", "health_facilities.geojson", bbox, union_geom
    )
    hlth_path = SUPPLY_DIR / "health_osm.geojson"
    hlth_clip.to_file(hlth_path, driver="GeoJSON")
    ts_hlth_u, ts_hlth_w = ts_hlth.split("|")
    registry.append(
        {
            "source_id": "SRC_SUPPLY_08",
            "institution": "HOTOSM / OpenStreetMap via HDX S3",
            "dataset_name": "HOTOSM Indonesia Health Facilities (Clipped to 67 Kecamatan)",
            "source_url": url_hlth,
            "accessed_at_utc": ts_hlth_u,
            "accessed_at_wib": ts_hlth_w,
            "http_status": st_hlth,
            "reference_period": str(pkg_hlth.get("dataset_date", "2026")),
            "geographic_level": "Point/Polygon POI (67-Kecamatan Clip)",
            "file_name": hlth_path.name,
            "file_format": "GeoJSON",
            "records_retrieved": len(hlth_clip),
            "sha256_checksum": sha256_file(hlth_path),
            "license": pkg_hlth.get("license_title", "ODC-ODbL"),
            "access_status": "success",
            "notes": "Clipped to 67-kecamatan union (Surabaya, Sidoarjo, Gresik).",
        }
    )
    print(f"[2e] Health POIs saved: {len(hlth_clip)} features")

    # 2f. Trans Jatim & Bisangkot GitHub checks
    tj_clip, meta_tj = fetch_trans_jatim_stops(union_geom)
    registry.append(meta_tj)
    registry.append(check_bisangkot_repo())
    print(f"[2f] Trans Jatim stops saved: {len(tj_clip)} features; bisangkot logged as skipped_redundant")

    # 3. Aggregate monthly ridership (Suroboyo Bus + WiraWiri)
    df_ridership, metas_ridership = build_ridership_csv()
    registry.extend(metas_ridership)
    print(f"[3] Ridership CSV saved: {len(df_ridership)} rows")

    # 4. Write registry CSV
    reg_cols = [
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
    reg_path = META_DIR / "supply_source_registry.csv"
    with open(reg_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=reg_cols)
        writer.writeheader()
        for row in registry:
            writer.writerow({k: row.get(k, "") for k in reg_cols})
    print(f"[4] Registry saved: {reg_path} ({len(registry)} rows)")


if __name__ == "__main__":
    main()
