import React, { useMemo, useState } from 'react';
import {
  ArrowSquareOut,
  BookOpen,
  CheckCircle,
  Flask,
  GitBranch,
  Globe,
  Kanban,
  MagnifyingGlass,
  Notebook,
  ShieldCheck,
  Stack,
} from '@phosphor-icons/react';
import { DataStatusBadge } from '../SptiKpiCard.jsx';
import {
  formatDec,
  formatInt,
  formatTimestampWib,
} from '../../utils/sptiFormatters.js';

const CRISP_DM_PHASES = [
  {
    step: '01',
    phase: 'Business Understanding',
    summary:
      'Menjawab kebutuhan Dishub & pengambil kebijakan Kota Surabaya dalam mengevaluasi ridership, produktivitas 180 armada aktif di 17 koridor, biaya subsidi BBM + pemeliharaan, serta kecukupan anggaran APBD 2022-2027.',
  },
  {
    step: '02',
    phase: 'Data Understanding',
    summary:
      'Audit 28 sumber data primer (BPS Kota Surabaya 2025, Kemendagri 35.78, Dishub Suroboyo Bus & WiraWiri, alokasi APBD Pemkot Surabaya 2022-2027, OSM/HOTOSM halte, BusMapSby, Jatim Bus Tracker) beserta deteksi kelengkapan.',
  },
  {
    step: '03',
    phase: 'Data Preparation',
    summary:
      'Pembatasan ketat ke 31 kecamatan Kota Surabaya, proyeksi metrik EPSG:32749, deduplikasi titik pemberhentian radius 35m (1.038 titik OSM menjadi 765 lokasi fisik), dan sinkronisasi 17 koridor aktif (180 unit).',
  },
  {
    step: '04',
    phase: 'Modeling',
    summary:
      'Pemodelan indeks Demand/Supply/Gap Surabaya, K-Means spasial (K=3), model operasional & finansial bulanan (tarif Rp5.000/pax vs BBM + Pemeliharaan disubsidi), SARIMA/Holt-Winters, Z-score/IQR, dan simulator skenario.',
  },
  {
    step: '05',
    phase: 'Evaluation',
    summary:
      'Validasi holdout kronologis 6 bulan (2026-06 s.d. 2026-11) murni data aktual tanpa data sintetis, evaluasi sensitivitas 6 penggerak utama, dan verifikasi otomatis nol NaN/Infinity.',
  },
  {
    step: '06',
    phase: 'Deployment',
    summary:
      'Sinkronisasi 3-arah melalui repositori GitHub (naminai/FP-STI), notebook CRISP-DM Google Colab, dan dashboard web interaktif Vercel dengan tampilan operasional Base yang terpadu.',
  },
];

const COVERAGE_MATRIX = [
  {
    domain: 'Ridership Suroboyo Bus',
    period: '2018-04 s.d. 2026-11 (104 bln)',
    granularity: 'Kota Surabaya / Koridor (R1, R2, R4, R5)',
    status: 'ACTUAL',
    notes: 'Observasi langsung Dishub Surabaya; bulan tidak aktif dipertahankan kosong (bukan 0).',
  },
  {
    domain: 'Ridership WiraWiri Suroboyo',
    period: '2023-06 s.d. 2026-11 (42 bln)',
    granularity: 'Kota Surabaya / Koridor (FD 01 s.d. FD 13)',
    status: 'ACTUAL',
    notes: 'Mulai beroperasi 2023-06; FD 01 digabung ke R5 pada 2026 dan FD 14 terpetakan di rute (ridership N/A).',
  },
  {
    domain: 'Armada Aktif per Koridor (17 Koridor = 180 Unit)',
    period: 'Snapshot Operasional 2026',
    granularity: '40 SB (R1, R2, R4, R5) + 140 WW (FD 02..FD 14)',
    status: 'ACTUAL',
    notes: '40 Suroboyo Bus aktif dari 65 terdaftar (25 cadangan/perawatan) dan 140 WiraWiri aktif.',
  },
  {
    domain: 'Dana Anggaran APBD Transportasi Umum',
    period: '2022 s.d. 2027 (Tercatat, Rencana, Ideal)',
    granularity: 'Tahunan Pemkot Surabaya',
    status: 'ACTUAL',
    notes: '2022-2024 tercatat (Rp68,2 M; Rp59,4 M; Rp108,3 M), 2025 interpolasi (Rp238,18 M), 2026 (Rp368,06 M), 2027 rencana (Rp378,0 M) vs ideal (Rp660,0 M).',
  },
  {
    domain: 'Demografi & Batas Wilayah',
    period: 'Referensi 2025 (31 Kecamatan)',
    granularity: 'Kecamatan (ADM3, Kode 35.78.xx)',
    status: 'ACTUAL',
    notes: 'BPS Kota Surabaya Dalam Angka 2026 & Kemendagri; Sidoarjo/Gresik dikecualikan.',
  },
  {
    domain: 'Audit Titik Pemberhentian & Buffer 400m',
    period: 'Snapshot OSM 2026-12',
    granularity: '765 lokasi fisik (18 Premium, 183 Standar, 564 Sederhana)',
    status: 'DERIVED',
    notes: 'Deduplikasi radius 35m dari 1.038 titik OSM (EPSG:32749); 10 stasiun KAI & 37 halte Trans Jatim berstatus konteks.',
  },
  {
    domain: 'Model Operasional & Finansial Bulanan',
    period: '2018-04 s.d. 2026-11 (Low/Base/High)',
    granularity: 'Layanan x Bulan x Skenario (438 baris)',
    status: 'DERIVED',
    notes: 'Tarif efektif Rp5.000/pax vs biaya BBM + Pemeliharaan disubsidi per bulan.',
  },
  {
    domain: 'Proyeksi Ridership 6 Bulan',
    period: '2026-12 s.d. 2027-05 (t+1 s.d. t+6)',
    granularity: 'Per Layanan (SARIMA, PI 80% & 95%)',
    status: 'FORECAST',
    notes: 'Dilatih murni pada ridership aktual tanpa variabel eksogen dan tanpa data sintetis.',
  },
];

