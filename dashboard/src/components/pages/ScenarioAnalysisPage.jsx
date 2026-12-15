import React, { useMemo, useState } from 'react';
import {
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
  ArrowsCounterClockwise,
  Bank,
  Calculator,
  CheckCircle,
  DownloadSimple,
  Info,
  Sliders,
  WarningCircle,
} from '@phosphor-icons/react';
import { SptiKpiCard } from '../SptiKpiCard.jsx';
import {
  TOTAL_ACTIVE_CAPACITY_PAX,
  VEHICLE_CAPACITY_PAX,
  computeCapacityDrivenRidership,
  computeScenarioBudgetComparison,
} from '../../utils/sptiCalc.js';
import {
  downloadCsvRows,
  downloadJsonPayload,
  formatDec,
  formatIdrCompact,
  formatIdrFull,
  formatInt,
  formatPct,
  formatYearMonthLabel,
} from '../../utils/sptiFormatters.js';

const INT_NO_PREFIX = new Intl.NumberFormat('id-ID');

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function buildLookupMap(arr, keyFn) {
  const m = new Map();
  for (const item of arr || []) {
    m.set(keyFn(item), item);
  }
  return m;
}

function getVehicleCapacities(spti) {
  const items = Array.isArray(spti?.fleet_baseline?.items) ? spti.fleet_baseline.items : [];
  const caps = { ...VEHICLE_CAPACITY_PAX };
  for (const it of items) {
    const cap = Number(it.capacity_pax ?? it.crush_capacity_est);
    if (it.vehicle_type && cap > 0) {
      caps[it.vehicle_type] = cap;
    }
  }
  return caps;
}

function getDefaultInputs(spti, baselinePax) {
  const sd = spti?.scenario_defaults || {};
  const op = sd.operating_params?.base || {};
  const activeFq = sd.active_fleet_quantities || {
    large_bus: 40,
    gran_max: 99,
    hiace: 20,
    microbus: 21,
  };
  const sbQty = Number(activeFq.large_bus ?? 40);
  const wwQty =
    Number(activeFq.gran_max ?? 99) +
    Number(activeFq.hiace ?? 20) +
    Number(activeFq.microbus ?? 21);
  const totalActive = Math.max(1, sbQty + wwQty);

  const tripsSb = Number(op.trips_per_day_sb ?? 10);
  const tripsWw = Number(op.trips_per_day_ww ?? 12);
  const blendedTrips = (sbQty * tripsSb + wwQty * tripsWw) / totalActive;

  const sbPax = baselinePax?.sbPax ?? 579766;
  const wwPax = baselinePax?.wwPax ?? 252681;
  const totPax = Math.max(1, sbPax + wwPax);
  const fareSb = Number(op.effective_fare_sb_idr ?? 5000);
  const fareWw = Number(op.effective_fare_ww_idr ?? 5000);
  const weightedFare = (sbPax * fareSb + wwPax * fareWw) / totPax;

  const defaultBudget = Number(spti?.budget_allocation?.summary?.plan_2027_idr ?? 378000000000);

  return {
    allocatedBudgetIdr: defaultBudget,
    addLargeBus: 0,
    addGranMax: 0,
    addHiAce: 0,
    addMicrobus: 0,
    addHalteStandar: 0,
    addTerminal: 0,
    loadFactorPct: 55,
    operatingDays: Number(op.operating_days ?? 30),
    ritasePerDay: Number(blendedTrips.toFixed(2)),
    fuelPriceSolar: Number(op.fuel_price_solar_idr ?? 14500),
    maintFactorPct: Number(op.crew_maint_factor_pct ?? 100),
    effectiveFareIdr: Math.round(weightedFare),
  };
}

