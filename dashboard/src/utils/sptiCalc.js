export const VEHICLE_CAPACITY_PAX = {
  'Large Bus': 60,
  'Daihatsu Gran Max': 11,
  'Toyota HiAce': 15,
  Microbus: 24,
};

export const TOTAL_ACTIVE_CAPACITY_PAX = 4293;

export function matchesYearFilter(yearNum, yearFilter) {
  if (!yearFilter || yearFilter === 'Semua') return true;
  if (yearFilter === '2018-2022') {
    return Number(yearNum) >= 2018 && Number(yearNum) <= 2022;
  }
  return String(yearNum) === String(yearFilter);
}

export function matchesMonthFilter(monthNum, monthFilter) {
  if (!monthFilter || monthFilter === 'Semua') return true;
  return String(monthNum).padStart(2, '0') === String(monthFilter).padStart(2, '0');
}

export function resolveEffectiveService(filters) {
  if (filters?.service && filters.service !== 'Semua') {
    return filters.service;
  }
  if (filters?.vehicleType === 'Large Bus') {
    return 'Suroboyo Bus';
  }
  if (
    filters?.vehicleType === 'Daihatsu Gran Max' ||
    filters?.vehicleType === 'Toyota HiAce' ||
    filters?.vehicleType === 'Microbus'
  ) {
    return 'WiraWiri Suroboyo';
  }
  return 'Semua';
}

export function getFilteredRidershipSeries(spti, filters) {
  const rows = Array.isArray(spti?.ridership_monthly) ? spti.ridership_monthly : [];
  const effectiveService = resolveEffectiveService(filters);

  return rows
    .filter(
      (r) =>
        matchesYearFilter(r.year, filters?.year) &&
        matchesMonthFilter(r.month_num, filters?.month)
    )
    .map((r) => {
      const sb = r.suroboyo_bus_passengers ?? null;
      const ww = r.wirawiri_passengers ?? null;
      let selectedPax = r.total_passengers ?? null;
      if (effectiveService === 'Suroboyo Bus') selectedPax = sb;
      else if (effectiveService === 'WiraWiri Suroboyo') selectedPax = ww;

      return {
        ...r,
        selected_passengers: selectedPax,
      };
    })
    .filter((r) => r.selected_passengers !== null && r.selected_passengers !== undefined);
}

export function filterOperationalMonthly(spti, filters) {
  const rows = Array.isArray(spti?.operational_monthly) ? spti.operational_monthly : [];
  const scenario = filters?.scenario || 'base';
  const effectiveService = resolveEffectiveService(filters);

  return rows.filter((r) => {
    if (r.scenario !== scenario) return false;
    if (!matchesYearFilter(r.year, filters?.year)) return false;
    if (!matchesMonthFilter(r.month_num, filters?.month)) return false;
    if (effectiveService !== 'Semua' && r.service_name !== effectiveService) return false;
    return true;
  });
}

export function filterFinancialMonthly(spti, filters) {
  const rows = Array.isArray(spti?.financial_monthly) ? spti.financial_monthly : [];
  const scenario = filters?.scenario || 'base';
  const effectiveService = resolveEffectiveService(filters);

  return rows.filter((r) => {
    if (r.scenario !== scenario) return false;
    if (!matchesYearFilter(r.year, filters?.year)) return false;
    if (!matchesMonthFilter(r.month_num, filters?.month)) return false;
    if (effectiveService !== 'Semua' && r.service_name !== effectiveService) return false;
    return true;
  });
}

