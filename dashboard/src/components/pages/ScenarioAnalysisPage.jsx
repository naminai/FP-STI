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
  DownloadSimple,
  Info,
  Sliders,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import { SptiKpiCard } from '../SptiKpiCard.jsx';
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

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function roundHalfEven(num) {
  const floor = Math.floor(num);
  const diff = num - floor;
  if (Math.abs(diff - 0.5) < 1e-9) {
    return floor % 2 === 0 ? floor : floor + 1;
  }
  return Math.round(num);
}

function buildLookupMap(arr, keyFn) {
  const m = new Map();
  for (const item of arr || []) {
    m.set(keyFn(item), item);
  }
  return m;
}

function getPresetInputs(spti, presetKey, baselinePax) {
  const sd = spti?.scenario_defaults || {};
  const op = sd.operating_params?.[presetKey] || sd.operating_params?.base || {};
  const fq = sd.fleet_quantities || { large_bus: 65, gran_max: 99, hiace: 20, microbus: 21 };
  const totalVehicles =
    (fq.large_bus || 65) + (fq.gran_max || 99) + (fq.hiace || 20) + (fq.microbus || 21);
  const sbQty = fq.large_bus || 65;
  const wwQty = totalVehicles - sbQty;

  const availSb = Number(op.availability_pct_sb ?? 61.54);
  const availWw = Number(op.availability_pct_ww ?? 100);
  const blendedAvail = (sbQty * availSb + wwQty * availWw) / Math.max(1, totalVehicles);

  const tripsSb = Number(op.trips_per_day_sb ?? 10);
  const tripsWw = Number(op.trips_per_day_ww ?? 12);
  const blendedTrips = (sbQty * tripsSb + wwQty * tripsWw) / Math.max(1, totalVehicles);

  const sbPax = baselinePax?.sbPax ?? 579766;
  const wwPax = baselinePax?.wwPax ?? 252681;
  const totPax = Math.max(1, sbPax + wwPax);
  const fareSb = Number(op.effective_fare_sb_idr ?? 5000);
  const fareWw = Number(op.effective_fare_ww_idr ?? 5000);
  const weightedFare = (sbPax * fareSb + wwPax * fareWw) / totPax;

  return {
    preset: presetKey,
    addLargeBus: 0,
    addGranMax: 0,
    addHiAce: 0,
    addMicrobus: 0,
    addHalteStandar: 0,
    addTerminal: 0,
    availabilityPct: Number(blendedAvail.toFixed(2)),
    operatingDays: Number(op.operating_days ?? 30),
    ritasePerDay: Number(blendedTrips.toFixed(2)),
    fuelPriceSolar: Number(op.fuel_price_solar_idr ?? 14500),
    maintFactorPct: Number(op.crew_maint_factor_pct ?? 100),
    effectiveFareIdr: Math.round(weightedFare),
    ridershipGrowthPct: Number(op.ridership_growth_pct ?? 0),
  };
}