function runSimulation(spti, inputs, baselinePax, overrides = {}) {
  const sd = spti?.scenario_defaults || {};
  const activeFq = sd.active_fleet_quantities || {
    large_bus: 40,
    gran_max: 99,
    hiace: 20,
    microbus: 21,
  };
  const iq = sd.infra_quantities || { terminal: 18, halte_standar: 77, bus_stop_sederhana: 670 };
  const baseParams = sd.operating_params?.base || {};
  const unitPrices = sd.unit_prices_idr?.base || {
    large_bus: 1800000000,
    gran_max: 250000000,
    hiace: 650000000,
    microbus: 900000000,
    halte_standar: 60000000,
    terminal: 250000000,
  };

  const opMap = buildLookupMap(spti?.assumptions?.operating, (r) => `${r.service_name}__${r.scenario}`);
  const fareMap = buildLookupMap(spti?.assumptions?.fare, (r) => `${r.service_name}__${r.scenario}`);
  const fuelMap = buildLookupMap(spti?.assumptions?.fuel, (r) => `${r.fuel_type}__${r.scenario}`);
  const maintMap = buildLookupMap(spti?.assumptions?.maintenance, (r) => r.category_id);
  const fleetMap = buildLookupMap(spti?.fleet_baseline?.items, (r) => r.category_id);

  const opSb = opMap.get('Suroboyo Bus__base') || {};
  const opWw = opMap.get('WiraWiri Suroboyo__base') || {};
  const fareSbObj = fareMap.get('Suroboyo Bus__base') || {};
  const fareWwObj = fareMap.get('WiraWiri Suroboyo__base') || {};
  const fuelSolarObj = fuelMap.get('Solar / Biosolar (B35)__base') || {};
  const fuelBensinObj = fuelMap.get('Pertalite / Bensin__base') || {};

  const fleetMult = overrides.fleetMult ?? 1;
  const maintShock = overrides.maintMult ?? 1;
  const ridMult = overrides.ridMult ?? 1;
  const fareMultOverride = overrides.fareMult ?? 1;
  const fuelMult = overrides.fuelMult ?? 1;
  const opDaysDelta = overrides.opDaysDelta ?? 0;

  const baseActiveSb = Number(activeFq.large_bus ?? 40);
  const baseActiveGranMax = Number(activeFq.gran_max ?? 99);
  const baseActiveHiAce = Number(activeFq.hiace ?? 20);
  const baseActiveMicro = Number(activeFq.microbus ?? 21);

  const activeSb = Math.max(1, Math.round((baseActiveSb + inputs.addLargeBus) * fleetMult));
  const qtyGranMax = Math.max(0, Math.round((baseActiveGranMax + inputs.addGranMax) * fleetMult));
  const qtyHiAce = Math.max(0, Math.round((baseActiveHiAce + inputs.addHiAce) * fleetMult));
  const qtyMicrobus = Math.max(0, Math.round((baseActiveMicro + inputs.addMicrobus) * fleetMult));

  const activeWw = Math.max(1, qtyGranMax + qtyHiAce + qtyMicrobus);
  const activeFleet = activeSb + activeWw;

  const capacities = getVehicleCapacities(spti);
  const totalCapacityPax =
    activeSb * capacities['Large Bus'] +
    qtyGranMax * capacities['Daihatsu Gran Max'] +
    qtyHiAce * capacities['Toyota HiAce'] +
    qtyMicrobus * capacities.Microbus;

  const totalStopsCount =
    Number(iq.terminal ?? 18) +
    Number(iq.halte_standar ?? 77) +
    Number(iq.bus_stop_sederhana ?? 670) +
    inputs.addHalteStandar +
    inputs.addTerminal;

  const baseActiveTotal =
    baseActiveSb + baseActiveGranMax + baseActiveHiAce + baseActiveMicro;
  const baseTripsSb = Number(baseParams.trips_per_day_sb ?? opSb.trips_per_active_veh_day ?? 10);
  const baseTripsWw = Number(baseParams.trips_per_day_ww ?? opWw.trips_per_active_veh_day ?? 12);
  const baseBlendedTrips =
    (baseActiveSb * baseTripsSb + (baseActiveTotal - baseActiveSb) * baseTripsWw) /
    Math.max(1, baseActiveTotal);
  const tripsScale =
    Math.abs(inputs.ritasePerDay - Number(baseBlendedTrips.toFixed(2))) < 0.005
      ? 1
      : baseBlendedTrips > 0
      ? inputs.ritasePerDay / baseBlendedTrips
      : 1;

  const tripsDaySb = baseTripsSb * tripsScale;
  const tripsDayWw = baseTripsWw * tripsScale;
  const opDays = clamp(Math.round(Number(inputs.operatingDays || 30) + opDaysDelta), 1, 31);

  const totalTripsSb = Math.round(activeSb * tripsDaySb * opDays);
  const totalTripsWw = Math.round(activeWw * tripsDayWw * opDays);
  const avgKmSb = Number(baseParams.avg_trip_distance_km_sb ?? opSb.avg_trip_distance_km ?? 21);
  const avgKmWw = Number(baseParams.avg_trip_distance_km_ww ?? opWw.avg_trip_distance_km ?? 18);
  const vkmSb = totalTripsSb * avgKmSb;
  const vkmWw = totalTripsWw * avgKmWw;

  const effLarge = Number(fleetMap.get('VEH_SB_LARGE')?.fuel_efficiency_km_per_liter_base ?? 2.8);
  const effGranMax = Number(fleetMap.get('VEH_WW_GRANMAX')?.fuel_efficiency_km_per_liter_base ?? 8.2);
  const effHiAce = Number(fleetMap.get('VEH_WW_HIACE')?.fuel_efficiency_km_per_liter_base ?? 7.6);
  const effMicro = Number(fleetMap.get('VEH_WW_MICROBUS')?.fuel_efficiency_km_per_liter_base ?? 7.2);

  const solarBasePrice = Number(fuelSolarObj.price_per_liter_idr ?? 14500);
  const bensinBasePrice = Number(fuelBensinObj.price_per_liter_idr ?? 10000);
  const solarPrice = inputs.fuelPriceSolar * fuelMult;
  const bensinPrice =
    bensinBasePrice * (solarBasePrice > 0 ? solarPrice / solarBasePrice : 1);

  const fuelCostSb = (vkmSb / Math.max(0.1, effLarge)) * solarPrice;
  const wwShareGran = qtyGranMax / activeWw;
  const wwShareHiAce = qtyHiAce / activeWw;
  const wwShareMicro = qtyMicrobus / activeWw;
  const fuelCostWw =
    ((vkmWw * wwShareGran) / Math.max(0.1, effGranMax)) * bensinPrice +
    ((vkmWw * wwShareHiAce) / Math.max(0.1, effHiAce)) * solarPrice +
    ((vkmWw * wwShareMicro) / Math.max(0.1, effMicro)) * solarPrice;
  const fuelCost = fuelCostSb + fuelCostWw;

  const maintScale = Number(inputs.maintFactorPct ?? 100) / 100;
  const mKmSb = Number(maintMap.get('VEH_SB_LARGE')?.maint_idr_per_km_base ?? baseParams.maint_idr_per_km_sb ?? 14500);
  const mKmGran = Number(maintMap.get('VEH_WW_GRANMAX')?.maint_idr_per_km_base ?? baseParams.maint_idr_per_km_granmax ?? 3900);
  const mKmHiAce = Number(maintMap.get('VEH_WW_HIACE')?.maint_idr_per_km_base ?? baseParams.maint_idr_per_km_hiace ?? 4200);
  const mKmMicro = Number(maintMap.get('VEH_WW_MICROBUS')?.maint_idr_per_km_base ?? baseParams.maint_idr_per_km_microbus ?? 4500);

  const maintCostSb = vkmSb * mKmSb * maintScale * maintShock;
  const maintCostWw =
    vkmWw *
    (wwShareGran * mKmGran + wwShareHiAce * mKmHiAce + wwShareMicro * mKmMicro) *
    maintScale *
    maintShock;
  const maintCost = maintCostSb + maintCostWw;

  // Operating Cost = BBM + Pemeliharaan (per vehicle-km)
  const operatingCost = fuelCost + maintCost;
  const annualOperatingCost = operatingCost * 12;

  // Procurement CAPEX for added vehicles, shelters, and terminals
  const vehicleCapex =
    inputs.addLargeBus * Number(unitPrices.large_bus ?? 1800000000) +
    inputs.addGranMax * Number(unitPrices.gran_max ?? 250000000) +
    inputs.addHiAce * Number(unitPrices.hiace ?? 650000000) +
    inputs.addMicrobus * Number(unitPrices.microbus ?? 900000000);
  const infraCapex =
    inputs.addHalteStandar * Number(unitPrices.halte_standar ?? 60000000) +
    inputs.addTerminal * Number(unitPrices.terminal ?? 250000000);
  const procurementCapex = vehicleCapex + infraCapex;

  // Capacity-Driven Ridership Growth from added vehicles * trips/day * load factor * operating days
  const capRidership = computeCapacityDrivenRidership({
    addLargeBus: inputs.addLargeBus,
    addGranMax: inputs.addGranMax,
    addHiAce: inputs.addHiAce,
    addMicrobus: inputs.addMicrobus,
    tripsPerDaySb: tripsDaySb,
    tripsPerDayWw: tripsDayWw,
    loadFactorPct: inputs.loadFactorPct,
    operatingDays: opDays,
    capacities,
  });

  const baseSbPax = baselinePax?.sbPax ?? 579766;
  const baseWwPax = baselinePax?.wwPax ?? 252681;
  const baseTotPax = Math.max(1, baseSbPax + baseWwPax);
  const scenarioSbPax = (baseSbPax + capRidership.additionalSbPax) * ridMult;
  const scenarioWwPax = (baseWwPax + capRidership.additionalWwPax) * ridMult;
  const scenarioPax = scenarioSbPax + scenarioWwPax;

  const baseFareSb = Number(baseParams.effective_fare_sb_idr ?? fareSbObj.effective_fare_idr ?? 5000);
  const baseFareWw = Number(baseParams.effective_fare_ww_idr ?? fareWwObj.effective_fare_idr ?? 5000);
  const baseWeightedFare = (baseSbPax * baseFareSb + baseWwPax * baseFareWw) / baseTotPax;
  const fareScale =
    (inputs.effectiveFareIdr === Math.round(baseWeightedFare)
      ? 1
      : baseWeightedFare > 0
      ? inputs.effectiveFareIdr / baseWeightedFare
      : 1) * fareMultOverride;

  const fareRevenue =
    scenarioSbPax * baseFareSb * fareScale + scenarioWwPax * baseFareWw * fareScale;
  const fundingGap = operatingCost - fareRevenue;
  const fareboxRecoveryPct = operatingCost > 0 ? (fareRevenue / operatingCost) * 100 : 0;
  const costPerPax = scenarioPax > 0 ? operatingCost / scenarioPax : 0;

  return {
    activeFleet,
    totalCapacityPax,
    addedCapacityPax: capRidership.addedCapacityPax,
    additionalPaxMonthly: capRidership.additionalTotalPax,
    totalStopsCount,
    totalTrips: totalTripsSb + totalTripsWw,
    vehicleKm: vkmSb + vkmWw,
    fuelCost,
    maintCost,
    operatingCost,
    annualOperatingCost,
    vehicleCapex,
    infraCapex,
    procurementCapex,
    totalAnnualBudgetRequired: annualOperatingCost + procurementCapex,
    passengers: scenarioPax,
    fareRevenue,
    annualFareRevenue: fareRevenue * 12,
    fundingGap,
    annualFundingGap: fundingGap * 12,
    costPerPax,
    fareboxRecoveryPct,
  };
}

