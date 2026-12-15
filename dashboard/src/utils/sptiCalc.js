import {
  formatDec,
  formatIdrCompact,
  formatInt,
  formatPct,
  formatYearMonthLabel,
} from './sptiFormatters.js';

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
      standby_fleet: 0,
      maintenance_fleet: 0,
      total_trips: 0,
      vehicle_km: 0,
      fuel_liters: 0,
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

    const pax = Number(f.actual_passengers || 0);
    existing.passengers += pax;
    if (f.service_name === 'Suroboyo Bus') existing.suroboyo_bus_passengers += pax;
    if (f.service_name === 'WiraWiri Suroboyo') existing.wirawiri_passengers += pax;

    existing.total_fleet += Number(f.total_fleet || op?.total_fleet || 0);
    existing.active_fleet += Number(f.active_fleet || op?.active_fleet || 0);
    existing.standby_fleet += Number(op?.standby_fleet || 0);
    existing.maintenance_fleet += Number(op?.maintenance_fleet || 0);
    existing.total_trips += Number(f.total_trips || op?.total_trips || 0);
    existing.vehicle_km += Number(f.vehicle_km || op?.vehicle_km || 0);
    existing.fuel_liters += Number(op?.fuel_liters || 0);

    existing.fare_revenue_idr += Number(f.fare_revenue_idr || 0);
    existing.fuel_cost_idr += Number(f.fuel_cost_idr || 0);
    existing.driver_crew_cost_idr += Number(f.driver_crew_cost_idr || 0);
    existing.maintenance_cost_idr += Number(f.maintenance_cost_idr || 0);
    existing.insurance_admin_clean_idr += Number(f.insurance_admin_clean_idr || 0);
    existing.overhead_ticketing_idr += Number(f.overhead_ticketing_idr || 0);
    existing.infra_maint_idr += Number(f.infra_maint_idr || 0);
    existing.cash_opex_idr += Number(f.cash_opex_idr || 0);
    existing.depreciation_idr += Number(f.depreciation_idr || 0);
    existing.total_economic_cost_idr += Number(f.total_economic_cost_idr || 0);
    existing.cash_funding_gap_idr += Number(f.cash_funding_gap_idr || 0);
    existing.economic_funding_gap_idr += Number(f.economic_funding_gap_idr || 0);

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
        availability_pct: m.total_fleet > 0 ? (m.active_fleet / m.total_fleet) * 100 : 0,
        pax_per_trip: trips > 0 ? pax / trips : 0,
        pax_per_vehicle_day: activeVehDays > 0 ? pax / activeVehDays : 0,
        farebox_recovery_pct:
          m.cash_opex_idr > 0 ? (m.fare_revenue_idr / m.cash_opex_idr) * 100 : 0,
        opex_per_pax_idr: pax > 0 ? m.cash_opex_idr / pax : 0,
        economic_cost_per_pax_idr: pax > 0 ? m.total_economic_cost_idr / pax : 0,
        revenue_per_pax_idr: pax > 0 ? m.fare_revenue_idr / pax : 0,
        funding_gap_per_pax_idr: pax > 0 ? m.cash_funding_gap_idr / pax : 0,
        cost_per_vkm_idr: m.vehicle_km > 0 ? m.cash_opex_idr / m.vehicle_km : 0,
        revenue_per_vkm_idr: m.vehicle_km > 0 ? m.fare_revenue_idr / m.vehicle_km : 0,
        cost_per_trip_idr: trips > 0 ? m.cash_opex_idr / trips : 0,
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