const TAXONOMY_ITEMS = [
  {
    status: 'ACTUAL',
    title: 'Data Primer / Observasi Resmi',
    detail:
      'Angka resmi dari BPS Kota Surabaya, Kemendagri, pagu APBD Pemkot Surabaya, inventaris 180 unit aktif, dan laporan penumpang Dishub Surabaya (boardings).',
  },
  {
    status: 'DERIVED',
    title: 'Metrik Turunan & Model Operasional Base',
    detail:
      'Hasil perhitungan deterministik dari data aktual (Surabaya Demand/Supply/Gap Index, MoM/YoY, Z-Score, pendapatan Rp5.000/pax, biaya BBM + pemeliharaan bulanan).',
  },
  {
    status: 'FORECAST',
    title: 'Proyeksi Deret Waktu',
    detail:
      'Nilai prediksi masa depan (2026-12 s.d. 2027-05) beserta interval prediksi 80% dan 95% dari model deret waktu terbaik pada holdout 6 bulan.',
  },
  {
    status: 'SYNTHETIC',
    title: 'Data Sintetis (Dilarang untuk Model & KPI)',
    detail:
      'Penanda khusus apabila terdapat data uji/ilustrasi. Kebijakan proyek melarang penggunaan data sintetis dalam pelatihan model peramalan maupun KPI utama.',
  },
];

