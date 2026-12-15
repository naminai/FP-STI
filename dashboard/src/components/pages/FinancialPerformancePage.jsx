import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  DownloadSimple,
  Eye,
  Info,
  Receipt,
  Scales,
  Warning,
} from '@phosphor-icons/react';
import { DataStatusBadge, SptiKpiCard } from '../SptiKpiCard.jsx';
import {
  downloadCsvRows,
  formatDec,
  formatIdrCompact,
  formatIdrFull,
  formatInt,
  formatPct,
  formatYearMonthLabel,
} from '../../utils/sptiFormatters.js';

function matchesYearFilter(yearVal, yearFilter) {
  if (!yearFilter || yearFilter === 'Semua') return true;
  if (yearFilter === '2018-2022') return Number(yearVal) >= 2018 && Number(yearVal) <= 2022;
  return String(yearVal) === String(yearFilter);
}

function resolveServiceFilter(filters) {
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

function formatAxisIdr(v) {
  if (v === null || v === undefined) return '';
  const n = Number(v);
  const abs = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (abs >= 1e9) return `${sign}${(abs / 1e9).toFixed(1)}M`;
  if (abs >= 1e6) return `${sign}${Math.round(abs / 1e6)}jt`;
  if (abs >= 1e3) return `${sign}${Math.round(abs / 1e3)}rb`;
  return String(Math.round(n));
}

function aggregateFinancialRows(rows) {
  const byYm = new Map();
  for (const r of rows) {
    const cur = byYm.get(r.year_month) || {
      year_month: r.year_month,
      actual_passengers: 0,
      total_fleet: 0,
      active_fleet: 0,
      vehicle_km: 0,
      total_trips: 0,
      fare_revenue_idr: 0,
      fuel_cost_idr: 0,
      driver_crew_cost_idr: 0,
      maintenance_cost_idr: 0,
      insurance_admin_clean_idr: 0,
      overhead_ticketing_idr: 0,
      infra_maint_idr: 0,
      cash_opex_idr: 0,
      depreciation_idr: 0,
      total_economic_cost_idr: 0,
      cash_funding_gap_idr: 0,
      economic_funding_gap_idr: 0,
    };
    cur.actual_passengers += Number(r.actual_passengers || 0);
    cur.total_fleet += Number(r.total_fleet || 0);
    cur.active_fleet += Number(r.active_fleet || 0);
    cur.vehicle_km += Number(r.vehicle_km || 0);
    cur.total_trips += Number(r.total_trips || 0);
    cur.fare_revenue_idr += Number(r.fare_revenue_idr || 0);
    cur.fuel_cost_idr += Number(r.fuel_cost_idr || 0);
    cur.driver_crew_cost_idr += Number(r.driver_crew_cost_idr || 0);
    cur.maintenance_cost_idr += Number(r.maintenance_cost_idr || 0);
    cur.insurance_admin_clean_idr += Number(r.insurance_admin_clean_idr || 0);
    cur.overhead_ticketing_idr += Number(r.overhead_ticketing_idr || 0);
    cur.infra_maint_idr += Number(r.infra_maint_idr || 0);
    cur.cash_opex_idr += Number(r.cash_opex_idr || 0);
    cur.depreciation_idr += Number(r.depreciation_idr || 0);
    cur.total_economic_cost_idr += Number(r.total_economic_cost_idr || 0);
    cur.cash_funding_gap_idr += Number(r.cash_funding_gap_idr || 0);
    cur.economic_funding_gap_idr += Number(r.economic_funding_gap_idr || 0);
    byYm.set(r.year_month, cur);
  }

  return Array.from(byYm.values())
    .sort((a, b) => a.year_month.localeCompare(b.year_month))
    .map((m) => ({
      ...m,
      farebox_recovery_pct:
        m.cash_opex_idr > 0 ? (m.fare_revenue_idr / m.cash_opex_idr) * 100 : null,
      opex_per_pax_idr:
        m.actual_passengers > 0 ? m.cash_opex_idr / m.actual_passengers : null,
      economic_cost_per_pax_idr:
        m.actual_passengers > 0 ? m.total_economic_cost_idr / m.actual_passengers : null,
      revenue_per_pax_idr:
        m.actual_passengers > 0 ? m.fare_revenue_idr / m.actual_passengers : null,
      funding_gap_per_pax_idr:
        m.actual_passengers > 0 ? m.cash_funding_gap_idr / m.actual_passengers : null,
    }));
}

function WaterfallTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0].payload;
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-md text-xs space-y-1 max-w-[260px]">
      <div className="font-bold text-[#172B46]">{row.step}</div>
      <div className="font-mono-num font-semibold" style={{ color: row.color }}>
        {row.displayValue}
      </div>
      <div className="text-[11px] text-[#475569]">{row.note}</div>
    </div>
  );
}

