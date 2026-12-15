import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bus,
  Calculator,
  Eye,
  Gauge,
  Info,
  Warning,
  Wrench,
} from '@phosphor-icons/react';
import { DataStatusBadge, SptiKpiCard } from '../SptiKpiCard.jsx';
import {
  formatDec,
  formatIdrFull,
  formatInt,
  formatPct,
  formatYearMonthLabel,
} from '../../utils/sptiFormatters.js';

const VEHICLE_COLORS = {
  'Large Bus': '#315B91',
  'Daihatsu Gran Max': '#15978C',
  'Toyota HiAce': '#D09B4E',
  Microbus: '#172B46',
};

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

function formatAxisNum(v) {
  if (v === null || v === undefined) return '';
  const n = Number(v);
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1)} Jt`;
  if (Math.abs(n) >= 1e3) return `${Math.round(n / 1e3)} rb`;
  return String(Math.round(n));
}

export default function OperationalPerformancePage({ spti, filters, setFilters }) {
  const isActualOnly = filters.dataMode === 'actual_only';
  const activeScenario = filters.scenario || 'base';
  const activeService = resolveServiceFilter(filters);

  const fleetItems = useMemo(
    () => (Array.isArray(spti?.fleet_baseline?.items) ? spti.fleet_baseline.items : []),
    [spti]
  );

  const [selectedVehicleType, setSelectedVehicleType] = useState('Large Bus');
  const activeDrillVehicleType =
    filters.vehicleType && filters.vehicleType !== 'Semua'
      ? filters.vehicleType
      : selectedVehicleType;

  const enableEstimated = () => {
    if (setFilters) {
      setFilters((prev) => ({ ...prev, dataMode: 'actual_estimated' }));
    }
  };

  const filteredOps = useMemo(() => {
    const raw = Array.isArray(spti?.operational_monthly) ? spti.operational_monthly : [];
    return raw
      .filter((r) => {
        if (r.scenario !== activeScenario) return false;
        if (activeService !== 'Semua' && r.service_name !== activeService) return false;
        if (!matchesYearFilter(r.year, filters.year)) return false;
        if (filters.month !== 'Semua' && Number(r.month_num) !== Number(filters.month)) return false;
        return true;
      })
      .sort((a, b) => a.year_month.localeCompare(b.year_month));
  }, [spti, activeScenario, activeService, filters.year, filters.month]);

  const filteredFinMap = useMemo(() => {
    const raw = Array.isArray(spti?.financial_monthly) ? spti.financial_monthly : [];
    const map = new Map();
    for (const r of raw) {
      if (r.scenario !== activeScenario) continue;
      map.set(`${r.service_name}|${r.year_month}`, r);
    }
    return map;
  }, [spti, activeScenario]);

  const monthlyAggregated = useMemo(() => {
    const byYm = new Map();
    for (const row of filteredOps) {
      const existing = byYm.get(row.year_month) || {
        year_month: row.year_month,
        calendar_days: row.calendar_days || 30,
        actual_passengers: 0,
        total_fleet: 0,
        active_fleet: 0,
        standby_fleet: 0,
        maintenance_fleet: 0,
        total_trips: 0,
        vehicle_km: 0,
        fuel_liters: 0,
        cash_opex_idr: 0,
        sb_fleet: 0,
        ww_fleet: 0,
        sb_pax_per_trip: null,
        ww_pax_per_trip: null,
        sb_pax_veh_day: null,
        ww_pax_veh_day: null,
      };
      existing.actual_passengers += Number(row.actual_passengers || 0);
      existing.total_fleet += Number(row.total_fleet || 0);
      existing.active_fleet += Number(row.active_fleet || 0);
      existing.standby_fleet += Number(row.standby_fleet || 0);
      existing.maintenance_fleet += Number(row.maintenance_fleet || 0);
      existing.total_trips += Number(row.total_trips || 0);
      existing.vehicle_km += Number(row.vehicle_km || 0);
      existing.fuel_liters += Number(row.fuel_liters || 0);

      const fin = filteredFinMap.get(`${row.service_name}|${row.year_month}`);
      if (fin) {
        existing.cash_opex_idr += Number(fin.cash_opex_idr || 0);
      }

      if (row.service_name === 'Suroboyo Bus') {
        existing.sb_fleet = Number(row.total_fleet || 0);
        existing.sb_pax_per_trip = row.pax_per_trip;
        existing.sb_pax_veh_day = row.pax_per_vehicle_day;
      } else if (row.service_name === 'WiraWiri Suroboyo') {
        existing.ww_fleet = Number(row.total_fleet || 0);
        existing.ww_pax_per_trip = row.pax_per_trip;
        existing.ww_pax_veh_day = row.pax_per_vehicle_day;
      }
      byYm.set(row.year_month, existing);
    }

    return Array.from(byYm.values())
      .sort((a, b) => a.year_month.localeCompare(b.year_month))
      .map((r) => ({
        ...r,
        availability_pct: r.total_fleet > 0 ? (r.active_fleet / r.total_fleet) * 100 : null,
        pax_per_trip: r.total_trips > 0 ? r.actual_passengers / r.total_trips : null,
        pax_per_vehicle_day:
          r.active_fleet > 0 && r.calendar_days > 0
            ? r.actual_passengers / (r.active_fleet * r.calendar_days)
            : null,
        cost_per_vkm_idr: r.vehicle_km > 0 ? r.cash_opex_idr / r.vehicle_km : null,
        fuel_eff_km_l: r.fuel_liters > 0 ? r.vehicle_km / r.fuel_liters : null,
      }));
  }, [filteredOps, filteredFinMap]);

  const fleetRampSeries = useMemo(() => {
    const combined = Array.isArray(spti?.fleet_history_combined) ? spti.fleet_history_combined : [];
    const availLookup = new Map(monthlyAggregated.map((m) => [m.year_month, m]));
    return combined
      .filter((row) => {
        const yr = row.year_month.slice(0, 4);
        const mo = row.year_month.slice(5, 7);
        if (!matchesYearFilter(yr, filters.year)) return false;
        if (filters.month !== 'Semua' && mo !== filters.month) return false;
        return true;
      })
      .map((row) => {
        const op = availLookup.get(row.year_month);
        const sbQty = activeService === 'WiraWiri Suroboyo' ? 0 : row.suroboyo_bus_fleet;
        const wwQty = activeService === 'Suroboyo Bus' ? 0 : row.wirawiri_fleet;
        return {
          year_month: row.year_month,
          suroboyo_bus_fleet: sbQty,
          wirawiri_fleet: wwQty,
          total_fleet: sbQty + wwQty,
          active_fleet: op ? op.active_fleet : null,
          availability_pct: op ? op.availability_pct : null,
        };
      });
  }, [spti, monthlyAggregated, filters.year, filters.month, activeService]);

  const latestPeriod = useMemo(() => {
    if (monthlyAggregated.length === 0) return null;
    return monthlyAggregated[monthlyAggregated.length - 1];
  }, [monthlyAggregated]);

  const serviceComparisonLatest = useMemo(() => {
    if (!latestPeriod) return [];
    const ym = latestPeriod.year_month;
    const rows = filteredOps.filter((r) => r.year_month === ym);
    return rows.map((r) => {
      const fin = filteredFinMap.get(`${r.service_name}|${r.year_month}`);
      return {
        ...r,
        cost_per_vkm_idr: fin?.cost_per_vkm_idr ?? null,
        cost_per_trip_idr: fin?.cost_per_trip_idr ?? null,
      };
    });
  }, [filteredOps, filteredFinMap, latestPeriod]);

  const vehicleChartData = useMemo(() => {
    return fleetItems
      .filter((it) => activeService === 'Semua' || it.service_name === activeService)
      .map((it) => ({
        vehicle_type: it.vehicle_type,
        service_name: it.service_name,
        quantity: it.quantity,
        share_pct: (it.quantity / (spti?.fleet_baseline?.summary?.total_vehicles || 191)) * 100,
        fuel_eff_base: it.fuel_efficiency_km_per_liter_base,
        fuel_eff_active:
          activeScenario === 'low'
            ? it.fuel_efficiency_km_per_liter_low
            : activeScenario === 'high'
            ? it.fuel_efficiency_km_per_liter_high
            : it.fuel_efficiency_km_per_liter_base,
        color: VEHICLE_COLORS[it.vehicle_type] || '#315B91',
      }));
  }, [fleetItems, activeService, spti, activeScenario]);

  const drillVehicleItem = useMemo(() => {
    return (
      fleetItems.find((it) => it.vehicle_type === activeDrillVehicleType) ||
      fleetItems[0] ||
      null
    );
  }, [fleetItems, activeDrillVehicleType]);

  const activeOperatingAssumption = useMemo(() => {
    if (!drillVehicleItem) return null;
    return (spti?.assumptions?.operating || []).find(
      (o) => o.service_name === drillVehicleItem.service_name && o.scenario === activeScenario
    );
  }, [spti, drillVehicleItem, activeScenario]);

  const baselineFleetCount = useMemo(() => {
    if (filters.vehicleType && filters.vehicleType !== 'Semua') {
      const match = fleetItems.find((i) => i.vehicle_type === filters.vehicleType);
      return match ? match.quantity : 0;
    }
    if (activeService === 'Suroboyo Bus') return spti?.fleet_baseline?.summary?.suroboyo_bus_qty || 65;
    if (activeService === 'WiraWiri Suroboyo') return spti?.fleet_baseline?.summary?.wirawiri_qty || 126;
    return spti?.fleet_baseline?.summary?.total_vehicles || 191;
  }, [fleetItems, filters.vehicleType, activeService, spti]);

  return (
    <div className="space-y-6">
      {isActualOnly ? (
        <section className="spti-card p-6 border-[#FDE68A] bg-[#FFFBEB] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Warning size={22} weight="bold" className="text-[#D09B4E] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-[#172B46]">
                  Mode Actual Only Aktif: Simulasi Operasional Disembunyikan
                </h2>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed max-w-3xl">
                  Data jumlah armada operasional historis, armada aktif/siaga/perawatan, ritase (trips), vehicle-km, dan konsumsi BBM merupakan estimasi model (berlabel ESTIMATED), bukan pencatatan telemetri GPS aktual Dishub. Aktifkan mode Actual + Estimated untuk meninjau indikator operasional dan formula asumsi.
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
              <span className="font-semibold">Transparansi Model Operasional (Skenario {activeScenario.toUpperCase()}):</span>{' '}
              Jumlah armada historis diskalakan bertahap dari 8 unit (2018-04) menuju baseline 191 unit (2026). Indikator <span className="font-semibold">Passengers per Trip</span> mengukur rata-rata naik per perjalanan dan bukan merupakan load factor kapasitas kursi.
            </div>
          </div>
          <DataStatusBadge status="ESTIMATED" />
        </section>
      )}

      <section aria-label="KPI Operasional Utama" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <SptiKpiCard
          label="Total Fleet Inventory (Baseline 2026)"
          value={formatInt(baselineFleetCount)}
          subValue={
            latestPeriod
              ? `Periode ${latestPeriod.year_month}: ${formatInt(latestPeriod.total_fleet)} unit`
              : '65 Suroboyo Bus + 126 WiraWiri'
          }
          dataStatus="ESTIMATED"
          accentColor="#172B46"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          label={latestPeriod ? `Active Fleet (${latestPeriod.year_month})` : 'Active Fleet'}
          value={latestPeriod ? formatInt(latestPeriod.active_fleet) : 'N/A'}
          subValue="Unit beroperasi aktif di jalan"
          dataStatus="ESTIMATED"
          accentColor="#315B91"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          label="Fleet Availability (%)"
          value={latestPeriod ? formatPct(latestPeriod.availability_pct, 2) : 'N/A'}
          subValue={`Skenario ${activeScenario.toUpperCase()}`}
          dataStatus="ESTIMATED"
          accentColor="#15978C"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          label="Standby Fleet"
          value={latestPeriod ? formatInt(latestPeriod.standby_fleet) : 'N/A'}
          subValue="Unit cadangan operasional"
          dataStatus="ESTIMATED"
          accentColor="#D09B4E"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          label="Maintenance Fleet"
          value={latestPeriod ? formatInt(latestPeriod.maintenance_fleet) : 'N/A'}
          subValue="Unit dalam perawatan berkala"
          dataStatus="ESTIMATED"
          accentColor="#C65353"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
      </section>

      <section aria-label="KPI Produktivitas Operasional" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <SptiKpiCard
          variant="compact"
          label={latestPeriod ? `Monthly Trips (${latestPeriod.year_month})` : 'Monthly Trips'}
          value={latestPeriod ? formatInt(latestPeriod.total_trips) : 'N/A'}
          subValue="Ritase bulanan terestimasi"
          dataStatus="ESTIMATED"
          accentColor="#172B46"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          variant="compact"
          label="Vehicle Kilometers (vkm)"
          value={latestPeriod ? `${formatInt(latestPeriod.vehicle_km)} km` : 'N/A'}
          subValue="Jarak tempuh operasional/bulan"
          dataStatus="ESTIMATED"
          accentColor="#315B91"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          variant="compact"
          label="Passengers / Trip (Bukan Load Factor)"
          value={latestPeriod ? formatDec(latestPeriod.pax_per_trip, 2) : 'N/A'}
          subValue="Boardings dibagi total ritase"
          dataStatus="ESTIMATED"
          accentColor="#15978C"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          variant="compact"
          label="Passengers / Vehicle / Day"
          value={latestPeriod ? formatDec(latestPeriod.pax_per_vehicle_day, 1) : 'N/A'}
          subValue="Produktivitas harian per unit aktif"
          dataStatus="ESTIMATED"
          accentColor="#172B46"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          variant="compact"
          label="Est. Fuel Consumption"
          value={latestPeriod ? `${formatInt(latestPeriod.fuel_liters)} L` : 'N/A'}
          subValue="Solar B35 + Pertalite per bulan"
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
                    Tren Historis Kapasitas Armada &amp; Availability (2018-2026)
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Ramp-up bertahap armada berdasarkan ekspansi koridor (bukan proyeksi mundur 191 unit ke 2018).
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={fleetRampSeries} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={24} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#475569' }} width={44} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      domain={[60, 100]}
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={(v) => `${v}%`}
                      width={44}
                    />
                    <Tooltip
                      labelFormatter={(ym) => formatYearMonthLabel(ym)}
                      formatter={(val, name) => [
                        name.includes('%') ? formatPct(val, 2) : formatInt(val),
                        name,
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    {(activeService === 'Semua' || activeService === 'Suroboyo Bus') && (
                      <Bar
                        yAxisId="left"
                        dataKey="suroboyo_bus_fleet"
                        name="Armada Suroboyo Bus"
                        stackId="fleet"
                        fill="#315B91"
                      />
                    )}
                    {(activeService === 'Semua' || activeService === 'WiraWiri Suroboyo') && (
                      <Bar
                        yAxisId="left"
                        dataKey="wirawiri_fleet"
                        name="Armada WiraWiri"
                        stackId="fleet"
                        fill="#15978C"
                      />
                    )}
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="active_fleet"
                      name="Armada Aktif"
                      stroke="#172B46"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="availability_pct"
                      name="Availability (%)"
                      stroke="#D09B4E"
                      strokeWidth={2}
                      strokeDasharray="4 2"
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
                    Komposisi Armada per Tipe Kendaraan (191 Unit)
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Klik salah satu tipe kendaraan pada diagram atau panel drill-down di bawah untuk inspeksi asumsi.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={vehicleChartData}
                      dataKey="quantity"
                      nameKey="vehicle_type"
                      cx="50%"
                      cy="46%"
                      innerRadius={62}
                      outerRadius={100}
                      paddingAngle={2}
                      onClick={(entry) => {
                        if (entry?.vehicle_type) setSelectedVehicleType(entry.vehicle_type);
                      }}
                    >
                      {vehicleChartData.map((entry) => (
                        <Cell
                          key={entry.vehicle_type}
                          fill={entry.color}
                          stroke={entry.vehicle_type === activeDrillVehicleType ? '#172B46' : '#FFFFFF'}
                          strokeWidth={entry.vehicle_type === activeDrillVehicleType ? 3 : 1}
                          cursor="pointer"
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val, name, props) => [
                        `${formatInt(val)} unit (${formatPct(props.payload.share_pct, 1)})`,
                        name,
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="spti-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#172B46]">
                    Tren Produksi Ritase (Trips) &amp; Vehicle-Kilometers (vkm)
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Mengukur output layanan suplai per bulan berdasarkan armada aktif dan jarak tempuh rata-rata koridor.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={monthlyAggregated} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={24} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisNum} width={52} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={formatAxisNum}
                      width={52}
                    />
                    <Tooltip
                      labelFormatter={(ym) => formatYearMonthLabel(ym)}
                      formatter={(val, name) => [formatInt(val), name]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="total_trips"
                      name="Total Ritase (Trips)"
                      fill="#315B91"
                      radius={[2, 2, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="vehicle_km"
                      name="Vehicle-km (vkm)"
                      stroke="#15978C"
                      strokeWidth={2.2}
                      dot={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="spti-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#172B46]">
                    Produktivitas Penumpang (Pax/Trip &amp; Pax/Vehicle/Day)
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Menunjukkan produktivitas okupansi operasional per perjalanan dan per kendaraan aktif harian.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyAggregated} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={24} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#475569' }} width={42} />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: '#475569' }} width={46} />
                    <Tooltip
                      labelFormatter={(ym) => formatYearMonthLabel(ym)}
                      formatter={(val, name) => [val !== null ? formatDec(val, 2) : 'N/A', name]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="pax_per_trip"
                      name="Pax / Trip (Gabungan)"
                      stroke="#315B91"
                      strokeWidth={2.2}
                      dot={false}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="pax_per_vehicle_day"
                      name="Pax / Kendaraan / Hari"
                      stroke="#15978C"
                      strokeWidth={2.2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="spti-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#172B46]">
                    Efisiensi BBM per Tipe Kendaraan (km / Liter)
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Perbandingan efisiensi bahan bakar antar tipe kendaraan pada skenario {activeScenario.toUpperCase()}.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={vehicleChartData}
                    layout="vertical"
                    margin={{ top: 10, right: 24, left: 20, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} unit=" km/L" />
                    <YAxis
                      type="category"
                      dataKey="vehicle_type"
                      width={130}
                      tick={{ fontSize: 11, fill: '#172B46', fontWeight: 600 }}
                    />
                    <Tooltip formatter={(val) => [`${formatDec(val, 2)} km/L`, 'Efisiensi BBM']} />
                    <Bar dataKey="fuel_eff_active" name="Efisiensi BBM (km/L)" radius={[0, 4, 4, 0]}>
                      {vehicleChartData.map((entry) => (
                        <Cell key={`fuel-${entry.vehicle_type}`} fill={entry.color} />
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
                    Tren Biaya Operasi per Vehicle-km (Rp / vkm)
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Cash OPEX dibagi total vehicle-km bulanan pada skenario {activeScenario.toUpperCase()}.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={monthlyAggregated} margin={{ top: 10, right: 16, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="year_month" tick={{ fontSize: 11, fill: '#475569' }} minTickGap={24} />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={(v) => `Rp${Math.round(v / 1000)}rb`}
                      width={56}
                    />
                    <Tooltip
                      labelFormatter={(ym) => formatYearMonthLabel(ym)}
                      formatter={(val) => [formatIdrFull(val), 'Cash OPEX / vkm']}
                    />
                    <Line
                      type="monotone"
                      dataKey="cost_per_vkm_idr"
                      name="Biaya Operasi / vkm"
                      stroke="#C65353"
                      strokeWidth={2.2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          <section className="spti-card p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Bus size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[#172B46]">
                    Matriks Perbandingan Layanan ({latestPeriod ? latestPeriod.year_month : 'N/A'}, Skenario {activeScenario.toUpperCase()})
                  </h3>
                  <DataStatusBadge status="ESTIMATED" compact />
                </div>
                <p className="text-xs text-[#475569] mt-0.5">
                  Perbandingan indikator operasional antara layanan koridor utama (Suroboyo Bus) dan feeder (WiraWiri Suroboyo).
                </p>
              </div>
            </div>

            <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
              <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold text-[#475569]">Layanan</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Total Armada</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Aktif / Standby / Maint</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Availability</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Ritase/Unit/Hari</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Total Trips</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Vehicle-km</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Pax / Trip</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Pax / Unit / Hari</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">BBM (Liter)</th>
                    <th className="px-3 py-2.5 font-semibold text-[#475569] text-right">Biaya / vkm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] bg-white">
                  {serviceComparisonLatest.map((row) => {
                    const isSb = row.service_name === 'Suroboyo Bus';
                    return (
                      <tr key={row.service_name} className="hover:bg-[#F8FAFC]">
                        <td className="px-3 py-2.5 font-bold whitespace-nowrap">
                          <span className={isSb ? 'text-[#315B91]' : 'text-[#15978C]'}>
                            {row.service_name}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-semibold">
                          {formatInt(row.total_fleet)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-[#475569]">
                          {formatInt(row.active_fleet)} / {formatInt(row.standby_fleet)} / {formatInt(row.maintenance_fleet)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#15978C]">
                          {formatPct(row.availability_pct, 2)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatDec(row.trips_per_active_veh_day, 1)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatInt(row.total_trips)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatInt(row.vehicle_km)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num font-semibold text-[#172B46]">
                          {formatDec(row.pax_per_trip, 2)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatDec(row.pax_per_vehicle_day, 1)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num">
                          {formatInt(row.fuel_liters)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-[#C65353] font-semibold">
                          {formatIdrFull(row.cost_per_vkm_idr)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="spti-card p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Wrench size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[#172B46]">
                    Drill-Down Tipe Kendaraan, Formula Perhitungan &amp; Asumsi Model
                  </h3>
                  <DataStatusBadge status="ESTIMATED" compact />
                </div>
                <p className="text-xs text-[#475569] mt-0.5">
                  Pilih tipe armada untuk memeriksa spesifikasi teknis estimasi, efisiensi BBM, dan rumus penurunan operasional.
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Pilih tipe armada">
                {fleetItems.map((it) => {
                  const active = it.vehicle_type === activeDrillVehicleType;
                  return (
                    <button
                      key={it.category_id}
                      type="button"
                      onClick={() => setSelectedVehicleType(it.vehicle_type)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[#172B46] text-white border-[#172B46]'
                          : 'bg-[#F8FAFC] text-[#475569] border-[#E2E8F0] hover:text-[#172B46]'
                      }`}
                    >
                      {it.vehicle_type} ({it.quantity})
                    </button>
                  );
                })}
              </div>
            </div>

            {drillVehicleItem && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-6 p-4 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                        {drillVehicleItem.category_id} | {drillVehicleItem.asset_class}
                      </div>
                      <h4 className="text-base font-bold text-[#172B46]">
                        {drillVehicleItem.vehicle_type} ({drillVehicleItem.service_name})
                      </h4>
                    </div>
                    <DataStatusBadge status={drillVehicleItem.data_status || 'ESTIMATED'} compact />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                    <div className="bg-white p-2.5 rounded border border-[#E2E8F0]">
                      <div className="text-[#475569]">Jumlah Unit</div>
                      <div className="font-bold text-sm text-[#172B46] font-mono-num mt-0.5">
                        {formatInt(drillVehicleItem.quantity)} unit
                      </div>
                    </div>
                    <div className="bg-white p-2.5 rounded border border-[#E2E8F0]">
                      <div className="text-[#475569]">Kapasitas Kursi / Crush</div>
                      <div className="font-bold text-sm text-[#172B46] font-mono-num mt-0.5">
                        {drillVehicleItem.seat_capacity_est} / {drillVehicleItem.crush_capacity_est} pax
                      </div>
                    </div>
                    <div className="bg-white p-2.5 rounded border border-[#E2E8F0]">
                      <div className="text-[#475569]">Jenis BBM</div>
                      <div className="font-bold text-sm text-[#172B46] mt-0.5">
                        {drillVehicleItem.fuel_type}
                      </div>
                    </div>
                    <div className="bg-white p-2.5 rounded border border-[#E2E8F0]">
                      <div className="text-[#475569]">Efisiensi Low / Base / High</div>
                      <div className="font-bold text-sm text-[#15978C] font-mono-num mt-0.5">
                        {formatDec(drillVehicleItem.fuel_efficiency_km_per_liter_low, 1)} /{' '}
                        {formatDec(drillVehicleItem.fuel_efficiency_km_per_liter_base, 1)} /{' '}
                        {formatDec(drillVehicleItem.fuel_efficiency_km_per_liter_high, 1)} km/L
                      </div>
                    </div>
                    <div className="bg-white p-2.5 rounded border border-[#E2E8F0]">
                      <div className="text-[#475569]">Periode Pengadaan</div>
                      <div className="font-semibold text-[#172B46] mt-0.5">
                        {drillVehicleItem.acquisition_period}
                      </div>
                    </div>
                    <div className="bg-white p-2.5 rounded border border-[#E2E8F0]">
                      <div className="text-[#475569]">Harga Satuan (Base)</div>
                      <div className="font-bold text-[#315B91] font-mono-num mt-0.5">
                        {formatIdrFull(drillVehicleItem.unit_price_base_idr)}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-[#475569]">{drillVehicleItem.notes}</p>
                </div>

                <div className="lg:col-span-6 p-4 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/40 space-y-3">
                  <div className="flex items-center gap-2">
                    <Calculator size={16} weight="bold" className="text-[#315B91]" aria-hidden="true" />
                    <h4 className="text-sm font-bold text-[#172B46]">
                      Formula Operasional &amp; Parameter Aktif (Skenario {activeScenario.toUpperCase()})
                    </h4>
                  </div>

                  {activeOperatingAssumption && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="bg-white p-2 rounded border border-[#E2E8F0]">
                        <div className="text-[#475569]">Target Availability</div>
                        <div className="font-mono-num font-bold text-[#172B46]">
                          {formatPct(activeOperatingAssumption.availability_pct, 1)}
                        </div>
                      </div>
                      <div className="bg-white p-2 rounded border border-[#E2E8F0]">
                        <div className="text-[#475569]">Ritase / Unit / Hari</div>
                        <div className="font-mono-num font-bold text-[#172B46]">
                          {formatDec(activeOperatingAssumption.trips_per_active_veh_day, 1)} trip
                        </div>
                      </div>
                      <div className="bg-white p-2 rounded border border-[#E2E8F0]">
                        <div className="text-[#475569]">Jarak / Trip</div>
                        <div className="font-mono-num font-bold text-[#172B46]">
                          {formatDec(activeOperatingAssumption.avg_trip_distance_km, 1)} km
                        </div>
                      </div>
                    </div>
                  )}

                  <ul className="space-y-1.5 text-xs text-[#172B46] font-mono-num bg-white p-3 rounded border border-[#E2E8F0]">
                    <li>Active Fleet = round(Total Fleet * Availability %)</li>
                    <li>Total Trips = Active Fleet * Trips/Veh/Day * Calendar Days</li>
                    <li>Vehicle-km (vkm) = Total Trips * Avg Trip Distance (km)</li>
                    <li>Fuel Liters = Vehicle-km / Fuel Efficiency (km/L)</li>
                    <li>Pax / Trip = Actual Boardings / Total Trips (bukan load factor)</li>
                    <li>Pax / Veh / Day = Actual Boardings / (Active Fleet * Calendar Days)</li>
                  </ul>

                  <div className="flex items-center gap-2 text-[11px] text-[#475569]">
                    <Gauge size={14} weight="bold" className="text-[#15978C]" aria-hidden="true" />
                    <span>
                      Basis sumber: {drillVehicleItem.source_basis}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
