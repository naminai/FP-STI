import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CaretDown,
  CaretUp,
  CaretUpDown,
  DownloadSimple,
  Info,
  MapPin,
} from '@phosphor-icons/react';
import {
  downloadKecamatanCsv,
  formatDec,
  formatInt,
  getTierMeta,
} from '../utils/formatters.js';
import { EmptyFilterState } from './StateViews.jsx';
import { TierBadge } from './TierBadge.jsx';

const SORT_COLUMNS = [
  { key: 'priority_rank', label: 'Peringkat', align: 'left' },
  { key: 'district', label: 'Kecamatan', align: 'left' },
  { key: 'regency_city', label: 'Kab/Kota', align: 'left' },
  { key: 'population', label: 'Populasi', align: 'right' },
  { key: 'population_density', label: 'Kepadatan (/km2)', align: 'right' },
  { key: 'total_transit_nodes', label: 'Simpul Utama', align: 'right' },
  { key: 'potential_demand_index', label: 'Demand', align: 'right' },
  { key: 'transport_supply_index', label: 'Supply', align: 'right' },
  { key: 'service_gap_index', label: 'Service Gap', align: 'right' },
];

function RidershipTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  const corridorEntries = row?.by_corridor
    ? Object.entries(row.by_corridor).filter(([, v]) => v !== null && v !== undefined)
    : [];

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-sm text-xs max-w-[260px]">
      <div className="font-bold text-[#0F172A] mb-1.5 font-mono-num">{label}</div>
      <div className="space-y-1 font-mono-num">
        <div className="flex justify-between gap-4">
          <span className="text-[#475569] font-sans">Suroboyo Bus:</span>
          <span className="font-semibold text-[#1D4ED8]">
            {row.suroboyo_bus_passengers !== null ? formatInt(row.suroboyo_bus_passengers) : 'Tidak ada data'}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#475569] font-sans">WiraWiri Suroboyo:</span>
          <span className="font-semibold text-[#92400E]">
            {row.wirawiri_passengers !== null ? formatInt(row.wirawiri_passengers) : 'Belum beroperasi'}
          </span>
        </div>
        <div className="flex justify-between gap-4 border-t border-[#E2E8F0] pt-1">
          <span className="text-[#0F172A] font-sans font-semibold">Total Penumpang:</span>
          <span className="font-bold text-[#0F172A]">
            {row.total_passengers !== null ? formatInt(row.total_passengers) : 'Tidak ada data'}
          </span>
        </div>
        {corridorEntries.length > 0 && (
          <div className="pt-1 text-[11px] text-[#475569] font-sans">
            Koridor aktif terobservasi: {corridorEntries.length}
          </div>
        )}
      </div>
    </div>
  );
}