export default function FinancialPerformancePage({ spti, filters, setFilters }) {
  const isActualOnly = filters.dataMode === 'actual_only';
  const activeScenario = filters.scenario || 'base';
  const activeService = resolveServiceFilter(filters);

  const enableEstimated = () => {
    if (setFilters) {
      setFilters((prev) => ({ ...prev, dataMode: 'actual_estimated' }));
    }
  };

  const filteredFinRows = useMemo(() => {
    const raw = Array.isArray(spti?.financial_monthly) ? spti.financial_monthly : [];
    return raw.filter((r) => {
      if (r.scenario !== activeScenario) return false;
      if (activeService !== 'Semua' && r.service_name !== activeService) return false;
      if (!matchesYearFilter(r.year, filters.year)) return false;
      if (filters.month !== 'Semua' && Number(r.month_num) !== Number(filters.month)) return false;
      return true;
    });
  }, [spti, activeScenario, activeService, filters.year, filters.month]);

  const monthlySeries = useMemo(
    () => aggregateFinancialRows(filteredFinRows),
    [filteredFinRows]
  );

  const latestRow = useMemo(() => {
    if (monthlySeries.length === 0) return null;
    return monthlySeries[monthlySeries.length - 1];
  }, [monthlySeries]);

  const periodTotals = useMemo(() => {
    return monthlySeries.reduce(
      (acc, r) => {
        acc.revenue += r.fare_revenue_idr;
        acc.opex += r.cash_opex_idr;
        acc.dep += r.depreciation_idr;
        acc.econ += r.total_economic_cost_idr;
        acc.cashGap += r.cash_funding_gap_idr;
        acc.econGap += r.economic_funding_gap_idr;
        acc.pax += r.actual_passengers;
        return acc;
      },
      { revenue: 0, opex: 0, dep: 0, econ: 0, cashGap: 0, econGap: 0, pax: 0 }
    );
  }, [monthlySeries]);

  const waterfallData = useMemo(() => {
    if (!latestRow) return [];
    const rev = latestRow.fare_revenue_idr;
    const opex = latestRow.cash_opex_idr;
    const cashNet = rev - opex;
    const dep = latestRow.depreciation_idr;
    const econNet = cashNet - dep;

    return [
      {
        step: 'Fare Revenue',
        range: [0, rev],
        color: '#15978C',
        displayValue: `+${formatIdrFull(rev)}`,
        note: 'Estimasi pendapatan tarif efektif (umum, pelajar, gratis/integrasi)',
      },
      {
        step: '- Cash OPEX',
        range: [Math.min(rev, cashNet), Math.max(rev, cashNet)],
        color: '#C65353',
        displayValue: `-${formatIdrFull(opex)}`,
        note: 'Biaya tunai: BBM, kru, perawatan, asuransi, overhead, pemeliharaan halte',
      },
      {
        step: 'Cash Funding Gap',
        range: [Math.min(0, cashNet), Math.max(0, cashNet)],
        color: '#D09B4E',
        displayValue: formatIdrFull(cashNet),
        note: 'Selisih kas (Revenue minus Cash OPEX). Bukan angka subsidi APBD resmi',
      },
      {
        step: '- Depresiasi Non-Kas',
        range: [Math.min(cashNet, econNet), Math.max(cashNet, econNet)],
        color: '#315B91',
        displayValue: `-${formatIdrFull(dep)}`,
        note: 'Beban penyusutan ekonomi non-kas armada, perangkat pendukung, dan halte',
      },
      {
        step: 'Economic Funding Gap',
        range: [Math.min(0, econNet), Math.max(0, econNet)],
        color: '#172B46',
        displayValue: formatIdrFull(econNet),
        note: 'Defisit ekonomi penuh (Cash Gap + Depresiasi Non-Kas)',
      },
    ];
  }, [latestRow]);

  const itemizedLatestData = useMemo(() => {
    if (!latestRow) return [];
    const totalEcon = latestRow.total_economic_cost_idr || 1;
    const items = [
      { name: 'Driver & Crew', value: latestRow.driver_crew_cost_idr, type: 'Cash OPEX', color: '#172B46' },
      { name: 'BBM (Fuel)', value: latestRow.fuel_cost_idr, type: 'Cash OPEX', color: '#C65353' },
      { name: 'Maintenance Armada', value: latestRow.maintenance_cost_idr, type: 'Cash OPEX', color: '#D09B4E' },
      { name: 'Overhead & Ticketing', value: latestRow.overhead_ticketing_idr, type: 'Cash OPEX', color: '#315B91' },
      { name: 'Asuransi, Admin & Kebersihan', value: latestRow.insurance_admin_clean_idr, type: 'Cash OPEX', color: '#15978C' },
      { name: 'Pemeliharaan Infrastruktur', value: latestRow.infra_maint_idr, type: 'Cash OPEX', color: '#64748B' },
      { name: 'Depresiasi (Non-Kas)', value: latestRow.depreciation_idr, type: 'Non-Cash', color: '#6D28D9' },
    ];
    return items.map((it) => ({
      ...it,
      share_pct: (it.value / totalEcon) * 100,
    }));
  }, [latestRow]);

  const scenarioComparisonRows = useMemo(() => {
    if (!latestRow) return [];
    const raw = Array.isArray(spti?.financial_monthly) ? spti.financial_monthly : [];
    const ym = latestRow.year_month;
    return ['low', 'base', 'high'].map((sc) => {
      const scRows = raw.filter(
        (r) =>
          r.year_month === ym &&
          r.scenario === sc &&
          (activeService === 'Semua' || r.service_name === activeService)
      );
      const agg = aggregateFinancialRows(scRows)[0];
      if (!agg) return null;
      return {
        scenario: sc.toUpperCase(),
        isActive: sc === activeScenario,
        ...agg,
      };
    }).filter(Boolean);
  }, [spti, latestRow, activeService, activeScenario]);

  const serviceSummaryLatest = useMemo(() => {
    if (!latestRow) return [];
    const ym = latestRow.year_month;
    return filteredFinRows
      .filter((r) => r.year_month === ym)
      .sort((a, b) => a.service_name.localeCompare(b.service_name));
  }, [filteredFinRows, latestRow]);

  return (
    <div className="space-y-6">
      {isActualOnly ? (
        <section className="spti-card p-6 border-[#FDE68A] bg-[#FFFBEB] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Warning size={22} weight="bold" className="text-[#D09B4E] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-[#172B46]">
                  Mode Actual Only Aktif: Model Finansial Disembunyikan
                </h2>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed max-w-3xl">
                  Estimasi pendapatan tarif, Cash OPEX, depresiasi non-kas, serta Cash &amp; Economic Funding Gap merupakan simulasi finansial berbasis parameter asumsi (ESTIMATED), bukan laporan realisasi anggaran APBD Kota Surabaya. Aktifkan mode Actual + Estimated untuk menampilkan analisis finansial lengkap.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={enableEstimated}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-lg bg-[#172B46] text-white text-xs font-semibold hover:bg-[#315B91] transition-colors shrink-0"
            >
              <Eye size={16} weight="bold" aria-hidden="true" />
              <span>Aktifkan Actual + Estimated</span>
            </button>
          </div>
        </section>
      ) : (
        <section className="spti-card p-4 bg-[#FFFBEB]/60 border-[#FDE68A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-[#172B46] leading-relaxed">
            <Info size={18} weight="bold" className="text-[#D09B4E] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-semibold">Pemisahan Konsep Biaya &amp; Gap (Skenario {activeScenario.toUpperCase()}):</span>{' '}
              Cash Funding Gap = Cash OPEX minus Est. Fare Revenue. Economic Funding Gap = (Cash OPEX + Depresiasi Non-Kas) minus Est. Fare Revenue. Nilai Funding Gap adalah estimasi kebutuhan dukungan operasional dan <span className="font-semibold">tidak diklaim sebagai realisasi subsidi APBD resmi</span>.
            </div>
          </div>
          <DataStatusBadge status="ESTIMATED" />
        </section>
      )}

      <section aria-label="KPI Finansial Utama" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SptiKpiCard
          label={latestRow ? `Est. Fare Revenue (${latestRow.year_month})` : 'Est. Fare Revenue'}
          value={latestRow ? formatIdrCompact(latestRow.fare_revenue_idr) : 'N/A'}
          subValue={latestRow ? `Akumulasi filter: ${formatIdrCompact(periodTotals.revenue)}` : undefined}
          dataStatus="ESTIMATED"
          accentColor="#15978C"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          label={latestRow ? `Est. Cash OPEX (${latestRow.year_month})` : 'Est. Cash OPEX'}
          value={latestRow ? formatIdrCompact(latestRow.cash_opex_idr) : 'N/A'}
          subValue={latestRow ? `Akumulasi filter: ${formatIdrCompact(periodTotals.opex)}` : undefined}
          dataStatus="ESTIMATED"
          accentColor="#C65353"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          label={latestRow ? `Total Economic Cost (${latestRow.year_month})` : 'Total Economic Cost'}
          value={latestRow ? formatIdrCompact(latestRow.total_economic_cost_idr) : 'N/A'}
          subValue="Cash OPEX + Depresiasi Non-Kas"
          dataStatus="ESTIMATED"
          accentColor="#172B46"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          label="Monthly Cash Funding Gap"
          value={latestRow ? formatIdrCompact(latestRow.cash_funding_gap_idr) : 'N/A'}
          subValue={
            latestRow
              ? `Economic Gap: ${formatIdrCompact(latestRow.economic_funding_gap_idr)}`
              : undefined
          }
          dataStatus="ESTIMATED"
          accentColor="#C65353"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
      </section>

      <section aria-label="KPI Efisiensi Finansial" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SptiKpiCard
          variant="compact"
          label="Farebox Recovery Ratio (Cash)"
          value={latestRow ? formatPct(latestRow.farebox_recovery_pct, 2) : 'N/A'}
          subValue="Est. Revenue / Cash OPEX"
          dataStatus="ESTIMATED"
          accentColor="#315B91"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          variant="compact"
          label="Cash OPEX / Passenger"
          value={latestRow ? formatIdrFull(latestRow.opex_per_pax_idr) : 'N/A'}
          subValue={
            latestRow
              ? `Econ Cost/Pax: ${formatIdrFull(latestRow.economic_cost_per_pax_idr)}`
              : undefined
          }
          dataStatus="ESTIMATED"
          accentColor="#172B46"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          variant="compact"
          label="Cash Funding Gap / Passenger"
          value={latestRow ? formatIdrFull(latestRow.funding_gap_per_pax_idr) : 'N/A'}
          subValue={
            latestRow
              ? `Rev/Pax: ${formatIdrFull(latestRow.revenue_per_pax_idr)}`
              : undefined
          }
          dataStatus="ESTIMATED"
          accentColor="#C65353"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          variant="compact"
          label="Monthly Depreciation (Non-Cash)"
          value={latestRow ? formatIdrCompact(latestRow.depreciation_idr) : 'N/A'}
          subValue="Penyusutan garis lurus armada & halte"
          dataStatus="ESTIMATED"
          accentColor="#D09B4E"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
      </section>

      {!isActualOnly && (
        <>
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 spti-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#172B46]">
                    Tren Bulanan Est. Fare Revenue vs Cash OPEX &amp; Economic Cost
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Menunjukkan pelebaran struktur biaya saat ekspansi armada dan kenaikan kontribusi pendapatan tarif.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[340px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthlySeries} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={24} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisIdr} width={54} />
                    <Tooltip
                      labelFormatter={(ym) => formatYearMonthLabel(ym)}
                      formatter={(val, name) => [formatIdrFull(val), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      dataKey="fare_revenue_idr"
                      name="Est. Fare Revenue"
                      fill="#15978C"
                      radius={[2, 2, 0, 0]}
                    />
                    <Line
                      type="monotone"
                      dataKey="cash_opex_idr"
                      name="Cash OPEX"
                      stroke="#C65353"
                      strokeWidth={2.2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="total_economic_cost_idr"
                      name="Total Economic Cost"
                      stroke="#172B46"
                      strokeWidth={2}
                      strokeDasharray="5 3"
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 spti-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#172B46]">
                    Waterfall Cash vs Economic Gap ({latestRow ? latestRow.year_month : 'N/A'})
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Jembatan bertahap dari Fare Revenue ke Cash Gap hingga Economic Funding Gap.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={waterfallData} margin={{ top: 10, right: 10, left: 6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="step" tick={{ fontSize: 10, fill: '#172B46' }} interval={0} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisIdr} width={52} />
                    <ReferenceLine y={0} stroke="#172B46" strokeWidth={1.2} />
                    <Tooltip content={<WaterfallTooltip />} />
                    <Bar dataKey="range" radius={[3, 3, 3, 3]}>
                      {waterfallData.map((entry) => (
                        <Cell key={entry.step} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>

              {latestRow && (
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0] text-xs">
                  <div className="p-2 rounded bg-[#FFFBEB] border border-[#FDE68A]">
                    <div className="text-[#92400E] font-medium">Cash Funding Gap</div>
                    <div className="font-bold text-[#C65353] font-mono-num">
                      {formatIdrFull(latestRow.cash_funding_gap_idr)}
                    </div>
                  </div>
                  <div className="p-2 rounded bg-[#F8FAFC] border border-[#E2E8F0]">
                    <div className="text-[#475569] font-medium">Economic Funding Gap</div>
                    <div className="font-bold text-[#172B46] font-mono-num">
                      {formatIdrFull(latestRow.economic_funding_gap_idr)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="spti-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#172B46]">
                    Rincian Komponen Biaya Operasi &amp; Depresiasi ({latestRow ? latestRow.year_month : 'N/A'})
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Memisahkan komponen Cash OPEX dari beban Depresiasi Non-Kas.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={itemizedLatestData}
                    layout="vertical"
                    margin={{ top: 8, right: 24, left: 16, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisIdr} />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={150}
                      tick={{ fontSize: 11, fill: '#172B46', fontWeight: 500 }}
                    />
                    <Tooltip
                      formatter={(val, _n, props) => [
                        `${formatIdrFull(val)} (${formatPct(props.payload.share_pct, 1)} dari Economic Cost)`,
                        props.payload.type,
                      ]}
                    />
                    <Bar dataKey="value" name="Biaya Bulanan" radius={[0, 4, 4, 0]}>
                      {itemizedLatestData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="spti-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#172B46]">
                    Tren Farebox Recovery Ratio (%) &amp; Cash Funding Gap
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Proporsi Cash OPEX yang tertutup pendapatan tarif dibandingkan defisit kas bulanan.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthlySeries} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={24} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisIdr} width={52} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={(v) => `${Math.round(v)}%`}
                      width={46}
                    />
                    <Tooltip
                      labelFormatter={(ym) => formatYearMonthLabel(ym)}
                      formatter={(val, name) => [
                        name.includes('%') ? formatPct(val, 2) : formatIdrFull(val),
                        name,
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="cash_funding_gap_idr"
                      name="Cash Funding Gap (Rp)"
                      fill="#C65353"
                      fillOpacity={0.75}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="farebox_recovery_pct"
                      name="Farebox Recovery (%)"
                      stroke="#15978C"
                      strokeWidth={2.2}
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          <section className="spti-card p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#172B46]">
                  Tren Unit Economics: Biaya vs Pendapatan per Penumpang (Rp / Pax)
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Membandingkan pendapatan tarif efektif per penumpang dengan Cash OPEX/Pax dan Economic Cost/Pax.
                </p>
              </div>
              <DataStatusBadge status="ESTIMATED" compact />
            </div>
            <div className="w-full h-[320px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlySeries} margin={{ top: 10, right: 16, left: 8, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={24} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisIdr} width={54} />
                  <Tooltip
                    labelFormatter={(ym) => formatYearMonthLabel(ym)}
                    formatter={(val, name) => [formatIdrFull(val), name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Line
                    type="monotone"
                    dataKey="revenue_per_pax_idr"
                    name="Revenue / Pax"
                    stroke="#15978C"
                    strokeWidth={2.2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="opex_per_pax_idr"
                    name="Cash OPEX / Pax"
                    stroke="#C65353"
                    strokeWidth={2.2}
                    dot={false}
                  />
                  <Line
                    type="monotone"
                    dataKey="economic_cost_per_pax_idr"
                    name="Economic Cost / Pax"
                    stroke="#172B46"
                    strokeWidth={2}
                    strokeDasharray="4 2"
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="spti-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Scales size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[#172B46]">
                    Perbandingan Skenario Low / Base / High ({latestRow ? latestRow.year_month : 'N/A'})
                  </h3>
                  <DataStatusBadge status="ESTIMATED" compact />
                </div>
                <p className="text-xs text-[#475569] mt-0.5">
                  Sensitivitas hasil finansial terhadap skenario asumsi tarif, availability, ritase, dan harga BBM.
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
              <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold text-[#475569]">Skenario</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Est. Fare Revenue</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Cash OPEX</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Depresiasi (Non-Kas)</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Total Economic Cost</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Cash Funding Gap</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Economic Funding Gap</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Farebox Recovery</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Cash OPEX / Pax</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {scenarioComparisonRows.map((row) => (
                    <tr
                      key={row.scenario}
                      className={row.isActive ? 'bg-[#EFF6FF]/60 font-semibold' : 'hover:bg-[#F8FAFC]'}
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap text-[#172B46]">
                        {row.scenario}
                        {row.isActive && (
                          <span className="ml-2 px-1.5 py-0.5 rounded bg-[#315B91] text-white text-[10px]">
                            AKTIF
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#15978C]">
                        {formatIdrFull(row.fare_revenue_idr)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#C65353]">
                        {formatIdrFull(row.cash_opex_idr)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#D09B4E]">
                        {formatIdrFull(row.depreciation_idr)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#172B46]">
                        {formatIdrFull(row.total_economic_cost_idr)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#C65353]">
                        {formatIdrFull(row.cash_funding_gap_idr)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#172B46]">
                        {formatIdrFull(row.economic_funding_gap_idr)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num text-[#315B91]">
                        {formatPct(row.farebox_recovery_pct, 2)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono-num">
                        {formatIdrFull(row.opex_per_pax_idr)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="spti-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Receipt size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[#172B46]">
                    Ringkasan Finansial Bulanan per Layanan ({latestRow ? latestRow.year_month : 'N/A'}, Skenario {activeScenario.toUpperCase()})
                  </h3>
                  <DataStatusBadge status="ESTIMATED" compact />
                </div>
                <p className="text-xs text-[#475569] mt-0.5">
                  Perbandingan unit economics dan struktur biaya antara Suroboyo Bus dan WiraWiri Suroboyo.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadCsvRows(
                    filteredFinRows,
                    [
                      'year_month',
                      'service_name',
                      'scenario',
                      'actual_passengers',
                      'effective_fare_idr',
                      'fare_revenue_idr',
                      'fuel_cost_idr',
                      'driver_crew_cost_idr',
                      'maintenance_cost_idr',
                      'insurance_admin_clean_idr',
                      'overhead_ticketing_idr',
                      'infra_maint_idr',
                      'cash_opex_idr',
                      'depreciation_idr',
                      'total_economic_cost_idr',
                      'cash_funding_gap_idr',
                      'economic_funding_gap_idr',
                      'farebox_recovery_pct',
                    ],
                    `spti_financial_${activeScenario}.csv`
                  )
                }
                className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#315B91] text-white text-xs font-semibold hover:bg-[#172B46] transition-colors shrink-0"
              >
                <DownloadSimple size={14} weight="bold" aria-hidden="true" />
                <span>Ekspor CSV Finansial</span>
              </button>
            </div>

            <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
              <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold text-[#475569]">Layanan</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Penumpang Aktual</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Tarif Efektif</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Fare Revenue</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Cash OPEX</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Depresiasi</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Cash Gap</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Econ Gap</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Farebox Rec.</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">OPEX/Pax</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Gap/Pax</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {serviceSummaryLatest.map((row) => {
                    const isSb = row.service_name === 'Suroboyo Bus';
                    return (
                      <tr key={row.service_name} className="hover:bg-[#F8FAFC]">
                        <td className="px-3 py-2.5 font-bold whitespace-nowrap">
                          <span className={isSb ? 'text-[#315B91]' : 'text-[#15978C]'}>
                            {row.service_name}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatInt(row.actual_passengers)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatIdrFull(row.effective_fare_idr)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-[#15978C] font-semibold">
                          {formatIdrFull(row.fare_revenue_idr)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-[#C65353] font-semibold">
                          {formatIdrFull(row.cash_opex_idr)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-[#D09B4E]">
                          {formatIdrFull(row.depreciation_idr)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-[#C65353]">
                          {formatIdrFull(row.cash_funding_gap_idr)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-[#172B46]">
                          {formatIdrFull(row.economic_funding_gap_idr)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#315B91]">
                          {formatPct(row.farebox_recovery_pct, 2)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatIdrFull(row.opex_per_pax_idr)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-[#C65353]">
                          {formatIdrFull(row.funding_gap_per_pax_idr)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
