import React, { useEffect, useMemo, useState } from 'react';
import {
  CaretDown,
  CaretLeft,
  CaretRight,
  CaretUp,
  CaretUpDown,
  Database,
  DownloadSimple,
  Eye,
  Funnel,
  MagnifyingGlass,
  SlidersHorizontal,
  Table,
} from '@phosphor-icons/react';
import { DataStatusBadge } from '../SptiKpiCard.jsx';
import {
  downloadCsvRows,
  formatDec,
  formatIdrFull,
  formatInt,
} from '../../utils/sptiFormatters.js';

const DATASET_SPECS = [
  {
    id: 'ridership_monthly',
    label: 'Ridership Aktual',
    defaultStatus: 'ACTUAL',
    sourceNote: 'Dishub Kota Surabaya (Data PNP SB 2018-2026 & WiraWiri 2023-2026)',
    description: 'Agregat penumpang naik kendaraan bulanan Suroboyo Bus (104 bln) & WiraWiri Suroboyo (42 bln).',
  },
  {
    id: 'active_fleet_corridors',
    label: 'Armada Aktif (17 Koridor = 180 Unit)',
    defaultStatus: 'ACTUAL',
    sourceNote: 'data/assumptions/active_fleet_corridors.csv & surabaya_routes.geojson',
    description: 'Distribusi 180 unit armada aktif (40 Suroboyo Bus + 140 WiraWiri) di 17 koridor beserta panjang rute dan boardings.',
  },
  {
    id: 'budget_allocation',
    label: 'Anggaran APBD (2022-2027)',
    defaultStatus: 'ACTUAL',
    sourceNote: 'data/assumptions/budget_allocation.csv (APBD Pemkot Surabaya)',
    description: 'Alokasi dana anggaran transportasi umum Pemkot Surabaya (2022-2027) dibandingkan kebutuhan ideal per tahun (Rp380 M pada 2022 hingga Rp660 M pada 2027).',
  },
  {
    id: 'fleet_baseline',
    label: 'Spesifikasi Armada Baseline',
    defaultStatus: 'DERIVED',
    sourceNote: 'data/assumptions/fleet_baseline.csv',
    description: 'Komposisi tipe armada (Large Bus, Gran Max, HiAce, Microbus), kapasitas kursi, dan efisiensi BBM.',
  },
  {
    id: 'fleet_history',
    label: 'Fleet History Bulanan',
    defaultStatus: 'DERIVED',
    sourceNote: 'data/assumptions/fleet_history.csv',
    description: 'Rekonstruksi ramp-up historis armada bulanan sejak peluncuran layanan (2018-04 s.d. 2026-11).',
  },
  {
    id: 'operational_monthly',
    label: 'Operational Model Bulanan',
    defaultStatus: 'DERIVED',
    sourceNote: 'data/estimated/spti_operational_monthly.csv',
    description: 'Model armada aktif (180 unit pada 2026), ritase, vehicle-km, produktivitas pax/trip, dan konsumsi BBM (Low/Base/High).',
  },
  {
    id: 'financial_monthly',
    label: 'Financial Model Bulanan',
    defaultStatus: 'DERIVED',
    sourceNote: 'data/estimated/spti_financial_monthly.csv',
    description: 'Model pendapatan tarif Rp5.000/pax, biaya BBM + Pemeliharaan operasional bulanan, dan Net Operational Gap.',
  },
  {
    id: 'asset_register',
    label: 'Inventaris Fisik Kategori',
    defaultStatus: 'DERIVED',
    sourceNote: 'data/estimated/spti_asset_register.csv',
    description: 'Register inventaris fisik armada, perangkat pendukung (GPS/CCTV/Ticketing), dan infrastruktur titik pemberhentian.',
  },
  {
    id: 'infra_assets',
    label: 'Infrastructure Assets (Surabaya)',
    defaultStatus: 'DERIVED',
    sourceNote: 'data/processed/surabaya_stops_assets.geojson',
    description: '765 lokasi titik pemberhentian terdeduplikasi di 31 kecamatan Kota Surabaya (18 Terminal, 77 Halte Standar Bershelter, 670 Bus Stop Sederhana).',
  },
  {
    id: 'estimation_assumptions',
    label: 'Registri Parameter Model',
    defaultStatus: 'DERIVED',
    sourceNote: 'data/metadata/estimation_registry.csv',
    description: 'Registri parameter model (tarif Rp5.000/pax, BBM, pemeliharaan, anggaran APBD, 180 unit aktif) beserta batas Low/Base/High.',
  },
  {
    id: 'forecast_output',
    label: 'Forecast Output',
    defaultStatus: 'FORECAST',
    sourceNote: 'data/estimated/spti_ridership_forecast.csv',
    description: 'Gabungan hasil backtest holdout (2026-06..2026-11) dan proyeksi 6 bulan (2026-12..2027-05).',
  },
  {
    id: 'source_registry',
    label: 'Source Registry',
    defaultStatus: 'ACTUAL',
    sourceNote: 'data/metadata/source_registry.csv',
    description: 'Sumber data primer resmi (BPS, Kemendagri, Dishub, APBD Pemkot, OSM/HOTOSM, BusMapSby, Jatim Tracker).',
  },
];