function runSimulation(spti, inputs, presetKey, baselinePax, overrides = {}) {
  const sd = spti?.scenario_defaults || {};
  const fq = sd.fleet_quantities || { large_bus: 65, gran_max: 99, hiace: 20, microbus: 21 };
  const iq = sd.infra_quantities || { terminal: 18, halte_standar: 77, bus_stop_sederhana: 670 };
  const baseParams = sd.operating_params?.[presetKey] || sd.operating_params?.base || {};

  const opMap = buildLookupMap(spti?.assumptions?.operating, (r) => `${r.service_name}__${r.scenario}`);
  const fareMap = buildLookupMap(spti?.assumptions?.fare, (r) => `${r.service_name}__${r.scenario}`);
  const fuelMap = buildLookupMap(spti?.assumptions?.fuel, (r) => `${r.fuel_type}__${r.scenario}`);
  const maintMap = buildLookupMap(spti?.assumptions?.maintenance, (r) => r.category_id);
  const fleetMap = buildLookupMap(spti?.fleet_baseline?.items, (r) => r.category_id);

  const opSb = opMap.get(`Suroboyo Bus__${presetKey}`) || {};
  const opWw = opMap.get(`WiraWiri Suroboyo__${presetKey}`) || {};
  const fareSbObj = fareMap.get(`Suroboyo Bus__${presetKey}`) || {};
  const fareWwObj = fareMap.get(`WiraWiri Suroboyo__${presetKey}`) || {};
  const fuelSolarObj = fuelMap.get(`Solar / Biosolar (B35)__${presetKey}`) || {};
  const fuelBensinObj = fuelMap.get(`Pertalite / Bensin__${presetKey}`) || {};

  const fleetMult = overrides.fleetMult ?? 1;
  const maintShock = overrides.maintMult ?? 1;
  const ridMult = overrides.ridMult ?? 1;
  const fareMultOverride = overrides.fareMult ?? 1;
  const fuelMult = overrides.fuelMult ?? 1;
  const availDeltaOverride = overrides.availDelta ?? 0;

  const qtyLargeBus = Math.max(1, Math.round((fq.large_bus + inputs.addLargeBus) * fleetMult));
  const qtyGranMax = Math.max(0, Math.round((fq.gran_max + inputs.addGranMax) * fleetMult));
  const qtyHiAce = Math.max(0, Math.round((fq.hiace + inputs.addHiAce) * fleetMult));
  const qtyMicrobus = Math.max(0, Math.round((fq.microbus + inputs.addMicrobus) * fleetMult));

  const sbFleet = qtyLargeBus;
  const wwFleet = Math.max(1, qtyGranMax + qtyHiAce + qtyMicrobus);
  const totalFleet = sbFleet + wwFleet;

  const baseTotalFleet = fq.large_bus + fq.gran_max + fq.hiace + fq.microbus;
  const totalStopsCount =
    Number(iq.terminal ?? 18) +
    Number(iq.halte_standar ?? 77) +
    Number(iq.bus_stop_sederhana ?? 670) +
    inputs.addHalteStandar +
    inputs.addTerminal;

  const baseAvailSb = Number(baseParams.availability_pct_sb ?? opSb.availability_pct ?? 61.54);
  const baseAvailWw = Number(baseParams.availability_pct_ww ?? opWw.availability_pct ?? 100);
  const baseBlendedAvail =
    (fq.large_bus * baseAvailSb + (baseTotalFleet - fq.large_bus) * baseAvailWw) /
    Math.max(1, baseTotalFleet);
  const rawAvailDelta = inputs.availabilityPct - Number(baseBlendedAvail.toFixed(2));
  const availDelta = (Math.abs(rawAvailDelta) < 0.005 ? 0 : rawAvailDelta) + availDeltaOverride;

  const availSb = clamp(baseAvailSb + availDelta, 40, 100);
  const availWw = clamp(baseAvailWw + availDelta, 40, 100);
  const activeSb = Math.max(1, roundHalfEven((sbFleet * availSb) / 100));
  const activeWw = Math.max(1, roundHalfEven((wwFleet * availWw) / 100));

  const baseTripsSb = Number(baseParams.trips_per_day_sb ?? opSb.trips_per_active_veh_day ?? 10);
  const baseTripsWw = Number(baseParams.trips_per_day_ww ?? opWw.trips_per_active_veh_day ?? 12);
  const baseBlendedTrips =
    (fq.large_bus * baseTripsSb + (baseTotalFleet - fq.large_bus) * baseTripsWw) /
    Math.max(1, baseTotalFleet);
  const tripsScale =
    Math.abs(inputs.ritasePerDay - Number(baseBlendedTrips.toFixed(2))) < 0.005
      ? 1
      : baseBlendedTrips > 0
      ? inputs.ritasePerDay / baseBlendedTrips
      : 1;

  const tripsDaySb = baseTripsSb * tripsScale;
  const tripsDayWw = baseTripsWw * tripsScale;
  const opDays = Math.max(1, Number(inputs.operatingDays || 30));

  const totalTripsSb = Math.round(activeSb * tripsDaySb * opDays);
  const totalTripsWw = Math.round(activeWw * tripsDayWw * opDays);
  const avgKmSb = Number(baseParams.avg_trip_distance_km_sb ?? opSb.avg_trip_distance_km ?? 21);
  const avgKmWw = Number(baseParams.avg_trip_distance_km_ww ?? opWw.avg_trip_distance_km ?? 18);
  const vkmSb = totalTripsSb * avgKmSb;
  const vkmWw = totalTripsWw * avgKmWw;

  const effCol = `fuel_efficiency_km_per_liter_${presetKey}`;
  const effLarge = Number(fleetMap.get('VEH_SB_LARGE')?.[effCol] ?? 2.8);
  const effGranMax = Number(fleetMap.get('VEH_WW_GRANMAX')?.[effCol] ?? 8.2);
  const effHiAce = Number(fleetMap.get('VEH_WW_HIACE')?.[effCol] ?? 7.6);
  const effMicro = Number(fleetMap.get('VEH_WW_MICROBUS')?.[effCol] ?? 7.2);

  const solarBasePrice = Number(fuelSolarObj.price_per_liter_idr ?? 14500);
  const bensinBasePrice = Number(fuelBensinObj.price_per_liter_idr ?? 10000);
  const solarPrice = inputs.fuelPriceSolar * fuelMult;
  const bensinPrice =
    bensinBasePrice * (solarBasePrice > 0 ? solarPrice / solarBasePrice : 1);

  const fuelCostSb = (vkmSb / Math.max(0.1, effLarge)) * solarPrice;
  const wwShareGran = qtyGranMax / wwFleet;
  const wwShareHiAce = qtyHiAce / wwFleet;
  const wwShareMicro = qtyMicrobus / wwFleet;
  const fuelCostWw =
    ((vkmWw * wwShareGran) / Math.max(0.1, effGranMax)) * bensinPrice +
    ((vkmWw * wwShareHiAce) / Math.max(0.1, effHiAce)) * solarPrice +
    ((vkmWw * wwShareMicro) / Math.max(0.1, effMicro)) * solarPrice;
  const fuelCost = fuelCostSb + fuelCostWw;

  const maintScale = Number(inputs.maintFactorPct ?? 100) / 100;
  const maintKmKey = `maint_idr_per_km_${presetKey}`;
  const mKmSb = Number(maintMap.get('VEH_SB_LARGE')?.[maintKmKey] ?? baseParams.maint_idr_per_km_sb ?? 14500);
  const mKmGran = Number(maintMap.get('VEH_WW_GRANMAX')?.[maintKmKey] ?? baseParams.maint_idr_per_km_granmax ?? 3900);
  const mKmHiAce = Number(maintMap.get('VEH_WW_HIACE')?.[maintKmKey] ?? baseParams.maint_idr_per_km_hiace ?? 4200);
  const mKmMicro = Number(maintMap.get('VEH_WW_MICROBUS')?.[maintKmKey] ?? baseParams.maint_idr_per_km_microbus ?? 4500);

  const maintCostSb = vkmSb * mKmSb * maintScale * maintShock;
  const maintCostWw =
    vkmWw *
    (wwShareGran * mKmGran + wwShareHiAce * mKmHiAce + wwShareMicro * mKmMicro) *
    maintScale *
    maintShock;
  const maintCost = maintCostSb + maintCostWw;

  // Operating Cost = BBM + Pemeliharaan (per vehicle-km)
  const operatingCost = fuelCost + maintCost;

  const baseSbPax = baselinePax?.sbPax ?? 579766;
  const baseWwPax = baselinePax?.wwPax ?? 252681;
  const baseTotPax = Math.max(1, baseSbPax + baseWwPax);
  const growthMult = (1 + Number(inputs.ridershipGrowthPct ?? 0) / 100) * ridMult;
  const scenarioSbPax = baseSbPax * growthMult;
  const scenarioWwPax = baseWwPax * growthMult;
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
    totalFleet,
    activeFleet: activeSb + activeWw,
    totalStopsCount,
    totalTrips: totalTripsSb + totalTripsWw,
    vehicleKm: vkmSb + vkmWw,
    fuelCost,
    maintCost,
    operatingCost,
    annualOperatingCost: operatingCost * 12,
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

export default function ScenarioAnalysisPage({ spti, filters }) {
  const [baselineMode, setBaselineMode] = useState('latest_2026_11');
  const [presetKey, setPresetKey] = useState(filters?.scenario || 'base');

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

  const [inputs, setInputs] = useState(() =>
    getPresetInputs(spti, filters?.scenario || 'base', baselinePax)
  );

  const applyPreset = (key) => {
    setPresetKey(key);
    setInputs(getPresetInputs(spti, key, baselinePax));
  };

  const updateInput = (field, val) => {
    setInputs((prev) => ({ ...prev, [field]: val }));
  };

  const baselineState = useMemo(() => {
    const basePresetInputs = getPresetInputs(spti, presetKey, baselinePax);
    return runSimulation(spti, basePresetInputs, presetKey, baselinePax);
  }, [spti, presetKey, baselinePax]);

  const scenarioState = useMemo(
    () => runSimulation(spti, inputs, presetKey, baselinePax),
    [spti, inputs, presetKey, baselinePax]
  );

  const sensitivityRows = useMemo(() => {
    if (!spti?.scenario_defaults) return [];
    const baseGap = scenarioState.fundingGap;

    const drivers = [
      {
        driver: 'Harga BBM / Solar (+/-30%)',
        lowLabel: '-30%',
        highLabel: '+30%',
        lowSim: runSimulation(spti, inputs, presetKey, baselinePax, { fuelMult: 0.7 }),
        highSim: runSimulation(spti, inputs, presetKey, baselinePax, { fuelMult: 1.3 }),
      },
      {
        driver: 'Ridership Penumpang (+/-25%)',
        lowLabel: '-25%',
        highLabel: '+25%',
        lowSim: runSimulation(spti, inputs, presetKey, baselinePax, { ridMult: 0.75 }),
        highSim: runSimulation(spti, inputs, presetKey, baselinePax, { ridMult: 1.25 }),
      },
      {
        driver: 'Tarif Efektif (+/-25%)',
        lowLabel: '-25%',
        highLabel: '+25%',
        lowSim: runSimulation(spti, inputs, presetKey, baselinePax, { fareMult: 0.75 }),
        highSim: runSimulation(spti, inputs, presetKey, baselinePax, { fareMult: 1.25 }),
      },
      {
        driver: 'Jumlah Armada (+/-20%)',
        lowLabel: '-20%',
        highLabel: '+20%',
        lowSim: runSimulation(spti, inputs, presetKey, baselinePax, { fleetMult: 0.8 }),
        highSim: runSimulation(spti, inputs, presetKey, baselinePax, { fleetMult: 1.2 }),
      },
      {
        driver: 'Fleet Availability (+/-10pp)',
        lowLabel: '-10pp',
        highLabel: '+10pp',
        lowSim: runSimulation(spti, inputs, presetKey, baselinePax, { availDelta: -10 }),
        highSim: runSimulation(spti, inputs, presetKey, baselinePax, { availDelta: 10 }),
      },
      {
        driver: 'Biaya Pemeliharaan (+/-25%)',
        lowLabel: '-25%',
        highLabel: '+25%',
        lowSim: runSimulation(spti, inputs, presetKey, baselinePax, { maintMult: 0.75 }),
        highSim: runSimulation(spti, inputs, presetKey, baselinePax, { maintMult: 1.25 }),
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
  }, [spti, inputs, presetKey, baselinePax, scenarioState.fundingGap]);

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

  const budgetBenchmarkChartData = useMemo(() => {
    const annualNetSubsidyNeed = Math.max(0, scenarioState.annualFundingGap);
    return [
      {
        label: 'OpCost BBM+Maint (12 Bln)',
        amount_idr: scenarioState.annualOperatingCost,
        color: '#D09B4E',
      },
      {
        label: 'Subsidi Neto Skenario (12 Bln)',
        amount_idr: annualNetSubsidyNeed,
        color: '#C65353',
      },
      {
        label: 'APBD 2026',
        amount_idr: apbd2026,
        color: '#315B91',
      },
      {
        label: 'Rencana APBD 2027',
        amount_idr: apbd2027Plan,
        color: '#15978C',
      },
      {
        label: 'Kebutuhan Ideal 2027',
        amount_idr: apbd2027Ideal,
        color: '#172B46',
      },
    ];
  }, [scenarioState.annualOperatingCost, scenarioState.annualFundingGap, apbd2026, apbd2027Plan, apbd2027Ideal]);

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
      label: 'Monthly Ridership (Asumsi Independen)',
      base: baselineState.passengers,
      scen: scenarioState.passengers,
      diff: scenarioState.passengers - baselineState.passengers,
      fmt: (v) => `${formatInt(v)} pax`,
    },
    {
      id: 'scenario_fare_revenue',
      label: 'Monthly Fare Revenue (Rp5.000/pax default)',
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
      preset: presetKey,
      baseline_period: baselinePax.label,
    }));
    downloadCsvRows(
      rows,
      ['indicator', 'baseline_value', 'scenario_value', 'difference', 'preset', 'baseline_period'],
      `spti_scenario_comparison_${presetKey}.csv`
    );
  };

  const handleExportJson = () => {
    downloadJsonPayload(
      {
        exported_at_iso: new Date().toISOString(),
        preset: presetKey,
        baseline_period: baselinePax.label,
        inputs,
        baseline: baselineState,
        scenario: scenarioState,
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
      `spti_scenario_simulation_${presetKey}.json`
    );
  };

  const opCostDiff = scenarioState.operatingCost - baselineState.operatingCost;
  const gapDiff = scenarioState.fundingGap - baselineState.fundingGap;
  const opCostPctOf2026 = apbd2026 > 0 ? (scenarioState.annualOperatingCost / apbd2026) * 100 : 0;
  const opCostPctOf2027Plan = apbd2027Plan > 0 ? (scenarioState.annualOperatingCost / apbd2027Plan) * 100 : 0;
  const opCostPctOf2027Ideal = apbd2027Ideal > 0 ? (scenarioState.annualOperatingCost / apbd2027Ideal) * 100 : 0;

  return (
    <div className="space-y-6">
      {/* Header Controls, Presets & Export */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Calculator size={20} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-bold text-[#172B46]">
                Simulator Kebijakan Armada, Tarif, &amp; Biaya Operasional (BBM + Pemeliharaan)
              </h2>
            </div>
            <p className="text-xs text-[#475569]">
              Simulasi deterministik berbasis {baselinePax.label} dengan tarif default Rp5.000/pax dan Operating Cost (BBM + Pemeliharaan).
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
              onClick={() => applyPreset('low')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                presetKey === 'low'
                  ? 'bg-[#15978C] text-white border-[#15978C]'
                  : 'bg-white text-[#172B46] border-[#E2E8F0] hover:bg-[#F4F6F9]'
              }`}
            >
              Low Scenario
            </button>
            <button
              type="button"
              onClick={() => applyPreset('base')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                presetKey === 'base'
                  ? 'bg-[#315B91] text-white border-[#315B91]'
                  : 'bg-white text-[#172B46] border-[#E2E8F0] hover:bg-[#F4F6F9]'
              }`}
            >
              Base Scenario
            </button>
            <button
              type="button"
              onClick={() => applyPreset('high')}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                presetKey === 'high'
                  ? 'bg-[#D09B4E] text-white border-[#D09B4E]'
                  : 'bg-white text-[#172B46] border-[#E2E8F0] hover:bg-[#F4F6F9]'
              }`}
            >
              High Scenario
            </button>
            <button
              type="button"
              onClick={() => applyPreset('base')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#CBD5E1] bg-[#F4F6F9] text-xs font-semibold text-[#172B46] hover:bg-[#E2E8F0]"
            >
              <ArrowsCounterClockwise size={14} weight="bold" aria-hidden="true" />
              <span>Reset Scenario</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#172B46] text-white text-xs font-semibold hover:bg-[#233E63]"
            >
              <DownloadSimple size={14} weight="bold" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#315B91] text-[#315B91] bg-white text-xs font-semibold hover:bg-[#EFF6FF]"
            >
              <DownloadSimple size={14} weight="bold" aria-hidden="true" />
              <span>Export JSON</span>
            </button>
          </div>
        </div>

        {/* 5 Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <SptiKpiCard
            label="Armada Aktif Skenario"
            value={`${formatInt(scenarioState.activeFleet)} unit`}
            subValue={`Baseline aktif: ${formatInt(baselineState.activeFleet)} | Halte: ${formatInt(scenarioState.totalStopsCount)}`}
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
            label="+ Suroboyo Bus (Large Bus)"
            value={inputs.addLargeBus}
            onChange={(v) => updateInput('addLargeBus', clamp(Math.round(v), 0, 100))}
            min={0}
            max={100}
            unit=" unit"
            helper="Baseline 2026: 40 aktif (65 terdaftar)"
          />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <InputControlRow
              label="+ Gran Max"
              value={inputs.addGranMax}
              onChange={(v) => updateInput('addGranMax', clamp(Math.round(v), 0, 150))}
              min={0}
              max={150}
              unit=" unit"
              helper="Base: 99 aktif"
            />
            <InputControlRow
              label="+ HiAce"
              value={inputs.addHiAce}
              onChange={(v) => updateInput('addHiAce', clamp(Math.round(v), 0, 80))}
              min={0}
              max={80}
              unit=" unit"
              helper="Base: 20 aktif"
            />
            <InputControlRow
              label="+ Microbus"
              value={inputs.addMicrobus}
              onChange={(v) => updateInput('addMicrobus', clamp(Math.round(v), 0, 80))}
              min={0}
              max={80}
              unit=" unit"
              helper="Base: 21 aktif"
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
              helper="Baseline fisik: 77 lokasi"
            />
            <InputControlRow
              label="+ Terminal"
              value={inputs.addTerminal}
              onChange={(v) => updateInput('addTerminal', clamp(Math.round(v), 0, 40))}
              min={0}
              max={40}
              unit=" terminal"
              helper="Baseline fisik: 18 lokasi"
            />
          </div>
        </div>

        {/* Column 2: Operations, BBM, Maintenance %, Tariff & Independent Ridership Assumption */}
        <div className="spti-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
            <div className="flex items-center gap-2">
              <Info size={17} weight="bold" className="text-[#15978C]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172B46]">2. Operasi, BBM, Pemeliharaan, Tarif &amp; Ridership</h3>
            </div>
          </div>

          <InputControlRow
            label="Fleet Availability (%)"
            value={inputs.availabilityPct}
            onChange={(v) => updateInput('availabilityPct', clamp(v, 55, 100))}
            min={55}
            max={100}
            step={0.5}
            unit="%"
          />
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
            helper="Default Base saat ini: Rp5.000/pax"
          />
          <div className="rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 space-y-2">
            <InputControlRow
              label="Asumsi Pertumbuhan Ridership (%)"
              value={inputs.ridershipGrowthPct}
              onChange={(v) => updateInput('ridershipGrowthPct', clamp(v, -40, 80))}
              min={-40}
              max={80}
              step={1}
              unit="%"
            />
            <div className="flex items-start gap-1.5 text-[11px] text-[#92400E] leading-snug">
              <Warning size={14} weight="bold" className="shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                <strong>Asumsi skenario independen:</strong> penambahan armada tidak otomatis menaikkan jumlah penumpang kecuali Anda mengatur asumsi pertumbuhan ini secara eksplisit.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Annualized Operating Subsidy vs APBD Budget Allocation Comparison */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Bank size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Perbandingan Beban Tahunan Skenario vs Pagu Anggaran APBD Pemkot Surabaya
              </h3>
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Membandingkan Operating Cost tahunan (BBM + Pemeliharaan x 12) dan subsidi neto skenario terhadap APBD 2026 (Rp368,06 M), Rencana 2027 (Rp378,0 M), dan Ideal 2027 (Rp660,0 M).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[#475569]">Alokasi APBD 2026</div>
            <div className="text-base font-bold text-[#315B91] font-mono-num mt-0.5">
              {formatIdrCompact(apbd2026)}
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
              Porsi OpCost (BBM+Maint) Skenario: {formatPct(opCostPctOf2026, 2)} dari APBD 2026
            </div>
          </div>
          <div className="rounded-lg border border-[#A7F3D0] bg-[#ECFDF5]/60 p-3">
            <div className="text-[#065F46]">Rencana Anggaran 2027 (+2,7%)</div>
            <div className="text-base font-bold text-[#15978C] font-mono-num mt-0.5">
              {formatIdrCompact(apbd2027Plan)}
            </div>
            <div className="text-[11px] text-[#065F46] mt-0.5 tabular-nums">
              Porsi OpCost (BBM+Maint) Skenario: {formatPct(opCostPctOf2027Plan, 2)} dari Rencana 2027
            </div>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3">
            <div className="text-[#475569]">Kebutuhan Ideal 2027</div>
            <div className="text-base font-bold text-[#172B46] font-mono-num mt-0.5">
              {formatIdrCompact(apbd2027Ideal)}
            </div>
            <div className="text-[11px] text-[#64748B] mt-0.5 tabular-nums">
              Porsi OpCost (BBM+Maint) Skenario: {formatPct(opCostPctOf2027Ideal, 2)} | Gap APBD: {formatIdrCompact(apbd2027Ideal - apbd2027Plan)}
            </div>
          </div>
        </div>

        <div className="h-[260px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={budgetBenchmarkChartData} margin={{ top: 10, right: 16, left: 10, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#172B46' }} interval={0} />
              <YAxis
                tick={{ fontSize: 11, fill: '#475569' }}
                tickFormatter={(v) => `Rp${Math.round(v / 1e9)}M`}
                width={62}
              />
              <Tooltip formatter={(val) => [formatIdrCompact(val), 'Nilai Tahunan']} />
              <Bar isAnimationActive={false} dataKey="amount_idr" name="Nilai Tahunan (Rp)" radius={[4, 4, 0, 0]} maxBarSize={54}>
                {budgetBenchmarkChartData.map((entry) => (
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
              Perbandingan realisasi/rencana pagu APBD transportasi umum terhadap kebutuhan ideal progresif tahunan (Rp380 M pada 2022 hingga Rp660 M pada 2027).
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
                <Tooltip
                  formatter={(val, name) => [formatIdrCompact(val), name]}
                  labelFormatter={(yr) => `Tahun Anggaran ${yr}`}
                />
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

      {/* Baseline vs Scenario vs Difference Table (11 Indicators) */}
      <section className="spti-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
              Perbandingan Baseline vs Skenario Simulasi (11 Indikator Operasional &amp; Finansial)
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Baseline memakai {baselinePax.label} pada preset {presetKey.toUpperCase()} (tarif default Rp5.000/pax, Operating Cost BBM + Pemeliharaan).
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
                            r.id === 'scenario_ridership'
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