function InputControlRow({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = '',
  helper,
  isCurrency = false,
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <label className="font-semibold text-[#172B46]">{label}</label>
        <span className="font-mono-num text-[11px] font-semibold text-[#315B91]">
          {isCurrency ? formatIdrCompact(value) : `${formatDec(value, step < 1 ? 1 : 0)}${unit}`}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="flex-1 accent-[#315B91] cursor-pointer"
        />
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            if (!Number.isNaN(parsed)) onChange(parsed);
          }}
          className="w-28 px-2 py-1 rounded-md border border-[#E2E8F0] bg-white text-xs text-right tabular-nums text-[#0F172A]"
        />
      </div>
      {helper && <p className="text-[11px] text-[#64748B] leading-snug">{helper}</p>}
    </div>
  );
}

function TornadoTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const d = payload[0]?.payload;
  if (!d) return null;
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-md text-xs max-w-[290px]">
      <div className="font-bold text-[#172B46] mb-1">{d.driver}</div>
      <div className="space-y-1 tabular-nums">
        <div className="flex justify-between gap-3">
          <span className="text-[#475569]">Skenario Bawah ({d.lowLabel}):</span>
          <span className="font-semibold text-[#15978C]">
            {d.lowDeltaGap > 0 ? '+' : ''}
            {formatIdrCompact(d.lowDeltaGap)}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-[#475569]">Skenario Atas ({d.highLabel}):</span>
          <span className="font-semibold text-[#C65353]">
            {d.highDeltaGap > 0 ? '+' : ''}
            {formatIdrCompact(d.highDeltaGap)}
          </span>
        </div>
        <div className="flex justify-between gap-3 border-t border-[#E2E8F0] pt-1">
          <span className="text-[#475569]">Rentang Dampak Gap:</span>
          <span className="font-bold text-[#172B46]">{formatIdrCompact(d.spread)}</span>
        </div>
      </div>
    </div>
  );
}

function BudgetAnnualTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;
  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-md text-xs max-w-[290px] space-y-1">
      <div className="font-bold text-[#172B46]">Tahun Anggaran {label}</div>
      <div className="flex justify-between gap-4 tabular-nums">
        <span className="text-[#475569]">Alokasi APBD:</span>
        <span className="font-semibold text-[#315B91]">{formatIdrCompact(row.allocated_budget_idr)}</span>
      </div>
      <div className="flex justify-between gap-4 tabular-nums">
        <span className="text-[#475569]">Kebutuhan Ideal:</span>
        <span className="font-semibold text-[#D09B4E]">{formatIdrCompact(row.ideal_budget_idr)}</span>
      </div>
      {(row.active_fleet_year !== undefined || row.active_corridors_year !== undefined) && (
        <div className="pt-1 mt-1 border-t border-[#E2E8F0] text-[11px] text-[#475569] tabular-nums">
          Armada Aktif: {row.active_fleet_year ?? '-'} unit · Koridor Aktif: {row.active_corridors_year ?? '-'} koridor
        </div>
      )}
    </div>
  );
}