const STATUS_FILTER_OPTIONS = ['ALL', 'ACTUAL', 'DERIVED', 'SCENARIO', 'FORECAST'];

function normalizeStatus(rawStatus, fallback) {
  const s = String(rawStatus || fallback || 'DERIVED').toUpperCase();
  return s === 'ESTIMATED' ? 'DERIVED' : s;
}

function formatCellValue(col, val) {
  if (val === null || val === undefined || val === '') {
    return null;
  }
  if (typeof val === 'object') {
    const entries = Object.entries(val);
    return `${entries.length} entri`;
  }
  if (typeof val === 'boolean') {
    return val ? 'Ya' : 'Tidak';
  }
  if (typeof val === 'number') {
    if (col.endsWith('_idr')) return formatIdrFull(val);
    if (col.endsWith('_pct')) return `${formatDec(val, 2)}%`;
    if (Number.isInteger(val)) return formatInt(val);
    return formatDec(val, 2);
  }
  return String(val);
}

export default function DataExplorerPage({ spti, stopsAssets }) {
  const [datasetId, setDatasetId] = useState('ridership_monthly');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [pageSize, setPageSize] = useState(15);
  const [pageIndex, setPageIndex] = useState(0);
  const [sortStack, setSortStack] = useState([]);
  const [showColPicker, setShowColPicker] = useState(false);
  const [visibleCols, setVisibleCols] = useState([]);

  const activeSpec =
    DATASET_SPECS.find((d) => d.id === datasetId) || DATASET_SPECS[0];

  const rawRows = useMemo(() => {
    if (!spti) return [];
    switch (datasetId) {
      case 'ridership_monthly':
        return (spti.ridership_monthly || []).map((r) => ({
          year_month: r.year_month,
          year: r.year,
          month_num: r.month_num,
          month_name: r.month_name,
          calendar_days: r.calendar_days,
          suroboyo_bus_passengers: r.suroboyo_bus_passengers,
          wirawiri_passengers: r.wirawiri_passengers,
          total_passengers: r.total_passengers,
          observed_corridors_sb: r.observed_corridors_sb,
          observed_corridors_ww: r.observed_corridors_ww,
          mom_growth_pct: r.mom_growth_pct,
          yoy_growth_pct: r.yoy_growth_pct,
          rolling_3m_avg: r.rolling_3m_avg,
          rolling_12m_avg: r.rolling_12m_avg,
          cumulative_passengers: r.cumulative_passengers,
          data_status: normalizeStatus(r.data_status, 'ACTUAL'),
        }));
      case 'active_fleet_corridors':
        return (spti.active_fleet_corridors?.items || []).map((c) => ({
          corridor: c.corridor,
          service_name: c.service_name,
          route_name: c.route_name,
          active_units: c.active_units,
          route_length_km: c.route_length_km,
          latest_month: c.latest_month,
          latest_boardings: c.latest_boardings,
          pax_per_unit_day: c.pax_per_unit_day,
          share_of_active_fleet_pct: c.share_of_active_fleet_pct,
          ridership_status: c.ridership_status,
          notes: c.notes,
          data_status: 'ACTUAL',
        }));
      case 'budget_allocation':
        return (spti.budget_allocation?.annual || []).map((b) => ({
          year: b.year,
          allocated_budget_idr: b.allocated_budget_idr,
          ideal_budget_idr: b.ideal_budget_idr,
          gap_to_ideal_idr: b.gap_to_ideal_idr,
          fulfillment_pct: b.fulfillment_pct,
          yoy_change_pct: b.yoy_change_pct,
          monthly_budget_idr: b.monthly_budget_idr,
          budget_basis: b.budget_basis,
          notes: b.notes,
          data_status: Number(b.year) <= 2024 ? 'ACTUAL' : 'DERIVED',
        }));
      case 'fleet_baseline':
        return (spti.fleet_baseline?.items || []).map((it) => ({
          category_id: it.category_id,
          service_name: it.service_name,
          asset_class: it.asset_class,
          vehicle_type: it.vehicle_type,
          active_quantity_2026: it.active_quantity_2026 ?? it.quantity,
          registered_quantity: it.quantity,
          acquisition_period: it.acquisition_period,
          ownership_status: it.ownership_status,
          operational_status: it.operational_status,
          seat_capacity_est: it.seat_capacity_est,
          crush_capacity_est: it.crush_capacity_est,
          fuel_type: it.fuel_type,
          fuel_efficiency_km_per_liter_low: it.fuel_efficiency_km_per_liter_low,
          fuel_efficiency_km_per_liter_base: it.fuel_efficiency_km_per_liter_base,
          fuel_efficiency_km_per_liter_high: it.fuel_efficiency_km_per_liter_high,
          source_basis: it.source_basis,
          data_status: normalizeStatus(it.data_status, 'DERIVED'),
        }));
      case 'fleet_history':
        return (spti.fleet_history_monthly || []).map((r) => ({
          ...r,
          data_status: normalizeStatus(r.data_status, 'DERIVED'),
        }));
      case 'operational_monthly':
        return (spti.operational_monthly || []).map((r) => ({
          ...r,
          data_status: normalizeStatus(r.data_status, 'DERIVED'),
        }));
      case 'financial_monthly':
        return (spti.financial_monthly || []).map((r) => ({
          year_month: r.year_month,
          service_name: r.service_name,
          scenario: r.scenario,
          actual_passengers: r.actual_passengers,
          total_fleet: r.total_fleet,
          active_fleet: r.active_fleet,
          vehicle_km: r.vehicle_km,
          total_trips: r.total_trips,
          effective_fare_idr: r.effective_fare_idr,
          fare_revenue_idr: r.fare_revenue_idr,
          fuel_cost_idr: r.fuel_cost_idr,
          maintenance_cost_idr: r.maintenance_cost_idr,
          operating_cost_idr: r.operating_cost_idr ?? r.cash_opex_idr,
          funding_gap_idr: r.funding_gap_idr ?? r.cash_funding_gap_idr,
          farebox_recovery_pct: r.farebox_recovery_pct,
          opex_per_pax_idr: r.opex_per_pax_idr,
          revenue_per_pax_idr: r.revenue_per_pax_idr,
          cost_per_vkm_idr: r.cost_per_vkm_idr,
          data_status: normalizeStatus(r.data_status, 'DERIVED'),
        }));
      case 'asset_register':
        return (spti.asset_register?.items || []).map((a) => ({
          category_id: a.category_id,
          asset_group: a.asset_group,
          service_name: a.service_name,
          asset_class: a.asset_class,
          asset_name: a.asset_name,
          quantity: a.quantity,
          acquisition_period: a.acquisition_period,
          ownership_status: a.ownership_status,
          operational_status: a.operational_status,
          source_basis: a.source_basis,
          data_status: normalizeStatus(a.data_status, 'DERIVED'),
        }));
      case 'infra_assets':
        return (stopsAssets?.features || []).map((f) => {
          const p = f.properties || {};
          return {
            stop_id: p.stop_id || p.site_id || p.id,
            stop_name: p.name || p.stop_name || p.asset_name,
            asset_class: p.asset_class || p.stop_tier,
            district_name: p.district_name || p.kecamatan,
            district_code: p.district_code || p.kode_kec,
            raw_points_merged: p.raw_points_merged,
            service_context: p.service_context || p.operator_group,
            latitude: p.latitude,
            longitude: p.longitude,
            data_status: normalizeStatus(p.data_status, 'DERIVED'),
          };
        });
      case 'estimation_assumptions':
        return (spti.registries?.estimations || []).map((r) => ({
          ...r,
          data_status: normalizeStatus(r.data_status, 'DERIVED'),
        }));
      case 'forecast_output': {
        const out = [];
        const svcs = spti.forecasting?.services || {};
        for (const [svcName, svcObj] of Object.entries(svcs)) {
          for (const b of svcObj.backtest_series || []) {
            out.push({
              service_name: svcName,
              phase: 'Backtest Holdout',
              year_month: b.year_month,
              winner_model: svcObj.winner_model,
              actual_passengers: b.actual,
              predicted_or_forecast: b.predicted_winner,
              lower_80: null,
              upper_80: null,
              lower_95: null,
              upper_95: null,
              data_status: normalizeStatus(b.data_status, 'FORECAST'),
            });
          }
          for (const fc of svcObj.forecast_series || []) {
            out.push({
              service_name: svcName,
              phase: `Forecast t+${fc.horizon_step}`,
              year_month: fc.year_month,
              winner_model: fc.winner_model || svcObj.winner_model,
              actual_passengers: null,
              predicted_or_forecast: fc.forecast,
              lower_80: fc.lower_80,
              upper_80: fc.upper_80,
              lower_95: fc.lower_95,
              upper_95: fc.upper_95,
              data_status: normalizeStatus(fc.data_status, 'FORECAST'),
            });
          }
        }
        return out;
      }
      case 'source_registry':
        return (spti.registries?.sources || []).map((r) => ({
          ...r,
          data_status: normalizeStatus(r.data_status, 'ACTUAL'),
        }));
      default:
        return [];
    }
  }, [spti, stopsAssets, datasetId]);

  const allColumns = useMemo(() => {
    if (rawRows.length === 0) return [];
    const seen = new Set();
    for (const row of rawRows.slice(0, 20)) {
      for (const k of Object.keys(row)) {
        seen.add(k);
      }
    }
    return Array.from(seen);
  }, [rawRows]);

  useEffect(() => {
    setVisibleCols(allColumns.slice(0, Math.min(10, allColumns.length)));
    setSortStack([]);
    setPageIndex(0);
  }, [datasetId, allColumns]);

  const activeColumns = useMemo(() => {
    if (visibleCols.length === 0) return allColumns.slice(0, Math.min(10, allColumns.length));
    return allColumns.filter((c) => visibleCols.includes(c));
  }, [allColumns, visibleCols]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rawRows.filter((row) => {
      const rowStatus = normalizeStatus(row.data_status, activeSpec.defaultStatus);
      if (statusFilter !== 'ALL' && rowStatus !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return allColumns.some((col) => {
        const val = row[col];
        if (val === null || val === undefined) return false;
        return String(val).toLowerCase().includes(q);
      });
    });
  }, [rawRows, searchQuery, statusFilter, activeSpec.defaultStatus, allColumns]);

  const sortedRows = useMemo(() => {
    if (sortStack.length === 0) return filteredRows;
    const copy = [...filteredRows];
    copy.sort((a, b) => {
      for (const { col, dir } of sortStack) {
        const va = a[col];
        const vb = b[col];
        const aMissing = va === null || va === undefined || va === '';
        const bMissing = vb === null || vb === undefined || vb === '';
        if (aMissing && bMissing) continue;
        if (aMissing) return 1;
        if (bMissing) return -1;

        let cmp = 0;
        if (typeof va === 'number' && typeof vb === 'number') {
          cmp = va - vb;
        } else {
          cmp = String(va).localeCompare(String(vb), 'id', { numeric: true });
        }
        if (cmp !== 0) return dir === 'asc' ? cmp : -cmp;
      }
      return 0;
    });
    return copy;
  }, [filteredRows, sortStack]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(pageIndex, totalPages - 1);
  const pageRows = sortedRows.slice(safePage * pageSize, (safePage + 1) * pageSize);

  const handleHeaderSort = (col, e) => {
    const multi = Boolean(e?.shiftKey);
    setSortStack((prev) => {
      const existingIdx = prev.findIndex((s) => s.col === col);
      if (!multi) {
        if (existingIdx === 0 && prev.length === 1) {
          if (prev[0].dir === 'asc') return [{ col, dir: 'desc' }];
          return [];
        }
        return [{ col, dir: 'asc' }];
      }
      if (existingIdx === -1) {
        return [...prev, { col, dir: 'asc' }];
      }
      const next = [...prev];
      if (next[existingIdx].dir === 'asc') {
        next[existingIdx] = { col, dir: 'desc' };
      } else {
        next.splice(existingIdx, 1);
      }
      return next;
    });
    setPageIndex(0);
  };

  const toggleColumn = (col) => {
    setVisibleCols((prev) => {
      if (prev.includes(col)) {
        if (prev.length <= 1) return prev;
        return prev.filter((c) => c !== col);
      }
      return [...prev, col];
    });
  };

  const handleExportCsv = () => {
    downloadCsvRows(
      sortedRows,
      activeColumns,
      `spti_${datasetId}_${sortedRows.length}_rows.csv`
    );
  };

  return (
    <div className="space-y-5">
      {/* Dataset Switcher Tabs */}
      <section className="spti-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Database size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
            <h2 className="text-sm sm:text-base font-bold text-[#172B46]">
              Penjelajah 12 Dataset Resmi &amp; Model SPTI
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {DATASET_SPECS.map((spec) => {
            const active = spec.id === datasetId;
            return (
              <button
                key={spec.id}
                type="button"
                onClick={() => {
                  setDatasetId(spec.id);
                  setSearchQuery('');
                  setStatusFilter('ALL');
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#172B46] text-white border-[#172B46]'
                    : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:text-[#172B46] hover:bg-[#EEF2F6]'
                }`}
              >
                {spec.label}
              </button>
            );
          })}
        </div>

        {/* Source Metadata Header Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Table size={15} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <span className="text-xs font-bold text-[#172B46]">{activeSpec.label}</span>
              {activeSpec.defaultStatus === 'FORECAST' && (
                <DataStatusBadge status="FORECAST" compact />
              )}
              <span className="text-[11px] font-mono-num text-[#475569]">
                {formatInt(sortedRows.length)} / {formatInt(rawRows.length)} baris
              </span>
            </div>
            <p className="text-xs text-[#475569]">{activeSpec.description}</p>
            <p className="text-[11px] text-[#64748B]">Sumber: {activeSpec.sourceNote}</p>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={sortedRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#172B46] text-white text-xs font-semibold hover:bg-[#233E63] disabled:opacity-50 shrink-0 self-start"
          >
            <DownloadSimple size={15} weight="bold" aria-hidden="true" />
            <span>Ekspor CSV (UTF-8 BOM)</span>
          </button>
        </div>
      </section>

      {/* Toolbar: Search, Status Filter, Page Size, Column Visibility */}
      <section className="spti-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <MagnifyingGlass
                size={15}
                weight="bold"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-[#64748B]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPageIndex(0);
                }}
                placeholder="Cari baris, koridor, kode, atau sumber..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs text-[#0F172A]"
              />
            </div>

            <div className="inline-flex items-center gap-1.5">
              <Funnel size={14} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <select
                aria-label="Filter status data"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPageIndex(0);
                }}
                className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A]"
              >
                {STATUS_FILTER_OPTIONS.map((st) => (
                  <option key={st} value={st}>
                    Status: {st}
                  </option>
                ))}
              </select>
            </div>

            <select
              aria-label="Baris per halaman"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPageIndex(0);
              }}
              className="min-h-[36px] px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#0F172A]"
            >
              {[15, 25, 50].map((n) => (
                <option key={n} value={n}>
                  {n} baris / hal
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sortStack.length > 0 && (
              <button
                type="button"
                onClick={() => setSortStack([])}
                className="px-2.5 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F4F6F9] text-xs font-semibold text-[#172B46] hover:bg-[#E2E8F0]"
              >
                Reset Urutan ({sortStack.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowColPicker((v) => !v)}
              aria-expanded={showColPicker}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#172B46] hover:bg-[#F4F6F9]"
            >
              <SlidersHorizontal size={14} weight="bold" aria-hidden="true" />
              <span>
                Kolom ({activeColumns.length}/{allColumns.length})
              </span>
            </button>
          </div>
        </div>

        <div className="text-[11px] text-[#64748B]">
          Tip: Klik header kolom untuk mengurutkan. Tahan <kbd className="px-1 py-0.5 rounded bg-[#F1F5F9] border border-[#CBD5E1] text-[#172B46]">Shift</kbd> sambil klik header untuk pengurutan multi-kolom.
        </div>

        {showColPicker && (
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#172B46] flex items-center gap-1.5">
                <Eye size={14} weight="bold" aria-hidden="true" />
                Pilih Kolom yang Ditampilkan
              </span>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setVisibleCols(allColumns)}
                  className="text-[#315B91] font-semibold hover:underline"
                >
                  Tampilkan Semua
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setVisibleCols(allColumns.slice(0, Math.min(10, allColumns.length)))
                  }
                  className="text-[#475569] font-semibold hover:underline"
                >
                  Default (10 Kolom)
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {allColumns.map((col) => {
                const checked = activeColumns.includes(col);
                return (
                  <label
                    key={col}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] cursor-pointer ${
                      checked
                        ? 'bg-white border-[#315B91] text-[#172B46] font-semibold'
                        : 'bg-[#F1F5F9] border-[#E2E8F0] text-[#64748B]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleColumn(col)}
                      className="accent-[#315B91]"
                    />
                    <span>{col}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        {/* Data Table */}
        {pageRows.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-[#F8FAFC] p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[#172B46]">
              Tidak ada baris yang cocok dengan filter saat ini.
            </p>
            <p className="text-xs text-[#64748B]">
              Coba kosongkan kata kunci pencarian atau ubah filter Status ke ALL.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F4F6F9] text-[#475569] text-[11px]">
                <tr>
                  {activeColumns.map((col) => {
                    const sortIdx = sortStack.findIndex((s) => s.col === col);
                    const sortEntry = sortIdx >= 0 ? sortStack[sortIdx] : null;
                    return (
                      <th key={col} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => handleHeaderSort(col, e)}
                          className="inline-flex items-center gap-1 hover:text-[#172B46] font-semibold"
                        >
                          <span>{col}</span>
                          {sortEntry ? (
                            <span className="inline-flex items-center gap-0.5 text-[#315B91]">
                              {sortEntry.dir === 'asc' ? (
                                <CaretUp size={12} weight="bold" aria-hidden="true" />
                              ) : (
                                <CaretDown size={12} weight="bold" aria-hidden="true" />
                              )}
                              {sortStack.length > 1 && (
                                <span className="text-[10px] font-mono-num">{sortIdx + 1}</span>
                              )}
                            </span>
                          ) : (
                            <CaretUpDown size={12} className="text-[#94A3B8]" aria-hidden="true" />
                          )}
                        </button>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
                {pageRows.map((row, rIdx) => (
                  <tr key={rIdx} className="hover:bg-[#F8FAFC]">
                    {activeColumns.map((col) => {
                      const rawVal = row[col];
                      if (col === 'data_status' && rawVal) {
                        const normalized = normalizeStatus(rawVal, 'DERIVED');
                        return (
                          <td
                            key={col}
                            className="px-3 py-2 whitespace-nowrap text-[#475569] font-mono-num text-[11px]"
                          >
                            {normalized}
                          </td>
                        );
                      }
                      const formatted = formatCellValue(col, rawVal);
                      const isNumeric = typeof rawVal === 'number';
                      return (
                        <td
                          key={col}
                          className={`px-3 py-2 whitespace-nowrap max-w-[280px] truncate ${
                            isNumeric ? 'text-right font-mono-num' : 'text-left'
                          }`}
                          title={formatted ?? 'N/A'}
                        >
                          {formatted === null ? (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-[#F1F5F9] text-[#64748B] text-[10px] font-semibold">
                              N/A
                            </span>
                          ) : (
                            formatted
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-[#475569]">
          <span className="tabular-nums">
            Menampilkan{' '}
            <strong className="text-[#172B46]">
              {sortedRows.length === 0 ? 0 : safePage * pageSize + 1}
            </strong>{' '}
            s.d.{' '}
            <strong className="text-[#172B46]">
              {Math.min((safePage + 1) * pageSize, sortedRows.length)}
            </strong>{' '}
            dari <strong className="text-[#172B46]">{formatInt(sortedRows.length)}</strong> baris
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage === 0}
              onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-semibold text-[#172B46] hover:bg-[#F4F6F9] disabled:opacity-40"
            >
              <CaretLeft size={13} weight="bold" aria-hidden="true" />
              <span>Sebelumnya</span>
            </button>
            <span className="px-2 font-mono-num text-[#172B46] font-semibold">
              Hal {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPageIndex((p) => Math.min(totalPages - 1, p + 1))}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2E8F0] bg-white font-semibold text-[#172B46] hover:bg-[#F4F6F9] disabled:opacity-40"
            >
              <span>Berikutnya</span>
              <CaretRight size={13} weight="bold" aria-hidden="true" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
