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
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bus,
  CaretRight,
  ChartBar,
  CheckCircle,
  Eye,
  Info,
  MapTrifold,
  SlidersHorizontal,
  TrendUp,
  WarningCircle,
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
  getScenarioKeySuffix,
  resolveEffectiveService,
} from '../../utils/sptiCalc.js';

const FLEET_COLORS = ['#315B91', '#15978C', '#D09B4E', '#172B46'];
const COST_COLORS = ['#172B46', '#315B91', '#15978C', '#D09B4E', '#64748B', '#94A3B8'];

function MaskedSectionNotice({ title, onEnableEstimated }) {
  return (
    <div className="h-[280px] flex flex-col items-center justify-center text-center px-4 bg-[#F8FAFC] rounded-lg border border-dashed border-[#CBD5E1]">
      <WarningCircle size={28} weight="bold" className="text-[#D09B4E] mb-2" aria-hidden="true" />
      <p className="text-sm font-semibold text-[#172B46] mb-1">
        {title} Disembunyikan pada Mode Actual Only
      </p>
      <p className="text-xs text-[#475569] max-w-md mb-3">
        Komponen biaya, pendapatan, dan simulasi armada berbasis asumsi Estimation Registry. Aktifkan mode Actual + Estimated untuk melihat analisis ini.
      </p>
      <button
        type="button"
        onClick={onEnableEstimated}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#315B91] text-white text-xs font-semibold hover:bg-[#172B46] transition-colors"
      >
        <Eye size={14} weight="bold" aria-hidden="true" />
        <span>Beralih ke Actual + Estimated</span>
      </button>
    </div>
  );
}

function CustomTooltip({ active, payload, label, mode = 'number' }) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-md text-xs max-w-[260px]">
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
            <div key={entry.dataKey || entry.name} className="flex items-center justify-between gap-3">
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