const FORMULA_CARDS = [
  {
    group: 'Model Operasional (180 Armada Aktif)',
    items: [
      {
        name: 'Armada Aktif Operasional (2026)',
        formula: 'Active Fleet = 40 Suroboyo Bus (R1, R2, R4, R5) + 140 WiraWiri (FD 02..FD 14) = 180 unit (17 koridor)',
      },
      {
        name: 'Total Trips & Vehicle-km',
        formula: 'Total Trips = Active Fleet * Ritase/Hari * Hari Kalender;  Vehicle-km = Total Trips * Avg Trip km',
      },
      {
        name: 'Produktivitas Penumpang',
        formula: 'Pax/Trip = Actual Pax / Total Trips;  Pax/Unit/Day = Actual Pax / (Active Fleet * Hari Kalender)',
      },
      {
        name: 'Konsumsi BBM (Liter)',
        formula: 'Fuel Liters = Sum_kategori( (Vehicle-km * Share_armada) / Efisiensi_km_per_liter )',
      },
    ],
  },
  {
    group: 'Model Finansial Disubsidi (BBM & Pemeliharaan)',
    items: [
      {
        name: 'Fare Revenue (Tarif Efektif Rp5.000/pax)',
        formula: 'Fare Revenue = Actual Pax * Rp5.000/pax (Suroboyo Bus & WiraWiri Suroboyo pada Base)',
      },
      {
        name: 'Operating Cost (BBM + Pemeliharaan Saja)',
        formula: 'Operating Cost = Fuel Cost (BBM Solar/Pertalite) + Monthly Maintenance Cost',
      },
      {
        name: 'Net Operational Gap',
        formula: 'Net Operational Gap = Operating Cost - Fare Revenue',
      },
      {
        name: 'Farebox Recovery Ratio',
        formula: 'Farebox Recovery (%) = (Fare Revenue / Operating Cost) * 100%',
      },
    ],
  },
  {
    group: 'Alokasi Dana Anggaran APBD (2022-2027)',
    items: [
      {
        name: 'Realisasi & Interpolasi (2022-2025)',
        formula: '2022: Rp68,2 M | 2023: Rp59,4 M | 2024: Rp108,3 M | 2025: Rp238,18 M (interpolasi transisi)',
      },
      {
        name: 'Pagu 2026 & Rencana 2027 (+2,7% YoY)',
        formula: 'APBD 2026 = Rp378,0 M / 1,027 = Rp368,06 M (Rp30,67 M/bln);  Rencana 2027 = Rp378,0 M (Rp31,50 M/bln)',
      },
      {
        name: 'Gap Kebutuhan Ideal 2027 (Rp660,0 M)',
        formula: 'Gap Ideal 2027 = Rp660,0 M - Rp378,0 M = Rp282,0 M  (Tingkat Pemenuhan = 57,27%)',
      },
    ],
  },
  {
    group: 'Peramalan & Deteksi Anomali',
    items: [
      {
        name: 'Metrik Akurasi Holdout (6M)',
        formula: 'MAE = mean(|y - yhat|); RMSE = sqrt(mean((y - yhat)^2)); WAPE = sum(|err|) / sum(y) * 100%',
      },
      {
        name: 'Rolling Z-Score (12 Bulan)',
        formula: 'z_t = (y_t - rolling_mean_12m) / rolling_std_12m; Anomali jika |z_t| >= 2.0 (min 6 observasi)',
      },
      {
        name: 'Batas IQR',
        formula: 'Anomali IQR jika y_t < Q1 - 1.5*IQR atau y_t > Q3 + 1.5*IQR (indikator non-kausal)',
      },
    ],
  },
];

const DEFAULT_LINKS = {
  repo: 'https://github.com/naminai/FP-STI',
  project: 'https://github.com/users/naminai/projects/4',
  colab: 'https://colab.research.google.com/drive/1jAUSYABlaBsfFw_qgFEdiI3o4lEbzHrg?usp=sharing',
  dashboard: 'https://fp-sti.vercel.app',
  dashboardBackup: 'https://dashboard-sti.vercel.app',
};