export function TabDataRidershipView({
  filteredKecamatan,
  ridershipAnnual,
  ridershipMonthly,
  onInspectOnMap,
  onResetFilters,
}) {
  const [sortKey, setSortKey] = useState('priority_rank');
  const [sortDir, setSortDir] = useState('asc');
  const [granularity, setGranularity] = useState('annual');
  const [selectedYear, setSelectedYear] = useState('Semua');

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'district' || key === 'regency_city' || key === 'priority_rank' ? 'asc' : 'desc');
    }
  };

  const sortedRows = useMemo(() => {
    const copy = [...filteredKecamatan];
    copy.sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (typeof va === 'string' && typeof vb === 'string') {
        return sortDir === 'asc' ? va.localeCompare(vb, 'id') : vb.localeCompare(va, 'id');
      }
      const na = Number(va ?? 0);
      const nb = Number(vb ?? 0);
      return sortDir === 'asc' ? na - nb : nb - na;
    });
    return copy;
  }, [filteredKecamatan, sortKey, sortDir]);

  const availableYears = useMemo(() => {
    const years = new Set((ridershipMonthly || []).map((r) => String(r.year)));
    return Array.from(years).sort();
  }, [ridershipMonthly]);

  const filteredMonthly = useMemo(() => {
    if (!ridershipMonthly) return [];
    const base =
      selectedYear === 'Semua'
        ? ridershipMonthly
        : ridershipMonthly.filter((r) => String(r.year) === selectedYear);
    return base.filter((r) => r.total_passengers !== null);
  }, [ridershipMonthly, selectedYear]);

  return (
    <div className="space-y-6">
      {/* Table Section */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Tabel Data Indikator Wilayah ({formatInt(sortedRows.length)} Kecamatan)
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Klik judul kolom untuk mengurutkan, atau unduh baris terfilter sebagai berkas CSV.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              downloadKecamatanCsv(
                sortedRows,
                `surabaya_metro_kecamatan_${sortedRows.length}_baris.csv`
              )
            }
            disabled={sortedRows.length === 0}
            className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-md bg-[#1D4ED8] text-white text-xs sm:text-sm font-medium hover:bg-[#1E40AF] disabled:opacity-50 disabled:cursor-not-allowed transition-colors shrink-0"
          >
            <DownloadSimple size={17} weight="bold" aria-hidden="true" />
            <span>Unduh CSV ({formatInt(sortedRows.length)} Baris)</span>
          </button>
        </div>

        {sortedRows.length === 0 ? (
          <EmptyFilterState onReset={onResetFilters} />
        ) : (
          <div className="overflow-x-auto border border-[#E2E8F0] rounded-md">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <tr>
                  {SORT_COLUMNS.map((col) => {
                    const isSorted = sortKey === col.key;
                    const ariaSort = isSorted
                      ? sortDir === 'asc'
                        ? 'ascending'
                        : 'descending'
                      : 'none';
                    return (
                      <th
                        key={col.key}
                        aria-sort={ariaSort}
                        className={`p-0 font-semibold text-[#475569] whitespace-nowrap ${
                          col.align === 'right' ? 'text-right' : 'text-left'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSort(col.key)}
                          className={`w-full min-h-[44px] px-3 py-2 inline-flex items-center gap-1 hover:text-[#0F172A] hover:bg-[#F1F5F9] transition-colors ${
                            col.align === 'right' ? 'justify-end' : 'justify-start'
                          }`}
                        >
                          <span>{col.label}</span>
                          {isSorted ? (
                            sortDir === 'asc' ? (
                              <CaretUp size={13} weight="bold" className="text-[#1D4ED8]" aria-hidden="true" />
                            ) : (
                              <CaretDown size={13} weight="bold" className="text-[#1D4ED8]" aria-hidden="true" />
                            )
                          ) : (
                            <CaretUpDown size={13} className="text-[#9CA3AF]" aria-hidden="true" />
                          )}
                        </button>
                      </th>
                    );
                  })}
                  <th className="px-3 py-2 font-semibold text-[#475569] whitespace-nowrap">
                    Tier Prioritas
                  </th>
                  <th className="px-3 py-2 font-semibold text-[#475569] text-right whitespace-nowrap">
                    Aksi
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white">
                {sortedRows.map((row) => {
                  const tierMeta = getTierMeta(row.priority_tier);
                  return (
                    <tr key={row.bps_region_code} className="hover:bg-[#F8FAFC]">
                      <td className="px-3 py-2.5 font-mono-num font-semibold text-[#0F172A]">
                        #{row.priority_rank}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-[#0F172A] whitespace-nowrap">
                        <div>{row.district}</div>
                        <div className="text-[11px] font-mono-num text-[#475569]">
                          {row.bps_region_code}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-[#475569] whitespace-nowrap">
                        {row.regency_city}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num whitespace-nowrap">
                        {formatInt(row.population)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num whitespace-nowrap">
                        {formatInt(row.population_density)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num whitespace-nowrap">
                        {formatInt(row.total_transit_nodes)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num whitespace-nowrap">
                        {formatDec(row.potential_demand_index, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#1D4ED8] font-medium whitespace-nowrap">
                        {formatDec(row.transport_supply_index, 2)}
                      </td>
                      <td
                        className="px-3 py-2.5 text-right font-mono-num font-semibold whitespace-nowrap"
                        style={{ color: tierMeta.color }}
                      >
                        {row.service_gap_index > 0 ? '+' : ''}
                        {formatDec(row.service_gap_index, 2)}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <TierBadge tier={row.priority_tier} />
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onInspectOnMap(row.bps_region_code)}
                          className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] hover:border-[#1D4ED8] transition-colors"
                        >
                          <MapPin size={13} aria-hidden="true" />
                          <span>Peta</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Ridership Trend Chart Section */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5">
        <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Referensi Penumpang Aktual: Koridor Kota Surabaya (Bukan Data Per Kecamatan)
            </h2>
            <p className="text-xs text-[#475569] mt-1 max-w-3xl leading-relaxed">
              Agregat resmi Dinas Perhubungan Kota Surabaya untuk layanan Suroboyo Bus (koridor R1, R2, R4, R5) dan WiraWiri Suroboyo (feeder FD 01 sampai FD 13). Kolom{' '}
              <code className="font-mono-num bg-[#F8FAFC] px-1 py-0.5 rounded border border-[#E2E8F0]">
                actual_ridership_kecamatan
              </code>{' '}
              bernilai null karena pencatatan penumpang tersedia pada level koridor, bukan per kecamatan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-0.5" role="group" aria-label="Granularitas waktu penumpang">
              <button
                type="button"
                onClick={() => setGranularity('annual')}
                aria-pressed={granularity === 'annual'}
                className={`min-h-[40px] px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                  granularity === 'annual'
                    ? 'bg-white text-[#1D4ED8] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Tahunan (2018-2026)
              </button>
              <button
                type="button"
                onClick={() => setGranularity('monthly')}
                aria-pressed={granularity === 'monthly'}
                className={`min-h-[40px] px-3 py-1.5 rounded text-xs font-medium transition-colors ${
                  granularity === 'monthly'
                    ? 'bg-white text-[#1D4ED8] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                Bulanan
              </button>
            </div>

            {granularity === 'monthly' && (
              <select
                aria-label="Filter tahun penumpang bulanan"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                className="min-h-[44px] px-3 py-1.5 rounded-md border border-[#E2E8F0] bg-white text-xs text-[#0F172A]"
              >
                <option value="Semua">Semua Tahun</option>
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    Tahun {yr}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="mb-4 p-3 rounded-md bg-[#FFFBEB] border border-[#FDE68A] flex items-start gap-2.5 text-xs text-[#0F172A]">
          <Info size={16} className="text-[#92400E] shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Konteks cakupan: seri penumpang aktual ini hanya mencakup koridor operasional Kota Surabaya dan tidak mewakili Kabupaten Sidoarjo maupun Kabupaten Gresik.
          </span>
        </div>

        <div className="w-full h-[340px]">
          <ResponsiveContainer width="100%" height="100%">
            {granularity === 'annual' ? (
              <BarChart
                data={ridershipAnnual}
                margin={{ top: 10, right: 16, left: 10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#0F172A' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => (v >= 1000000 ? `${(v / 1000000).toFixed(1)} Jt` : `${Math.round(v / 1000)} rb`)}
                  width={56}
                />
                <Tooltip content={<RidershipTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="suroboyo_bus_passengers"
                  name="Suroboyo Bus"
                  stackId="ridership"
                  fill="#1D4ED8"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="wirawiri_passengers"
                  name="WiraWiri Suroboyo"
                  stackId="ridership"
                  fill="#92400E"
                  radius={[3, 3, 0, 0]}
                />
              </BarChart>
            ) : (
              <LineChart
                data={filteredMonthly}
                margin={{ top: 10, right: 16, left: 10, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="year_month"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  minTickGap={24}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${Math.round(v / 1000)} rb`}
                  width={56}
                />
                <Tooltip content={<RidershipTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line
                  type="monotone"
                  dataKey="suroboyo_bus_passengers"
                  name="Suroboyo Bus"
                  stroke="#1D4ED8"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="wirawiri_passengers"
                  name="WiraWiri Suroboyo"
                  stroke="#92400E"
                  strokeWidth={2}
                  dot={false}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="total_passengers"
                  name="Total Koridor Surabaya"
                  stroke="#0F172A"
                  strokeWidth={1.8}
                  strokeDasharray="4 2"
                  dot={false}
                  connectNulls={false}
                />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
