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
  Bank,
  DownloadSimple,
  Info,
  Receipt,
  Scales,
} from '@phosphor-icons/react';
import { DataStatusBadge, SptiKpiCard } from '../SptiKpiCard.jsx';
import {
  downloadCsvRows,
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
      maintenance_cost_idr: 0,
      operating_cost_idr: 0,
      funding_gap_idr: 0,
    };
    const fuel = Number(r.fuel_cost_idr || 0);
    const maint = Number(r.maintenance_cost_idr || 0);
    const opCost = Number(r.operating_cost_idr ?? r.cash_opex_idr ?? (fuel + maint));
    const fareRev = Number(r.fare_revenue_idr || 0);
    const gap = Number(r.funding_gap_idr ?? r.cash_funding_gap_idr ?? (opCost - fareRev));

    cur.actual_passengers += Number(r.actual_passengers || 0);
    cur.total_fleet += Number(r.total_fleet || 0);
    cur.active_fleet += Number(r.active_fleet || 0);
    cur.vehicle_km += Number(r.vehicle_km || 0);
    cur.total_trips += Number(r.total_trips || 0);
    cur.fare_revenue_idr += fareRev;
    cur.fuel_cost_idr += fuel;
    cur.maintenance_cost_idr += maint;
    cur.operating_cost_idr += opCost;
    cur.funding_gap_idr += gap;
    byYm.set(r.year_month, cur);
  }

  return Array.from(byYm.values())
    .sort((a, b) => a.year_month.localeCompare(b.year_month))
    .map((m) => ({
      ...m,
      farebox_recovery_pct:
        m.operating_cost_idr > 0 ? (m.fare_revenue_idr / m.operating_cost_idr) * 100 : null,
      opex_per_pax_idr:
        m.actual_passengers > 0 ? m.operating_cost_idr / m.actual_passengers : null,
      revenue_per_pax_idr:
        m.actual_passengers > 0 ? m.fare_revenue_idr / m.actual_passengers : null,
      funding_gap_per_pax_idr:
        m.actual_passengers > 0 ? m.funding_gap_idr / m.actual_passengers : null,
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

function WaterfallTick({ x, y, payload }) {
  const lines = String(payload?.value || '').split('\n');
  return (
    <g transform={`translate(${x},${y})`}>
      {lines.map((line, idx) => (
        <text
          key={idx}
          x={0}
          y={0}
          dy={14 + idx * 13}
          textAnchor="middle"
          fill="#172B46"
          fontSize={11}
          fontWeight={600}
        >
          {line}
        </text>
      ))}
    </g>
  );
}

export default function FinancialPerformancePage({ spti, filters }) {
  const activeScenario = filters.scenario || 'base';
  const activeService = resolveServiceFilter(filters);

  const budgetData = spti?.budget_allocation || null;
  const budgetAnnual = useMemo(
    () => (Array.isArray(budgetData?.annual) ? budgetData.annual : []),
    [budgetData]
  );
  const budgetSummary = budgetData?.summary || null;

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
        acc.fuel += r.fuel_cost_idr;
        acc.maint += r.maintenance_cost_idr;
        acc.opCost += r.operating_cost_idr;
        acc.gap += r.funding_gap_idr;
        acc.pax += r.actual_passengers;
        return acc;
      },
      { revenue: 0, fuel: 0, maint: 0, opCost: 0, gap: 0, pax: 0 }
    );
  }, [monthlySeries]);

  const waterfallData = useMemo(() => {
    if (!latestRow) return [];
    const rev = latestRow.fare_revenue_idr;
    const fuel = latestRow.fuel_cost_idr;
    const maint = latestRow.maintenance_cost_idr;
    const afterFuel = rev - fuel;
    const netBalance = afterFuel - maint;
    const isSurplus = netBalance >= 0;

    return [
      {
        step: 'Fare\nRevenue',
        range: [0, rev],
        color: '#15978C',
        displayValue: `+${formatIdrFull(rev)}`,
        note: 'Pendapatan tarif efektif Rp5.000/pax (Suroboyo Bus & WiraWiri)',
      },
      {
        step: 'BBM',
        range: [Math.min(rev, afterFuel), Math.max(rev, afterFuel)],
        color: '#C65353',
        displayValue: `-${formatIdrFull(fuel)}`,
        note: 'Biaya bahan bakar minyak (Solar B35 & Pertalite) disubsidi bulanan',
      },
      {
        step: 'Pemeli-\nharaan',
        range: [Math.min(afterFuel, netBalance), Math.max(afterFuel, netBalance)],
        color: '#D09B4E',
        displayValue: `-${formatIdrFull(maint)}`,
        note: 'Biaya pemeliharaan armada dan perangkat operasional bulanan',
      },
      {
        step: 'Defisit /\nSubsidi',
        range: [Math.min(0, netBalance), Math.max(0, netBalance)],
        color: isSurplus ? '#315B91' : '#172B46',
        displayValue: isSurplus
          ? `+${formatIdrFull(netBalance)} (Surplus Parsial)`
          : formatIdrFull(netBalance),
        note: isSurplus
          ? 'Fare Revenue melebihi biaya BBM + Pemeliharaan (Net Operational Gap negatif)'
          : 'Selisih biaya BBM + Pemeliharaan terhadap Fare Revenue',
      },
    ];
  }, [latestRow]);

  const itemizedLatestData = useMemo(() => {
    if (!latestRow) return [];
    const total = latestRow.operating_cost_idr || 1;
    const items = [
      { name: 'Biaya BBM (Solar & Pertalite)', value: latestRow.fuel_cost_idr, type: 'Subsidi BBM', color: '#C65353' },
      { name: 'Pemeliharaan Armada & Perangkat', value: latestRow.maintenance_cost_idr, type: 'Subsidi Pemeliharaan', color: '#D09B4E' },
    ];
    return items.map((it) => ({
      ...it,
      share_pct: (it.value / total) * 100,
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

  const budgetChartData = useMemo(() => {
    return budgetAnnual.map((b) => ({
      year: String(b.year),
      allocated_budget_idr: Number(b.allocated_budget_idr || 0),
      ideal_budget_idr: Number(b.ideal_budget_idr || 660000000000),
      gap_to_ideal_idr: Number(b.gap_to_ideal_idr || 0),
      fulfillment_pct: Number(b.fulfillment_pct || 0),
      budget_basis: b.budget_basis,
    }));
  }, [budgetAnnual]);

  return (
    <div className="space-y-6">
      <section className="spti-card p-4 bg-[#EFF6FF]/60 border-[#BFDBFE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-[#172B46] leading-relaxed">
          <Info size={18} weight="bold" className="text-[#315B91] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold">Struktur Model Finansial &amp; Anggaran (Skenario {activeScenario.toUpperCase()}):</span>{' '}
            Fare Revenue dihitung pada tarif <span className="font-semibold">Rp5.000/pax</span>. Operating Cost hanya mencakup{' '}
            <span className="font-semibold">Biaya BBM + Pemeliharaan disubsidi per bulan</span>. Net Operational Gap = Operating Cost minus Fare Revenue, dan dibandingkan terpisah terhadap pagu APBD Pemkot Surabaya 2022-2027.
          </div>
        </div>
        <DataStatusBadge status="DERIVED" />
      </section>

      <section aria-label="KPI Finansial Utama" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SptiKpiCard
          label={latestRow ? `Fare Revenue Rp5.000/pax (${latestRow.year_month})` : 'Fare Revenue (Rp5.000/pax)'}
          value={latestRow ? formatIdrCompact(latestRow.fare_revenue_idr) : 'N/A'}
          subValue={latestRow ? `Akumulasi filter: ${formatIdrCompact(periodTotals.revenue)}` : undefined}
          dataStatus="DERIVED"
          accentColor="#15978C"
        />
        <SptiKpiCard
          label={latestRow ? `Operating Cost (${latestRow.year_month})` : 'Operating Cost (BBM + Maint)'}
          value={latestRow ? formatIdrCompact(latestRow.operating_cost_idr) : 'N/A'}
          subValue="BBM + Pemeliharaan disubsidi per bulan"
          dataStatus="DERIVED"
          accentColor="#C65353"
        />
        <SptiKpiCard
          label="Net Operational Gap"
          value={latestRow ? formatIdrCompact(latestRow.funding_gap_idr) : 'N/A'}
          subValue={
            latestRow
              ? latestRow.funding_gap_idr < 0
                ? 'Fare Revenue melebihi BBM + Pemeliharaan'
                : 'Operating Cost melebihi Fare Revenue'
              : undefined
          }
          dataStatus="DERIVED"
          accentColor={latestRow && latestRow.funding_gap_idr < 0 ? '#315B91' : '#C65353'}
        />
        <SptiKpiCard
          label="Farebox Recovery Ratio"
          value={latestRow ? formatPct(latestRow.farebox_recovery_pct, 2) : 'N/A'}
          subValue="Fare Revenue / Operating Cost (BBM+Maint)"
          dataStatus="DERIVED"
          accentColor="#15978C"
        />
      </section>

      <section aria-label="KPI Rincian Biaya & Anggaran" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SptiKpiCard
          variant="compact"
          label="Biaya BBM Disubsidi / Bulan"
          value={latestRow ? formatIdrCompact(latestRow.fuel_cost_idr) : 'N/A'}
          subValue={latestRow ? `Akumulasi filter: ${formatIdrCompact(periodTotals.fuel)}` : undefined}
          dataStatus="DERIVED"
          accentColor="#C65353"
        />
        <SptiKpiCard
          variant="compact"
          label="Biaya Pemeliharaan / Bulan"
          value={latestRow ? formatIdrCompact(latestRow.maintenance_cost_idr) : 'N/A'}
          subValue={latestRow ? `Akumulasi filter: ${formatIdrCompact(periodTotals.maint)}` : undefined}
          dataStatus="DERIVED"
          accentColor="#D09B4E"
        />
        <SptiKpiCard
          variant="compact"
          label="Operating Cost / Passenger"
          value={latestRow ? formatIdrFull(latestRow.opex_per_pax_idr) : 'N/A'}
          subValue={latestRow ? `Revenue/Pax: ${formatIdrFull(latestRow.revenue_per_pax_idr)}` : undefined}
          dataStatus="DERIVED"
          accentColor="#172B46"
        />
        <SptiKpiCard
          variant="compact"
          label="Rencana Anggaran 2027 vs Ideal"
          value={budgetSummary ? formatIdrCompact(budgetSummary.plan_2027_idr) : 'Rp378,00 M'}
          subValue={
            budgetSummary
              ? `Ideal ${formatIdrCompact(budgetSummary.ideal_2027_idr)} | Gap ${formatIdrCompact(budgetSummary.gap_ideal_2027_idr)}`
              : 'Ideal Rp660,00 M | Gap Rp282,00 M'
          }
          dataStatus="ACTUAL"
          accentColor="#315B91"
        />
      </section>

      {/* APBD Public Transport Budget Allocation Section (2022-2027 vs Ideal Rp660B) */}
      <section className="spti-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Bank size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#172B46]">
                Dana Anggaran Transportasi Umum Pemkot Surabaya (2022-2027 &amp; Ideal 2027 Rp660 M)
              </h2>
              <DataStatusBadge status="ACTUAL" compact />
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Perkembangan alokasi APBD 2022-2024 tercatat, interpolasi 2025, proyeksi dasar 2026 (Rp368,06 M), dan rencana 2027 (Rp378,0 M, +2,7% YoY) dibandingkan kebutuhan ideal Rp660,0 M (gap Rp282,0 M).
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadCsvRows(
                budgetAnnual,
                [
                  'year',
                  'allocated_budget_idr',
                  'ideal_budget_idr',
                  'gap_to_ideal_idr',
                  'fulfillment_pct',
                  'yoy_change_pct',
                  'monthly_budget_idr',
                  'budget_basis',
                  'notes',
                ],
                'spti_anggaran_apbd_surabaya_2022_2027.csv'
              )
            }
            className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1.5 rounded-lg bg-[#315B91] text-white text-xs font-semibold hover:bg-[#172B46] transition-colors shrink-0 self-start"
          >
            <DownloadSimple size={14} weight="bold" aria-hidden="true" />
            <span>Ekspor CSV Anggaran</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 w-full h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={budgetChartData} margin={{ top: 18, right: 16, left: 10, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 12, fill: '#172B46', fontWeight: 600 }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `Rp${Math.round(v / 1e9)}M`}
                  domain={[0, 720000000000]}
                  width={62}
                />
                <Tooltip
                  formatter={(val, name) => [formatIdrCompact(val), name]}
                  labelFormatter={(yr) => `Tahun Anggaran ${yr}`}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <ReferenceLine
                  y={660000000000}
                  stroke="#C65353"
                  strokeDasharray="5 4"
                  strokeWidth={2}
                  label={{
                    value: 'Kebutuhan Ideal 2027: Rp660,0 M',
                    position: 'top',
                    fill: '#C65353',
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                />
                <Bar
                  isAnimationActive={false}
                  dataKey="allocated_budget_idr"
                  name="Alokasi Anggaran APBD"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                >
                  {budgetChartData.map((entry) => (
                    <Cell
                      key={entry.year}
                      fill={
                        entry.year === '2027'
                          ? '#15978C'
                          : entry.year === '2026'
                          ? '#315B91'
                          : '#172B46'
                      }
                    />
                  ))}
                </Bar>
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-6 overflow-x-auto border border-[#E2E8F0] rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-3 py-2.5 font-semibold text-[#475569]">Tahun</th>
                  <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Alokasi</th>
                  <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">YoY</th>
                  <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Gap Ideal</th>
                  <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Pemenuhan</th>
                  <th className="px-3 py-2.5 font-semibold text-[#475569]">Basis</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] bg-white tabular-nums">
                {budgetAnnual.map((b) => (
                  <tr
                    key={b.year}
                    className={b.year === 2027 ? 'bg-[#ECFDF5]/60 font-semibold' : 'hover:bg-[#F8FAFC]'}
                  >
                    <td className="px-3 py-2 font-bold text-[#172B46]">{b.year}</td>
                    <td className="px-3 py-2 text-right font-semibold text-[#315B91]">
                      {formatIdrCompact(b.allocated_budget_idr)}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {b.yoy_change_pct !== null && b.yoy_change_pct !== undefined
                        ? formatPct(b.yoy_change_pct, 1, true)
                        : '-'}
                    </td>
                    <td className="px-3 py-2 text-right text-[#C65353]">
                      {formatIdrCompact(b.gap_to_ideal_idr)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-[#15978C]">
                      {formatPct(b.fulfillment_pct, 2)}
                    </td>
                    <td className="px-3 py-2 text-[#475569] font-sans">{b.budget_basis}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 spti-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#172B46]">
                Tren Bulanan Fare Revenue (Rp5.000/pax) vs Operating Cost (BBM + Pemeliharaan)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Membandingkan pendapatan tarif Rp5.000/pax terhadap biaya BBM dan pemeliharaan disubsidi.
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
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
                  isAnimationActive={false}
                  dataKey="fare_revenue_idr"
                  name="Fare Revenue (Rp5.000/pax)"
                  fill="#15978C"
                  radius={[2, 2, 0, 0]}
                />
                <Line
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="operating_cost_idr"
                  name="Operating Cost (BBM + Pemeliharaan)"
                  stroke="#C65353"
                  strokeWidth={2.2}
                  dot={false}
                />
                <Line
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="fuel_cost_idr"
                  name="Biaya BBM"
                  stroke="#D09B4E"
                  strokeWidth={1.8}
                  strokeDasharray="4 3"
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
                Waterfall Pendapatan Tarif vs BBM &amp; Pemeliharaan ({latestRow ? latestRow.year_month : 'N/A'})
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Jembatan dari Fare Revenue (Rp5.000/pax) dikurangi BBM dan Pemeliharaan bulanan.
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="w-full h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallData} margin={{ top: 12, right: 16, left: 8, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="step"
                  interval={0}
                  height={46}
                  tick={<WaterfallTick />}
                />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisIdr} width={54} />
                <ReferenceLine y={0} stroke="#172B46" strokeWidth={1.2} />
                <Tooltip content={<WaterfallTooltip />} />
                <Bar isAnimationActive={false} dataKey="range" maxBarSize={54} radius={[3, 3, 3, 3]}>
                  {waterfallData.map((entry) => (
                    <Cell key={entry.step} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {latestRow && (
            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#E2E8F0] text-xs">
              <div className="p-2 rounded bg-[#EFF6FF] border border-[#BFDBFE]">
                <div className="text-[#315B91] font-medium">Operating Cost (BBM+Maint)</div>
                <div className="font-bold text-[#172B46] font-mono-num">
                  {formatIdrFull(latestRow.operating_cost_idr)}
                </div>
              </div>
              <div className="p-2 rounded bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[#475569] font-medium">Net Operational Gap</div>
                <div className="font-bold text-[#15978C] font-mono-num">
                  {formatIdrFull(latestRow.funding_gap_idr)}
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
                Struktur Biaya Operasi Disubsidi ({latestRow ? latestRow.year_month : 'N/A'})
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Proporsi Biaya BBM dibandingkan Biaya Pemeliharaan bulanan.
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="w-full h-[280px]">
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
                  width={180}
                  tick={{ fontSize: 11, fill: '#172B46', fontWeight: 500 }}
                />
                <Tooltip
                  formatter={(val, _n, props) => [
                    `${formatIdrFull(val)} (${formatPct(props.payload.share_pct, 1)} dari Operating Cost)`,
                    props.payload.type,
                  ]}
                />
                <Bar isAnimationActive={false} dataKey="value" name="Biaya Bulanan" radius={[0, 4, 4, 0]} maxBarSize={42}>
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
                Tren Farebox Recovery Ratio (%) &amp; Net Operational Gap
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Rasio cakupan Fare Revenue terhadap Operating Cost (BBM + Pemeliharaan) sepanjang periode historis.
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="w-full h-[280px]">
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
                <ReferenceLine yAxisId="left" y={0} stroke="#172B46" strokeDasharray="3 3" />
                <Bar
                  isAnimationActive={false}
                  yAxisId="left"
                  dataKey="funding_gap_idr"
                  name="Net Operational Gap (Rp)"
                  fill="#C65353"
                  fillOpacity={0.7}
                />
                <Line
                  isAnimationActive={false}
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
              Tren Unit Economics: Revenue vs Operating Cost per Penumpang (Rp / Pax)
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Membandingkan tarif efektif Rp5.000/pax dengan biaya BBM + Pemeliharaan per penumpang.
            </p>
          </div>
          <DataStatusBadge status="DERIVED" compact />
        </div>
        <div className="w-full h-[300px]">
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
                isAnimationActive={false}
                type="monotone"
                dataKey="revenue_per_pax_idr"
                name="Revenue / Pax (Rp5.000)"
                stroke="#15978C"
                strokeWidth={2.2}
                dot={false}
              />
              <Line
                isAnimationActive={false}
                type="monotone"
                dataKey="opex_per_pax_idr"
                name="Operating Cost (BBM+Maint) / Pax"
                stroke="#C65353"
                strokeWidth={2.2}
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
              <DataStatusBadge status="DERIVED" compact />
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Sensitivitas hasil finansial (Fare Revenue vs BBM + Pemeliharaan) antar skenario parameter.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <tr>
                <th className="px-3 py-2.5 font-semibold text-[#475569]">Skenario</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Fare Revenue</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Biaya BBM</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Pemeliharaan</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Operating Cost</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Net Operational Gap</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Farebox Recovery</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">OpCost / Pax</th>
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
                  <td className="px-3 py-2.5 text-right font-mono-num text-[#D09B4E]">
                    {formatIdrFull(row.fuel_cost_idr)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num text-[#D09B4E]">
                    {formatIdrFull(row.maintenance_cost_idr)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num text-[#C65353]">
                    {formatIdrFull(row.operating_cost_idr)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num text-[#172B46]">
                    {formatIdrFull(row.funding_gap_idr)}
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
              <DataStatusBadge status="DERIVED" compact />
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Perbandingan pendapatan tarif Rp5.000/pax dan biaya BBM + Pemeliharaan antara Suroboyo Bus dan WiraWiri Suroboyo.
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
                  'maintenance_cost_idr',
                  'operating_cost_idr',
                  'funding_gap_idr',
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
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Biaya BBM</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Pemeliharaan</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Operating Cost</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Net Gap</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Farebox Rec.</th>
                <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">OpCost/Pax</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] bg-white">
              {serviceSummaryLatest.map((row) => {
                const isSb = row.service_name === 'Suroboyo Bus';
                const opCost = row.operating_cost_idr ?? row.cash_opex_idr;
                const gap = row.funding_gap_idr ?? row.cash_funding_gap_idr;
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
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#D09B4E]">
                      {formatIdrFull(row.fuel_cost_idr)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#D09B4E]">
                      {formatIdrFull(row.maintenance_cost_idr)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#C65353] font-semibold">
                      {formatIdrFull(opCost)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num text-[#172B46]">
                      {formatIdrFull(gap)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#315B91]">
                      {formatPct(row.farebox_recovery_pct, 2)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono-num">
                      {formatIdrFull(row.opex_per_pax_idr)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
