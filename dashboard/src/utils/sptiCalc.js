import {
  formatDec,
  formatIdrCompact,
  formatIdrFull,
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
    existing.standby_fleet += Number(op?.standby_fleet || 0);
    existing.maintenance_fleet += Number(op?.maintenance_fleet || 0);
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
        availability_pct: m.total_fleet > 0 ? (m.active_fleet / m.total_fleet) * 100 : 0,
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
  const scenarioLabel = (filters?.scenario || 'base').toUpperCase();
  const budgetSummary = spti?.budget_allocation?.summary || {};
  const corridorsMeta = spti?.active_fleet_corridors || {};
  const stopsMeta = spti?.stop_points_summary || {};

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
      observation: `Pada ${ymLabel}, tercatat ${formatInt(latestRidership.selected_passengers)} passenger boardings (rata-rata periode terpilih ${formatInt(avgMonthlyPax)}/bulan pada ${ridershipSeries.length} bulan observasi).${
        yoyPct !== null ? ` Pertumbuhan YoY mencapai ${formatPct(yoyPct, 2, true)}.` : ''
      }${momPct !== null ? ` Perubahan MoM sebesar ${formatPct(momPct, 2, true)}.` : ''}`,
      interpretation:
        sbShare !== null && resolveEffectiveService(filters) === 'Semua'
          ? `Suroboyo Bus menyumbang ${formatDec(sbShare, 1)}% dari total boardings bulan terakhir, sementara WiraWiri berperan sebagai feeder pada koridor FD 02 s.d. FD 14 (catatan: ridership FD 14 tercatat N/A pada data sumber).`
          : `Tren boardings mencerminkan utilisasi layanan pada segmen filter aktif tanpa pengisian data sintetis pada bulan non-operasional.`,
      follow_up:
        yoyPct !== null && yoyPct > 10
          ? 'Evaluasi kecukupan headway jam sibuk pada koridor berpermintaan tinggi dan pertahankan keandalan jadwal feeder.'
          : 'Pantau tren musiman 3 bulan terakhir terhadap baseline tahun sebelumnya sebelum penyesuaian kapasitas.',
      limitation:
        'Data ridership resmi mengukur jumlah naik kendaraan (boardings), bukan individu unik, serta belum tersedia pada level kecamatan maupun koridor FD 14.',
    });
  }

  if (latestAgg) {
    const fuelPct =
      latestAgg.operating_cost_idr > 0
        ? (latestAgg.fuel_cost_idr / latestAgg.operating_cost_idr) * 100
        : 0;
    const maintPct =
      latestAgg.operating_cost_idr > 0
        ? (latestAgg.maintenance_cost_idr / latestAgg.operating_cost_idr) * 100
        : 0;
    const gap2027 = budgetSummary.gap_ideal_2027_idr || 282000000000;
    const fulfill2027 = budgetSummary.fulfillment_2027_pct || 57.27;

    insights.push({
      id: 'insight-financial',
      category: 'Keuangan Operasional & APBD',
      data_status: 'DERIVED',
      title: `Tarif Rp5.000/pax, Biaya BBM + Pemeliharaan & Gap Anggaran (${scenarioLabel})`,
      observation: `Pada ${formatYearMonthLabel(latestAgg.year_month)}, pendapatan tarif (${formatIdrCompact(latestAgg.fare_revenue_idr)} pada tarif efektif ${formatIdrFull(latestAgg.revenue_per_pax_idr)}/pax) menutup ${formatDec(latestAgg.farebox_recovery_pct, 2)}% dari biaya operasional subsidi BBM dan pemeliharaan (${formatIdrCompact(latestAgg.operating_cost_idr)}). Pada sisi APBD Pemkot Surabaya, rencana anggaran 2027 sebesar ${formatIdrCompact(budgetSummary.plan_2027_idr, 1)} (+${formatDec(budgetSummary.yoy_2027_pct, 1)}% dari 2026 sebesar ${formatIdrCompact(budgetSummary.year_2026_est_idr)}) baru memenuhi ${formatDec(fulfill2027, 2)}% kebutuhan ideal ${formatIdrCompact(budgetSummary.ideal_2027_idr, 0)} (gap ${formatIdrCompact(gap2027, 0)}/tahun).`,
      interpretation: `Struktur biaya subsidi langsung didominasi BBM (${formatDec(fuelPct, 1)}% atau ${formatIdrCompact(latestAgg.fuel_cost_idr)}) dan pemeliharaan armada (${formatDec(maintPct, 1)}% atau ${formatIdrCompact(latestAgg.maintenance_cost_idr)}), dengan biaya subsidi per penumpang ${formatIdrFull(latestAgg.opex_per_pax_idr)}. Selisih anggaran APBD tahunan terhadap kebutuhan ideal mencerminkan ruang ekspansi armada, layanan feeder, dan subsidi penuh non-BBM.`,
      follow_up:
        'Gunakan halaman Scenario Analysis untuk menguji dampak perubahan tarif efektif, harga BBM, dan penambahan armada aktif terhadap kesenjangan anggaran APBD 2026-2027.',
      limitation:
        'Operating Cost pada model ini mencakup biaya operasional subsidi langsung (BBM dan pemeliharaan armada) serta tidak menghitung gaji kru, overhead manajemen, maupun penyusutan aset.',
    });

    insights.push({
      id: 'insight-operational',
      category: 'Produktivitas 17 Koridor Aktif',
      data_status: 'DERIVED',
      title: `Utilisasi ${formatInt(corridorsMeta.total_active || 180)} Armada Aktif pada ${formatInt(corridorsMeta.corridors_count || 17)} Koridor`,
      observation: `Tercatat ${formatInt(latestAgg.active_fleet)} unit aktif beroperasi pada periode ${formatYearMonthLabel(latestAgg.year_month)} (komposisi target 2026: ${formatInt(corridorsMeta.suroboyo_bus_active || 40)} Suroboyo Bus pada 4 koridor R1/R2/R4/R5 dari ${formatInt(corridorsMeta.suroboyo_bus_registered || 65)} unit terdaftar, serta ${formatInt(corridorsMeta.wirawiri_active || 140)} WiraWiri pada 13 koridor FD 02-FD 14), menghasilkan ${formatDec(latestAgg.pax_per_vehicle_day, 1)} pax/armada/hari dan ${formatDec(latestAgg.pax_per_trip, 1)} pax/rit.`,
      interpretation:
        latestAgg.pax_per_vehicle_day < 150
          ? 'Produktivitas rata-rata antar koridor menunjukkan ketimpangan beban antara koridor trunk Suroboyo Bus dan koridor feeder WiraWiri pada jam luar sibuk.'
          : 'Tingkat okupansi per armada berada pada zona produktif untuk layanan perkotaan terintegrasi.',
      follow_up:
        'Evaluasi realokasi unit antar koridor FD 02-FD 14 pada halaman Operational Performance berdasarkan metrik pax/unit/hari.',
      limitation:
        'Ritase harian dan jarak tempuh per koridor diturunkan dari parameter jadwal operasional standar dan panjang rute GeoJSON, bukan telemetri GPS real-time.',
    });
  }

  const districts = Array.isArray(spti?.surabaya_districts) ? spti.surabaya_districts : [];
  if (districts.length > 0) {
    const sortedGap = [...districts].sort(
      (a, b) => Number(b.surabaya_gap_index || 0) - Number(a.surabaya_gap_index || 0)
    );
    const topDistrict = sortedGap[0];
    const summary = spti?.surabaya_summary || {};

    insights.push({
      id: 'insight-spatial-stops',
      category: 'Spasial & Titik Pemberhentian',
      data_status: 'DERIVED',
      title: `Cakupan 31 Kecamatan & ${formatInt(stopsMeta.total_physical_sites || 765)} Titik Pemberhentian`,
      observation: `Dari ${districts.length} kecamatan Kota Surabaya, Kecamatan ${topDistrict.district} memiliki Surabaya Gap Index tertinggi (${topDistrict.surabaya_gap_index > 0 ? '+' : ''}${formatDec(topDistrict.surabaya_gap_index, 2)}, Demand ${formatDec(topDistrict.surabaya_demand_index, 1)} vs Supply ${formatDec(topDistrict.surabaya_supply_index, 1)}). Cakupan buffer 400m menjangkau ${formatDec(summary.pct_pop_400m, 2)}% populasi (${formatInt(summary.total_est_pop_400m)} jiwa) melalui ${formatInt(stopsMeta.total_physical_sites || 765)} titik fisik hasil deduplikasi ${formatInt(stopsMeta.raw_osm_points || 1038)} titik OSM.`,
      interpretation: `Klasifikasi titik pemberhentian terdiri atas ${formatInt(stopsMeta.premium || 18)} Halte Premium, ${formatInt(stopsMeta.standard || 183)} Halte Standar Bershelter, dan ${formatInt(stopsMeta.simple || 564)} Bus Stop Sederhana, didukung ${formatInt(stopsMeta.railway_stations_context || 10)} stasiun KAI sebagai simpul integrasi antarmoda.`,
      follow_up: `Prioritaskan inspeksi jaringan di Kecamatan ${topDistrict.district} melalui halaman Geospatial Intelligence untuk mengevaluasi penambahan shelter atau ekstensi koridor feeder.`,
      limitation:
        'Buffer 400m dihitung secara Euclidean (bukan jarak jaringan jalan kaki) dan kelengkapan atribut halte bergantung pada pemetaan OpenStreetMap.',
    });
  }

  return insights;
}