export default function ScenarioAnalysisPage({ spti, filters }) {
  const [baselineMode, setBaselineMode] = useState('latest_2026_11');

  const budgetSummary = spti?.budget_allocation?.summary || null;
  const apbd2026 = Number(budgetSummary?.year_2026_est_idr ?? 368062317429);
  const apbd2027Plan = Number(budgetSummary?.plan_2027_idr ?? 378000000000);
  const apbd2027Ideal = Number(budgetSummary?.ideal_2027_idr ?? 660000000000);

  const baselinePax = useMemo(() => {
    const latest = spti?.scenario_defaults?.baseline_metrics_2026_11?.base;
    if (baselineMode === 'filtered_year_avg' && filters?.year && filters.year !== 'Semua') {
      const rows = (spti?.ridership_monthly || []).filter((r) => {
        if (filters.year === '2018-2022') return r.year >= 2018 && r.year <= 2022;
        return String(r.year) === String(filters.year);
      });
      if (rows.length > 0) {
        const sbSum = rows.reduce((a, r) => a + Number(r.suroboyo_bus_passengers || 0), 0);
        const wwSum = rows.reduce((a, r) => a + Number(r.wirawiri_passengers || 0), 0);
        return {
          label: `Rata-rata ${filters.year} (${rows.length} bln)`,
          sbPax: sbSum / rows.length,
          wwPax: wwSum / rows.length,
        };
      }
    }
    return {
      label: `Baseline ${formatYearMonthLabel(latest?.year_month || '2026-11')}`,
      sbPax: Number(latest?.sb_passengers ?? 579766),
      wwPax: Number(latest?.ww_passengers ?? 252681),
    };
  }, [spti, baselineMode, filters?.year]);

  const [inputs, setInputs] = useState(() => getDefaultInputs(spti, baselinePax));

  const resetScenario = () => {
    setInputs(getDefaultInputs(spti, baselinePax));
  };

  const updateInput = (field, val) => {
    setInputs((prev) => ({ ...prev, [field]: val }));
  };

  const handleBudgetTextChange = (raw) => {
    const digits = String(raw || '').replace(/\D/g, '');
    const parsed = digits === '' ? 0 : Number(digits);
    if (!Number.isNaN(parsed)) {
      updateInput('allocatedBudgetIdr', clamp(parsed, 0, 5000000000000));
    }
  };

  const stepBudget = (deltaIdr) => {
    updateInput(
      'allocatedBudgetIdr',
      clamp((inputs.allocatedBudgetIdr || 0) + deltaIdr, 0, 5000000000000)
    );
  };

  const baselineState = useMemo(() => {
    const defaultInputs = getDefaultInputs(spti, baselinePax);
    return runSimulation(spti, defaultInputs, baselinePax);
  }, [spti, baselinePax]);

  const scenarioState = useMemo(
    () => runSimulation(spti, inputs, baselinePax),
    [spti, inputs, baselinePax]
  );

  const budgetVerdict = useMemo(
    () =>
      computeScenarioBudgetComparison({
        annualOperatingCostIdr: scenarioState.annualOperatingCost,
        procurementCapexIdr: scenarioState.procurementCapex,
        allocatedBudgetIdr: inputs.allocatedBudgetIdr,
      }),
    [scenarioState.annualOperatingCost, scenarioState.procurementCapex, inputs.allocatedBudgetIdr]
  );

  const sensitivityRows = useMemo(() => {
    if (!spti?.scenario_defaults) return [];
    const baseGap = scenarioState.fundingGap;

    const drivers = [
      {
        driver: 'Harga BBM / Solar (+/-30%)',
        lowLabel: '-30%',
        highLabel: '+30%',
        lowSim: runSimulation(spti, inputs, baselinePax, { fuelMult: 0.7 }),
        highSim: runSimulation(spti, inputs, baselinePax, { fuelMult: 1.3 }),
      },
      {
        driver: 'Ridership Penumpang (+/-25%)',
        lowLabel: '-25%',
        highLabel: '+25%',
        lowSim: runSimulation(spti, inputs, baselinePax, { ridMult: 0.75 }),
        highSim: runSimulation(spti, inputs, baselinePax, { ridMult: 1.25 }),
      },
      {
        driver: 'Tarif Efektif (+/-25%)',
        lowLabel: '-25%',
        highLabel: '+25%',
        lowSim: runSimulation(spti, inputs, baselinePax, { fareMult: 0.75 }),
        highSim: runSimulation(spti, inputs, baselinePax, { fareMult: 1.25 }),
      },
      {
        driver: 'Jumlah Armada (+/-20%)',
        lowLabel: '-20%',
        highLabel: '+20%',
        lowSim: runSimulation(spti, inputs, baselinePax, { fleetMult: 0.8 }),
        highSim: runSimulation(spti, inputs, baselinePax, { fleetMult: 1.2 }),
      },
      {
        driver: 'Hari Operasi / Bulan (+/-3 hr)',
        lowLabel: '-3 hr',
        highLabel: '+3 hr',
        lowSim: runSimulation(spti, inputs, baselinePax, { opDaysDelta: -3 }),
        highSim: runSimulation(spti, inputs, baselinePax, { opDaysDelta: 3 }),
      },
      {
        driver: 'Biaya Pemeliharaan (+/-25%)',
        lowLabel: '-25%',
        highLabel: '+25%',
        lowSim: runSimulation(spti, inputs, baselinePax, { maintMult: 0.75 }),
        highSim: runSimulation(spti, inputs, baselinePax, { maintMult: 1.25 }),
      },
    ];

    return drivers
      .map((d) => {
        const lowDeltaGap = d.lowSim.fundingGap - baseGap;
        const highDeltaGap = d.highSim.fundingGap - baseGap;
        return {
          driver: d.driver,
          lowLabel: d.lowLabel,
          highLabel: d.highLabel,
          lowGap: d.lowSim.fundingGap,
          highGap: d.highSim.fundingGap,
          lowFbr: d.lowSim.fareboxRecoveryPct,
          highFbr: d.highSim.fareboxRecoveryPct,
          lowDeltaGap,
          highDeltaGap,
          lowDeltaM: lowDeltaGap / 1e6,
          highDeltaM: highDeltaGap / 1e6,
          spread: Math.abs(highDeltaGap - lowDeltaGap),
        };
      })
      .sort((a, b) => b.spread - a.spread);
  }, [spti, inputs, baselinePax, scenarioState.fundingGap]);

  const budgetAnnualRows = useMemo(() => {
    const raw = Array.isArray(spti?.budget_allocation?.annual) ? spti.budget_allocation.annual : [];
    return raw.map((r) => ({
      ...r,
      yearLabel: String(r.year),
      allocated_m: Number(r.allocated_budget_idr || 0) / 1e9,
      ideal_m: Number(r.ideal_budget_idr || 0) / 1e9,
      gap_m: Number(r.gap_to_ideal_idr || 0) / 1e9,
    }));
  }, [spti]);

  const budgetComparisonChartData = useMemo(() => {
    const annualNetSubsidyNeed = Math.max(0, scenarioState.annualFundingGap);
    return [
      {
        label: 'Alokasi Budget (Input)',
        amount_idr: budgetVerdict.allocatedBudgetIdr,
        color: '#315B91',
      },
      {
        label: 'Total Kebutuhan Skenario',
        amount_idr: budgetVerdict.totalRequiredIdr,
        color: budgetVerdict.isOverBudget ? '#C65353' : '#15978C',
      },
      {
        label: 'OpCost BBM+Maint (12 Bln)',
        amount_idr: scenarioState.annualOperatingCost,
        color: '#D09B4E',
      },
      {
        label: 'CAPEX Pengadaan',
        amount_idr: scenarioState.procurementCapex,
        color: '#6D28D9',
      },
      {
        label: 'Subsidi Neto (12 Bln)',
        amount_idr: annualNetSubsidyNeed,
        color: '#64748B',
      },
      {
        label: 'Kebutuhan Ideal 2027',
        amount_idr: apbd2027Ideal,
        color: '#172B46',
      },
    ];
  }, [
    budgetVerdict.allocatedBudgetIdr,
    budgetVerdict.totalRequiredIdr,
    budgetVerdict.isOverBudget,
    scenarioState.annualOperatingCost,
    scenarioState.procurementCapex,
    scenarioState.annualFundingGap,
    apbd2027Ideal,
  ]);

  if (!spti?.scenario_defaults) {
    return (
      <div className="spti-card p-6 space-y-2">
        <div className="flex items-center gap-2 text-[#172B46] font-semibold">
          <WarningCircle size={18} weight="bold" className="text-[#C65353]" />
          <span>Data Parameter Skenario Belum Tersedia</span>
        </div>
        <p className="text-sm text-[#475569]">
          Pastikan spti_dashboard_data.json memuat objek scenario_defaults.
        </p>
      </div>
    );
  }

  const comparisonRows = [
    {
      id: 'active_fleet_inventory',
      label: 'Armada Aktif Operasional (Unit)',
      base: baselineState.activeFleet,
      scen: scenarioState.activeFleet,
      diff: scenarioState.activeFleet - baselineState.activeFleet,
      fmt: (v) => `${formatInt(v)} unit`,
    },
    {
      id: 'total_capacity_pax',
      label: 'Kapasitas Penumpang Serentak (Pax)',
      base: baselineState.totalCapacityPax,
      scen: scenarioState.totalCapacityPax,
      diff: scenarioState.totalCapacityPax - baselineState.totalCapacityPax,
      fmt: (v) => `${formatInt(v)} pax`,
    },
    {
      id: 'stop_inventory',
      label: 'Titik Pemberhentian Fisik (Lokasi)',
      base: baselineState.totalStopsCount,
      scen: scenarioState.totalStopsCount,
      diff: scenarioState.totalStopsCount - baselineState.totalStopsCount,
      fmt: (v) => `${formatInt(v)} lokasi`,
    },
    {
      id: 'monthly_fuel_cost',
      label: 'Biaya BBM Bulanan',
      base: baselineState.fuelCost,
      scen: scenarioState.fuelCost,
      diff: scenarioState.fuelCost - baselineState.fuelCost,
      fmt: (v) => formatIdrFull(v),
    },
    {
      id: 'monthly_maint_cost',
      label: 'Biaya Pemeliharaan Bulanan',
      base: baselineState.maintCost,
      scen: scenarioState.maintCost,
      diff: scenarioState.maintCost - baselineState.maintCost,
      fmt: (v) => formatIdrFull(v),
    },
    {
      id: 'operating_cost',
      label: 'Monthly Operating Cost (BBM + Pemeliharaan)',
      base: baselineState.operatingCost,
      scen: scenarioState.operatingCost,
      diff: scenarioState.operatingCost - baselineState.operatingCost,
      fmt: (v) => formatIdrFull(v),
    },
    {
      id: 'scenario_ridership',
      label: 'Monthly Ridership (Capacity-Driven)',
      base: baselineState.passengers,
      scen: scenarioState.passengers,
      diff: scenarioState.passengers - baselineState.passengers,
      fmt: (v) => `${formatInt(v)} pax`,
    },
    {
      id: 'scenario_fare_revenue',
      label: 'Monthly Fare Revenue (Tarif x Pax)',
      base: baselineState.fareRevenue,
      scen: scenarioState.fareRevenue,
      diff: scenarioState.fareRevenue - baselineState.fareRevenue,
      fmt: (v) => formatIdrFull(v),
    },
    {
      id: 'scenario_funding_gap',
      label: 'Monthly Net Operational Gap (OpCost - FareRev)',
      base: baselineState.fundingGap,
      scen: scenarioState.fundingGap,
      diff: scenarioState.fundingGap - baselineState.fundingGap,
      fmt: (v) => formatIdrFull(v),
    },
    {
      id: 'scenario_annual_opcost',
      label: 'Annualized Operating Cost (12 Bulan)',
      base: baselineState.annualOperatingCost,
      scen: scenarioState.annualOperatingCost,
      diff: scenarioState.annualOperatingCost - baselineState.annualOperatingCost,
      fmt: (v) => formatIdrCompact(v),
    },
    {
      id: 'scenario_capex',
      label: 'CAPEX Pengadaan Tambahan (Armada & Halte/Terminal)',
      base: baselineState.procurementCapex,
      scen: scenarioState.procurementCapex,
      diff: scenarioState.procurementCapex - baselineState.procurementCapex,
      fmt: (v) => formatIdrCompact(v),
    },
    {
      id: 'scenario_total_budget_req',
      label: 'Total Kebutuhan Anggaran Tahunan (OpCost 12 Bln + CAPEX)',
      base: baselineState.totalAnnualBudgetRequired,
      scen: scenarioState.totalAnnualBudgetRequired,
      diff: scenarioState.totalAnnualBudgetRequired - baselineState.totalAnnualBudgetRequired,
      fmt: (v) => formatIdrCompact(v),
    },
    {
      id: 'scenario_cost_per_pax',
      label: 'Operating Cost per Passenger',
      base: baselineState.costPerPax,
      scen: scenarioState.costPerPax,
      diff: scenarioState.costPerPax - baselineState.costPerPax,
      fmt: (v) => formatIdrFull(v),
    },
    {
      id: 'scenario_fbr',
      label: 'Farebox Recovery Ratio (%)',
      base: baselineState.fareboxRecoveryPct,
      scen: scenarioState.fareboxRecoveryPct,
      diff: scenarioState.fareboxRecoveryPct - baselineState.fareboxRecoveryPct,
      fmt: (v) => formatPct(v, 2),
    },
  ];

  const handleExportCsv = () => {
    const rows = comparisonRows.map((r) => ({
      indicator: r.label,
      baseline_value: Math.round(r.base * 100) / 100,
      scenario_value: Math.round(r.scen * 100) / 100,
      difference: Math.round(r.diff * 100) / 100,
      allocated_budget_idr: inputs.allocatedBudgetIdr,
      budget_status: budgetVerdict.status,
      baseline_period: baselinePax.label,
    }));
    downloadCsvRows(
      rows,
      [
        'indicator',
        'baseline_value',
        'scenario_value',
        'difference',
        'allocated_budget_idr',
        'budget_status',
        'baseline_period',
      ],
      'spti_scenario_comparison.csv'
    );
  };

  const handleExportJson = () => {
    downloadJsonPayload(
      {
        exported_at_iso: new Date().toISOString(),
        baseline_period: baselinePax.label,
        inputs,
        baseline: baselineState,
        scenario: scenarioState,
        budget_comparison: budgetVerdict,
        apbd_benchmarks_idr: {
          apbd_2026: apbd2026,
          plan_2027: apbd2027Plan,
          ideal_2027: apbd2027Ideal,
        },
        comparison_table: comparisonRows.map((r) => ({
          id: r.id,
          indicator: r.label,
          baseline: r.base,
          scenario: r.scen,
          difference: r.diff,
        })),
        sensitivity_6_drivers: sensitivityRows,
      },
      'spti_scenario_simulation.json'
    );
  };

  const opCostDiff = scenarioState.operatingCost - baselineState.operatingCost;
  const gapDiff = scenarioState.fundingGap - baselineState.fundingGap;
  const budgetRatioPct =
    budgetVerdict.allocatedBudgetIdr > 0
      ? (budgetVerdict.totalRequiredIdr / budgetVerdict.allocatedBudgetIdr) * 100
      : 0;

  return (
    <div className="space-y-6">
      {/* Header Controls & Export */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Calculator size={20} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-bold text-[#172B46]">
                Simulator Kebijakan Armada, Kapasitas Penumpang, &amp; Anggaran Tahunan
              </h2>
            </div>
            <p className="text-xs text-[#475569]">
              Simulasi deterministik berbasis {baselinePax.label} dengan tarif default Rp5.000/pax, pertumbuhan ridership berbasis kapasitas armada tambahan, dan evaluasi langsung terhadap Alokasi Budget Tahunan.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {filters?.year && filters.year !== 'Semua' && (
              <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setBaselineMode('latest_2026_11')}
                  className={`px-2.5 py-1.5 rounded-md font-semibold ${
                    baselineMode === 'latest_2026_11' ? 'bg-[#172B46] text-white' : 'text-[#475569]'
                  }`}
                >
                  Baseline 2026-11
                </button>
                <button
                  type="button"
                  onClick={() => setBaselineMode('filtered_year_avg')}
                  className={`px-2.5 py-1.5 rounded-md font-semibold ${
                    baselineMode === 'filtered_year_avg' ? 'bg-[#172B46] text-white' : 'text-[#475569]'
                  }`}
                >
                  Rata-rata {filters.year}
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={resetScenario}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F4F6F9] text-xs font-semibold text-[#172B46] hover:bg-[#E2E8F0]"
            >
              <ArrowsCounterClockwise size={14} weight="bold" aria-hidden="true" />
              <span>Reset Skenario</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#172B46] text-white text-xs font-semibold hover:bg-[#233E63]"
            >
              <DownloadSimple size={14} weight="bold" aria-hidden="true" />
              <span>Ekspor CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#315B91] text-[#315B91] bg-white text-xs font-semibold hover:bg-[#EFF6FF]"
            >
              <DownloadSimple size={14} weight="bold" aria-hidden="true" />
              <span>Ekspor JSON</span>
            </button>
          </div>
        </div>

        {/* 5 Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <SptiKpiCard
            label="Armada & Kapasitas Skenario"
            value={`${formatInt(scenarioState.activeFleet)} unit`}
            subValue={`Kapasitas serentak: ${formatInt(scenarioState.totalCapacityPax)} pax (Base ${formatInt(TOTAL_ACTIVE_CAPACITY_PAX)})`}
            dataStatus={null}
            variant="compact"
            accentColor="#172B46"
          />
          <SptiKpiCard
            label="Operating Cost (BBM + Maint)"
            value={formatIdrCompact(scenarioState.operatingCost)}
            subValue={`Delta: ${opCostDiff >= 0 ? '+' : ''}${formatIdrCompact(opCostDiff)}/bln`}
            dataStatus={null}
            variant="compact"
            accentColor={opCostDiff > 0 ? '#C65353' : '#315B91'}
          />
          <SptiKpiCard
            label="Monthly Fare Revenue"
            value={formatIdrCompact(scenarioState.fareRevenue)}
            subValue={`${formatInt(scenarioState.passengers)} pax @ ${formatIdrFull(inputs.effectiveFareIdr)}`}
            dataStatus={null}
            variant="compact"
            accentColor="#15978C"
          />
          <SptiKpiCard
            label="Farebox Recovery Ratio"
            value={formatPct(scenarioState.fareboxRecoveryPct, 2)}
            subValue={`Baseline: ${formatPct(baselineState.fareboxRecoveryPct, 2)}`}
            dataStatus={null}
            variant="compact"
            accentColor="#15978C"
          />
          <SptiKpiCard
            label="Net Operational Gap / Bln"
            value={formatIdrCompact(scenarioState.fundingGap)}
            subValue={`Selisih: ${gapDiff >= 0 ? '+' : ''}${formatIdrCompact(gapDiff)}`}
            dataStatus={null}
            variant="compact"
            accentColor={scenarioState.fundingGap > 0 ? '#C65353' : '#315B91'}
          />
        </div>
      </section>

      {/* Budget Allocation Input + Live UNDERBUDGET / OVERBUDGET Verdict */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-6 space-y-3">
            <div className="flex items-center gap-2">
              <Bank size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Alokasi Budget Tahunan (Rp)
              </h3>
            </div>
            <p className="text-xs text-[#475569]">
              Masukkan pagu anggaran tahunan (default Rencana Budget 2027 sebesar Rp378.000.000.000) untuk menguji kecukupan anggaran terhadap total biaya operasional tahunan ditambah CAPEX pengadaan.
            </p>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[220px]">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-[#475569]">
                    Rp
                  </span>
                  <input
                    type="text"
                    inputMode="numeric"
                    aria-label="Alokasi Budget Tahunan (Rp)"
                    value={INT_NO_PREFIX.format(inputs.allocatedBudgetIdr || 0)}
                    onChange={(e) => handleBudgetTextChange(e.target.value)}
                    className="w-full min-h-[40px] pl-9 pr-3 py-2 rounded-lg border border-[#CBD5E1] bg-white text-sm font-bold font-mono-num text-[#172B46] focus:outline-none focus:ring-2 focus:ring-[#315B91]"
                  />
                </div>
                <span className="px-2.5 py-2 rounded-lg bg-[#F4F6F9] border border-[#E2E8F0] text-xs font-bold font-mono-num text-[#315B91] whitespace-nowrap">
                  {formatIdrCompact(inputs.allocatedBudgetIdr)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => stepBudget(-50000000000)}
                  className="px-2.5 py-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-[#172B46] hover:bg-[#E2E8F0]"
                >
                  -Rp50 M
                </button>
                <button
                  type="button"
                  onClick={() => stepBudget(-10000000000)}
                  className="px-2.5 py-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-[#172B46] hover:bg-[#E2E8F0]"
                >
                  -Rp10 M
                </button>
                <button
                  type="button"
                  onClick={() => stepBudget(10000000000)}
                  className="px-2.5 py-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-[#172B46] hover:bg-[#E2E8F0]"
                >
                  +Rp10 M
                </button>
                <button
                  type="button"
                  onClick={() => stepBudget(50000000000)}
                  className="px-2.5 py-1 rounded border border-[#E2E8F0] bg-[#F8FAFC] font-semibold text-[#172B46] hover:bg-[#E2E8F0]"
                >
                  +Rp50 M
                </button>
                <button
                  type="button"
                  onClick={() => updateInput('allocatedBudgetIdr', apbd2026)}
                  className="px-2.5 py-1 rounded border border-[#BFDBFE] bg-[#EFF6FF] font-semibold text-[#315B91] hover:bg-[#DBEAFE]"
                >
                  APBD 2026 ({formatIdrCompact(apbd2026)})
                </button>
                <button
                  type="button"
                  onClick={() => updateInput('allocatedBudgetIdr', apbd2027Plan)}
                  className="px-2.5 py-1 rounded border border-[#A7F3D0] bg-[#ECFDF5] font-semibold text-[#065F46] hover:bg-[#D1FAE5]"
                >
                  Rencana 2027 ({formatIdrCompact(apbd2027Plan)})
                </button>
              </div>
            </div>
          </div>

          {/* Live Verdict Card */}
          <div
            className={`lg:col-span-6 rounded-xl border-2 p-4 sm:p-5 flex flex-col justify-between gap-3 ${
              budgetVerdict.isOverBudget
                ? 'border-[#FCA5A5] bg-[#FEF2F2]'
                : 'border-[#6EE7B7] bg-[#ECFDF5]'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {budgetVerdict.isOverBudget ? (
                  <WarningCircle size={22} weight="bold" className="text-[#C65353]" aria-hidden="true" />
                ) : (
                  <CheckCircle size={22} weight="bold" className="text-[#15978C]" aria-hidden="true" />
                )}
                <span className="text-xs font-bold uppercase tracking-wider text-[#475569]">
                  Status Kecukupan Anggaran Skenario
                </span>
              </div>

              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold tracking-wide uppercase border ${
                  budgetVerdict.isOverBudget
                    ? 'bg-[#C65353] text-white border-[#991B1B]'
                    : 'bg-[#15978C] text-white border-[#065F46]'
                }`}
              >
                {budgetVerdict.status}
              </span>
            </div>

            <div className="space-y-1">
              <div
                className={`text-xl sm:text-2xl font-extrabold font-mono-num ${
                  budgetVerdict.isOverBudget ? 'text-[#991B1B]' : 'text-[#065F46]'
                }`}
              >
                {budgetVerdict.isOverBudget
                  ? `Melebihi ${formatIdrFull(budgetVerdict.diffIdr)}`
                  : `Sisa +${formatIdrFull(budgetVerdict.diffIdr)}`}
              </div>
              <div
                className={`text-xs font-semibold tabular-nums ${
                  budgetVerdict.isOverBudget ? 'text-[#991B1B]' : 'text-[#065F46]'
                }`}
              >
                {budgetVerdict.isOverBudget
                  ? `Defisit anggaran sebesar ${formatIdrCompact(Math.abs(budgetVerdict.diffIdr))} (${formatPct(budgetRatioPct, 1)} dari alokasi)`
                  : `Surplus anggaran sebesar ${formatIdrCompact(budgetVerdict.diffIdr)} (terpakai ${formatPct(budgetRatioPct, 1)} dari alokasi)`}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-black/10 text-xs tabular-nums">
              <div className="bg-white/80 rounded-lg p-2 border border-black/5">
                <div className="text-[11px] text-[#475569]">OpCost (12 Bln)</div>
                <div className="font-bold text-[#172B46]">{formatIdrCompact(scenarioState.annualOperatingCost)}</div>
              </div>
              <div className="bg-white/80 rounded-lg p-2 border border-black/5">
                <div className="text-[11px] text-[#475569]">CAPEX Pengadaan</div>
                <div className="font-bold text-[#6D28D9]">{formatIdrCompact(scenarioState.procurementCapex)}</div>
              </div>
              <div className="bg-white/80 rounded-lg p-2 border border-black/5">
                <div className="text-[11px] text-[#475569]">Total Kebutuhan</div>
                <div className="font-bold text-[#172B46]">{formatIdrCompact(budgetVerdict.totalRequiredIdr)}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Sliders & Inputs (2 Balanced Columns) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Column 1: Fleet & Halte Additions */}
        <div className="spti-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
            <div className="flex items-center gap-2">
              <Sliders size={17} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172B46]">1. Ekspansi Armada &amp; Titik Pemberhentian</h3>
            </div>
          </div>

          <InputControlRow
            label="+ Suroboyo Bus (Large Bus · 60 pax/unit)"
            value={inputs.addLargeBus}
            onChange={(v) => updateInput('addLargeBus', clamp(Math.round(v), 0, 100))}
            min={0}
            max={100}
            unit=" unit"
            helper="Baseline 2026: 40 unit aktif (CAPEX Rp1,80 M/unit)"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <InputControlRow
              label="+ Gran Max (11 pax)"
              value={inputs.addGranMax}
              onChange={(v) => updateInput('addGranMax', clamp(Math.round(v), 0, 150))}
              min={0}
              max={150}
              unit=" unit"
              helper="Base: 99 aktif · Rp250 jt"
            />
            <InputControlRow
              label="+ HiAce (15 pax)"
              value={inputs.addHiAce}
              onChange={(v) => updateInput('addHiAce', clamp(Math.round(v), 0, 80))}
              min={0}
              max={80}
              unit=" unit"
              helper="Base: 20 aktif · Rp650 jt"
            />
            <InputControlRow
              label="+ Microbus (24 pax)"
              value={inputs.addMicrobus}
              onChange={(v) => updateInput('addMicrobus', clamp(Math.round(v), 0, 80))}
              min={0}
              max={80}
              unit=" unit"
              helper="Base: 21 aktif · Rp900 jt"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputControlRow
              label="+ Halte Standar Bershelter"
              value={inputs.addHalteStandar}
              onChange={(v) => updateInput('addHalteStandar', clamp(Math.round(v), 0, 200))}
              min={0}
              max={200}
              unit=" halte"
              helper="Baseline fisik: 77 lokasi · Rp60 jt/halte"
            />
            <InputControlRow
              label="+ Terminal"
              value={inputs.addTerminal}
              onChange={(v) => updateInput('addTerminal', clamp(Math.round(v), 0, 40))}
              min={0}
              max={40}
              unit=" terminal"
              helper="Baseline fisik: 18 lokasi · Rp250 jt/terminal"
            />
          </div>
        </div>

        {/* Column 2: Operations, BBM, Maintenance %, Tariff & Capacity-Driven Ridership */}
        <div className="spti-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
            <div className="flex items-center gap-2">
              <Info size={17} weight="bold" className="text-[#15978C]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172B46]">2. Operasi, BBM, Pemeliharaan, Tarif &amp; Okupansi</h3>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputControlRow
              label="Operating Days / Bulan"
              value={inputs.operatingDays}
              onChange={(v) => updateInput('operatingDays', clamp(Math.round(v), 20, 31))}
              min={20}
              max={31}
              step={1}
              unit=" hr"
            />
            <InputControlRow
              label="Ritase (Trips/Veh/Day)"
              value={inputs.ritasePerDay}
              onChange={(v) => updateInput('ritasePerDay', clamp(v, 4, 20))}
              min={4}
              max={20}
              step={0.5}
              unit=" rit"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputControlRow
              label="Harga Solar / BBM (Rp/L)"
              value={inputs.fuelPriceSolar}
              onChange={(v) => updateInput('fuelPriceSolar', clamp(v, 8000, 22000))}
              min={8000}
              max={22000}
              step={250}
              isCurrency
            />
            <InputControlRow
              label="Faktor Biaya Pemeliharaan (Maint %)"
              value={inputs.maintFactorPct}
              onChange={(v) => updateInput('maintFactorPct', clamp(v, 50, 200))}
              min={50}
              max={200}
              step={5}
              unit="%"
            />
          </div>
          <InputControlRow
            label="Tarif Efektif (Rp/pax)"
            value={inputs.effectiveFareIdr}
            onChange={(v) => updateInput('effectiveFareIdr', clamp(v, 1000, 10000))}
            min={1000}
            max={10000}
            step={250}
            isCurrency
            helper="Default saat ini: Rp5.000/pax"
          />

          <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5]/60 p-3 space-y-2">
            <InputControlRow
              label="Load Factor / Okupansi Armada Tambahan (%)"
              value={inputs.loadFactorPct}
              onChange={(v) => updateInput('loadFactorPct', clamp(Math.round(v), 10, 100))}
              min={10}
              max={100}
              step={1}
              unit="%"
            />
            <div className="text-[11px] text-[#065F46] leading-snug space-y-1">
              <div>
                <strong>Pertumbuhan Ridership Berbasis Kapasitas:</strong>{' '}
                Tambahan kapasitas{' '}
                <span className="font-mono-num font-bold">+{formatInt(scenarioState.addedCapacityPax)} pax</span>{' '}
                menghasilkan{' '}
                <span className="font-mono-num font-bold">+{formatInt(scenarioState.additionalPaxMonthly)} pax/bln</span>{' '}
                ({inputs.loadFactorPct}% okupansi x ritase harian x {inputs.operatingDays} hari) dan tambahan pendapatan{' '}
                <span className="font-mono-num font-bold">
                  +{formatIdrCompact(scenarioState.additionalPaxMonthly * inputs.effectiveFareIdr)}/bln
                </span>
                .
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Scenario Budget Requirement vs Allocated Budget Chart */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Bank size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Perbandingan Kebutuhan Anggaran Skenario vs Alokasi Budget Tahunan
              </h3>
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Membandingkan Alokasi Budget Tahunan ({formatIdrCompact(budgetVerdict.allocatedBudgetIdr)}) terhadap Total Kebutuhan Skenario ({formatIdrCompact(budgetVerdict.totalRequiredIdr)} = OpCost BBM+Pemeliharaan 12 bulan + CAPEX pengadaan).
            </p>
          </div>
        </div>

        <div className="h-[270px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={budgetComparisonChartData} margin={{ top: 10, right: 16, left: 10, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#172B46' }} interval={0} />
              <YAxis
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={(v) => `Rp${Math.round(v / 1e9)}M`}
                width={64}
              />
              <Tooltip formatter={(val) => [formatIdrCompact(val), 'Nilai Tahunan']} />
              <ReferenceLine
                y={budgetVerdict.allocatedBudgetIdr}
                stroke="#315B91"
                strokeDasharray="4 4"
                label={{ value: 'Alokasi Budget', position: 'top', fontSize: 10, fill: '#315B91' }}
              />
              <Bar isAnimationActive={false} dataKey="amount_idr" name="Nilai Tahunan (Rp)" radius={[4, 4, 0, 0]} maxBarSize={54}>
                {budgetComparisonChartData.map((entry) => (
                  <Cell key={entry.label} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Alokasi Anggaran vs Kebutuhan Ideal per Tahun (2022-2027) */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Bank size={18} weight="bold" className="text-[#15978C]" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Alokasi Anggaran vs Kebutuhan Ideal per Tahun (2022-2027)
              </h3>
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Perbandingan pagu APBD transportasi umum terhadap kebutuhan ideal tahunan berbasis armada aktif dan koridor operasional setiap tahun (2022-2027).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-6 h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={budgetAnnualRows} margin={{ top: 10, right: 16, left: 6, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="yearLabel" tick={{ fontSize: 11, fill: '#172B46' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  tickFormatter={(v) => `Rp${Math.round(v / 1e9)}M`}
                  width={62}
                />
                <Tooltip content={<BudgetAnnualTooltip />} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  isAnimationActive={false}
                  dataKey="allocated_budget_idr"
                  name="Alokasi Anggaran APBD"
                  fill="#315B91"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={42}
                />
                <Line
                  isAnimationActive={false}
                  type="monotone"
                  dataKey="ideal_budget_idr"
                  name="Kebutuhan Ideal Tahunan"
                  stroke="#D09B4E"
                  strokeWidth={2.5}
                  dot={{ r: 4, fill: '#D09B4E', stroke: '#172B46', strokeWidth: 1 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-6 overflow-x-auto border border-[#E2E8F0] rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#F4F6F9] text-[#475569] uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-3 py-2.5 font-semibold">Tahun</th>
                  <th className="px-3 py-2.5 font-semibold">Basis</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Alokasi APBD</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Kebutuhan Ideal</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Gap Ideal</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Pemenuhan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] tabular-nums bg-white">
                {budgetAnnualRows.map((b) => (
                  <tr key={b.year} className="hover:bg-[#F8FAFC]">
                    <td className="px-3 py-2 font-bold text-[#172B46]">{b.year}</td>
                    <td className="px-3 py-2 text-[#475569] font-sans">{b.budget_basis}</td>
                    <td className="px-3 py-2 text-right font-semibold text-[#315B91]">
                      {formatIdrCompact(b.allocated_budget_idr)}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-[#172B46]">
                      {formatIdrCompact(b.ideal_budget_idr)}
                    </td>
                    <td className="px-3 py-2 text-right text-[#C65353] font-semibold">
                      {formatIdrCompact(b.gap_to_ideal_idr)}
                    </td>
                    <td className="px-3 py-2 text-right font-bold text-[#15978C]">
                      {formatPct(b.fulfillment_pct, 2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Baseline vs Scenario vs Difference Table */}
      <section className="spti-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
              Perbandingan Baseline vs Skenario Simulasi ({comparisonRows.length} Indikator Operasional &amp; Finansial)
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Baseline memakai {baselinePax.label} (tarif default Rp5.000/pax, Operating Cost BBM + Pemeliharaan).
            </p>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F6F9] text-[#475569] uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Indikator</th>
                <th className="px-3 py-2.5 font-semibold text-right">Baseline</th>
                <th className="px-3 py-2.5 font-semibold text-right">Skenario</th>
                <th className="px-3 py-2.5 font-semibold text-right">Selisih (Delta)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
              {comparisonRows.map((r) => {
                const isZero = Math.abs(r.diff) < 0.005;
                const diffPrefix = r.diff > 0 ? '+' : '';
                return (
                  <tr key={r.id} className="hover:bg-[#F8FAFC]">
                    <td className="px-3 py-2.5 font-semibold text-[#172B46]">{r.label}</td>
                    <td className="px-3 py-2.5 text-right text-[#475569]">{r.fmt(r.base)}</td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[#172B46]">
                      {r.fmt(r.scen)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-bold ${
                        isZero
                          ? 'text-[#64748B]'
                          : r.id === 'scenario_fare_revenue' ||
                            r.id === 'scenario_fbr' ||
                            r.id === 'scenario_ridership' ||
                            r.id === 'total_capacity_pax' ||
                            r.id === 'active_fleet_inventory'
                          ? r.diff > 0
                            ? 'text-[#15978C]'
                            : 'text-[#C65353]'
                          : r.diff > 0
                          ? 'text-[#C65353]'
                          : 'text-[#15978C]'
                      }`}
                    >
                      {isZero ? '0' : `${diffPrefix}${r.fmt(r.diff)}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* 6-Driver Sensitivity Analysis (Tornado Chart + Table) */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
              Analisis Sensitivitas 6 Penggerak Utama terhadap Net Operational Gap Bulanan
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Mengukur deviasi Net Operational Gap bulanan (Rp juta) dari skenario saat ini ketika setiap variabel digeser secara terpisah.
            </p>
          </div>
        </div>

        <div className="h-[320px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={sensitivityRows}
              layout="vertical"
              margin={{ top: 8, right: 24, left: 24, bottom: 8 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
              <XAxis
                type="number"
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={(v) => `${v > 0 ? '+' : ''}${Math.round(v)} jt`}
              />
              <YAxis
                type="category"
                dataKey="driver"
                width={190}
                tick={{ fontSize: 11, fill: '#172B46', fontWeight: 500 }}
              />
              <Tooltip content={<TornadoTooltip />} />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <ReferenceLine x={0} stroke="#172B46" strokeWidth={1.5} />
              <Bar isAnimationActive={false} dataKey="lowDeltaM" name="Dampak Skenario Bawah (Rp jt)" fill="#15978C" radius={[3, 3, 3, 3]}>
                {sensitivityRows.map((entry) => (
                  <Cell
                    key={`low-${entry.driver}`}
                    fill={entry.lowDeltaM <= 0 ? '#15978C' : '#C65353'}
                  />
                ))}
              </Bar>
              <Bar isAnimationActive={false} dataKey="highDeltaM" name="Dampak Skenario Atas (Rp jt)" fill="#C65353" radius={[3, 3, 3, 3]}>
                {sensitivityRows.map((entry) => (
                  <Cell
                    key={`high-${entry.driver}`}
                    fill={entry.highDeltaM <= 0 ? '#15978C' : '#C65353'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F4F6F9] text-[#475569] uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Penggerak Sensitivitas</th>
                <th className="px-3 py-2.5 font-semibold text-right">Gap Skenario Bawah</th>
                <th className="px-3 py-2.5 font-semibold text-right">Gap Skenario Atas</th>
                <th className="px-3 py-2.5 font-semibold text-right">FBR Bawah / Atas</th>
                <th className="px-3 py-2.5 font-semibold text-right">Rentang Dampak Gap</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
              {sensitivityRows.map((row) => (
                <tr key={row.driver} className="hover:bg-[#F8FAFC]">
                  <td className="px-3 py-2.5 font-semibold text-[#172B46]">{row.driver}</td>
                  <td className="px-3 py-2.5 text-right text-[#0F172A]">
                    {formatIdrCompact(row.lowGap)}{' '}
                    <span className="text-[11px] text-[#64748B]">({row.lowLabel})</span>
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#0F172A]">
                    {formatIdrCompact(row.highGap)}{' '}
                    <span className="text-[11px] text-[#64748B]">({row.highLabel})</span>
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#475569]">
                    {formatPct(row.lowFbr, 1)} / {formatPct(row.highFbr, 1)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-[#315B91]">
                    {formatIdrCompact(row.spread)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
