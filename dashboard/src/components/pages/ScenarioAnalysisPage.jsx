import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowsCounterClockwise,
  Calculator,
  Coins,
  DownloadSimple,
  Info,
  Sliders,
  Warning,
  WarningCircle,
} from '@phosphor-icons/react';
import { DataStatusBadge, SptiKpiCard } from '../SptiKpiCard.jsx';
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
  const unitPrices = sd.unit_prices_idr?.[presetKey] || sd.unit_prices_idr?.base || {};
  const op = sd.operating_params?.[presetKey] || sd.operating_params?.base || {};
  const fq = sd.fleet_quantities || { large_bus: 65, gran_max: 89, hiace: 18, microbus: 19 };
  const totalVehicles =
    (fq.large_bus || 65) + (fq.gran_max || 89) + (fq.hiace || 18) + (fq.microbus || 19);
  const sbQty = fq.large_bus || 65;
  const wwQty = totalVehicles - sbQty;

  const availSb = Number(op.availability_pct_sb ?? 85);
  const availWw = Number(op.availability_pct_ww ?? 88);
  const blendedAvail = (sbQty * availSb + wwQty * availWw) / Math.max(1, totalVehicles);

  const tripsSb = Number(op.trips_per_day_sb ?? 8);
  const tripsWw = Number(op.trips_per_day_ww ?? 12);
  const blendedTrips = (sbQty * tripsSb + wwQty * tripsWw) / Math.max(1, totalVehicles);

  const sbPax = baselinePax?.sbPax ?? 579766;
  const wwPax = baselinePax?.wwPax ?? 252681;
  const totPax = Math.max(1, sbPax + wwPax);
  const fareSb = Number(op.effective_fare_sb_idr ?? 3850);
  const fareWw = Number(op.effective_fare_ww_idr ?? 3750);
  const weightedFare = (sbPax * fareSb + wwPax * fareWw) / totPax;

  return {
    preset: presetKey,
    addLargeBus: 0,
    addGranMax: 0,
    addHiAce: 0,
    addMicrobus: 0,
    addHalteStandar: 0,
    addHaltePremium: 0,
    priceLargeBus: Number(unitPrices.large_bus ?? 1800000000),
    priceGranMax: Number(unitPrices.gran_max ?? 250000000),
    priceHiAce: Number(unitPrices.hiace ?? 650000000),
    priceMicrobus: Number(unitPrices.microbus ?? 900000000),
    priceHalteStandar: Number(unitPrices.halte_standar ?? 60000000),
    priceHaltePremium: Number(unitPrices.halte_premium ?? 250000000),
    priceBusStopSederhana: Number(unitPrices.bus_stop_sederhana ?? 5000000),
    priceSupportPerVehicle: Number(unitPrices.support_per_vehicle ?? 12000000),
    availabilityPct: Number(blendedAvail.toFixed(2)),
    operatingDays: Number(op.operating_days ?? 30),
    ritasePerDay: Number(blendedTrips.toFixed(2)),
    fuelPriceSolar: Number(op.fuel_price_solar_idr ?? 8500),
    crewMaintFactorPct: Number(op.crew_maint_factor_pct ?? 100),
    effectiveFareIdr: Math.round(weightedFare),
    ridershipGrowthPct: Number(op.ridership_growth_pct ?? 0),
    usefulLifeYears: Number(op.vehicle_useful_life_years ?? 9),
    residualPct: Number(op.residual_value_pct ?? 10),
  };
}