export default function MethodologyPage({ spti, sync }) {
  const [sourceQuery, setSourceQuery] = useState('');
  const [estQuery, setEstQuery] = useState('');
  const [manifestQuery, setManifestQuery] = useState('');

  const meta = spti?.metadata || {};
  const sbySum = spti?.surabaya_summary || {};
  const links = {
    repo: sync?.links?.repo || meta?.integration_links?.github_repo || DEFAULT_LINKS.repo,
    project: sync?.links?.project || meta?.integration_links?.github_project || DEFAULT_LINKS.project,
    colab: sync?.links?.colab || meta?.integration_links?.google_colab || DEFAULT_LINKS.colab,
    dashboard:
      sync?.links?.dashboard || meta?.integration_links?.vercel_dashboard || DEFAULT_LINKS.dashboard,
    dashboardBackup:
      sync?.links?.dashboardBackup ||
      meta?.integration_links?.vercel_dashboard_backup ||
      DEFAULT_LINKS.dashboardBackup,
  };

  const sources = useMemo(() => {
    const rows = Array.isArray(spti?.registries?.sources) ? spti.registries.sources : [];
    const q = sourceQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.source_id, r.category, r.institution, r.dataset_name, r.file_name]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [spti, sourceQuery]);

  const estimations = useMemo(() => {
    const rows = Array.isArray(spti?.registries?.estimations) ? spti.registries.estimations : [];
    const q = estQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) =>
      [r.estimation_id, r.domain, r.parameter_name, r.formula_or_method, r.applied_to]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q))
    );
  }, [spti, estQuery]);

  const shaEntries = useMemo(() => {
    const entries = Object.entries(meta?.sha256_manifest || {});
    const q = manifestQuery.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      ([path, hash]) => path.toLowerCase().includes(q) || hash.toLowerCase().includes(q)
    );
  }, [meta, manifestQuery]);

  return (
    <div className="space-y-6">
      {/* CRISP-DM 6 Phases & Surabaya Scope */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpen size={19} weight="bold" className="text-[#315B91]" aria-hidden="true" />
            <h2 className="text-base sm:text-lg font-bold text-[#172B46]">
              Kerangka Kerja CRISP-DM &amp; Ruang Lingkup Kota Surabaya
            </h2>
          </div>
          <DataStatusBadge status="ACTUAL" />
        </div>

        <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] p-3.5 text-xs text-[#172B46] space-y-1.5">
          <div className="font-bold">Batas Geografis &amp; Layanan Resmi SPTI</div>
          <p className="leading-relaxed">
            Seluruh KPI operasional, finansial, inventaris fisik, dan indeks kesenjangan pada dashboard ini dibatasi secara ketat pada{' '}
            <strong>{meta.total_kecamatan || 31} Kecamatan Kota Surabaya</strong> (populasi{' '}
            <span className="tabular-nums font-semibold">{formatInt(sbySum.total_population || meta.total_population)}</span> jiwa, luas{' '}
            <span className="tabular-nums font-semibold">{formatDec(sbySum.total_area_km2 || meta.total_area_km2, 2)} km2</span>, kepadatan{' '}
            <span className="tabular-nums font-semibold">{formatDec(sbySum.population_density || meta.overall_population_density, 2)} jiwa/km2</span>) untuk layanan{' '}
            <strong>Suroboyo Bus (40 unit aktif / 65 terdaftar) &amp; WiraWiri Suroboyo (140 unit aktif)</strong> pada 17 koridor. Wilayah Sidoarjo/Gresik dikeluarkan dari agregasi Surabaya, sedangkan 10 stasiun kereta api dan koridor/halte Trans Jatim (37 halte) dipertahankan sebagai konteks spasial.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {CRISP_DM_PHASES.map((p) => (
            <div
              key={p.step}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-[#172B46] text-white text-[11px] font-bold font-mono-num">
                  {p.step}
                </span>
                <h3 className="text-xs font-bold text-[#172B46]">{p.phase}</h3>
              </div>
              <p className="text-xs text-[#475569] leading-relaxed">{p.summary}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Data Coverage Matrix & Taxonomy */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Stack size={18} weight="bold" className="text-[#15978C]" aria-hidden="true" />
            <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
              Matriks Cakupan Data &amp; Taksonomi Status Data
            </h3>
          </div>
          <DataStatusBadge status="DERIVED" compact />
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F6F9] text-[#475569] uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Domain Data</th>
                <th className="px-3 py-2.5 font-semibold">Periode / Cakupan</th>
                <th className="px-3 py-2.5 font-semibold">Granularitas</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Catatan Batasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {COVERAGE_MATRIX.map((row) => (
                <tr key={row.domain} className="hover:bg-[#F8FAFC]">
                  <td className="px-3 py-2.5 font-semibold text-[#172B46]">{row.domain}</td>
                  <td className="px-3 py-2.5 text-[#0F172A] tabular-nums">{row.period}</td>
                  <td className="px-3 py-2.5 text-[#475569]">{row.granularity}</td>
                  <td className="px-3 py-2.5">
                    <DataStatusBadge status={row.status} compact />
                  </td>
                  <td className="px-3 py-2.5 text-[#475569]">{row.notes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {TAXONOMY_ITEMS.map((t) => (
            <div
              key={t.status}
              className="rounded-lg border border-[#E2E8F0] bg-white p-3 space-y-2"
            >
              <DataStatusBadge status={t.status} />
              <div className="text-xs font-bold text-[#172B46]">{t.title}</div>
              <p className="text-[11px] text-[#475569] leading-relaxed">{t.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Explicit Mathematical Formulas */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Flask size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
            <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
              Rumus Eksplisit Operasional, Finansial (BBM &amp; Pemeliharaan), APBD, &amp; Peramalan
            </h3>
          </div>
          <DataStatusBadge status="DERIVED" compact />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {FORMULA_CARDS.map((card) => (
            <div
              key={card.group}
              className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 space-y-2.5"
            >
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#315B91]">
                {card.group}
              </h4>
              <div className="space-y-2">
                {card.items.map((it) => (
                  <div key={it.name} className="space-y-0.5">
                    <div className="text-xs font-semibold text-[#172B46]">{it.name}</div>
                    <div className="font-mono-num text-[11px] text-[#0F172A] bg-white border border-[#E2E8F0] rounded px-2.5 py-1.5 break-words">
                      {it.formula}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Parameter Registry Table */}
      <section className="spti-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Registri Parameter Model ({estimations.length} Parameter)
              </h3>
              <DataStatusBadge status="DERIVED" compact />
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Seluruh parameter operasional, finansial (Rp5.000/pax, BBM + Pemeliharaan), anggaran APBD, dan armada aktif 180 unit beserta batas Low/Base/High.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <MagnifyingGlass
              size={14}
              weight="bold"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={estQuery}
              onChange={(e) => setEstQuery(e.target.value)}
              placeholder="Cari ID atau parameter..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg max-h-[360px] overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F6F9] text-[#475569] uppercase tracking-wider text-[11px] sticky top-0">
              <tr>
                <th className="px-3 py-2.5 font-semibold">ID</th>
                <th className="px-3 py-2.5 font-semibold">Domain</th>
                <th className="px-3 py-2.5 font-semibold">Parameter</th>
                <th className="px-3 py-2.5 font-semibold text-right">Low</th>
                <th className="px-3 py-2.5 font-semibold text-right">Base</th>
                <th className="px-3 py-2.5 font-semibold text-right">High</th>
                <th className="px-3 py-2.5 font-semibold">Formula / Metode</th>
                <th className="px-3 py-2.5 font-semibold">Keterbatasan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
              {estimations.map((e) => (
                <tr key={e.estimation_id} className="hover:bg-[#F8FAFC]">
                  <td className="px-3 py-2 font-mono-num font-semibold text-[#315B91] whitespace-nowrap">
                    {e.estimation_id}
                  </td>
                  <td className="px-3 py-2 text-[#475569] whitespace-nowrap">{e.domain}</td>
                  <td className="px-3 py-2 font-semibold text-[#172B46]">
                    {e.parameter_name}{' '}
                    <span className="text-[10px] text-[#64748B] font-normal">({e.unit})</span>
                  </td>
                  <td className="px-3 py-2 text-right">{e.low_value}</td>
                  <td className="px-3 py-2 text-right font-semibold text-[#172B46]">
                    {e.base_value}
                  </td>
                  <td className="px-3 py-2 text-right">{e.high_value}</td>
                  <td className="px-3 py-2 text-[#475569] font-sans max-w-[240px]">
                    {e.formula_or_method}
                  </td>
                  <td className="px-3 py-2 text-[#64748B] font-sans max-w-[240px]">
                    {e.limitation}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Source Registry Table */}
      <section className="spti-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Source Registry ({sources.length} Sumber Data Primer)
              </h3>
              <DataStatusBadge status="ACTUAL" compact />
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Jejak audit pengambilan data mentah beserta checksum SHA-256 dan periode referensi.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <MagnifyingGlass
              size={14}
              weight="bold"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={sourceQuery}
              onChange={(e) => setSourceQuery(e.target.value)}
              placeholder="Cari institusi atau dataset..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[#E2E8F0] text-xs bg-white"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg max-h-[360px] overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F6F9] text-[#475569] uppercase tracking-wider text-[11px] sticky top-0">
              <tr>
                <th className="px-3 py-2.5 font-semibold">ID</th>
                <th className="px-3 py-2.5 font-semibold">Kategori</th>
                <th className="px-3 py-2.5 font-semibold">Institusi</th>
                <th className="px-3 py-2.5 font-semibold">Dataset</th>
                <th className="px-3 py-2.5 font-semibold">Periode</th>
                <th className="px-3 py-2.5 font-semibold text-right">Baris</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold">Tautan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
              {sources.map((s) => {
                const isWebUrl = String(s.source_url || '').startsWith('http');
                return (
                  <tr key={s.source_id} className="hover:bg-[#F8FAFC]">
                    <td className="px-3 py-2 font-mono-num font-semibold text-[#315B91] whitespace-nowrap">
                      {s.source_id}
                    </td>
                    <td className="px-3 py-2 text-[#475569] whitespace-nowrap">{s.category}</td>
                    <td className="px-3 py-2 font-medium text-[#172B46]">{s.institution}</td>
                    <td className="px-3 py-2 text-[#0F172A]">{s.dataset_name}</td>
                    <td className="px-3 py-2 text-[#475569] whitespace-nowrap">
                      {s.reference_period}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-num">
                      {s.records_retrieved || 'N/A'}
                    </td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[10px] font-semibold">
                        {s.access_status}
                      </span>
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {isWebUrl ? (
                        <a
                          href={s.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[#315B91] font-semibold hover:underline"
                        >
                          <span>Sumber</span>
                          <ArrowSquareOut size={12} aria-hidden="true" />
                        </a>
                      ) : (
                        <span className="text-[11px] text-[#64748B]">Arsip Lokal</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Research Paper Alignment & 3-Way GitHub/Colab/Vercel Sync Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="spti-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
              Keselarasan Riset Akademik (CRISP-DM)
            </h3>
            <DataStatusBadge status="ACTUAL" compact />
          </div>

          <div className="space-y-2 text-xs">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#315B91]">
                Judul Indonesia
              </div>
              <p className="font-semibold text-[#172B46] leading-relaxed">
                Pengembangan Business Intelligence Dashboard untuk Evaluasi Kinerja Operasional, Finansial, dan Pengelolaan Aset Transportasi Publik Kota Surabaya Menggunakan Pendekatan CRISP-DM
              </p>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[#15978C]">
                English Title
              </div>
              <p className="font-semibold text-[#172B46] leading-relaxed">
                Surabaya Public Transport Intelligence: A Business Intelligence Dashboard for Operational Performance, Financial Analysis, and Asset Management Using CRISP-DM
              </p>
            </div>
            <p className="text-[#475569] leading-relaxed">
              Setiap bab metodologi dipetakan langsung ke modul dashboard: Bab 1-2 (Executive Overview &amp; Geospatial 31 Kecamatan), Bab 3 (Data Explorer &amp; Registri), Bab 4 (Ridership, Operational, Financial, Asset Management, Forecasting), serta Bab 5 (Scenario Analysis &amp; Evaluation).
            </p>
          </div>
        </section>

        <section className="spti-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} weight="bold" className="text-[#15978C]" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Telemetri Sinkronisasi (GitHub, Colab, Vercel)
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF5] border border-[#A7F3D0] text-[#065F46] text-[11px] font-semibold">
              <CheckCircle size={12} weight="bold" aria-hidden="true" />
              <span>{sync?.mode || 'static-bundle'}</span>
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <div className="text-[11px] text-[#64748B]">Dataset Generated (WIB)</div>
              <div className="font-semibold text-[#172B46] tabular-nums">
                {formatTimestampWib(meta.generated_at_wib)}
              </div>
            </div>
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <div className="text-[11px] text-[#64748B]">Sync Mode / Branch</div>
              <div className="font-mono-num font-semibold text-[#172B46]">
                {sync?.mode || 'static-bundle'} {sync?.branch ? `(${sync.branch})` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <a
              href={links.repo}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-semibold text-[#172B46] hover:bg-[#F4F6F9]"
            >
              <GitBranch size={14} className="text-[#315B91]" aria-hidden="true" />
              <span>GitHub Repo</span>
              <ArrowSquareOut size={12} aria-hidden="true" />
            </a>
            <a
              href={links.project}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-semibold text-[#172B46] hover:bg-[#F4F6F9]"
            >
              <Kanban size={14} className="text-[#315B91]" aria-hidden="true" />
              <span>Project Board</span>
              <ArrowSquareOut size={12} aria-hidden="true" />
            </a>
            <a
              href={links.colab}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-semibold text-[#172B46] hover:bg-[#F4F6F9]"
            >
              <Notebook size={14} className="text-[#D09B4E]" aria-hidden="true" />
              <span>Google Colab</span>
              <ArrowSquareOut size={12} aria-hidden="true" />
            </a>
            <a
              href={links.dashboard}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-semibold text-[#172B46] hover:bg-[#F4F6F9]"
            >
              <Globe size={14} className="text-[#15978C]" aria-hidden="true" />
              <span>Vercel Production</span>
              <ArrowSquareOut size={12} aria-hidden="true" />
            </a>
          </div>

          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#172B46]">
                SHA-256 Artifact Manifest ({shaEntries.length} berkas)
              </span>
              <input
                type="text"
                value={manifestQuery}
                onChange={(e) => setManifestQuery(e.target.value)}
                placeholder="Filter berkas..."
                className="px-2.5 py-1 rounded-md border border-[#E2E8F0] text-xs w-44"
              />
            </div>
            <div className="max-h-[150px] overflow-y-auto border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0] bg-[#F8FAFC]">
              {shaEntries.map(([path, hash]) => (
                <div
                  key={path}
                  className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                >
                  <span className="font-mono-num text-[#172B46] truncate">{path}</span>
                  <span className="font-mono-num text-[#64748B] shrink-0">
                    {String(hash).slice(0, 14)}...
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