export function aggregateMonthlyPerformance(finRows, opRows) {
  const opByKey = new Map();
  for (const r of opRows || []) {
    opByKey.set(`${r.year_month}__${r.service_name}`, r);
  }

  const byYm = new Map();
  for (const f of finRows || []) {
    const op = opByKey.get(`${f.year_month}__${f.service_name}`);
    const existing = byYm.get(f.year_month) || {
      year_month: f.year_month,
      year: f.year,
      month_num: f.month_num,
      calendar_days: op?.calendar_days || 30,
      passengers: 0,
      suroboyo_bus_passengers: 0,
      wirawiri_passengers: 0,
      total_fleet: 0,
      active_fleet: 0,
      corridors_active: 0,
      total_trips: 0,
      vehicle_km: 0,
      fuel_liters: 0,
      fare_revenue_idr: 0,
      fuel_cost_idr: 0,
      maintenance_cost_idr: 0,
      operating_cost_idr: 0,
      cash_opex_idr: 0,
      funding_gap_idr: 0,
      cash_funding_gap_idr: 0,
    };

    const pax = Number(f.actual_passengers || 0);
    existing.passengers += pax;
    if (f.service_name === 'Suroboyo Bus') existing.suroboyo_bus_passengers += pax;
    if (f.service_name === 'WiraWiri Suroboyo') existing.wirawiri_passengers += pax;

    existing.total_fleet += Number(f.total_fleet || op?.total_fleet || 0);
    existing.active_fleet += Number(f.active_fleet || op?.active_fleet || 0);
    existing.corridors_active += Number(op?.corridors_active || 0);
    existing.total_trips += Number(f.total_trips || op?.total_trips || 0);
    existing.vehicle_km += Number(f.vehicle_km || op?.vehicle_km || 0);
    existing.fuel_liters += Number(op?.fuel_liters || 0);

    const fuelCost = Number(f.fuel_cost_idr || 0);
    const maintCost = Number(f.maintenance_cost_idr || 0);
    const opCost = Number(f.operating_cost_idr ?? f.cash_opex_idr ?? (fuelCost + maintCost));
    const fareRev = Number(f.fare_revenue_idr || 0);
    const gapIdr = Number(f.funding_gap_idr ?? f.cash_funding_gap_idr ?? (opCost - fareRev));

    existing.fare_revenue_idr += fareRev;
    existing.fuel_cost_idr += fuelCost;
    existing.maintenance_cost_idr += maintCost;
    existing.operating_cost_idr += opCost;
    existing.cash_opex_idr += opCost;
    existing.funding_gap_idr += gapIdr;
    existing.cash_funding_gap_idr += gapIdr;

    byYm.set(f.year_month, existing);
  }

  return Array.from(byYm.values())
    .sort((a, b) => a.year_month.localeCompare(b.year_month))
    .map((m) => {
      const pax = m.passengers || 0;
      const trips = m.total_trips || 0;
      const activeVehDays = (m.active_fleet || 0) * (m.calendar_days || 30);
      return {
        ...m,
        pax_per_trip: trips > 0 ? pax / trips : 0,
        pax_per_vehicle_day: activeVehDays > 0 ? pax / activeVehDays : 0,
        farebox_recovery_pct:
          m.operating_cost_idr > 0 ? (m.fare_revenue_idr / m.operating_cost_idr) * 100 : 0,
        opex_per_pax_idr: pax > 0 ? m.operating_cost_idr / pax : 0,
        revenue_per_pax_idr: pax > 0 ? m.fare_revenue_idr / pax : 0,
        funding_gap_per_pax_idr: pax > 0 ? m.funding_gap_idr / pax : 0,
        cost_per_vkm_idr: m.vehicle_km > 0 ? m.operating_cost_idr / m.vehicle_km : 0,
        revenue_per_vkm_idr: m.vehicle_km > 0 ? m.fare_revenue_idr / m.vehicle_km : 0,
        cost_per_trip_idr: trips > 0 ? m.operating_cost_idr / trips : 0,
      };
    });
}

export function getFilteredFleetItems(spti, filters) {
  const items = Array.isArray(spti?.fleet_baseline?.items) ? spti.fleet_baseline.items : [];
  return items.filter((item) => {
    if (filters?.service && filters.service !== 'Semua' && item.service_name !== filters.service) {
      return false;
    }
    if (
      filters?.vehicleType &&
      filters.vehicleType !== 'Semua' &&
      item.vehicle_type !== filters.vehicleType
    ) {
      return false;
    }
    return true;
  });
}