export default function ExecutiveOverviewPage({
  spti,
  filters,
  setFilters,
  onNavigatePage,
}) {
  const isActualOnly = filters.dataMode === 'actual_only';
  const effectiveService = resolveEffectiveService(filters);
  const scenarioSuffix = getScenarioKeySuffix(filters.scenario);

  const enableEstimated = () => {
    setFilters((prev) => ({ ...prev, dataMode: 'actual_estimated' }));
  };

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

  const fleetReplacementValue = useMemo(() => {
    const key = `replacement_value_${scenarioSuffix}`;
    return filteredFleetItems.reduce(
      (sum, item) => sum + Number(item[key] ?? item.replacement_value_base_idr ?? 0),
      0
    );
  }, [filteredFleetItems, scenarioSuffix]);

  const fleetBaselineQty = useMemo(
    () => filteredFleetItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    [filteredFleetItems]
  );

  const ridershipForecastSeries = useMemo(() => {
    const tailActual = ridershipSeries.slice(-24).map((r) => ({
      year_month: r.year_month,
      actual: r.selected_passengers,
      forecast: null,
      lower_95: null,
      upper_95: null,
    }));

    const showForecast =
      filters.year === 'Semua' || filters.year === '2026';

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

  const costStructureData = useMemo(() => {
    if (!latestAgg) return [];
    const raw = [
      { name: 'Kru & Pengemudi', value: latestAgg.driver_crew_cost_idr },
      { name: 'BBM (Solar/Bensin)', value: latestAgg.fuel_cost_idr },
      { name: 'Pemeliharaan Armada', value: latestAgg.maintenance_cost_idr },
      { name: 'Asuransi & Kebersihan', value: latestAgg.insurance_admin_clean_idr },
      { name: 'Overhead & Ticketing', value: latestAgg.overhead_ticketing_idr },
      { name: 'Pemeliharaan Halte', value: latestAgg.infra_maint_idr },
    ];
    const total = raw.reduce((s, x) => s + x.value, 0);
    return raw.map((x) => ({
      ...x,
      pct: total > 0 ? (x.value / total) * 100 : 0,
    }));
  }, [latestAgg]);

  const assetPortfolioBars = useMemo(() => {
    const items = Array.isArray(spti?.asset_register?.items) ? spti.asset_register.items : [];
    const groups = new Map();
    for (const item of items) {
      if (
        filters.service !== 'Semua' &&
        item.asset_group === 'Rolling Stock' &&
        item.service_name !== filters.service
      ) {
        continue;
      }
      if (
        filters.vehicleType !== 'Semua' &&
        item.asset_group === 'Rolling Stock' &&
        item.asset_name !== filters.vehicleType
      ) {
        continue;
      }
      const key = item.asset_group || 'Lainnya';
      const valKey = `replacement_value_${scenarioSuffix}`;
      const val = Number(item[valKey] ?? item.replacement_value_base_idr ?? 0);
      groups.set(key, (groups.get(key) || 0) + val);
    }
    return Array.from(groups.entries()).map(([group, value]) => ({
      group,
      value_idr: value,
      value_miliar: Number((value / 1e9).toFixed(2)),
    }));
  }, [spti, filters.service, filters.vehicleType, scenarioSuffix]);

  const productivityRows = useMemo(() => {
    if (!latestAgg) return [];
    const targetYm = latestAgg.year_month;
    const latestFinByService = finRows.filter((r) => r.year_month === targetYm);
    const latestOpByService = opRows.filter((r) => r.year_month === targetYm);

    const rows = latestFinByService.map((f) => {
      const op = latestOpByService.find((o) => o.service_name === f.service_name);
      return {
        service_name: f.service_name,
        total_fleet: f.total_fleet,
        active_fleet: f.active_fleet,
        availability_pct: op?.availability_pct ?? 0,
        total_trips: f.total_trips,
        vehicle_km: f.vehicle_km,
        pax_per_trip: op?.pax_per_trip ?? 0,
        pax_per_vehicle_day: op?.pax_per_vehicle_day ?? 0,
        opex_per_pax_idr: f.opex_per_pax_idr,
        farebox_recovery_pct: f.farebox_recovery_pct,
      };
    });

    if (rows.length > 1) {
      rows.push({
        service_name: 'Gabungan Layanan',
        total_fleet: latestAgg.total_fleet,
        active_fleet: latestAgg.active_fleet,
        availability_pct: latestAgg.availability_pct,
        total_trips: latestAgg.total_trips,
        vehicle_km: latestAgg.vehicle_km,
        pax_per_trip: latestAgg.pax_per_trip,
        pax_per_vehicle_day: latestAgg.pax_per_vehicle_day,
        opex_per_pax_idr: latestAgg.opex_per_pax_idr,
        farebox_recovery_pct: latestAgg.farebox_recovery_pct,
      });
    }
    return rows;
  }, [latestAgg, finRows, opRows]);

  const insights = useMemo(
    () => generateDynamicInsights(spti, filters, monthlyAgg, ridershipSeries),
    [spti, filters, monthlyAgg, ridershipSeries]
  );

  const assetSummary = spti?.asset_register?.summary || {};
  const grandTotalReplacement =
    filters.scenario === 'low'
      ? assetSummary.grand_total_replacement_low_idr
      : filters.scenario === 'high'
      ? assetSummary.grand_total_replacement_high_idr
      : assetSummary.grand_total_replacement_base_idr;

  const latestYmLabel = latestRidership
    ? formatYearMonthLabel(latestRidership.year_month)
    : 'N/A';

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
            label="Fleet Inventory (Terdaftar)"
            value={formatInt(latestAgg?.total_fleet ?? fleetBaselineQty)}
            subValue={
              latestAgg
                ? `Aktif: ${formatInt(latestAgg.active_fleet)} unit (${formatDec(latestAgg.availability_pct, 1)}%)`
                : `Baseline ${formatInt(fleetBaselineQty)} unit`
            }
            dataStatus="ESTIMATED"
            accentColor="#172B46"
            masked={isActualOnly}
            onEnableEstimated={enableEstimated}
          />

          <SptiKpiCard
            label="Est. Fare Revenue (Bulanan)"
            value={latestAgg ? formatIdrCompact(latestAgg.fare_revenue_idr) : 'N/A'}
            subValue={
              latestAgg
                ? `Rev/Pax: ${formatIdrFull(latestAgg.revenue_per_pax_idr)}`
                : undefined
            }
            dataStatus="ESTIMATED"
            accentColor="#15978C"
            masked={isActualOnly}
            onEnableEstimated={enableEstimated}
          />

          <SptiKpiCard
            label="Est. Cash OPEX (Bulanan)"
            value={latestAgg ? formatIdrCompact(latestAgg.cash_opex_idr) : 'N/A'}
            subValue={
              latestAgg
                ? `Economic Cost: ${formatIdrCompact(latestAgg.total_economic_cost_idr)}`
                : undefined
            }
            dataStatus="ESTIMATED"
            accentColor="#C65353"
            masked={isActualOnly}
            onEnableEstimated={enableEstimated}
          />

          <SptiKpiCard
            label="Est. Asset Replacement (Armada)"
            value={formatIdrCompact(fleetReplacementValue)}
            subValue={
              filters.service === 'Semua' && filters.vehicleType === 'Semua'
                ? `Total Ekosistem (+Support+Halte): ${formatIdrCompact(grandTotalReplacement)}`
                : `${formatInt(fleetBaselineQty)} unit pada filter aktif`
            }
            dataStatus="ESTIMATED"
            accentColor="#D09B4E"
            masked={isActualOnly}
            onEnableEstimated={enableEstimated}
          />

          <SptiKpiCard
            label="Farebox Recovery Ratio"
            value={latestAgg ? formatPct(latestAgg.farebox_recovery_pct, 2) : 'N/A'}
            subValue="Fare Revenue / Cash OPEX"
            deltaLabel={
              latestAgg
                ? latestAgg.farebox_recovery_pct >= 60
                  ? 'Recovery > 60%'
                  : 'Recovery < 60%'
                : undefined
            }
            deltaDirection={
              latestAgg && latestAgg.farebox_recovery_pct >= 60 ? 'up' : 'down'
            }
            dataStatus="ESTIMATED"
            accentColor="#315B91"
            masked={isActualOnly}
            onEnableEstimated={enableEstimated}
          />
        </div>
      </section>

      <section aria-label="KPI Sekunder SPTI">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          <SptiKpiCard
            variant="compact"
            label="MoM Growth"
            value={momPct !== null ? formatPct(momPct, 2, true) : 'N/A'}
            subValue={`vs bulan sebelumnya`}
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
            label="Pax / Vehicle / Day"
            value={latestAgg ? formatDec(latestAgg.pax_per_vehicle_day, 1) : 'N/A'}
            subValue={latestAgg ? `${formatDec(latestAgg.pax_per_trip, 1)} pax/rit` : undefined}
            dataStatus="ESTIMATED"
            accentColor="#315B91"
            masked={isActualOnly}
            onEnableEstimated={enableEstimated}
          />
          <SptiKpiCard
            variant="compact"
            label="Cash OPEX / Pax"
            value={latestAgg ? formatIdrFull(latestAgg.opex_per_pax_idr) : 'N/A'}
            subValue={
              latestAgg
                ? `Gap/Pax: ${formatIdrFull(latestAgg.funding_gap_per_pax_idr)}`
                : undefined
            }
            dataStatus="ESTIMATED"
            accentColor="#172B46"
            masked={isActualOnly}
            onEnableEstimated={enableEstimated}
          />
          <SptiKpiCard
            variant="compact"
            label="Monthly Funding Gap"
            value={latestAgg ? formatIdrCompact(latestAgg.cash_funding_gap_idr) : 'N/A'}
            subValue={
              latestAgg
                ? `Econ Gap: ${formatIdrCompact(latestAgg.economic_funding_gap_idr)}`
                : undefined
            }
            dataStatus="ESTIMATED"
            accentColor="#C65353"
            masked={isActualOnly}
            onEnableEstimated={enableEstimated}
          />
          <SptiKpiCard
            variant="compact"
            label="Monthly Depreciation"
            value={latestAgg ? formatIdrCompact(latestAgg.depreciation_idr) : 'N/A'}
            subValue="Straight-line 10% residu"
            dataStatus="ESTIMATED"
            accentColor="#D09B4E"
            masked={isActualOnly}
            onEnableEstimated={enableEstimated}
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
              <ComposedChart data={ridershipForecastSeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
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
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Ridership Aktual"
                  stroke="#315B91"
                  strokeWidth={2.5}
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="forecast"
                  name="Proyeksi Forecast"
                  stroke="#15978C"
                  strokeWidth={2.5}
                  strokeDasharray="5 4"
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Service Performance (Suroboyo Bus vs WiraWiri Suroboyo)
              </h2>
              <p className="text-xs text-[#475569]">
                Perbandingan boardings bulanan 18 bulan terakhir tanpa imputasi sintetis
              </p>
            </div>
            <DataStatusBadge status="ACTUAL" compact />
          </div>
          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={serviceComparisonSeries} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}rb`}
                />
                <Tooltip content={<CustomTooltip mode="number" />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="suroboyo_bus" name="Suroboyo Bus" fill="#315B91" radius={[3, 3, 0, 0]} />
                <Bar dataKey="wirawiri" name="WiraWiri Suroboyo" fill="#15978C" radius={[3, 3, 0, 0]} />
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
                Revenue vs Operating Cost ({filters.scenario.toUpperCase()})
              </h2>
              <p className="text-xs text-[#475569]">
                Pendapatan tiket estimasi dibandingkan Cash OPEX &amp; Total Economic Cost
              </p>
            </div>
            <DataStatusBadge status="ESTIMATED" compact />
          </div>
          {isActualOnly ? (
            <MaskedSectionNotice title="Grafik Revenue vs OPEX" onEnableEstimated={enableEstimated} />
          ) : (
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={monthlyAgg.slice(-18)} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => `${formatDec(v / 1e9, 1)}M`}
                  />
                  <Tooltip content={<CustomTooltip mode="idr" />} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="fare_revenue_idr" name="Est. Fare Revenue" fill="#15978C" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="cash_opex_idr" name="Est. Cash OPEX" fill="#C65353" radius={[3, 3, 0, 0]} />
                  <Line
                    type="monotone"
                    dataKey="total_economic_cost_idr"
                    name="Total Economic Cost"
                    stroke="#D09B4E"
                    strokeWidth={2}
                    dot={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Fleet Composition (65 / 89 / 18 / 19)
              </h2>
              <p className="text-xs text-[#475569]">
                Komposisi baseline 191 unit armada Suroboyo Bus &amp; WiraWiri Suroboyo
              </p>
            </div>
            <DataStatusBadge status="ESTIMATED" compact />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-6 h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={filteredFleetItems}
                    dataKey="quantity"
                    nameKey="vehicle_type"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={92}
                    paddingAngle={2}
                  >
                    {filteredFleetItems.map((entry, idx) => (
                      <Cell
                        key={entry.category_id}
                        fill={FLEET_COLORS[idx % FLEET_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(val, name) => [`${formatInt(val)} unit`, name]}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="md:col-span-6 space-y-2.5">
              {filteredFleetItems.map((item, idx) => {
                const share =
                  fleetBaselineQty > 0 ? (item.quantity / fleetBaselineQty) * 100 : 0;
                return (
                  <div
                    key={item.category_id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0] text-xs"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: FLEET_COLORS[idx % FLEET_COLORS.length] }}
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#172B46] truncate">
                          {item.vehicle_type}
                        </div>
                        <div className="text-[11px] text-[#475569] truncate">
                          {item.service_name}
                        </div>
                      </div>
                    </div>
                    <div className="text-right tabular-nums shrink-0">
                      <div className="font-bold text-[#0F172A]">{formatInt(item.quantity)} unit</div>
                      <div className="text-[11px] text-[#475569]">{formatDec(share, 1)}%</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <div className="spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Cash OPEX Cost Structure ({latestAgg ? formatYearMonthLabel(latestAgg.year_month) : 'N/A'})
              </h2>
              <p className="text-xs text-[#475569]">
                Komposisi komponen biaya operasional tunai bulanan
              </p>
            </div>
            <DataStatusBadge status="ESTIMATED" compact />
          </div>
          {isActualOnly ? (
            <MaskedSectionNotice title="Struktur Biaya Operasional" onEnableEstimated={enableEstimated} />
          ) : (
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={costStructureData}
                  layout="vertical"
                  margin={{ top: 6, right: 20, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => formatIdrCompact(v, 1)}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={145}
                    tick={{ fontSize: 11, fill: '#0F172A' }}
                  />
                  <Tooltip content={<CustomTooltip mode="idr" />} />
                  <Bar dataKey="value" name="Biaya Bulanan" radius={[0, 4, 4, 0]}>
                    {costStructureData.map((entry, idx) => (
                      <Cell key={entry.name} fill={COST_COLORS[idx % COST_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Monthly Funding Gap Trend (Cash vs Economic Gap)
              </h2>
              <p className="text-xs text-[#475569]">
                Selisih antara estimasi pendapatan tiket dan biaya operasional maupun biaya ekonomi
              </p>
            </div>
            <DataStatusBadge status="ESTIMATED" compact />
          </div>
          {isActualOnly ? (
            <MaskedSectionNotice title="Tren Funding Gap" onEnableEstimated={enableEstimated} />
          ) : (
            <div className="h-[290px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyAgg.slice(-18)} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => `${formatDec(v / 1e9, 1)}M`}
                  />
                  <Tooltip content={<CustomTooltip mode="idr" />} />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar dataKey="cash_funding_gap_idr" name="Cash Funding Gap" fill="#C65353" radius={[3, 3, 0, 0]} />
                  <Bar dataKey="economic_funding_gap_idr" name="Economic Funding Gap" fill="#D09B4E" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 spti-card p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Asset Portfolio Replacement Value
              </h2>
              <p className="text-xs text-[#475569]">
                Perbandingan nilai penggantian armada, dukungan onboard, dan 765 titik halte
              </p>
            </div>
            <DataStatusBadge status="ESTIMATED" compact />
          </div>
          {isActualOnly ? (
            <MaskedSectionNotice title="Portofolio Aset" onEnableEstimated={enableEstimated} />
          ) : (
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={assetPortfolioBars}
                  layout="vertical"
                  margin={{ top: 6, right: 20, left: 10, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#475569' }}
                    tickFormatter={(v) => `Rp${formatDec(v, 0)}M`}
                  />
                  <YAxis
                    type="category"
                    dataKey="group"
                    width={125}
                    tick={{ fontSize: 11, fill: '#0F172A' }}
                  />
                  <Tooltip
                    formatter={(val, name, props) => [
                      formatIdrCompact(props.payload.value_idr),
                      'Nilai Penggantian',
                    ]}
                  />
                  <Bar dataKey="value_miliar" name="Nilai Penggantian (Miliar)" fill="#315B91" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="xl:col-span-7 spti-card p-4 sm:p-5 overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
            <div>
              <h2 className="text-sm font-bold text-[#172B46]">
                Operational Productivity Matrix ({latestAgg ? formatYearMonthLabel(latestAgg.year_month) : 'N/A'})
              </h2>
              <p className="text-xs text-[#475569]">
                Ringkasan produktivitas armada dan biaya per penumpang antar layanan
              </p>
            </div>
            <DataStatusBadge status="ESTIMATED" compact />
          </div>
          {isActualOnly ? (
            <MaskedSectionNotice title="Tabel Produktivitas Operasional" onEnableEstimated={enableEstimated} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8F0] text-[#475569] text-left">
                    <th className="py-2 pr-3 font-semibold">Layanan</th>
                    <th className="py-2 px-2 text-right font-semibold">Aktif/Total</th>
                    <th className="py-2 px-2 text-right font-semibold">Avail.</th>
                    <th className="py-2 px-2 text-right font-semibold">Trips</th>
                    <th className="py-2 px-2 text-right font-semibold">Pax/Trip</th>
                    <th className="py-2 px-2 text-right font-semibold">Pax/Veh/Day</th>
                    <th className="py-2 px-2 text-right font-semibold">OPEX/Pax</th>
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
                      <td className="py-2.5 px-2 text-right">{formatDec(row.availability_pct, 1)}%</td>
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
          )}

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
