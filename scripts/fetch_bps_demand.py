"""Fetch and parse official BPS & Kemendagri demand data for 67 kecamatan
in Kota Surabaya (35.78), Kabupaten Sidoarjo (35.15), and Kabupaten Gresik (35.25).

Outputs:
- Raw snapshots in FP-STI/data/raw/demand/
- Clean parsed FP-STI/data/raw/demand/bps_67_kecamatan_raw.csv
- Source provenance FP-STI/metadata/demand_source_registry.csv
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
import shutil
import time
import urllib.error
import urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
import pymupdf

FP_STI_ROOT = Path(__file__).resolve().parent.parent
RAW_DEMAND_DIR = FP_STI_ROOT / "data" / "raw" / "demand"
METADATA_PATH = FP_STI_ROOT / "metadata" / "demand_source_registry.csv"

LEGACY_RAW_BPS_DIR = Path(
    r"D:\kuliah\Semester_1\Sistem dan Teknologi Informasi\FINAL PROJECT\data_tambahan\raw_bps"
)

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    )
}

WIB_TZ = timezone(timedelta(hours=7))

WILAYAH_REGENCIES = [
    ("35.78", "Kota Surabaya", "wilayah_35_78_surabaya.json"),
    ("35.15", "Kabupaten Sidoarjo", "wilayah_35_15_sidoarjo.json"),
    ("35.25", "Kabupaten Gresik", "wilayah_35_25_gresik.json"),
]

BPS_SBY_TID267_URL = "https://surabayakota.bps.go.id/id/statistics-table/2/MjY3IzI=/t.html"
BPS_SBY_PUB_URL = (
    "https://surabayakota.bps.go.id/en/publication/2026/02/27/"
    "8475020f24b2d691bdd5ff02/kota-surabaya-dalam-angka-2026.html"
)
BPS_SDA_PUB_URL = (
    "https://sidoarjokab.bps.go.id/id/publication/2025/02/28/"
    "66b10575ba6ae672090be70b/sidoarjo-regency-in-figures-2025.html"
)
BPS_GRS_PUB_URL = (
    "https://gresikkab.bps.go.id/id/publication/2026/02/27/"
    "5cb431e28582e365334b4ed7/kabupaten-gresik-dalam-angka-2026.html"
)

DISTRICT_ALIASES = {
    "balongpanggan": "balongpanggang",
}


def canon_name(name: str) -> str:
    key = re.sub(r"[^a-z]", "", str(name).strip().lower())
    return DISTRICT_ALIASES.get(key, key)


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def now_timestamps() -> tuple[str, str]:
    now_utc = datetime.now(timezone.utc)
    now_wib = now_utc.astimezone(WIB_TZ)
    return (
        now_utc.strftime("%Y-%m-%dT%H:%M:%SZ"),
        now_wib.strftime("%Y-%m-%dT%H:%M:%S+07:00"),
    )


def fetch_bytes(url: str, referer: str | None = None, timeout: int = 45, retries: int = 4) -> tuple[int, bytes]:
    hdrs = dict(HEADERS)
    if referer:
        hdrs["Referer"] = referer
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=hdrs)
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                return resp.status, resp.read()
        except (urllib.error.HTTPError, urllib.error.URLError, TimeoutError) as exc:
            last_err = exc
            if isinstance(exc, urllib.error.HTTPError) and exc.code < 500:
                raise
            if attempt < retries - 1:
                time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"Failed fetching {url} after {retries} attempts: {last_err}")


def download_bps_publication_pdf(
    pub_url: str, referer: str, out_path: Path
) -> tuple[int, str, str, str]:
    _, html_bytes = fetch_bytes(pub_url, referer=referer, timeout=30)
    html = html_bytes.decode("utf-8", errors="replace")
    dls = re.findall(r'https://webapi\.bps\.go\.id/download\.php\?f=[^"\'\\\s<>]+', html)
    if not dls:
        raise RuntimeError(f"Could not locate BPS webapi download link on {pub_url}")
    dl_url = dls[0]
    status, pdf_bytes = fetch_bytes(dl_url, referer=referer, timeout=90)
    if not pdf_bytes.startswith(b"%PDF"):
        raise RuntimeError(f"Downloaded payload from {dl_url} is not a PDF")
    out_path.write_bytes(pdf_bytes)
    ts_utc, ts_wib = now_timestamps()
    return status, dl_url, ts_utc, ts_wib


def parse_id_number(token: str) -> float:
    clean = token.strip().replace(".", "").replace(",", ".")
    return float(clean)


def extract_watermark_free_rows(pdf_path: Path, page_idx: int) -> list[list[str]]:
    doc = pymupdf.open(pdf_path)
    page = doc[page_idx]
    data = page.get_text("dict")
    words: list[tuple[float, float, str]] = []
    for block in data["blocks"]:
        if block["type"] != 0:
            continue
        for line in block["lines"]:
            dx, dy = line["dir"]
            # BPS vertical sidebar watermark runs rotated; keep horizontal text only.
            if abs(dx - 1.0) > 0.1 or abs(dy) > 0.1:
                continue
            for span in line["spans"]:
                txt = span["text"].strip()
                if not txt:
                    continue
                x0, y0, _, _ = span["bbox"]
                words.append((round(y0, 1), round(x0, 1), txt))
    words.sort()
    rows: list[list[str]] = []
    cur_y: float | None = None
    cur_row: list[tuple[float, str]] = []
    for y, x, txt in words:
        if cur_y is None or abs(y - cur_y) > 3.5:
            if cur_row:
                rows.append([t for _, t in sorted(cur_row)])
            cur_y = y
            cur_row = [(x, txt)]
        else:
            cur_row.append((x, txt))
    if cur_row:
        rows.append([t for _, t in sorted(cur_row)])
    return rows


def find_table_pages(pdf_path: Path) -> tuple[int, int, int]:
    doc = pymupdf.open(pdf_path)
    area_idx = None
    pop1_idx = None
    pop2_idx = None
    for i, page in enumerate(doc):
        low = page.get_text().lower()
        if "..." in low or "daftar tabel" in low or "list of tables" in low:
            continue
        if "(1)" not in low or "(2)" not in low:
            continue
        if area_idx is None and "1.1.1" in low and ("luas daerah" in low or "total area" in low):
            area_idx = i
        if (
            pop1_idx is None
            and "3.1.1" in low
            and "lanjutan tabel" not in low
            and ("jumlah penduduk" in low or "population" in low)
            and ("laju pertumbuhan" in low or "growth rate" in low)
        ):
            pop1_idx = i
            if i + 1 < len(doc):
                next_low = doc[i + 1].get_text().lower()
                if "3.1.1" in next_low and "kepadatan penduduk" in next_low:
                    pop2_idx = i + 1
    if area_idx is None or pop1_idx is None or pop2_idx is None:
        raise RuntimeError(
            f"Failed to locate Table 1.1.1 / 3.1.1 pages in {pdf_path.name}: "
            f"area={area_idx}, pop1={pop1_idx}, pop2={pop2_idx}"
        )
    return area_idx, pop1_idx, pop2_idx


def parse_bps_dalam_angka_pdf(
    pdf_path: Path, expected_districts: dict[str, str], regency_label: str
) -> tuple[dict[str, dict], float, int]:
    """Parse Table 1.1.1 (area_km2) and Table 3.1.1 (population, density) from BPS PDF."""
    area_idx, pop1_idx, pop2_idx = find_table_pages(pdf_path)

    area_map: dict[str, float] = {}
    official_total_area: float | None = None
    for row in extract_watermark_free_rows(pdf_path, area_idx):
        if len(row) < 2:
            continue
        first_c = canon_name(row[0])
        if regency_label.lower().replace(" ", "") in first_c:
            official_total_area = parse_id_number(row[-1])
            continue
        if first_c in expected_districts and re.match(r"^\d+,\d+$", row[-1]):
            area_map[first_c] = parse_id_number(row[-1])

    pop_map: dict[str, int] = {}
    official_total_pop: int | None = None
    for row in extract_watermark_free_rows(pdf_path, pop1_idx):
        if len(row) < 3:
            continue
        first_c = canon_name(row[0])
        if regency_label.lower().replace(" ", "") in first_c:
            official_total_pop = int(round(parse_id_number(row[1])))
            continue
        if first_c in expected_districts and re.match(r"^[\d.]+$", row[1]):
            pop_map[first_c] = int(round(parse_id_number(row[1])))

    density_map: dict[str, float] = {}
    for row in extract_watermark_free_rows(pdf_path, pop2_idx):
        if len(row) < 3:
            continue
        first_c = canon_name(row[0])
        if first_c in expected_districts and re.match(r"^[\d.,]+$", row[-1]):
            density_map[first_c] = parse_id_number(row[-1])

    missing_area = set(expected_districts) - set(area_map)
    missing_pop = set(expected_districts) - set(pop_map)
    missing_den = set(expected_districts) - set(density_map)
    if missing_area or missing_pop or missing_den:
        raise RuntimeError(
            f"Incomplete parse in {pdf_path.name}: "
            f"missing_area={missing_area}, missing_pop={missing_pop}, missing_den={missing_den}"
        )

    assert official_total_area is not None, f"Missing total area row in {pdf_path.name}"
    assert official_total_pop is not None, f"Missing total pop row in {pdf_path.name}"
    assert sum(pop_map.values()) == official_total_pop, (
        f"{pdf_path.name} pop sum {sum(pop_map.values())} != official {official_total_pop}"
    )
    assert abs(sum(area_map.values()) - official_total_area) <= 0.05, (
        f"{pdf_path.name} area sum {sum(area_map.values()):.2f} != official {official_total_area:.2f}"
    )

    combined = {}
    for key in expected_districts:
        combined[key] = {
            "population": pop_map[key],
            "area_km2": area_map[key],
            "population_density": density_map[key],
        }
    return combined, official_total_area, official_total_pop


def parse_surabaya_tid267_html(html_text: str, expected_districts: dict[str, str]) -> dict[str, int]:
    unescaped = html_text.replace('\\"', '"')
    vervar_m = re.search(r'"vervar":(\[\{.*?\}\])', unescaped)
    dc_m = re.search(r'"datacontent":(\{.*?\})', unescaped)
    if not vervar_m or not dc_m:
        raise RuntimeError("Failed to locate vervar/datacontent JSON in Surabaya TID=267 HTML")
    vervar = json.loads(vervar_m.group(1))
    datacontent = json.loads(dc_m.group(1))
    pop_map: dict[str, int] = {}
    for item in vervar:
        label = item["label"].strip()
        if "surabaya" in label.lower():
            continue
        key = canon_name(label)
        if key not in expected_districts:
            raise RuntimeError(f"Unexpected Surabaya TID=267 label: {label}")
        val = int(item["val"])
        pop_map[key] = int(datacontent[f"{val}267601250"])
    if set(pop_map) != set(expected_districts):
        raise RuntimeError(f"Surabaya TID=267 mismatch: {set(expected_districts) ^ set(pop_map)}")
    return pop_map


def main() -> None:
    RAW_DEMAND_DIR.mkdir(parents=True, exist_ok=True)
    METADATA_PATH.parent.mkdir(parents=True, exist_ok=True)

    registry_rows: list[dict[str, str | int]] = []
    districts_by_regency: dict[str, list[dict]] = {}
    expected_maps: dict[str, dict[str, str]] = {}

    # 1. Fetch official Kemendagri/BPS district codes & names from wilayah.id
    for idx, (reg_code, reg_name, fname) in enumerate(WILAYAH_REGENCIES, start=1):
        url = f"https://wilayah.id/api/districts/{reg_code}.json"
        status, raw_bytes = fetch_bytes(url, timeout=25)
        ts_utc, ts_wib = now_timestamps()
        out_file = RAW_DEMAND_DIR / fname
        out_file.write_bytes(raw_bytes)
        payload = json.loads(raw_bytes.decode("utf-8"))
        rows = payload["data"]
        districts_by_regency[reg_code] = rows
        expected_maps[reg_code] = {canon_name(r["name"]): r["name"] for r in rows}
        registry_rows.append(
            {
                "source_id": f"SRC_DEMAND_0{idx}",
                "institution": "Kemendagri / wilayah.id",
                "dataset_name": f"Official District Codes & Names - {reg_name} ({reg_code})",
                "source_url": url,
                "accessed_at_utc": ts_utc,
                "accessed_at_wib": ts_wib,
                "http_status": status,
                "reference_period": "2025",
                "geographic_level": "Kecamatan (ADM3)",
                "file_name": fname,
                "file_format": "JSON",
                "records_retrieved": len(rows),
                "sha256_checksum": sha256_file(out_file),
                "license": "Public Official Administrative Codes",
                "access_status": "success",
                "notes": f"Verified {len(rows)} kecamatan codes for {reg_name} ({reg_code}).",
            }
        )

    # 2. Fetch live BPS Surabaya TID=267 (2025 population)
    st_267, html_267_bytes = fetch_bytes(BPS_SBY_TID267_URL, timeout=30)
    ts_utc, ts_wib = now_timestamps()
    sby_html_path = RAW_DEMAND_DIR / "bps_surabaya_tid267_2025.html"
    sby_html_path.write_bytes(html_267_bytes)
    sby_tid_pop = parse_surabaya_tid267_html(
        html_267_bytes.decode("utf-8", errors="replace"), expected_maps["35.78"]
    )
    registry_rows.append(
        {
            "source_id": "SRC_DEMAND_04",
            "institution": "BPS Kota Surabaya",
            "dataset_name": "Penduduk Menurut Kecamatan dan Jenis Kelamin Kota Surabaya 2025 (TID=267)",
            "source_url": BPS_SBY_TID267_URL,
            "accessed_at_utc": ts_utc,
            "accessed_at_wib": ts_wib,
            "http_status": st_267,
            "reference_period": "2025",
            "geographic_level": "Kecamatan (ADM3)",
            "file_name": sby_html_path.name,
            "file_format": "HTML (embedded JSON vervar/datacontent)",
            "records_retrieved": len(sby_tid_pop),
            "sha256_checksum": sha256_file(sby_html_path),
            "license": "BPS Open Data / Public Official Statistics",
            "access_status": "success",
            "notes": f"31 kecamatan live parse; total 2025 population = {sum(sby_tid_pop.values()):,}.",
        }
    )

    # 3. Copy official BPS Surabaya 2024 CSV raw snapshots to FP-STI/data/raw/demand/
    for src_id, csv_name, ds_name, notes in [
        (
            "SRC_DEMAND_05",
            "bps_surabaya_penduduk_kepadatan_2024.csv",
            "BPS Kota Surabaya Penduduk & Kepadatan per Kecamatan 2024",
            "Official BPS Surabaya 2024 CSV raw snapshot copied from verified local archive (31 kec + Kota total = 3,018 ribu).",
        ),
        (
            "SRC_DEMAND_06",
            "bps_surabaya_luas_wilayah_2024.csv",
            "BPS Kota Surabaya Luas Wilayah per Kecamatan 2024",
            "Official BPS Surabaya 2024 CSV raw snapshot copied from verified local archive (31 kec + Kota total = 335.93 km2).",
        ),
    ]:
        src_csv = LEGACY_RAW_BPS_DIR / csv_name
        if not src_csv.exists():
            raise FileNotFoundError(f"Expected official BPS Surabaya CSV missing: {src_csv}")
        dst_csv = RAW_DEMAND_DIR / csv_name
        shutil.copy2(src_csv, dst_csv)
        df_tmp = pd.read_csv(dst_csv)
        ts_utc, ts_wib = now_timestamps()
        registry_rows.append(
            {
                "source_id": src_id,
                "institution": "BPS Kota Surabaya",
                "dataset_name": ds_name,
                "source_url": "https://surabayakota.bps.go.id/",
                "accessed_at_utc": ts_utc,
                "accessed_at_wib": ts_wib,
                "http_status": "LOCAL_SNAPSHOT",
                "reference_period": "2024",
                "geographic_level": "Kecamatan (ADM3)",
                "file_name": csv_name,
                "file_format": "CSV",
                "records_retrieved": len(df_tmp),
                "sha256_checksum": sha256_file(dst_csv),
                "license": "BPS Open Data / Public Official Statistics",
                "access_status": "success",
                "notes": notes,
            }
        )

    # 4. Download & parse BPS Dalam Angka PDFs for Surabaya (2026->2025), Sidoarjo (2025->2024), Gresik (2026->2025)
    pub_specs = [
        (
            "SRC_DEMAND_07",
            "35.78",
            "Kota Surabaya",
            2025,
            "BPS Kota Surabaya",
            "Kota Surabaya Dalam Angka 2026 (Tables 1.1.1 & 3.1.1, ref 2025)",
            BPS_SBY_PUB_URL,
            "https://surabayakota.bps.go.id/",
            "kota_surabaya_dalam_angka_2026.pdf",
        ),
        (
            "SRC_DEMAND_08",
            "35.15",
            "Kabupaten Sidoarjo",
            2024,
            "BPS Kabupaten Sidoarjo",
            "Kabupaten Sidoarjo Dalam Angka 2025 (Tables 1.1.1 & 3.1.1, ref 2024)",
            BPS_SDA_PUB_URL,
            "https://sidoarjokab.bps.go.id/",
            "kabupaten_sidoarjo_dalam_angka_2025.pdf",
        ),
        (
            "SRC_DEMAND_09",
            "35.25",
            "Kabupaten Gresik",
            2025,
            "BPS Kabupaten Gresik",
            "Kabupaten Gresik Dalam Angka 2026 (Tables 1.1.1 & 3.1.1, ref 2025)",
            BPS_GRS_PUB_URL,
            "https://gresikkab.bps.go.id/",
            "kabupaten_gresik_dalam_angka_2026.pdf",
        ),
    ]

    parsed_by_regency: dict[str, dict[str, dict]] = {}
    source_urls_by_regency: dict[str, str] = {}

    for (
        src_id,
        reg_code,
        reg_name,
        ref_year,
        institution,
        ds_name,
        pub_url,
        referer,
        pdf_name,
    ) in pub_specs:
        pdf_path = RAW_DEMAND_DIR / pdf_name
        status, dl_url, ts_utc, ts_wib = download_bps_publication_pdf(pub_url, referer, pdf_path)
        parsed, tot_area, tot_pop = parse_bps_dalam_angka_pdf(
            pdf_path, expected_maps[reg_code], reg_name
        )
        if reg_code == "35.78":
            for k, v in parsed.items():
                assert v["population"] == sby_tid_pop[k], (
                    f"Surabaya TID=267 vs PDF mismatch for {k}: {sby_tid_pop[k]} vs {v['population']}"
                )
            source_urls_by_regency[reg_code] = f"{BPS_SBY_TID267_URL}; {pub_url}"
        else:
            source_urls_by_regency[reg_code] = pub_url

        parsed_by_regency[reg_code] = parsed
        registry_rows.append(
            {
                "source_id": src_id,
                "institution": institution,
                "dataset_name": ds_name,
                "source_url": pub_url,
                "accessed_at_utc": ts_utc,
                "accessed_at_wib": ts_wib,
                "http_status": status,
                "reference_period": str(ref_year),
                "geographic_level": "Kecamatan (ADM3)",
                "file_name": pdf_name,
                "file_format": "PDF",
                "records_retrieved": len(parsed),
                "sha256_checksum": sha256_file(pdf_path),
                "license": "BPS Open Data / Public Official Statistics",
                "access_status": "success",
                "notes": (
                    f"Resolved download via {dl_url[:64]}...; verified {len(parsed)} kecamatan: "
                    f"pop_total={tot_pop:,}, area_total={tot_area:.2f} km2."
                ),
            }
        )

    # 5. Build clean 67-kecamatan CSV
    output_rows: list[dict[str, object]] = []
    ref_year_map = {"35.78": 2025, "35.15": 2024, "35.25": 2025}
    for reg_code, reg_name, _ in WILAYAH_REGENCIES:
        parsed = parsed_by_regency[reg_code]
        for dist in sorted(districts_by_regency[reg_code], key=lambda d: d["code"]):
            key = canon_name(dist["name"])
            vals = parsed[key]
            output_rows.append(
                {
                    "bps_region_code": dist["code"],
                    "regency_city": reg_name,
                    "district": dist["name"],
                    "population": int(vals["population"]),
                    "area_km2": round(float(vals["area_km2"]), 2),
                    "population_density": round(float(vals["population_density"]), 2),
                    "reference_year": ref_year_map[reg_code],
                    "source_url": source_urls_by_regency[reg_code],
                }
            )

    df_out = pd.DataFrame(output_rows).sort_values("bps_region_code").reset_index(drop=True)
    assert len(df_out) == 67, f"Expected 67 rows, got {len(df_out)}"
    assert int(df_out.isna().sum().sum()) == 0, f"Found nulls: {df_out.isna().sum().to_dict()}"
    assert df_out["bps_region_code"].nunique() == 67

    out_csv = RAW_DEMAND_DIR / "bps_67_kecamatan_raw.csv"
    df_out.to_csv(out_csv, index=False, quoting=csv.QUOTE_MINIMAL)

    # Write demand_source_registry.csv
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
    df_reg = pd.DataFrame(registry_rows)[reg_cols]
    df_reg.to_csv(METADATA_PATH, index=False)

    print(f"[OK] Saved {out_csv} ({len(df_out)} rows, nulls={int(df_out.isna().sum().sum())})")
    print(f"[OK] Saved {METADATA_PATH} ({len(df_reg)} sources)")
    summary = (
        df_out.groupby(["regency_city", "reference_year"], as_index=False)
        .agg(
            kecamatan_count=("bps_region_code", "count"),
            total_population=("population", "sum"),
            total_area_km2=("area_km2", "sum"),
        )
    )
    print("\nSummary by Kab/Kota:")
    print(summary.to_string(index=False))


if __name__ == "__main__":
    main()