export function computeGrowthRates(ridershipSeries, targetYm) {
  if (!Array.isArray(ridershipSeries) || ridershipSeries.length === 0) {
    return { momPct: null, yoyPct: null };
  }
  const idx = ridershipSeries.findIndex((r) => r.year_month === targetYm);
  if (idx === -1) return { momPct: null, yoyPct: null };
  const curr = ridershipSeries[idx];
  const prev = idx > 0 ? ridershipSeries[idx - 1] : null;
  const currVal = Number(curr.selected_passengers);

  let momPct = null;
  if (prev && Number(prev.selected_passengers) > 0) {
    momPct = ((currVal - Number(prev.selected_passengers)) / Number(prev.selected_passengers)) * 100;
  }

  const [y, m] = targetYm.split('-');
  const prevYearYm = `${Number(y) - 1}-${m}`;
  const yoyRow = ridershipSeries.find((r) => r.year_month === prevYearYm);
  let yoyPct = null;
  if (yoyRow && Number(yoyRow.selected_passengers) > 0) {
    yoyPct =
      ((currVal - Number(yoyRow.selected_passengers)) / Number(yoyRow.selected_passengers)) * 100;
  }

  return { momPct, yoyPct };
}

export function computeCapacityDrivenRidership({
  addLargeBus = 0,
  addGranMax = 0,
  addHiAce = 0,
  addMicrobus = 0,
  tripsPerDaySb = 10,
  tripsPerDayWw = 12,
  loadFactorPct = 55,
  operatingDays = 30,
  capacities = VEHICLE_CAPACITY_PAX,
} = {}) {
  const capLargeBus = Number(
    capacities['Large Bus'] ?? capacities.large_bus ?? VEHICLE_CAPACITY_PAX['Large Bus']
  );
  const capGranMax = Number(
    capacities['Daihatsu Gran Max'] ??
      capacities.gran_max ??
      VEHICLE_CAPACITY_PAX['Daihatsu Gran Max']
  );
  const capHiAce = Number(
    capacities['Toyota HiAce'] ?? capacities.hiace ?? VEHICLE_CAPACITY_PAX['Toyota HiAce']
  );
  const capMicrobus = Number(
    capacities.Microbus ?? capacities.microbus ?? VEHICLE_CAPACITY_PAX.Microbus
  );

  const addedSbCapacityPax = Math.max(0, Number(addLargeBus || 0)) * capLargeBus;
  const addedWwCapacityPax =
    Math.max(0, Number(addGranMax || 0)) * capGranMax +
    Math.max(0, Number(addHiAce || 0)) * capHiAce +
    Math.max(0, Number(addMicrobus || 0)) * capMicrobus;
  const addedCapacityPax = addedSbCapacityPax + addedWwCapacityPax;

  const lf = Math.max(0, Number(loadFactorPct || 0)) / 100;
  const days = Math.max(1, Number(operatingDays || 30));

  const additionalSbPax = Math.round(addedSbCapacityPax * Number(tripsPerDaySb || 10) * lf * days);
  const additionalWwPax = Math.round(addedWwCapacityPax * Number(tripsPerDayWw || 12) * lf * days);

  return {
    addedCapacityPax,
    additionalSbPax,
    additionalWwPax,
    additionalTotalPax: additionalSbPax + additionalWwPax,
  };
}

export function computeScenarioBudgetComparison({
  annualOperatingCostIdr = 0,
  procurementCapexIdr = 0,
  allocatedBudgetIdr = 0,
} = {}) {
  const totalRequiredIdr = Math.round(
    Number(annualOperatingCostIdr || 0) + Number(procurementCapexIdr || 0)
  );
  const allocated = Math.round(Number(allocatedBudgetIdr || 0));
  const diffIdr = allocated - totalRequiredIdr;
  const isOverBudget = totalRequiredIdr > allocated;

  return {
    totalRequiredIdr,
    allocatedBudgetIdr: allocated,
    diffIdr,
    isOverBudget,
    status: isOverBudget ? 'OVERBUDGET' : 'UNDERBUDGET',
  };
}
