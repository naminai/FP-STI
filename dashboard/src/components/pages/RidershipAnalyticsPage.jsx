import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CaretDown,
  CaretUp,
  CaretUpDown,
  ChartLineUp,
  DownloadSimple,
  Info,
  Warning,
} from '@phosphor-icons/react';
import { DataStatusBadge, SptiKpiCard } from '../SptiKpiCard.jsx';
import {
  downloadCsvRows,
  formatDec,
  formatInt,
  formatPct,
  formatYearMonthLabel,
} from '../../utils/sptiFormatters.js';

const MONTH_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

function resolveActiveService(filters) {
  if (filters.service && filters.service !== 'Semua') return filters.service;
  if (filters.vehicleType === 'Large Bus') return 'Suroboyo Bus';
  if (
    filters.vehicleType === 'Daihatsu Gran Max' ||
    filters.vehicleType === 'Toyota HiAce' ||
    filters.vehicleType === 'Microbus'
  ) {
    return 'WiraWiri Suroboyo';
  }
  return 'Semua';
}

function matchesYearFilter(yearVal, yearFilter) {
  if (!yearFilter || yearFilter === 'Semua') return true;
  if (yearFilter === '2018-2022') return Number(yearVal) >= 2018 && Number(yearVal) <= 2022;
  return String(yearVal) === String(yearFilter);
}

function getServicePassengers(row, service) {
  if (service === 'Suroboyo Bus') return row.suroboyo_bus_passengers;
  if (service === 'WiraWiri Suroboyo') return row.wirawiri_passengers;
  return row.total_passengers;
}

function formatAxisCompact(v) {
  if (v === null || v === undefined) return '';
  const num = Number(v);
  if (Math.abs(num) >= 1e6) return `${(num / 1e6).toFixed(1)} Jt`;
  if (Math.abs(num) >= 1e3) return `${Math.round(num / 1e3)} rb`;
  return String(Math.round(num));
}

function MonthlyTrendTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-md text-xs max-w-[280px] space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-bold text-[#172B46] font-mono-num">
          {formatYearMonthLabel(label)} ({label})
        </span>
        <DataStatusBadge status={row.isForecast ? 'FORECAST' : 'ACTUAL'} compact />
      </div>
      {!row.isForecast ? (
        <div className="space-y-1 font-mono-num">
          <div className="flex justify-between gap-4">
            <span className="text-[#475569] font-sans">Suroboyo Bus:</span>
            <span className="font-semibold text-[#315B91]">
              {row.suroboyo_bus_passengers !== null ? formatInt(row.suroboyo_bus_passengers) : 'N/A'}
            </span>
          </div>
          <div className="flex justify-between gap-4">
            <span className="text-[#475569] font-sans">WiraWiri Suroboyo:</span>
            <span className="font-semibold text-[#15978C]">
              {row.wirawiri_passengers !== null
                ? formatInt(row.wirawiri_passengers)
                : 'N/A (Belum beroperasi)'}
            </span>
          </div>
          <div className="flex justify-between gap-4 border-t border-[#E2E8F0] pt-1">
            <span className="text-[#172B46] font-sans font-semibold">Total Boardings:</span>
            <span className="font-bold text-[#172B46]">{formatInt(row.activeValue)}</span>
          </div>
          {row.anomalyNote && (
            <div className="mt-1 pt-1 border-t border-[#FDE68A] text-[11px] text-[#92400E] font-sans">
              Anomali: {row.anomalyNote}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-1 font-mono-num">
          <div className="flex justify-between gap-4">
            <span className="text-[#475569] font-sans">Proyeksi SARIMA:</span>
            <span className="font-bold text-[#6D28D9]">{formatInt(row.forecastValue)}</span>
          </div>
          {row.lower_80 !== undefined && (
            <div className="flex justify-between gap-4 text-[11px] text-[#475569]">
              <span className="font-sans">Interval 80%:</span>
              <span>
                {formatInt(row.lower_80)} - {formatInt(row.upper_80)}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function RollingTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-md text-xs space-y-1 font-mono-num">
      <div className="font-bold text-[#172B46] font-sans">{formatYearMonthLabel(label)}</div>
      <div className="flex justify-between gap-4">
        <span className="text-[#475569] font-sans">Aktual Bulanan:</span>
        <span className="font-semibold text-[#172B46]">
          {row.activeValue !== null ? formatInt(row.activeValue) : 'N/A'}
        </span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-[#475569] font-sans">Rolling 3M:</span>
        <span className="font-semibold text-[#315B91]">
          {row.rolling3m !== null ? formatInt(row.rolling3m) : 'N/A'}
        </span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-[#475569] font-sans">Rolling 12M:</span>
        <span className="font-semibold text-[#15978C]">
          {row.rolling12m !== null ? formatInt(row.rolling12m) : 'N/A'}
        </span>
      </div>
    </div>
  );
}

export default function RidershipAnalyticsPage({ spti, filters, setFilters }) {
  const activeService = resolveActiveService(filters);
  const showForecastOverlay = filters.dataMode !== 'actual_only';
  const [corridorServiceFilter, setCorridorServiceFilter] = useState('Semua');
  const [corridorSearch, setCorridorSearch] = useState('');
  const [corridorSortKey, setCorridorSortKey] = useState('total_passengers');
  const [corridorSortDir, setCorridorSortDir] = useState('desc');

  const chronologicalSeries = useMemo(() => {
    const raw = Array.isArray(spti?.ridership_monthly) ? spti.ridership_monthly : [];
    const sorted = [...raw].sort((a, b) => a.year_month.localeCompare(b.year_month));

    const anomalyMap = new Map();
    for (const ev of spti?.anomalies?.events || []) {
      if (activeService !== 'Semua' && ev.service_name !== activeService) continue;
      const existing = anomalyMap.get(ev.year_month);
      const label = `${ev.service_name} (${ev.anomaly_direction}, z=${formatDec(ev.z_score, 2)})`;
      anomalyMap.set(ev.year_month, existing ? `${existing}; ${label}` : label);
    }

    let runningCumulative = 0;
    const byYmVal = new Map();

    const enriched = sorted.map((row, idx) => {
      const val = getServicePassengers(row, activeService);
      if (val !== null && val !== undefined) {
        runningCumulative += Number(val);
      }
      byYmVal.set(row.year_month, val);

      let momPct = null;
      if (val !== null && idx > 0) {
        const prevVal = getServicePassengers(sorted[idx - 1], activeService);
        if (prevVal !== null && prevVal > 0) {
          momPct = ((val - prevVal) / prevVal) * 100;
        }
      }

      const prevYearYm = `${row.year - 1}-${String(row.month_num).padStart(2, '0')}`;
      const prevYearVal = byYmVal.get(prevYearYm);
      const yoyPct =
        val !== null && prevYearVal !== null && prevYearVal !== undefined && prevYearVal > 0
          ? ((val - prevYearVal) / prevYearVal) * 100
          : null;

      let rolling3m = null;
      if (val !== null && idx >= 2) {
        const w3 = sorted
          .slice(idx - 2, idx + 1)
          .map((r) => getServicePassengers(r, activeService))
          .filter((v) => v !== null && v !== undefined);
        if (w3.length === 3) {
          rolling3m = w3.reduce((s, v) => s + v, 0) / 3;
        }
      }

      let rolling12m = null;
      if (val !== null && idx >= 11) {
        const w12 = sorted
          .slice(idx - 11, idx + 1)
          .map((r) => getServicePassengers(r, activeService))
          .filter((v) => v !== null && v !== undefined);
        if (w12.length === 12) {
          rolling12m = w12.reduce((s, v) => s + v, 0) / 12;
        }
      }

      return {
        ...row,
        activeValue: val,
        cumulativeActive: val !== null ? runningCumulative : null,
        momPct,
        yoyPct,
        rolling3m,
        rolling12m,
        anomalyNote: anomalyMap.get(row.year_month) || null,
        isForecast: false,
      };
    });

    return enriched;
  }, [spti, activeService]);

  const filteredSeries = useMemo(() => {
    return chronologicalSeries.filter((row) => {
      if (!matchesYearFilter(row.year, filters.year)) return false;
      if (filters.month !== 'Semua' && Number(row.month_num) !== Number(filters.month)) {
        return false;
      }
      return true;
    });
  }, [chronologicalSeries, filters.year, filters.month]);

  const operatingFiltered = useMemo(
    () => filteredSeries.filter((r) => r.activeValue !== null && r.activeValue !== undefined),
    [filteredSeries]
  );

  const kpiSummary = useMemo(() => {
    const operatingAll = chronologicalSeries.filter(
      (r) => r.activeValue !== null && r.activeValue !== undefined
    );
    const totalBoardings = operatingFiltered.reduce((s, r) => s + Number(r.activeValue), 0);
    const totalDays = operatingFiltered.reduce((s, r) => s + Number(r.calendar_days || 30), 0);
    const avgDaily = totalDays > 0 ? totalBoardings / totalDays : null;

    const latestRow =
      operatingFiltered.length > 0
        ? operatingFiltered[operatingFiltered.length - 1]
        : operatingAll[operatingAll.length - 1] || null;

    const ytd2026Rows = chronologicalSeries.filter(
      (r) => r.year === 2026 && r.activeValue !== null && r.activeValue !== undefined
    );
    const ytd2026Total = ytd2026Rows.reduce((s, r) => s + Number(r.activeValue), 0);

    const positiveRows = operatingFiltered.filter((r) => Number(r.activeValue) > 0);
    let peakRow = null;
    let lowestRow = null;
    for (const r of positiveRows) {
      if (!peakRow || r.activeValue > peakRow.activeValue) peakRow = r;
      if (!lowestRow || r.activeValue < lowestRow.activeValue) lowestRow = r;
    }

    const sbSum = filteredSeries.reduce((s, r) => s + Number(r.suroboyo_bus_passengers || 0), 0);
    const wwSum = filteredSeries.reduce((s, r) => s + Number(r.wirawiri_passengers || 0), 0);
    const combinedSum = sbSum + wwSum;
    const sbSharePct = combinedSum > 0 ? (sbSum / combinedSum) * 100 : null;
    const wwSharePct = combinedSum > 0 ? (wwSum / combinedSum) * 100 : null;

    return {
      totalBoardings,
      avgDaily,
      latestRow,
      ytd2026Total,
      ytd2026Months: ytd2026Rows.length,
      peakRow,
      lowestRow,
      sbSum,
      wwSum,
      sbSharePct,
      wwSharePct,
      operatingMonthsCount: operatingFiltered.length,
    };
  }, [chronologicalSeries, filteredSeries, operatingFiltered]);

  const trendWithForecastData = useMemo(() => {
    const basePoints = filteredSeries.map((r) => ({
      ...r,
      forecastValue: null,
      forecastBand: null,
    }));

    const canAppendForecast =
      showForecastOverlay &&
      (filters.year === 'Semua' || filters.year === '2026') &&
      filters.month === 'Semua';

    if (!canAppendForecast || !spti?.forecasting?.services) {
      return basePoints;
    }

    const sbForecast = spti.forecasting.services['Suroboyo Bus']?.forecast_series || [];
    const wwForecast = spti.forecasting.services['WiraWiri Suroboyo']?.forecast_series || [];
    const byYm = new Map();

    for (const f of sbForecast) {
      byYm.set(f.year_month, { sb: f, ww: null });
    }
    for (const f of wwForecast) {
      const existing = byYm.get(f.year_month) || { sb: null, ww: null };
      existing.ww = f;
      byYm.set(f.year_month, existing);
    }

    const lastActual = basePoints[basePoints.length - 1];
    if (lastActual) {
      lastActual.forecastValue = lastActual.activeValue;
    }

    const forecastRows = Array.from(byYm.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, pair]) => {
        let fVal = null;
        let low80 = null;
        let high80 = null;
        if (activeService === 'Suroboyo Bus' && pair.sb) {
          fVal = pair.sb.forecast;
          low80 = pair.sb.lower_80;
          high80 = pair.sb.upper_80;
        } else if (activeService === 'WiraWiri Suroboyo' && pair.ww) {
          fVal = pair.ww.forecast;
          low80 = pair.ww.lower_80;
          high80 = pair.ww.upper_80;
        } else if (pair.sb || pair.ww) {
          fVal = (pair.sb?.forecast || 0) + (pair.ww?.forecast || 0);
          low80 = (pair.sb?.lower_80 || 0) + (pair.ww?.lower_80 || 0);
          high80 = (pair.sb?.upper_80 || 0) + (pair.ww?.upper_80 || 0);
        }
        return {
          year_month: ym,
          suroboyo_bus_passengers: null,
          wirawiri_passengers: null,
          activeValue: null,
          forecastValue: fVal,
          lower_80: low80,
          upper_80: high80,
          isForecast: true,
        };
      });

    return [...basePoints, ...forecastRows];
  }, [filteredSeries, showForecastOverlay, filters.year, filters.month, spti, activeService]);

  const anomalyMarkers = useMemo(() => {
    return filteredSeries.filter(
      (r) => r.anomalyNote && r.activeValue !== null && r.activeValue !== undefined
    );
  }, [filteredSeries]);

  const annualChartData = useMemo(() => {
    const raw = Array.isArray(spti?.ridership_annual) ? spti.ridership_annual : [];
    return raw.filter((r) => matchesYearFilter(r.year, filters.year));
  }, [spti, filters.year]);

  const heatmapMatrix = useMemo(() => {
    const years = Array.from(new Set(chronologicalSeries.map((r) => r.year)))
      .filter((yr) => matchesYearFilter(yr, filters.year))
      .sort((a, b) => a - b);

    const lookup = new Map();
    let maxVal = 0;
    for (const r of chronologicalSeries) {
      const key = `${r.year}-${r.month_num}`;
      lookup.set(key, r.activeValue);
      if (r.activeValue !== null && r.activeValue > maxVal) {
        maxVal = r.activeValue;
      }
    }
    return { years, lookup, maxVal };
  }, [chronologicalSeries, filters.year]);

  const corridorRows = useMemo(() => {
    const raw = Array.isArray(spti?.ridership_corridors) ? spti.ridership_corridors : [];
    const q = corridorSearch.trim().toLowerCase();
    const filtered = raw.filter((c) => {
      if (corridorServiceFilter !== 'Semua' && c.service_name !== corridorServiceFilter) {
        return false;
      }
      if (q) {
        return (
          c.corridor.toLowerCase().includes(q) ||
          c.service_name.toLowerCase().includes(q)
        );
      }
      return true;
    });

    filtered.sort((a, b) => {
      const va = a[corridorSortKey];
      const vb = b[corridorSortKey];
      if (typeof va === 'string' && typeof vb === 'string') {
        return corridorSortDir === 'asc'
          ? va.localeCompare(vb, 'id')
          : vb.localeCompare(va, 'id');
      }
      const na = Number(va ?? 0);
      const nb = Number(vb ?? 0);
      return corridorSortDir === 'asc' ? na - nb : nb - na;
    });
    return filtered;
  }, [spti, corridorServiceFilter, corridorSearch, corridorSortKey, corridorSortDir]);

  const handleCorridorSort = (key) => {
    if (corridorSortKey === key) {
      setCorridorSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setCorridorSortKey(key);
      setCorridorSortDir(key === 'corridor' || key === 'service_name' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="space-y-6">
      <section className="spti-card p-4 bg-[#EFF6FF]/60 border-[#BFDBFE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-[#172B46] leading-relaxed">
          <Info size={18} weight="bold" className="text-[#315B91] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold">Definisi Pengukuran (Passenger Boardings):</span>{' '}
            Seluruh angka ridership merepresentasikan jumlah naik kendaraan (passenger boardings) resmi Dinas Perhubungan Kota Surabaya pada level koridor, bukan individu unik. Bulan sebelum Juni 2023 untuk WiraWiri Suroboyo dipertahankan sebagai <code className="font-mono-num px-1 bg-white rounded border border-[#BFDBFE]">null / N/A</code> karena layanan belum beroperasi.
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <DataStatusBadge status="ACTUAL" />
          {!showForecastOverlay && setFilters && (
            <button
              type="button"
              onClick={() => setFilters((prev) => ({ ...prev, dataMode: 'actual_estimated' }))}
              className="px-2.5 py-1.5 rounded-lg bg-[#315B91] text-white text-xs font-semibold hover:bg-[#172B46] transition-colors whitespace-nowrap"
            >
              Tampilkan Overlay Forecast
            </button>
          )}
        </div>
      </section>

      <section aria-label="KPI Ridership Utama" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
        <SptiKpiCard
          label={`Total Boardings (${activeService === 'Semua' ? 'Gabungan' : activeService})`}
          value={formatInt(kpiSummary.totalBoardings)}
          subValue={`${formatInt(kpiSummary.operatingMonthsCount)} bulan operasi terfilter`}
          dataStatus="ACTUAL"
          accentColor="#172B46"
        />
        <SptiKpiCard
          label="Rata-Rata Harian (Hari Kalender)"
          value={kpiSummary.avgDaily !== null ? formatInt(kpiSummary.avgDaily) : 'N/A'}
          subValue="Total boardings / jumlah hari kalender"
          dataStatus="ACTUAL"
          accentColor="#315B91"
        />
        <SptiKpiCard
          label={
            kpiSummary.latestRow
              ? `Bulan Terakhir (${kpiSummary.latestRow.year_month})`
              : 'Bulan Terakhir'
          }
          value={
            kpiSummary.latestRow
              ? formatInt(kpiSummary.latestRow.activeValue)
              : 'N/A'
          }
          subValue={
            kpiSummary.latestRow
              ? `${formatInt(kpiSummary.latestRow.activeValue / kpiSummary.latestRow.calendar_days)} pax/hari`
              : 'Tidak ada observasi'
          }
          dataStatus="ACTUAL"
          accentColor="#15978C"
        />
        <SptiKpiCard
          label="Pertumbuhan MoM & YoY"
          value={
            kpiSummary.latestRow?.momPct !== null && kpiSummary.latestRow?.momPct !== undefined
              ? formatPct(kpiSummary.latestRow.momPct, 2, true)
              : 'N/A'
          }
          subValue={
            kpiSummary.latestRow?.yoyPct !== null && kpiSummary.latestRow?.yoyPct !== undefined
              ? `YoY: ${formatPct(kpiSummary.latestRow.yoyPct, 2, true)}`
              : 'YoY: N/A'
          }
          deltaLabel={
            kpiSummary.latestRow?.yoyPct !== null && kpiSummary.latestRow?.yoyPct !== undefined
              ? `YoY ${formatPct(kpiSummary.latestRow.yoyPct, 1, true)}`
              : undefined
          }
          deltaDirection={
            kpiSummary.latestRow?.momPct > 0
              ? 'up'
              : kpiSummary.latestRow?.momPct < 0
              ? 'down'
              : 'neutral'
          }
          dataStatus="DERIVED"
          accentColor="#172B46"
        />
        <SptiKpiCard
          label="YTD 2026 (Jan-Nov 2026)"
          value={kpiSummary.ytd2026Total > 0 ? formatInt(kpiSummary.ytd2026Total) : 'N/A'}
          subValue={`${kpiSummary.ytd2026Months} bulan tahun berjalan`}
          dataStatus="ACTUAL"
          accentColor="#315B91"
        />
      </section>

      <section aria-label="KPI Ridership Sekunder" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SptiKpiCard
          variant="compact"
          label="Bulan Puncak (Peak Month)"
          value={kpiSummary.peakRow ? formatInt(kpiSummary.peakRow.activeValue) : 'N/A'}
          subValue={
            kpiSummary.peakRow
              ? `${formatYearMonthLabel(kpiSummary.peakRow.year_month)} (${kpiSummary.peakRow.year_month})`
              : 'Tidak tersedia'
          }
          dataStatus="ACTUAL"
          accentColor="#15978C"
        />
        <SptiKpiCard
          variant="compact"
          label="Bulan Terendah (Operasional > 0)"
          value={kpiSummary.lowestRow ? formatInt(kpiSummary.lowestRow.activeValue) : 'N/A'}
          subValue={
            kpiSummary.lowestRow
              ? `${formatYearMonthLabel(kpiSummary.lowestRow.year_month)} (${kpiSummary.lowestRow.year_month})`
              : 'Tidak tersedia'
          }
          dataStatus="ACTUAL"
          accentColor="#C65353"
        />
        <SptiKpiCard
          variant="compact"
          label="Pangsa Suroboyo Bus"
          value={kpiSummary.sbSharePct !== null ? formatPct(kpiSummary.sbSharePct, 2) : 'N/A'}
          subValue={`${formatInt(kpiSummary.sbSum)} boardings`}
          dataStatus="DERIVED"
          accentColor="#315B91"
        />
        <SptiKpiCard
          variant="compact"
          label="Pangsa WiraWiri Suroboyo"
          value={kpiSummary.wwSharePct !== null ? formatPct(kpiSummary.wwSharePct, 2) : 'N/A'}
          subValue={`${formatInt(kpiSummary.wwSum)} boardings (mulai 2023-06)`}
          dataStatus="DERIVED"
          accentColor="#15978C"
        />
      </section>

      <section className="spti-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-[#172B46]">
                Tren Bulanan Boardings, Overlay Proyeksi 6 Bulan, dan Penanda Anomali
              </h2>
              <DataStatusBadge status="ACTUAL" compact />
              {showForecastOverlay && <DataStatusBadge status="FORECAST" compact />}
              <DataStatusBadge status="DERIVED" compact />
            </div>
            <p className="text-xs text-[#475569] mt-1">
              Menampilkan observasi aktual per layanan (garis putus untuk WiraWiri sebelum 2023-06 bernilai null), penanda anomali Z-score |z| &gt;= 2,0, dan proyeksi SARIMA 2026-12 hingga 2027-05.
            </p>
          </div>
          <div className="text-xs text-[#475569] font-mono-num shrink-0">
            Titik anomali terlihat: {formatInt(anomalyMarkers.length)}
          </div>
        </div>

        <div className="w-full h-[340px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={trendWithForecastData} margin={{ top: 12, right: 16, left: 6, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={28} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisCompact} width={54} />
              <Tooltip content={<MonthlyTrendTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />

              {(activeService === 'Semua' || activeService === 'Suroboyo Bus') && (
                <Line
                  type="monotone"
                  dataKey="suroboyo_bus_passengers"
                  name="Suroboyo Bus (Aktual)"
                  stroke="#315B91"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                />
              )}

              {(activeService === 'Semua' || activeService === 'WiraWiri Suroboyo') && (
                <Line
                  type="monotone"
                  dataKey="wirawiri_passengers"
                  name="WiraWiri Suroboyo (Aktual)"
                  stroke="#15978C"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                />
              )}

              {activeService === 'Semua' && (
                <Line
                  type="monotone"
                  dataKey="activeValue"
                  name="Total Gabungan (Aktual)"
                  stroke="#172B46"
                  strokeWidth={2.2}
                  dot={false}
                  connectNulls={false}
                />
              )}

              {showForecastOverlay && (
                <Line
                  type="monotone"
                  dataKey="forecastValue"
                  name="Proyeksi SARIMA (2026-12..2027-05)"
                  stroke="#6D28D9"
                  strokeWidth={2.2}
                  strokeDasharray="5 4"
                  dot={{ r: 3, fill: '#6D28D9' }}
                  connectNulls={false}
                />
              )}

              {anomalyMarkers.map((ev) => (
                <ReferenceDot
                  key={`anom-${ev.year_month}`}
                  x={ev.year_month}
                  y={ev.activeValue}
                  r={4.5}
                  fill="#D09B4E"
                  stroke="#172B46"
                  strokeWidth={1.5}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        {anomalyMarkers.length > 0 && (
          <div className="p-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E] flex items-start gap-2">
            <Warning size={16} weight="bold" className="shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-semibold">Penanda Anomali Historis ({formatInt(anomalyMarkers.length)} bulan):</span>{' '}
              {anomalyMarkers.slice(0, 8).map((m) => `${m.year_month}`).join(', ')}
              {anomalyMarkers.length > 8 ? `, dan ${anomalyMarkers.length - 8} bulan lainnya` : ''}. Titik amber menandai outlier statistik non-kausal (|z| &gt;= 2,0 pada rolling 12 bulan).
            </div>
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="spti-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#172B46]">
                Perbandingan Tahunan Boardings (2018-2026)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Tahun 2026 mencakup Jan-Nov (11 bulan); WiraWiri beroperasi sejak Juni 2023.
              </p>
            </div>
            <DataStatusBadge status="ACTUAL" compact />
          </div>
          <div className="w-full h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={annualChartData} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#172B46' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisCompact} width={52} />
                <Tooltip
                  formatter={(value, name) => [value !== null ? formatInt(value) : 'N/A', name]}
                  labelFormatter={(yr) => `Tahun ${yr}${yr === 2026 ? ' (Jan-Nov)' : ''}`}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                {(activeService === 'Semua' || activeService === 'Suroboyo Bus') && (
                  <Bar
                    dataKey="suroboyo_bus_passengers"
                    name="Suroboyo Bus"
                    fill="#315B91"
                    radius={[4, 4, 0, 0]}
                  />
                )}
                {(activeService === 'Semua' || activeService === 'WiraWiri Suroboyo') && (
                  <Bar
                    dataKey="wirawiri_passengers"
                    name="WiraWiri Suroboyo"
                    fill="#15978C"
                    radius={[4, 4, 0, 0]}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="spti-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#172B46]">
                Laju Pertumbuhan Bulanan (Month-over-Month %)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Perubahan persentase antar bulan berturut-turut pada seri layanan terpilih.
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="w-full h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={operatingFiltered} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={24} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${Math.round(v)}%`}
                  width={48}
                />
                <ReferenceLine y={0} stroke="#172B46" strokeWidth={1} />
                <Tooltip
                  formatter={(v) => [v !== null ? formatPct(v, 2, true) : 'N/A', 'MoM Growth']}
                  labelFormatter={(ym) => formatYearMonthLabel(ym)}
                />
                <Bar dataKey="momPct" name="Pertumbuhan MoM (%)">
                  {operatingFiltered.map((entry) => (
                    <Cell
                      key={`mom-${entry.year_month}`}
                      fill={(entry.momPct ?? 0) >= 0 ? '#15978C' : '#C65353'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="spti-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#172B46]">
                Rata-Rata Bergerak 3 Bulan &amp; 12 Bulan (Rolling Average)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Menghaluskan fluktuasi musiman bulanan untuk melihat tren struktural jangka menengah-panjang.
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="w-full h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={operatingFiltered} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={24} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisCompact} width={52} />
                <Tooltip content={<RollingTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="activeValue"
                  name="Aktual Bulanan"
                  fill="#CBD5E1"
                  radius={[2, 2, 0, 0]}
                />
                <Line
                  type="monotone"
                  dataKey="rolling3m"
                  name="Rolling 3 Bulan"
                  stroke="#315B91"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="rolling12m"
                  name="Rolling 12 Bulan"
                  stroke="#172B46"
                  strokeWidth={2.4}
                  dot={false}
                  connectNulls={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="spti-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#172B46]">
                Akumulasi Boardings Kumulatif Sejak Peluncuran
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Akumulasi kumulatif aktual layanan terpilih sepanjang periode historis.
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="w-full h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={operatingFiltered} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={24} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisCompact} width={54} />
                <Tooltip
                  formatter={(v) => [formatInt(v), 'Kumulatif Boardings']}
                  labelFormatter={(ym) => formatYearMonthLabel(ym)}
                />
                <Area
                  type="monotone"
                  dataKey="cumulativeActive"
                  name="Kumulatif Boardings"
                  stroke="#315B91"
                  strokeWidth={2.2}
                  fill="#315B91"
                  fillOpacity={0.14}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="spti-card p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#172B46]">
                Peta Panas Musiman Tahun x Bulan ({activeService === 'Semua' ? 'Total Surabaya' : activeService})
              </h3>
              <DataStatusBadge status="ACTUAL" compact />
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Menunjukkan pola musiman setiap bulan (nilai dalam ribuan boardings; sel N/A berarti belum beroperasi atau di luar cakupan).
            </p>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-[#475569]">
            <span>Rendah</span>
            <span className="inline-flex h-3 w-20 rounded bg-gradient-to-r from-[#EFF6FF] via-[#60A5FA] to-[#172B46]" />
            <span>Puncak</span>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-xs border-collapse">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-3 py-2 text-left font-semibold text-[#172B46]">Tahun</th>
                {MONTH_SHORT.map((m) => (
                  <th key={m} className="px-2 py-2 text-right font-semibold text-[#475569]">
                    {m}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {heatmapMatrix.years.map((yr) => (
                <tr key={yr}>
                  <td className="px-3 py-2 font-bold text-[#172B46] font-mono-num bg-[#F8FAFC]">
                    {yr}
                  </td>
                  {MONTH_SHORT.map((mLabel, idx) => {
                    const mNum = idx + 1;
                    const val = heatmapMatrix.lookup.get(`${yr}-${mNum}`);
                    if (val === null || val === undefined) {
                      return (
                        <td
                          key={`${yr}-${mNum}`}
                          title={`${mLabel} ${yr}: N/A`}
                          className="px-2 py-2 text-right font-mono-num text-[11px] text-[#94A3B8] bg-[#F8FAFC]"
                        >
                          N/A
                        </td>
                      );
                    }
                    const ratio = heatmapMatrix.maxVal > 0 ? val / heatmapMatrix.maxVal : 0;
                    const bg =
                      ratio >= 0.8
                        ? '#172B46'
                        : ratio >= 0.6
                        ? '#315B91'
                        : ratio >= 0.4
                        ? '#5B84B5'
                        : ratio >= 0.2
                        ? '#BFDBFE'
                        : '#EFF6FF';
                    const textCol = ratio >= 0.55 ? '#FFFFFF' : '#172B46';
                    return (
                      <td
                        key={`${yr}-${mNum}`}
                        title={`${mLabel} ${yr}: ${formatInt(val)} boardings`}
                        style={{ backgroundColor: bg, color: textCol }}
                        className="px-2 py-2 text-right font-mono-num text-[11px] font-medium whitespace-nowrap"
                      >
                        {formatDec(val / 1000, 1)}k
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="spti-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ChartLineUp size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[#172B46]">
                Rincian Kinerja 17 Koridor Operasional (R1-R5 &amp; FD 01-FD 13)
              </h3>
              <DataStatusBadge status="ACTUAL" compact />
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Agregat historis per koridor resmi Dishub Kota Surabaya. Catatan: FD 01 tercatat tidak aktif setelah 2025-12.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-0.5">
              {['Semua', 'Suroboyo Bus', 'WiraWiri Suroboyo'].map((svc) => (
                <button
                  key={svc}
                  type="button"
                  onClick={() => setCorridorServiceFilter(svc)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    corridorServiceFilter === svc
                      ? 'bg-[#172B46] text-white'
                      : 'text-[#475569] hover:text-[#172B46]'
                  }`}
                >
                  {svc === 'Semua' ? 'Semua (17)' : svc}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={corridorSearch}
              onChange={(e) => setCorridorSearch(e.target.value)}
              placeholder="Cari koridor (R1, FD 06...)"
              aria-label="Cari koridor"
              className="min-h-[36px] px-3 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs text-[#0F172A] w-44"
            />

            <button
              type="button"
              onClick={() =>
                downloadCsvRows(
                  corridorRows,
                  [
                    'corridor',
                    'service_name',
                    'first_active_month',
                    'last_active_month',
                    'active_months',
                    'total_passengers',
                    'latest_month_passengers',
                    'avg_monthly_passengers',
                    'share_within_service_pct',
                    'share_total_pct',
                    'data_status',
                  ],
                  'spti_surabaya_17_corridors.csv'
                )
              }
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#315B91] text-white text-xs font-semibold hover:bg-[#172B46] transition-colors"
            >
              <DownloadSimple size={14} weight="bold" aria-hidden="true" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <tr>
                {[
                  { key: 'corridor', label: 'Koridor', align: 'left' },
                  { key: 'service_name', label: 'Layanan', align: 'left' },
                  { key: 'first_active_month', label: 'Periode Aktif', align: 'left' },
                  { key: 'active_months', label: 'Bulan Aktif', align: 'right' },
                  { key: 'total_passengers', label: 'Total Boardings', align: 'right' },
                  { key: 'latest_month_passengers', label: 'Nov 2026', align: 'right' },
                  { key: 'avg_monthly_passengers', label: 'Rata-Rata / Bulan', align: 'right' },
                  { key: 'share_within_service_pct', label: 'Pangsa Layanan', align: 'right' },
                  { key: 'share_total_pct', label: 'Pangsa Total', align: 'right' },
                ].map((col) => {
                  const isSorted = corridorSortKey === col.key;
                  return (
                    <th key={col.key} className="p-0 font-semibold text-[#475569] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleCorridorSort(col.key)}
                        className={`w-full min-h-[40px] px-3 py-2 inline-flex items-center gap-1 hover:text-[#172B46] hover:bg-[#F1F5F9] ${
                          col.align === 'right' ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          corridorSortDir === 'asc' ? (
                            <CaretUp size={12} weight="bold" className="text-[#315B91]" />
                          ) : (
                            <CaretDown size={12} weight="bold" className="text-[#315B91]" />
                          )
                        ) : (
                          <CaretUpDown size={12} className="text-[#94A3B8]" />
                        )}
                      </button>
                    </th>
                  );
                })}
                <th className="px-3 py-2 font-semibold text-[#475569] whitespace-nowrap">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] bg-white">
              {corridorRows.map((c) => {
                const isSb = c.service_name === 'Suroboyo Bus';
                const isInactiveLatest = Number(c.latest_month_passengers || 0) === 0;
                return (
                  <tr key={c.corridor} className="hover:bg-[#F8FAFC]">
                    <td className="px-3 py-2.5 font-bold font-mono-num text-[#172B46] whitespace-nowrap">
                      {c.corridor}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold ${
                          isSb
                            ? 'bg-[#EFF6FF] text-[#315B91] border border-[#BFDBFE]'
                            : 'bg-[#ECFDF5] text-[#15978C] border border-[#A7F3D0]'
                        }`}
                      >
                        {c.service_name}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono-num text-[#475569] whitespace-nowrap">
                      {c.first_active_month} s/d {c.last_active_month}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">{formatInt(c.active_months)}</td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#172B46]">
                      {formatInt(c.total_passengers)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {isInactiveLatest ? (
                        <span className="text-[#94A3B8]">0 (Non-aktif)</span>
                      ) : (
                        formatInt(c.latest_month_passengers)
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#475569]">
                      {formatInt(c.avg_monthly_passengers)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {formatPct(c.share_within_service_pct, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#315B91]">
                      {formatPct(c.share_total_pct, 2)}
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <DataStatusBadge status={c.data_status || 'ACTUAL'} compact />
                    </td>
                  </tr>
                );
              })}
              {corridorRows.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-6 text-center text-xs text-[#475569]">
                    Tidak ada koridor yang cocok dengan pencarian "{corridorSearch}".
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
