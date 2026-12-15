import React, { useMemo } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  CaretRight,
  ChartBar,
  CheckCircle,
  Info,
  MapTrifold,
  SlidersHorizontal,
  TrendUp,
} from '@phosphor-icons/react';
import { DataStatusBadge, SptiKpiCard } from '../SptiKpiCard.jsx';
import {
  formatDec,
  formatIdrCompact,
  formatIdrFull,
  formatInt,
  formatPct,
  formatYearMonthLabel,
} from '../../utils/sptiFormatters.js';
import {
  aggregateMonthlyPerformance,
  computeGrowthRates,
  filterFinancialMonthly,
  filterOperationalMonthly,
  generateDynamicInsights,
  getFilteredFleetItems,
  getFilteredRidershipSeries,
  resolveEffectiveService,
} from '../../utils/sptiCalc.js';

function CustomTooltip({ active, payload, label, mode = 'number' }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-md text-xs max-w-[280px]">
      <div className="font-bold text-[#172B46] mb-1.5">{label}</div>
      <div className="space-y-1 tabular-nums">
        {payload.map((entry) => {
          if (entry.value === null || entry.value === undefined) return null;
          const formatted =
            mode === 'idr'
              ? formatIdrCompact(entry.value)
              : mode === 'pct'
              ? formatPct(entry.value, 2)
              : formatInt(entry.value);
          return (
            <div
              key={entry.dataKey || entry.name}
              className="flex items-center justify-between gap-3"
            >
              <span className="flex items-center gap-1.5 text-[#475569]">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: entry.color || '#315B91' }}
                />
                <span className="truncate">{entry.name}</span>
              </span>
              <span className="font-semibold text-[#0F172A]">{formatted}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function CorridorTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-md text-xs max-w-[260px] space-y-1 tabular-nums">
      <div className="font-bold text-[#172B46]">{item.route_name || item.corridor}</div>
      <div className="text-[11px] font-semibold text-[#315B91]">{item.service_name}</div>
      <div className="flex justify-between gap-4 pt-1 border-t border-[#E2E8F0]">
        <span className="text-[#475569]">Armada Aktif</span>
        <span className="font-bold text-[#0F172A]">{formatInt(item.active_units)} unit</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-[#475569]">Panjang Rute</span>
        <span className="font-semibold text-[#0F172A]">{formatDec(item.route_length_km, 2)} km</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-[#475569]">Boardings (Nov 2026)</span>
        <span className="font-semibold text-[#0F172A]">
          {item.latest_boardings !== null && item.latest_boardings !== undefined
            ? formatInt(item.latest_boardings)
            : 'N/A'}
        </span>
      </div>
    </div>
  );
}

export default function ExecutiveOverviewPage({
  spti,
  filters,
  onNavigatePage,
}) {
  const effectiveService = resolveEffectiveService(filters);

  const ridershipSeries = useMemo(
    () => getFilteredRidershipSeries(spti, filters),
    [spti, filters]
  );

  const opRows = useMemo(
    () => filterOperationalMonthly(spti, filters),
    [spti, filters]
  );

  const finRows = useMemo(
    () => filterFinancialMonthly(spti, filters),
    [spti, filters]
  );

  const monthlyAgg = useMemo(
    () => aggregateMonthlyPerformance(finRows, opRows),
    [finRows, opRows]
  );

  const latestRidership =
    ridershipSeries.length > 0 ? ridershipSeries[ridershipSeries.length - 1] : null;
  const latestAgg =
    monthlyAgg.length > 0 ? monthlyAgg[monthlyAgg.length - 1] : null;

  const { momPct, yoyPct } = useMemo(() => {
    if (!latestRidership) return { momPct: null, yoyPct: null };
    return computeGrowthRates(ridershipSeries, latestRidership.year_month);
  }, [ridershipSeries, latestRidership]);

  const filteredFleetItems = useMemo(
    () => getFilteredFleetItems(spti, filters),
    [spti, filters]
  );

  const activeFleetFallback = useMemo(
    () =>
      filteredFleetItems.reduce(
        (sum, item) => sum + Number(item.active_quantity_2026 ?? item.quantity ?? 0),
        0
      ),
    [filteredFleetItems]
  );

  const corridorsMeta = spti?.active_fleet_corridors || {};
  const corridorItems = useMemo(() => {
    const items = Array.isArray(corridorsMeta.items) ? corridorsMeta.items : [];
    if (effectiveService === 'Semua') return items;
    return items.filter((item) => item.service_name === effectiveService);
  }, [corridorsMeta.items, effectiveService]);

  const budgetAnnual = useMemo(
    () => (Array.isArray(spti?.budget_allocation?.annual) ? spti.budget_allocation.annual : []),
    [spti]
  );
  const budgetSummary = spti?.budget_allocation?.summary || {};
  const stopSummary = spti?.stop_points_summary || {};

  const ridershipForecastSeries = useMemo(() => {
    const tailActual = ridershipSeries.slice(-24).map((r) => ({
      year_month: r.year_month,
      actual: r.selected_passengers,
      forecast: null,
      lower_95: null,
      upper_95: null,
    }));

    const showForecast = filters.year === 'Semua' || filters.year === '2026';

    if (!showForecast || !spti?.forecasting?.services) {
      return tailActual;
    }

    const sbFc = spti.forecasting.services['Suroboyo Bus']?.forecast_series || [];
    const wwFc = spti.forecasting.services['WiraWiri Suroboyo']?.forecast_series || [];

    const futureRows = sbFc.map((sbItem, idx) => {
      const wwItem = wwFc[idx] || {};
      let forecastVal = Number(sbItem.forecast || 0) + Number(wwItem.forecast || 0);
      let low95 = Number(sbItem.lower_95 || 0) + Number(wwItem.lower_95 || 0);
      let high95 = Number(sbItem.upper_95 || 0) + Number(wwItem.upper_95 || 0);

      if (effectiveService === 'Suroboyo Bus') {
        forecastVal = Number(sbItem.forecast || 0);
        low95 = Number(sbItem.lower_95 || 0);
        high95 = Number(sbItem.upper_95 || 0);
      } else if (effectiveService === 'WiraWiri Suroboyo') {
        forecastVal = Number(wwItem.forecast || 0);
        low95 = Number(wwItem.lower_95 || 0);
        high95 = Number(wwItem.upper_95 || 0);
      }

      return {
        year_month: sbItem.year_month,
        actual: null,
        forecast: Math.round(forecastVal),
        lower_95: Math.round(low95),
        upper_95: Math.round(high95),
      };
    });

    if (tailActual.length > 0 && futureRows.length > 0) {
      const bridge = { ...tailActual[tailActual.length - 1] };
      bridge.forecast = bridge.actual;
      tailActual[tailActual.length - 1] = bridge;
    }

    return [...tailActual, ...futureRows];
  }, [ridershipSeries, spti, filters.year, effectiveService]);

  const serviceComparisonSeries = useMemo(() => {
    return ridershipSeries.slice(-18).map((r) => ({
      year_month: r.year_month,
      suroboyo_bus: r.suroboyo_bus_passengers,
      wirawiri: r.wirawiri_passengers,
    }));
  }, [ridershipSeries]);

  const latestCostSplit = useMemo(() => {
    if (!latestAgg || !latestAgg.operating_cost_idr) {
      return { fuelPct: 0, maintPct: 0 };
    }
    return {
      fuelPct: (latestAgg.fuel_cost_idr / latestAgg.operating_cost_idr) * 100,
      maintPct: (latestAgg.maintenance_cost_idr / latestAgg.operating_cost_idr) * 100,
    };
  }, [latestAgg]);

  const productivityRows = useMemo(() => {
    if (!latestAgg) return [];
    const targetYm = latestAgg.year_month;
    const latestFinByService = finRows.filter((r) => r.year_month === targetYm);
    const latestOpByService = opRows.filter((r) => r.year_month === targetYm);

    const rows = latestFinByService.map((f) => {
      const op = latestOpByService.find((o) => o.service_name === f.service_name);
      const opCost = Number(f.operating_cost_idr ?? f.cash_opex_idr ?? 0);
      return {
        service_name: f.service_name,
        total_fleet: f.total_fleet,
        active_fleet: f.active_fleet,
        corridors_active: op?.corridors_active ?? (f.service_name === 'Suroboyo Bus' ? 4 : 13),
        total_trips: f.total_trips,
        pax_per_trip: op?.pax_per_trip ?? 0,
        pax_per_vehicle_day: op?.pax_per_vehicle_day ?? 0,
        opex_per_pax_idr: f.opex_per_pax_idr,
        operating_cost_idr: opCost,
        farebox_recovery_pct: f.farebox_recovery_pct,
      };
    });

    if (rows.length > 1) {
      rows.push({
        service_name: 'Gabungan Layanan',
        total_fleet: latestAgg.total_fleet,
        active_fleet: latestAgg.active_fleet,
        corridors_active: corridorsMeta.corridors_count || 17,
        total_trips: latestAgg.total_trips,
        pax_per_trip: latestAgg.pax_per_trip,
        pax_per_vehicle_day: latestAgg.pax_per_vehicle_day,
        opex_per_pax_idr: latestAgg.opex_per_pax_idr,
        operating_cost_idr: latestAgg.operating_cost_idr,
        farebox_recovery_pct: latestAgg.farebox_recovery_pct,
      });
    }
    return rows;
  }, [latestAgg, finRows, opRows, corridorsMeta.corridors_count]);

  const insights = useMemo(
    () => generateDynamicInsights(spti, filters, monthlyAgg, ridershipSeries),
    [spti, filters, monthlyAgg, ridershipSeries]
  );

  const latestYmLabel = latestRidership
    ? formatYearMonthLabel(latestRidership.year_month)
    : 'N/A';

  const activeFleetDisplay =
    effectiveService === 'Semua' && filters.vehicleType === 'Semua' && !latestAgg
      ? corridorsMeta.total_active || 180
      : latestAgg?.active_fleet ?? activeFleetFallback;

  const activeFleetSub = useMemo(() => {
    if (effectiveService === 'Suroboyo Bus') {
      return `4 koridor R1/R2/R4/R5 (${formatInt(latestAgg?.total_fleet ?? 65)} terdaftar)`;
    }
    if (effectiveService === 'WiraWiri Suroboyo') {
      return `13 koridor FD 02 s.d. FD 14`;
    }
    if (latestAgg && latestAgg.year_month !== '2026-11') {
      return `Periode ${formatYearMonthLabel(latestAgg.year_month)} | ${formatInt(latestAgg.total_fleet)} terdaftar`;
    }
    return `${formatInt(corridorsMeta.suroboyo_bus_active || 40)} Suroboyo Bus · ${formatInt(corridorsMeta.wirawiri_active || 140)} WiraWiri`;
  }, [effectiveService, latestAgg, corridorsMeta]);

  return (
    <div className="space-y-6">
      <section aria-label="KPI Utama SPTI">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          <SptiKpiCard
            label="Monthly Ridership (Boardings)"
            value={latestRidership ? formatInt(latestRidership.selected_passengers) : 'N/A'}
            subValue={`Periode ${latestYmLabel} | ${ridershipSeries.length} bln observasi`}
            deltaLabel={momPct !== null ? `MoM ${formatPct(momPct, 2, true)}` : undefined}
            deltaDirection={momPct > 0 ? 'up' : momPct < 0 ? 'down' : 'neutral'}
            dataStatus="ACTUAL"
            accentColor="#315B91"
          />

          <SptiKpiCard
            label="Armada Aktif Operasional"
            value={`${formatInt(activeFleetDisplay)} unit`}
            subValue={activeFleetSub}
            dataStatus="DERIVED"
            accentColor="#172B46"
          />

          <SptiKpiCard
            label="Fare Revenue (Rp5.000/pax)"
            value={latestAgg ? formatIdrCompact(latestAgg.fare_revenue_idr) : 'N/A'}
            subValue={
              latestAgg
                ? `Tarif ${formatIdrFull(latestAgg.revenue_per_pax_idr)}/pax | ${formatYearMonthLabel(latestAgg.year_month)}`
                : undefined
            }
            dataStatus="DERIVED"
            accentColor="#15978C"
          />

          <SptiKpiCard
            label="Operating Cost (BBM & Pemeliharaan)"
            value={latestAgg ? formatIdrCompact(latestAgg.operating_cost_idr) : 'N/A'}
            subValue={
              latestAgg
                ? `BBM ${formatIdrCompact(latestAgg.fuel_cost_idr)} · Maint ${formatIdrCompact(latestAgg.maintenance_cost_idr)}`
                : undefined
            }
            dataStatus="DERIVED"
            accentColor="#C65353"
          />

          <SptiKpiCard
            label="Titik Pemberhentian Surabaya"
            value={`${formatInt(stopSummary.total_physical_sites || 765)} lokasi fisik`}
            subValue={`${formatInt(stopSummary.premium || 18)} Premium · ${formatInt(stopSummary.standard || 183)} Standar · ${formatInt(stopSummary.simple || 564)} Sederhana (${formatInt(stopSummary.raw_osm_points || 1038)} OSM)`}
            dataStatus="DERIVED"
            accentColor="#D09B4E"
          />

          <SptiKpiCard
            label="Farebox Recovery Ratio"
            value={latestAgg ? formatPct(latestAgg.farebox_recovery_pct, 2) : 'N/A'}
            subValue="Fare Revenue / Operating Cost"
            deltaLabel={
              latestAgg
                ? latestAgg.farebox_recovery_pct >= 100
                  ? 'Surplus BBM+Maint'
                  : latestAgg.farebox_recovery_pct >= 60
                  ? 'Recovery >= 60%'
                  : 'Recovery < 60%'
                : undefined
            }
            deltaDirection={
              latestAgg && latestAgg.farebox_recovery_pct >= 60 ? 'up' : 'down'
            }
            dataStatus="DERIVED"
            accentColor="#315B91"
          />
        </div>
      </section>

      <section aria-label="KPI Sekunder SPTI">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          <SptiKpiCard
            variant="compact"
            label="MoM Growth"
            value={momPct !== null ? formatPct(momPct, 2, true) : 'N/A'}
            subValue="vs bulan sebelumnya"
            dataStatus="DERIVED"
            accentColor={momPct >= 0 ? '#15978C' : '#C65353'}
          />
          <SptiKpiCard
            variant="compact"
            label="YoY Growth"
            value={yoyPct !== null ? formatPct(yoyPct, 2, true) : 'N/A'}
            subValue="vs tahun lalu"
            dataStatus="DERIVED"
            accentColor={yoyPct >= 0 ? '#15978C' : '#C65353'}
          />
          <SptiKpiCard
            variant="compact"
            label="Pax / Armada Aktif / Hari"
            value={latestAgg ? formatDec(latestAgg.pax_per_vehicle_day, 1) : 'N/A'}
            subValue={latestAgg ? `${formatDec(latestAgg.pax_per_trip, 1)} pax/rit` : undefined}
            dataStatus="DERIVED"
            accentColor="#315B91"
          />
          <SptiKpiCard
            variant="compact"
            label="Subsidi Cost / Penumpang"
            value={latestAgg ? formatIdrFull(latestAgg.opex_per_pax_idr) : 'N/A'}
            subValue="BBM + Pemeliharaan / Pax"
            dataStatus="DERIVED"
            accentColor="#172B46"
          />
          <SptiKpiCard
            variant="compact"
            label="Alokasi Anggaran 2026"
            value={formatIdrCompact(budgetSummary.year_2026_est_idr)}
            subValue={`${formatIdrCompact(budgetSummary.monthly_2026_idr)}/bulan`}
            dataStatus="DERIVED"
            accentColor="#315B91"
          />
          <SptiKpiCard
            variant="compact"
            label="Rencana Anggaran 2027"
            value={formatIdrCompact(budgetSummary.plan_2027_idr, 1)}
            subValue={`+${formatDec(budgetSummary.yoy_2027_pct, 1)}% | Ideal ${formatIdrCompact(budgetSummary.ideal_2027_idr, 0)}`}
            dataStatus="DERIVED"
            accentColor="#D09B4E"
          />
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Monthly Ridership Trend (Actual vs 6M Forecast)
              </h2>
              <p className="text-xs text-[#475569]">
                Boardings aktual (24 bulan terakhir) serta proyeksi SARIMA 2026-12 s.d. 2027-05
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <DataStatusBadge status="ACTUAL" compact />
              <DataStatusBadge status="FORECAST" compact />
            </div>
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={ridershipForecastSeries}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}rb`}
                />
                <Tooltip content={<CustomTooltip mode="number" />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="upper_95"
                  name="Batas Atas 95% CI"
                  stroke="none"
                  fill="#315B91"
                  fillOpacity={0.12}
                  connectNulls
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Ridership Aktual"
                  stroke="#315B91"
                  strokeWidth={2.5}
                  dot={false}
                  isAnimationActive={false}
                />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  name="Proyeksi Forecast"
                  stroke="#15978C"
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  dot={{ r: 3 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Service Performance (Suroboyo Bus vs WiraWiri)
              </h2>
              <p className="text-xs text-[#475569]">
                Perbandingan boardings bulanan 18 bulan terakhir tanpa imputasi sintetis
              </p>
            </div>
            <DataStatusBadge status="ACTUAL" compact />
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={serviceComparisonSeries}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}rb`}
                />
                <Tooltip content={<CustomTooltip mode="number" />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="suroboyo_bus"
                  name="Suroboyo Bus"
                  fill="#315B91"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="wirawiri"
                  name="WiraWiri Suroboyo"
                  fill="#15978C"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Alokasi Dana Anggaran Pemkot Surabaya (2022-2027 vs Ideal Rp660 M)
              </h2>
              <p className="text-xs text-[#475569]">
                Rencana 2027 Rp378,0 M (+2,7% vs 2026) baru memenuhi 57,27% kebutuhan ideal Rp660 M/tahun
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={budgetAnnual}
                margin={{ top: 12, right: 16, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  domain={[0, 720000000000]}
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `Rp${Math.round(v / 1e9)}M`}
                />
                <Tooltip content={<CustomTooltip mode="idr" />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <ReferenceLine
                  y={budgetSummary.ideal_2027_idr || 660000000000}
                  stroke="#C65353"
                  strokeDasharray="5 4"
                  strokeWidth={2}
                />
                <Bar
                  dataKey="allocated_budget_idr"
                  name="Alokasi Anggaran APBD"
                  fill="#315B91"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                >
                  {budgetAnnual.map((entry) => (
                    <Cell
                      key={entry.year}
                      fill={entry.year >= 2026 ? '#15978C' : '#315B91'}
                    />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="ideal_budget_idr"
                  name="Kebutuhan Ideal (Rp660 M)"
                  stroke="#C65353"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={false}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Fare Revenue vs Operating Cost (BBM &amp; Pemeliharaan)
              </h2>
              <p className="text-xs text-[#475569]">
                Pendapatan tiket Rp5.000/pax dibandingkan biaya subsidi langsung BBM &amp; pemeliharaan ({(filters.scenario || 'base').toUpperCase()})
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyAgg.slice(-18)}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${formatDec(v / 1e9, 1)}M`}
                />
                <Tooltip content={<CustomTooltip mode="idr" />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="fare_revenue_idr"
                  name="Fare Revenue (Rp5.000/pax)"
                  fill="#15978C"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="operating_cost_idr"
                  name="Operating Cost (BBM & Pemeliharaan)"
                  fill="#C65353"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Armada Aktif per Koridor (17 Koridor = 180 Unit)
              </h2>
              <p className="text-xs text-[#475569]">
                Biru: Suroboyo Bus (40 unit di 4 koridor) | Teal: WiraWiri Suroboyo (140 unit di 13 koridor)
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={corridorItems}
                margin={{ top: 8, right: 12, left: 0, bottom: 18 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis
                  dataKey="corridor"
                  tick={{ fontSize: 10, fill: '#475569' }}
                  interval={0}
                  angle={-28}
                  textAnchor="end"
                  height={44}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  allowDecimals={false}
                />
                <Tooltip content={<CorridorTooltip />} />
                <Bar
                  dataKey="active_units"
                  name="Unit Aktif"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                >
                  {corridorItems.map((entry) => (
                    <Cell
                      key={entry.corridor}
                      fill={entry.service_name === 'Suroboyo Bus' ? '#315B91' : '#15978C'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Struktur Biaya Subsidi (BBM vs Pemeliharaan)
              </h2>
              <p className="text-xs text-[#475569]">
                Komposisi bulanan biaya operasional subsidi langsung 12 bulan terakhir ({latestAgg ? formatYearMonthLabel(latestAgg.year_month) : 'N/A'}: BBM {formatDec(latestCostSplit.fuelPct, 1)}% | Maint {formatDec(latestCostSplit.maintPct, 1)}%)
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyAgg.slice(-12)}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${formatDec(v / 1e9, 1)}M`}
                />
                <Tooltip content={<CustomTooltip mode="idr" />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  dataKey="fuel_cost_idr"
                  stackId="opcost"
                  name="Subsidi BBM"
                  fill="#315B91"
                  radius={[0, 0, 0, 0]}
                  isAnimationActive={false}
                />
                <Bar
                  dataKey="maintenance_cost_idr"
                  stackId="opcost"
                  name="Pemeliharaan Armada"
                  fill="#D09B4E"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Tren Defisit Operasional (Operating Cost - Fare Revenue)
              </h2>
              <p className="text-xs text-[#475569]">
                Nilai positif menunjukkan defisit BBM+Pemeliharaan; nilai negatif berarti Fare Revenue melampaui biaya BBM+Pemeliharaan
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyAgg.slice(-18)}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="year_month" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${formatDec(v / 1e9, 1)}M`}
                />
                <Tooltip content={<CustomTooltip mode="idr" />} />
                <ReferenceLine y={0} stroke="#64748B" strokeWidth={1.5} />
                <Bar
                  dataKey="funding_gap_idr"
                  name="Selisih (Operating Cost - Fare Revenue)"
                  radius={[3, 3, 0, 0]}
                  isAnimationActive={false}
                >
                  {monthlyAgg.slice(-18).map((entry) => (
                    <Cell
                      key={entry.year_month}
                      fill={entry.funding_gap_idr > 0 ? '#C65353' : '#15978C'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-7 spti-card p-4 sm:p-5 overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Operational Productivity Matrix ({latestAgg ? formatYearMonthLabel(latestAgg.year_month) : 'N/A'})
              </h2>
              <p className="text-xs text-[#475569]">
                Ringkasan produktivitas armada aktif, koridor, dan biaya subsidi BBM+Pemeliharaan per penumpang
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#475569] text-left">
                  <th className="py-2 pr-3 font-semibold">Layanan</th>
                  <th className="py-2 px-2 text-right font-semibold">Aktif / Terdaftar</th>
                  <th className="py-2 px-2 text-right font-semibold">Koridor</th>
                  <th className="py-2 px-2 text-right font-semibold">Trips</th>
                  <th className="py-2 px-2 text-right font-semibold">Pax/Trip</th>
                  <th className="py-2 px-2 text-right font-semibold">Pax/Unit/Hari</th>
                  <th className="py-2 px-2 text-right font-semibold">Cost/Pax</th>
                  <th className="py-2 pl-2 text-right font-semibold">Recovery</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
                {productivityRows.map((row) => (
                  <tr
                    key={row.service_name}
                    className={
                      row.service_name === 'Gabungan Layanan'
                        ? 'bg-[#F4F6F9] font-semibold text-[#172B46]'
                        : 'text-[#0F172A]'
                    }
                  >
                    <td className="py-2.5 pr-3 font-semibold">{row.service_name}</td>
                    <td className="py-2.5 px-2 text-right">
                      {formatInt(row.active_fleet)} / {formatInt(row.total_fleet)}
                    </td>
                    <td className="py-2.5 px-2 text-right">{formatInt(row.corridors_active)}</td>
                    <td className="py-2.5 px-2 text-right">{formatInt(row.total_trips)}</td>
                    <td className="py-2.5 px-2 text-right">{formatDec(row.pax_per_trip, 1)}</td>
                    <td className="py-2.5 px-2 text-right">{formatDec(row.pax_per_vehicle_day, 1)}</td>
                    <td className="py-2.5 px-2 text-right">{formatIdrFull(row.opex_per_pax_idr)}</td>
                    <td className="py-2.5 pl-2 text-right font-semibold text-[#315B91]">
                      {formatDec(row.farebox_recovery_pct, 2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onNavigatePage('geospatial')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] text-xs font-semibold text-[#172B46] hover:bg-[#E2E8F0] transition-colors"
            >
              <MapTrifold size={14} weight="bold" className="text-[#315B91]" />
              <span>Inspeksi Peta Surabaya (31 Kec.)</span>
              <CaretRight size={12} weight="bold" />
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('scenario')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-xs font-semibold text-[#315B91] hover:bg-[#DBEAFE] transition-colors"
            >
              <SlidersHorizontal size={14} weight="bold" />
              <span>Buka Simulator Skenario Armada</span>
              <CaretRight size={12} weight="bold" />
            </button>
          </div>
        </div>
      </section>

      <section aria-label="Dynamic Management Insights" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#172B46]">
              Dynamic Management Insights
            </h2>
            <p className="text-xs text-[#475569]">
              Ringkasan terstruktur yang dihitung otomatis dari data terfilter aktif (Observation, Interpretation, Recommended Follow-up, Data Limitation)
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {insights.map((ins) => (
            <article key={ins.id} className="spti-card p-4 sm:p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-[#315B91]">
                    {ins.category}
                  </span>
                  <h3 className="text-sm font-bold text-[#172B46] mt-0.5">{ins.title}</h3>
                </div>
                <DataStatusBadge status={ins.data_status} compact />
              </div>

              <div className="space-y-2 text-xs leading-relaxed">
                <div className="p-2.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0]">
                  <span className="font-semibold text-[#172B46] flex items-center gap-1 mb-0.5">
                    <ChartBar size={13} weight="bold" className="text-[#315B91]" />
                    Observation
                  </span>
                  <p className="text-[#0F172A]">{ins.observation}</p>
                </div>

                <div>
                  <span className="font-semibold text-[#172B46] flex items-center gap-1 mb-0.5">
                    <TrendUp size={13} weight="bold" className="text-[#15978C]" />
                    Interpretation
                  </span>
                  <p className="text-[#475569]">{ins.interpretation}</p>
                </div>

                <div>
                  <span className="font-semibold text-[#172B46] flex items-center gap-1 mb-0.5">
                    <CheckCircle size={13} weight="bold" className="text-[#315B91]" />
                    Recommended Follow-up
                  </span>
                  <p className="text-[#0F172A]">{ins.follow_up}</p>
                </div>

                <div className="pt-1.5 border-t border-[#E2E8F0] text-[11px] text-[#475569] flex items-start gap-1.5">
                  <Info size={13} weight="bold" className="text-[#D09B4E] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-[#172B46]">Data Limitation:</strong> {ins.limitation}
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