function runSimulation(spti, inputs, presetKey, baselinePax, overrides = {}) {
  const sd = spti?.scenario_defaults || {};
  const fq = sd.fleet_quantities || { large_bus: 65, gran_max: 89, hiace: 18, microbus: 19 };
  const iq = sd.infra_quantities || { halte_premium: 18, halte_standar: 183, bus_stop_sederhana: 564 };
  const baseParams = sd.operating_params?.[presetKey] || sd.operating_params?.base || {};
  const baseUnitPrices = sd.unit_prices_idr?.[presetKey] || sd.unit_prices_idr?.base || {};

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
  const qtyHalteStandar = iq.halte_standar + inputs.addHalteStandar;
  const qtyHaltePremium = iq.halte_premium + inputs.addHaltePremium;
  const qtyBusStopSederhana = iq.bus_stop_sederhana;

  const baseAvailSb = Number(baseParams.availability_pct_sb ?? opSb.availability_pct ?? 85);
  const baseAvailWw = Number(baseParams.availability_pct_ww ?? opWw.availability_pct ?? 88);
  const baseBlendedAvail =
    (fq.large_bus * baseAvailSb + (baseTotalFleet - fq.large_bus) * baseAvailWw) /
    Math.max(1, baseTotalFleet);
  const rawAvailDelta = inputs.availabilityPct - Number(baseBlendedAvail.toFixed(2));
  const availDelta = (Math.abs(rawAvailDelta) < 0.005 ? 0 : rawAvailDelta) + availDeltaOverride;

  const availSb = clamp(baseAvailSb + availDelta, 40, 99);
  const availWw = clamp(baseAvailWw + availDelta, 40, 99);
  const activeSb = Math.max(1, roundHalfEven((sbFleet * availSb) / 100));
  const activeWw = Math.max(1, roundHalfEven((wwFleet * availWw) / 100));

  const baseTripsSb = Number(baseParams.trips_per_day_sb ?? opSb.trips_per_active_veh_day ?? 8);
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
  const avgKmSb = Number(baseParams.avg_trip_distance_km_sb ?? opSb.avg_trip_distance_km ?? 22);
  const avgKmWw = Number(baseParams.avg_trip_distance_km_ww ?? opWw.avg_trip_distance_km ?? 14.5);
  const vkmSb = totalTripsSb * avgKmSb;
  const vkmWw = totalTripsWw * avgKmWw;

  const effCol = `fuel_efficiency_km_per_liter_${presetKey}`;
  const effLarge = Number(fleetMap.get('VEH_SB_LARGE')?.[effCol] ?? 3.0);
  const effGranMax = Number(fleetMap.get('VEH_WW_GRANMAX')?.[effCol] ?? 10.0);
  const effHiAce = Number(fleetMap.get('VEH_WW_HIACE')?.[effCol] ?? 7.5);
  const effMicro = Number(fleetMap.get('VEH_WW_MICROBUS')?.[effCol] ?? 6.0);

  const solarBasePrice = Number(fuelSolarObj.price_per_liter_idr ?? 8500);
  const bensinBasePrice = Number(fuelBensinObj.price_per_liter_idr ?? 10500);
  const solarPrice = inputs.fuelPriceSolar * fuelMult;
  const bensinPrice =
    bensinBasePrice * (solarBasePrice > 0 ? solarPrice / solarBasePrice : 1);

  const fuelCostSb = (vkmSb / Math.max(0.1, effLarge)) * solarPrice;
  const wwShareGran = qtyGranMax / wwFleet;
  const wwShareHiAce = qtyHiAce / wwFleet;
  const wwShareMicro = qtyMicrobus / wwFleet;
  const fuelCostWw =
    (vkmWw * wwShareGran / Math.max(0.1, effGranMax)) * bensinPrice +
    (vkmWw * wwShareHiAce / Math.max(0.1, effHiAce)) * solarPrice +
    (vkmWw * wwShareMicro / Math.max(0.1, effMicro)) * solarPrice;
  const fuelCost = fuelCostSb + fuelCostWw;

  const crewMaintScale = Number(inputs.crewMaintFactorPct ?? 100) / 100;
  const crewCostSb =
    sbFleet * Number(opSb.driver_crew_cost_per_veh_month_idr ?? 13500000) * crewMaintScale;
  const crewCostWw =
    wwFleet * Number(opWw.driver_crew_cost_per_veh_month_idr ?? 10000000) * crewMaintScale;
  const crewCost = crewCostSb + crewCostWw;

  const maintKey = `annual_maint_pct_${presetKey}`;
  const mPctSb = Number(maintMap.get('VEH_SB_LARGE')?.[maintKey] ?? 5.5) / 100;
  const mPctGran = Number(maintMap.get('VEH_WW_GRANMAX')?.[maintKey] ?? 6.0) / 100;
  const mPctHiAce = Number(maintMap.get('VEH_WW_HIACE')?.[maintKey] ?? 6.0) / 100;
  const mPctMicro = Number(maintMap.get('VEH_WW_MICROBUS')?.[maintKey] ?? 6.0) / 100;
  const mPctSup = Number(maintMap.get('SUP_GPS')?.[maintKey] ?? 5.0) / 100;
  const mPctInf = Number(maintMap.get('INF_STANDAR')?.[maintKey] ?? 3.0) / 100;

  const vehValLarge = qtyLargeBus * inputs.priceLargeBus;
  const vehValGran = qtyGranMax * inputs.priceGranMax;
  const vehValHiAce = qtyHiAce * inputs.priceHiAce;
  const vehValMicro = qtyMicrobus * inputs.priceMicrobus;
  const totalVehReplacement = vehValLarge + vehValGran + vehValHiAce + vehValMicro;

  const supPricePerVeh = Number(inputs.priceSupportPerVehicle ?? baseUnitPrices.support_per_vehicle ?? 12000000);
  const totalSupReplacement = totalFleet * supPricePerVeh;

  const infraPremiumVal = qtyHaltePremium * inputs.priceHaltePremium;
  const infraStandarVal = qtyHalteStandar * inputs.priceHalteStandar;
  const infraSederhanaVal = qtyBusStopSederhana * inputs.priceBusStopSederhana;
  const totalInfraReplacement = infraPremiumVal + infraStandarVal + infraSederhanaVal;
  const totalReplacementValue = totalVehReplacement + totalSupReplacement + totalInfraReplacement;

  const vehMaintSb = (vehValLarge * mPctSb) / 12;
  const vehMaintWw =
    (vehValGran * mPctGran + vehValHiAce * mPctHiAce + vehValMicro * mPctMicro) / 12;
  const supMaintSb = (sbFleet * supPricePerVeh * mPctSup) / 12;
  const supMaintWw = (wwFleet * supPricePerVeh * mPctSup) / 12;

  const maintCostSb = (vehMaintSb + supMaintSb) * crewMaintScale * maintShock;
  const maintCostWw = (vehMaintWw + supMaintWw) * crewMaintScale * maintShock;
  const maintCost = maintCostSb + maintCostWw;

  const insCostSb = sbFleet * Number(opSb.insurance_admin_clean_per_veh_month_idr ?? 2000000);
  const insCostWw = wwFleet * Number(opWw.insurance_admin_clean_per_veh_month_idr ?? 1100000);
  const directSb = fuelCostSb + crewCostSb + maintCostSb + insCostSb;
  const directWw = fuelCostWw + crewCostWw + maintCostWw + insCostWw;
  const overheadSb = directSb * (Number(opSb.overhead_ticketing_pct_of_direct_opex ?? 8) / 100);
  const overheadWw = directWw * (Number(opWw.overhead_ticketing_pct_of_direct_opex ?? 8) / 100);
  const infraMaint = (totalInfraReplacement * mPctInf) / 12;

  const cashOpex = directSb + directWw + overheadSb + overheadWw + infraMaint;

  const residFactor = 1 - clamp(Number(inputs.residualPct ?? 10), 0, 50) / 100;
  const lifeScale = Math.max(1, Number(inputs.usefulLifeYears || 9)) / 9.0;
  const sbLife = 10.0 * lifeScale;
  const wwLife = 8.0 * lifeScale;

  const depVeh =
    (vehValLarge * residFactor) / sbLife / 12 +
    ((vehValGran + vehValHiAce + vehValMicro) * residFactor) / wwLife / 12;
  const depSup = (totalSupReplacement * residFactor) / 5.0 / 12;
  const depInf =
    ((infraPremiumVal + infraStandarVal) * residFactor) / 15.0 / 12 +
    (infraSederhanaVal * residFactor) / 10.0 / 12;
  const monthlyDepreciation = depVeh + depSup + depInf;

  const totalEconomicCost = cashOpex + monthlyDepreciation;

  const baseSbPax = baselinePax?.sbPax ?? 579766;
  const baseWwPax = baselinePax?.wwPax ?? 252681;
  const baseTotPax = Math.max(1, baseSbPax + baseWwPax);
  const growthMult = (1 + Number(inputs.ridershipGrowthPct ?? 0) / 100) * ridMult;
  const scenarioSbPax = baseSbPax * growthMult;
  const scenarioWwPax = baseWwPax * growthMult;
  const scenarioPax = scenarioSbPax + scenarioWwPax;

  const baseFareSb = Number(baseParams.effective_fare_sb_idr ?? fareSbObj.effective_fare_idr ?? 3850);
  const baseFareWw = Number(baseParams.effective_fare_ww_idr ?? fareWwObj.effective_fare_idr ?? 3750);
  const baseWeightedFare = (baseSbPax * baseFareSb + baseWwPax * baseFareWw) / baseTotPax;
  const fareScale =
    (inputs.effectiveFareIdr === Math.round(baseWeightedFare)
      ? 1
      : baseWeightedFare > 0
      ? inputs.effectiveFareIdr / baseWeightedFare
      : 1) * fareMultOverride;

  const fareRevenue =
    scenarioSbPax * baseFareSb * fareScale + scenarioWwPax * baseFareWw * fareScale;
  const cashFundingGap = cashOpex - fareRevenue;
  const economicFundingGap = totalEconomicCost - fareRevenue;
  const fareboxRecoveryPct = cashOpex > 0 ? (fareRevenue / cashOpex) * 100 : 0;
  const costPerPax = scenarioPax > 0 ? cashOpex / scenarioPax : 0;

  const additionalCapex =
    inputs.addLargeBus * inputs.priceLargeBus +
    inputs.addGranMax * inputs.priceGranMax +
    inputs.addHiAce * inputs.priceHiAce +
    inputs.addMicrobus * inputs.priceMicrobus +
    (inputs.addLargeBus + inputs.addGranMax + inputs.addHiAce + inputs.addMicrobus) *
      supPricePerVeh +
    inputs.addHalteStandar * inputs.priceHalteStandar +
    inputs.addHaltePremium * inputs.priceHaltePremium;

  const lifecycleMonths = Math.max(1, Number(inputs.usefulLifeYears || 9)) * 12;
  const estimatedLifecycleCost =
    totalReplacementValue * residFactor + cashOpex * lifecycleMonths;

  return {
    totalFleet,
    activeFleet: activeSb + activeWw,
    totalTrips: totalTripsSb + totalTripsWw,
    vehicleKm: vkmSb + vkmWw,
    additionalCapex,
    cashOpex,
    monthlyDepreciation,
    totalEconomicCost,
    passengers: scenarioPax,
    fareRevenue,
    cashFundingGap,
    economicFundingGap,
    costPerPax,
    fareboxRecoveryPct,
    totalReplacementValue,
    estimatedLifecycleCost,
    fuelCost,
    crewCost,
    maintCost,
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
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-sm text-xs max-w-[290px]">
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
    const baseGap = scenarioState.cashFundingGap;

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
        const lowDeltaGap = d.lowSim.cashFundingGap - baseGap;
        const highDeltaGap = d.highSim.cashFundingGap - baseGap;
        return {
          driver: d.driver,
          lowLabel: d.lowLabel,
          highLabel: d.highLabel,
          lowGap: d.lowSim.cashFundingGap,
          highGap: d.highSim.cashFundingGap,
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
  }, [spti, inputs, presetKey, baselinePax, scenarioState.cashFundingGap]);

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
      id: 'additional_capex',
      label: 'Additional CAPEX (Investasi Baru)',
      base: baselineState.additionalCapex,
      scen: scenarioState.additionalCapex,
      diff: scenarioState.additionalCapex - baselineState.additionalCapex,
      fmt: (v) => formatIdrFull(v),
    },
    {
      id: 'new_fleet_inventory',
      label: 'New Fleet Inventory (Unit)',
      base: baselineState.totalFleet,
      scen: scenarioState.totalFleet,
      diff: scenarioState.totalFleet - baselineState.totalFleet,
      fmt: (v) => `${formatInt(v)} unit`,
    },
    {
      id: 'additional_opex',
      label: 'Monthly Cash OPEX',
      base: baselineState.cashOpex,
      scen: scenarioState.cashOpex,
      diff: scenarioState.cashOpex - baselineState.cashOpex,
      fmt: (v) => formatIdrFull(v),
    },
    {
      id: 'additional_depreciation',
      label: 'Monthly Depreciation (Non-Cash)',
      base: baselineState.monthlyDepreciation,
      scen: scenarioState.monthlyDepreciation,
      diff: scenarioState.monthlyDepreciation - baselineState.monthlyDepreciation,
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
      label: 'Monthly Fare Revenue',
      base: baselineState.fareRevenue,
      scen: scenarioState.fareRevenue,
      diff: scenarioState.fareRevenue - baselineState.fareRevenue,
      fmt: (v) => formatIdrFull(v),
    },
    {
      id: 'scenario_funding_gap',
      label: 'Monthly Cash Funding Gap',
      base: baselineState.cashFundingGap,
      scen: scenarioState.cashFundingGap,
      diff: scenarioState.cashFundingGap - baselineState.cashFundingGap,
      fmt: (v) => formatIdrFull(v),
    },
    {
      id: 'scenario_cost_per_pax',
      label: 'Cash Cost per Passenger',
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
    {
      id: 'est_asset_replacement',
      label: 'Estimated Asset Replacement Value',
      base: baselineState.totalReplacementValue,
      scen: scenarioState.totalReplacementValue,
      diff: scenarioState.totalReplacementValue - baselineState.totalReplacementValue,
      fmt: (v) => formatIdrCompact(v),
    },
    {
      id: 'est_lifecycle_cost',
      label: `Estimated Lifecycle Cost (${inputs.usefulLifeYears} thn TCO)`,
      base: baselineState.estimatedLifecycleCost,
      scen: scenarioState.estimatedLifecycleCost,
      diff: scenarioState.estimatedLifecycleCost - baselineState.estimatedLifecycleCost,
      fmt: (v) => formatIdrCompact(v),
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
      data_status: 'ESTIMATED',
    }));
    downloadCsvRows(
      rows,
      ['indicator', 'baseline_value', 'scenario_value', 'difference', 'preset', 'baseline_period', 'data_status'],
      `spti_scenario_comparison_${presetKey}.csv`
    );
  };

  const handleExportJson = () => {
    downloadJsonPayload(
      {
        exported_at_iso: new Date().toISOString(),
        preset: presetKey,
        baseline_period: baselinePax.label,
        data_status: 'ESTIMATED',
        inputs,
        baseline: baselineState,
        scenario: scenarioState,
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

  const opexDiff = scenarioState.cashOpex - baselineState.cashOpex;
  const gapDiff = scenarioState.cashFundingGap - baselineState.cashFundingGap;

  return (
    <div className="space-y-6">
      {/* Header Controls, Presets & Export */}
      <section className="spti-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Calculator size={20} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h2 className="text-base sm:text-lg font-bold text-[#172B46]">
                Simulator Keputusan Armada, Tarif, & Biaya Operasional
              </h2>
              <DataStatusBadge status="ESTIMATED" compact />
            </div>
            <p className="text-xs text-[#475569]">
              Simulasi deterministik berbasis klien menggunakan parameter {baselinePax.label} (Suroboyo Bus & WiraWiri Suroboyo).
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
            label="Additional CAPEX"
            value={formatIdrCompact(scenarioState.additionalCapex)}
            subValue={`Total replacement: ${formatIdrCompact(scenarioState.totalReplacementValue)}`}
            dataStatus="ESTIMATED"
            variant="compact"
            accentColor="#172B46"
          />
          <SptiKpiCard
            label="New Fleet Inventory"
            value={`${formatInt(scenarioState.totalFleet)} unit`}
            subValue={`+${formatInt(scenarioState.totalFleet - baselineState.totalFleet)} unit | Aktif: ${formatInt(scenarioState.activeFleet)}`}
            dataStatus="ESTIMATED"
            variant="compact"
            accentColor="#315B91"
          />
          <SptiKpiCard
            label="Additional Monthly Cash OPEX"
            value={`${opexDiff >= 0 ? '+' : ''}${formatIdrCompact(opexDiff)}`}
            subValue={`Total OPEX: ${formatIdrCompact(scenarioState.cashOpex)}`}
            dataStatus="ESTIMATED"
            variant="compact"
            accentColor={opexDiff > 0 ? '#C65353' : '#15978C'}
          />
          <SptiKpiCard
            label="Scenario Farebox Recovery"
            value={formatPct(scenarioState.fareboxRecoveryPct, 2)}
            subValue={`Baseline: ${formatPct(baselineState.fareboxRecoveryPct, 2)}`}
            dataStatus="ESTIMATED"
            variant="compact"
            accentColor="#15978C"
          />
          <SptiKpiCard
            label="Scenario Cash Funding Gap"
            value={formatIdrCompact(scenarioState.cashFundingGap)}
            subValue={`Selisih: ${gapDiff >= 0 ? '+' : ''}${formatIdrCompact(gapDiff)}`}
            dataStatus="ESTIMATED"
            variant="compact"
            accentColor="#C65353"
          />
        </div>
      </section>

      {/* Interactive Sliders & Inputs (3 Columns) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Column 1: Fleet & Halte Additions */}
        <div className="spti-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
            <div className="flex items-center gap-2">
              <Sliders size={17} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172B46]">1. Ekspansi Armada & Halte</h3>
            </div>
            <DataStatusBadge status="ESTIMATED" compact />
          </div>

          <InputControlRow
            label="+ Suroboyo Bus (Large Bus)"
            value={inputs.addLargeBus}
            onChange={(v) => updateInput('addLargeBus', clamp(Math.round(v), 0, 100))}
            min={0}
            max={100}
            unit=" unit"
            helper="Baseline: 65 unit Large Bus"
          />
          <InputControlRow
            label="+ Daihatsu Gran Max"
            value={inputs.addGranMax}
            onChange={(v) => updateInput('addGranMax', clamp(Math.round(v), 0, 150))}
            min={0}
            max={150}
            unit=" unit"
            helper="Baseline: 89 unit WiraWiri"
          />
          <InputControlRow
            label="+ Toyota HiAce"
            value={inputs.addHiAce}
            onChange={(v) => updateInput('addHiAce', clamp(Math.round(v), 0, 80))}
            min={0}
            max={80}
            unit=" unit"
            helper="Baseline: 18 unit WiraWiri"
          />
          <InputControlRow
            label="+ Microbus"
            value={inputs.addMicrobus}
            onChange={(v) => updateInput('addMicrobus', clamp(Math.round(v), 0, 80))}
            min={0}
            max={80}
            unit=" unit"
            helper="Baseline: 19 unit WiraWiri"
          />
          <InputControlRow
            label="+ Halte Standar Bershelter"
            value={inputs.addHalteStandar}
            onChange={(v) => updateInput('addHalteStandar', clamp(Math.round(v), 0, 200))}
            min={0}
            max={200}
            unit=" halte"
            helper="Baseline audit OSM: 183 situs"
          />
          <InputControlRow
            label="+ Halte Premium / Terminal"
            value={inputs.addHaltePremium}
            onChange={(v) => updateInput('addHaltePremium', clamp(Math.round(v), 0, 40))}
            min={0}
            max={40}
            unit=" halte"
            helper="Baseline audit OSM: 18 situs"
          />
        </div>

        {/* Column 2: Unit Prices & Asset Lifecycle */}
        <div className="spti-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
            <div className="flex items-center gap-2">
              <Coins size={17} weight="bold" className="text-[#D09B4E]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172B46]">2. Harga Satuan & Umur Ekonomis</h3>
            </div>
            <DataStatusBadge status="ESTIMATED" compact />
          </div>

          <InputControlRow
            label="Harga Suroboyo Bus"
            value={inputs.priceLargeBus}
            onChange={(v) => updateInput('priceLargeBus', clamp(v, 1000000000, 3500000000))}
            min={1000000000}
            max={3500000000}
            step={50000000}
            isCurrency
          />
          <InputControlRow
            label="Harga Daihatsu Gran Max"
            value={inputs.priceGranMax}
            onChange={(v) => updateInput('priceGranMax', clamp(v, 150000000, 450000000))}
            min={150000000}
            max={450000000}
            step={10000000}
            isCurrency
          />
          <InputControlRow
            label="Harga Toyota HiAce"
            value={inputs.priceHiAce}
            onChange={(v) => updateInput('priceHiAce', clamp(v, 400000000, 1000000000))}
            min={400000000}
            max={1000000000}
            step={25000000}
            isCurrency
          />
          <InputControlRow
            label="Harga Microbus"
            value={inputs.priceMicrobus}
            onChange={(v) => updateInput('priceMicrobus', clamp(v, 500000000, 1500000000))}
            min={500000000}
            max={1500000000}
            step={25000000}
            isCurrency
          />
          <InputControlRow
            label="Harga Halte Standar"
            value={inputs.priceHalteStandar}
            onChange={(v) => updateInput('priceHalteStandar', clamp(v, 25000000, 150000000))}
            min={25000000}
            max={150000000}
            step={5000000}
            isCurrency
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <InputControlRow
              label="Useful Life Kendaraan (thn)"
              value={inputs.usefulLifeYears}
              onChange={(v) => updateInput('usefulLifeYears', clamp(v, 5, 15))}
              min={5}
              max={15}
              step={1}
              unit=" thn"
            />
            <InputControlRow
              label="Nilai Residu (%)"
              value={inputs.residualPct}
              onChange={(v) => updateInput('residualPct', clamp(v, 0, 30))}
              min={0}
              max={30}
              step={1}
              unit="%"
            />
          </div>
        </div>

        {/* Column 3: Operations, Cost, Tariff & Independent Ridership Assumption */}
        <div className="spti-card p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-2.5">
            <div className="flex items-center gap-2">
              <Info size={17} weight="bold" className="text-[#15978C]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172B46]">3. Operasi, Tarif, & Permintaan</h3>
            </div>
            <DataStatusBadge status="ESTIMATED" compact />
          </div>

          <InputControlRow
            label="Fleet Availability (%)"
            value={inputs.availabilityPct}
            onChange={(v) => updateInput('availabilityPct', clamp(v, 55, 98))}
            min={55}
            max={98}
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
          <InputControlRow
            label="Harga Solar / BBM (Rp/L)"
            value={inputs.fuelPriceSolar}
            onChange={(v) => updateInput('fuelPriceSolar', clamp(v, 5000, 18000))}
            min={5000}
            max={18000}
            step={250}
            isCurrency
          />
          <InputControlRow
            label="Faktor Biaya Crew & Maint (%)"
            value={inputs.crewMaintFactorPct}
            onChange={(v) => updateInput('crewMaintFactorPct', clamp(v, 70, 150))}
            min={70}
            max={150}
            step={5}
            unit="%"
          />
          <InputControlRow
            label="Tarif Efektif (Rp)"
            value={inputs.effectiveFareIdr}
            onChange={(v) => updateInput('effectiveFareIdr', clamp(v, 2000, 7500))}
            min={2000}
            max={7500}
            step={100}
            isCurrency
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

      {/* Baseline vs Scenario vs Difference Table (All 11 Required Indicators) */}
      <section className="spti-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
              Perbandingan Baseline vs Skenario Simulasi (11 Indikator Kunci)
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Baseline memakai {baselinePax.label} pada preset {presetKey.toUpperCase()}. Funding Gap merupakan selisih kas atau biaya ekonomi simulasi dan bukan laporan realisasi APBD.
            </p>
          </div>
          <DataStatusBadge status="ESTIMATED" />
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
              Analisis Sensitivitas 6 Penggerak Utama terhadap Monthly Cash Funding Gap
            </h3>
            <p className="text-xs text-[#475569] mt-0.5">
              Mengukur deviasi Cash Funding Gap bulanan (Rp juta) dari kondisi skenario saat ini ketika setiap variabel digeser secara terpisah (ceteris paribus).
            </p>
          </div>
          <DataStatusBadge status="ESTIMATED" />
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
              <Bar dataKey="lowDeltaM" name="Dampak Skenario Bawah (Rp jt)" fill="#15978C" radius={[3, 3, 3, 3]}>
                {sensitivityRows.map((entry) => (
                  <Cell
                    key={`low-${entry.driver}`}
                    fill={entry.lowDeltaM <= 0 ? '#15978C' : '#C65353'}
                  />
                ))}
              </Bar>
              <Bar dataKey="highDeltaM" name="Dampak Skenario Atas (Rp jt)" fill="#C65353" radius={[3, 3, 3, 3]}>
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