export function getScenarioKeySuffix(scenario) {
  if (scenario === 'low') return 'low_idr';
  if (scenario === 'high') return 'high_idr';
  return 'base_idr';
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

export function generateDynamicInsights(spti, filters, monthlyAgg, ridershipSeries) {
  const insights = [];
  const latestAgg = monthlyAgg.length > 0 ? monthlyAgg[monthlyAgg.length - 1] : null;
  const latestRidership =
    ridershipSeries.length > 0 ? ridershipSeries[ridershipSeries.length - 1] : null;
  const isActualOnly = filters?.dataMode === 'actual_only';
  const scenarioLabel = (filters?.scenario || 'base').toUpperCase();

  if (latestRidership) {
    const { momPct, yoyPct } = computeGrowthRates(ridershipSeries, latestRidership.year_month);
    const totalFilteredPax = ridershipSeries.reduce(
      (acc, r) => acc + Number(r.selected_passengers || 0),
      0
    );
    const avgMonthlyPax = totalFilteredPax / Math.max(1, ridershipSeries.length);
    const ymLabel = formatYearMonthLabel(latestRidership.year_month);

    const sbShare =
      latestRidership.total_passengers > 0 && latestRidership.suroboyo_bus_passengers !== null
        ? (latestRidership.suroboyo_bus_passengers / latestRidership.total_passengers) * 100
        : null;

    insights.push({
      id: 'insight-ridership',
      category: 'Permintaan Penumpang',
      data_status: 'ACTUAL',
      title: `Volume Penumpang Periode ${ymLabel}`,
      observation: `Pada ${ymLabel}, tercatat ${formatInt(latestRidership.selected_passengers)} passenger boardings (rata-rata periode terpilih ${formatInt(avgMonthlyPax)}/bulan across ${ridershipSeries.length} bulan observasi).${
        yoyPct !== null ? ` Pertumbuhan YoY mencapai ${formatPct(yoyPct, 2, true)}.` : ''
      }${momPct !== null ? ` Perubahan MoM sebesar ${formatPct(momPct, 2, true)}.` : ''}`,
      interpretation:
        sbShare !== null && resolveEffectiveService(filters) === 'Semua'
          ? `Suroboyo Bus menyumbang ${formatDec(sbShare, 1)}% dari total boardings bulan terakhir, sementara WiraWiri berperan sebagai pengumpan pada ${latestRidership.observed_corridors_ww || 12} koridor aktif.`
          : `Tren boardings mencerminkan utilisasi layanan pada segmen filter aktif tanpa pengisian data sintetis pada bulan non-operasional.`,
      follow_up:
        yoyPct !== null && yoyPct > 10
          ? 'Evaluasi kecukupan headway jam sibuk pada koridor berpermintaan tinggi dan pertahankan keandalan jadwal feeder.'
          : 'Pantau tren musiman 3 bulan terakhir terhadap baseline tahun sebelumnya sebelum penyesuaian kapasitas.',
      limitation:
        'Data ridership resmi mengukur jumlah naik kendaraan (boardings), bukan individu unik, dan belum tersedia pada level kecamatan.',
    });
  }

  if (!isActualOnly && latestAgg) {
    const costLines = [
      { name: 'Kru & Pengemudi', value: latestAgg.driver_crew_cost_idr },
      { name: 'Bahan Bakar (BBM)', value: latestAgg.fuel_cost_idr },
      { name: 'Pemeliharaan Armada', value: latestAgg.maintenance_cost_idr },
      { name: 'Asuransi, Kebersihan & Admin', value: latestAgg.insurance_admin_clean_idr },
      { name: 'Overhead & Ticketing', value: latestAgg.overhead_ticketing_idr },
      { name: 'Pemeliharaan Halte', value: latestAgg.infra_maint_idr },
    ].sort((a, b) => b.value - a.value);

    const topDriver = costLines[0];
    const topDriverPct =
      latestAgg.cash_opex_idr > 0 ? (topDriver.value / latestAgg.cash_opex_idr) * 100 : 0;

    insights.push({
      id: 'insight-financial',
      category: 'Keberlanjutan Finansial',
      data_status: 'ESTIMATED',
      title: `Struktur Biaya & Recovery (${scenarioLabel})`,
      observation: `Pada ${formatYearMonthLabel(latestAgg.year_month)}, estimasi pendapatan tiket ${formatIdrCompact(latestAgg.fare_revenue_idr)} menutup ${formatDec(latestAgg.farebox_recovery_pct, 2)}% dari Cash OPEX (${formatIdrCompact(latestAgg.cash_opex_idr)}), menyisakan Cash Funding Gap sebesar ${formatIdrCompact(latestAgg.cash_funding_gap_idr)}.`,
      interpretation: `Komponen biaya terbesar adalah ${topDriver.name} (${formatDec(topDriverPct, 1)}% dari Cash OPEX, atau ${formatIdrCompact(topDriver.value)}). Biaya kas per penumpang berada di ${formatIdrCompact(latestAgg.opex_per_pax_idr)}.`,
      follow_up:
        latestAgg.farebox_recovery_pct < 70
          ? 'Gunakan Scenario Analysis untuk menguji sensitivitas tarif efektif, efisiensi BBM, dan pertumbuhan penumpang terhadap Cash Funding Gap.'
          : 'Pertahankan rasio pemulihan di atas 70% sambil memantau beban pemeliharaan seiring usia armada.',
      limitation:
        'Angka pendapatan, OPEX, dan funding gap merupakan simulasi berbasis Estimation Registry (EST_003-EST_008), bukan laporan realisasi APBD resmi.',
    });

    insights.push({
      id: 'insight-operational',
      category: 'Produktivitas Operasional',
      data_status: 'ESTIMATED',
      title: `Utilisasi Armada & Produktivitas`,
      observation: `Dengan ${formatInt(latestAgg.active_fleet)} unit beroperasi dari ${formatInt(latestAgg.total_fleet)} unit terdaftar (availability ${formatDec(latestAgg.availability_pct, 1)}%), tercatat ${formatDec(latestAgg.pax_per_vehicle_day, 1)} pax/armada/hari dan ${formatDec(latestAgg.pax_per_trip, 1)} pax/rit.`,
      interpretation:
        latestAgg.pax_per_vehicle_day < 150
          ? 'Produktivitas rata-rata per kendaraan menunjukkan adanya ruang peningkatan okupansi pada jam luar sibuk atau optimalisasi ritase.'
          : 'Tingkat okupansi per armada berada pada zona produktif untuk layanan perkotaan terintegrasi.',
      follow_up:
        'Bandingkan rasio pax/trip antar layanan di halaman Operational Performance untuk menyeimbangkan alokasi unit cadangan.',
      limitation:
        'Utilisasi armada, jarak ritase, dan konsumsi BBM berasal dari parameter asumsi skenario, bukan telemetri GPS real-time.',
    });
  }

  const districts = Array.isArray(spti?.surabaya_districts) ? spti.surabaya_districts : [];
  if (districts.length > 0) {
    const sortedGap = [...districts].sort(
      (a, b) => Number(b.surabaya_gap_index || 0) - Number(a.surabaya_gap_index || 0)
    );
    const topDistrict = sortedGap[0];
    const summary = spti?.surabaya_summary || {};
    const assetSum = spti?.asset_register?.summary || {};

    insights.push({
      id: 'insight-spatial-asset',
      category: 'Spasial & Nilai Aset',
      data_status: isActualOnly ? 'DERIVED' : 'ESTIMATED',
      title: `Kesenjangan Kecamatan & Portofolio Aset Surabaya`,
      observation: `Dari ${districts.length} kecamatan Kota Surabaya, ${topDistrict.district} memiliki Surabaya Gap Index tertinggi (${topDistrict.surabaya_gap_index > 0 ? '+' : ''}${formatDec(topDistrict.surabaya_gap_index, 2)}, Demand ${formatDec(topDistrict.surabaya_demand_index, 1)} vs Supply ${formatDec(topDistrict.surabaya_supply_index, 1)}). Cakupan buffer 400m menjangkau ${formatDec(summary.pct_pop_400m, 2)}% populasi (${formatInt(summary.total_est_pop_400m)} jiwa).`,
      interpretation: isActualOnly
        ? 'Kepadatan permintaan penduduk terkonsentrasi di pusat dan timur laut kota sementara jangkauan fisik halte masih belum merata pada kecamatan pinggiran.'
        : `Total estimasi nilai penggantian aset ekosistem mencapai ${formatIdrCompact(assetSum.grand_total_replacement_base_idr)} (armada ${formatIdrCompact(assetSum.vehicle_replacement_base_idr)}, perangkat pendukung ${formatIdrCompact(assetSum.support_replacement_base_idr)}, infrastruktur halte ${formatIdrCompact(assetSum.infra_replacement_base_idr)}).`,
      follow_up: `Prioritaskan inspeksi jaringan di Kecamatan ${topDistrict.district} melalui halaman Geospatial Intelligence untuk mengevaluasi penambahan shelter atau ekstensi feeder.`,
      limitation:
        'Buffer 400m dihitung secara Euclidean (bukan jarak jaringan jalan kaki) dan kelengkapan atribut halte bergantung pada pemetaan OpenStreetMap.',
    });
  }

  return insights;
}
