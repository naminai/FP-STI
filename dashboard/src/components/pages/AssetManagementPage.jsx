import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Bus,
  CaretDown,
  CaretUp,
  CaretUpDown,
  DownloadSimple,
  Info,
  MapPin,
  Package,
  Table,
} from '@phosphor-icons/react';
import { DataStatusBadge, SptiKpiCard } from '../SptiKpiCard.jsx';
import {
  downloadCsvRows,
  formatDec,
  formatInt,
  formatPct,
} from '../../utils/sptiFormatters.js';

const VEHICLE_COLORS = {
  'Large Bus': '#315B91',
  'Daihatsu Gran Max': '#15978C',
  'Toyota HiAce': '#D09B4E',
  Microbus: '#172B46',
};

const STOP_COLORS = {
  'Halte Premium / Terminal': '#172B46',
  'Halte Standar Bershelter': '#315B91',
  'Bus Stop Sederhana (Rambu)': '#15978C',
};

export default function AssetManagementPage({ spti, filters, onNavigatePage }) {
  const [groupFilter, setGroupFilter] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState('active_units');
  const [sortDir, setSortDir] = useState('desc');

  const fleetItems = useMemo(
    () => (Array.isArray(spti?.fleet_baseline?.items) ? spti.fleet_baseline.items : []),
    [spti]
  );

  const activeCorridorsObj = spti?.active_fleet_corridors || null;
  const activeCorridorsList = useMemo(
    () => (Array.isArray(activeCorridorsObj?.items) ? activeCorridorsObj.items : []),
    [activeCorridorsObj]
  );

  const stopSummary = spti?.stop_points_summary || null;
  const infraSummary = spti?.asset_register?.infrastructure_summary || null;

  const fleetSummary = useMemo(() => {
    const totalActive = activeCorridorsObj?.total_active ?? 180;
    const sbActive = activeCorridorsObj?.suroboyo_bus_active ?? 40;
    const wwActive = activeCorridorsObj?.wirawiri_active ?? 140;
    const sbRegistered = activeCorridorsObj?.suroboyo_bus_registered ?? 65;
    const sbReserve = activeCorridorsObj?.suroboyo_bus_standby_reserve ?? 25;
    const corridorsCount = activeCorridorsObj?.corridors_count ?? 17;

    const totalPhysicalStops = stopSummary?.total_physical_sites ?? infraSummary?.deduplicated_physical_sites ?? 765;
    const rawOsmPoints = stopSummary?.raw_osm_points ?? infraSummary?.raw_surabaya_bus_points ?? 1038;
    const premiumStops = stopSummary?.premium ?? 18;
    const standardStops = stopSummary?.standard ?? 183;
    const simpleStops = stopSummary?.simple ?? 564;
    const kaiStations = stopSummary?.railway_stations_context ?? infraSummary?.context_railway_stations ?? 10;
    const transJatimStops = infraSummary?.context_trans_jatim_stops ?? 37;

    return {
      totalActive,
      sbActive,
      wwActive,
      sbRegistered,
      sbReserve,
      corridorsCount,
      totalPhysicalStops,
      rawOsmPoints,
      premiumStops,
      standardStops,
      simpleStops,
      kaiStations,
      transJatimStops,
    };
  }, [activeCorridorsObj, stopSummary, infraSummary]);

  const vehicleCompositionData = useMemo(() => {
    const totalActiveAll =
      fleetItems.reduce((s, it) => s + Number(it.active_quantity_2026 ?? it.quantity ?? 0), 0) || 180;
    return fleetItems
      .filter((it) => !filters?.service || filters.service === 'Semua' || it.service_name === filters.service)
      .map((it) => {
        const activeQty = Number(it.active_quantity_2026 ?? it.quantity ?? 0);
        return {
          name: it.vehicle_type,
          service_name: it.service_name,
          active_qty: activeQty,
          registered_qty: Number(it.quantity || activeQty),
          share_pct: (activeQty / totalActiveAll) * 100,
          color: VEHICLE_COLORS[it.vehicle_type] || '#315B91',
        };
      });
  }, [fleetItems, filters?.service]);

  const stopAuditChartData = useMemo(() => {
    const byClass = Array.isArray(infraSummary?.by_class) ? infraSummary.by_class : [];
    if (byClass.length > 0) {
      return byClass
        .map((c) => ({
          asset_class: c.asset_class,
          site_count: Number(c.site_count || 0),
          raw_points_merged: Number(c.raw_points_merged || 0),
          color: STOP_COLORS[c.asset_class] || '#15978C',
        }))
        .sort((a, b) => b.site_count - a.site_count);
    }
    return [
      {
        asset_class: 'Bus Stop Sederhana (Rambu)',
        site_count: fleetSummary.simpleStops,
        raw_points_merged: 766,
        color: '#15978C',
      },
      {
        asset_class: 'Halte Standar Bershelter',
        site_count: fleetSummary.standardStops,
        raw_points_merged: 241,
        color: '#315B91',
      },
      {
        asset_class: 'Halte Premium / Terminal',
        site_count: fleetSummary.premiumStops,
        raw_points_merged: 31,
        color: '#172B46',
      },
    ];
  }, [infraSummary, fleetSummary]);

  const physicalRegisterRows = useMemo(() => {
    const rows = [];

    for (const it of fleetItems) {
      const activeQty = Number(it.active_quantity_2026 ?? it.quantity ?? 0);
      rows.push({
        category_id: it.category_id,
        asset_group: 'Armada Aktif',
        service_name: it.service_name,
        asset_class: it.asset_class,
        asset_name: it.vehicle_type,
        active_units: activeQty,
        registered_units: Number(it.quantity || activeQty),
        spec_detail: `${it.seat_capacity_est} kursi / ${it.crush_capacity_est} crush | ${it.fuel_type} (${formatDec(it.fuel_efficiency_km_per_liter_base, 1)} km/L)`,
        acquisition_period: it.acquisition_period,
        operational_status: it.operational_status,
        source_basis: it.source_basis,
        data_status: 'DERIVED',
      });
    }

    const rawAssets = Array.isArray(spti?.asset_register?.items) ? spti.asset_register.items : [];
    for (const a of rawAssets) {
      if (a.asset_group === 'Rolling Stock') continue;
      rows.push({
        category_id: a.category_id,
        asset_group: a.asset_group === 'Infrastructure' ? 'Titik Pemberhentian' : 'Perangkat Pendukung',
        service_name: a.service_name,
        asset_class: a.asset_class,
        asset_name: a.asset_name,
        active_units: Number(a.quantity || 0),
        registered_units: Number(a.quantity || 0),
        spec_detail:
          a.asset_group === 'Infrastructure'
            ? 'Lokasi fisik terdeduplikasi radius 35m (EPSG:32749)'
            : 'Perangkat GPS, CCTV, & E-Ticketing terpasang di armada',
        acquisition_period: a.acquisition_period,
        operational_status: a.operational_status,
        source_basis: a.source_basis,
        data_status: 'DERIVED',
      });
    }

    return rows;
  }, [fleetItems, spti]);

  const filteredTableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = physicalRegisterRows.filter((item) => {
      if (groupFilter !== 'Semua' && item.asset_group !== groupFilter) return false;
      if (filters?.service && filters.service !== 'Semua') {
        if (
          item.service_name === 'Suroboyo Bus' ||
          item.service_name === 'WiraWiri Suroboyo'
        ) {
          if (item.service_name !== filters.service) return false;
        }
      }
      if (filters?.vehicleType && filters.vehicleType !== 'Semua') {
        if (item.asset_group === 'Armada Aktif' && item.asset_name !== filters.vehicleType) {
          return false;
        }
      }
      if (q) {
        return (
          item.category_id.toLowerCase().includes(q) ||
          item.asset_name.toLowerCase().includes(q) ||
          item.asset_class.toLowerCase().includes(q) ||
          item.service_name.toLowerCase().includes(q)
        );
      }
      return true;
    });

    list.sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (typeof va === 'string' && typeof vb === 'string') {
        return sortDir === 'asc' ? va.localeCompare(vb, 'id') : vb.localeCompare(va, 'id');
      }
      const na = Number(va ?? 0);
      const nb = Number(vb ?? 0);
      return sortDir === 'asc' ? na - nb : nb - na;
    });
    return list;
  }, [physicalRegisterRows, groupFilter, filters?.service, filters?.vehicleType, searchQuery, sortKey, sortDir]);

  const handleSort = (key) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'category_id' || key === 'asset_name' ? 'asc' : 'desc');
    }
  };

  return (
    <div className="space-y-6">
      <section className="spti-card p-4 bg-[#EFF6FF]/60 border-[#BFDBFE] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-[#172B46] leading-relaxed">
          <Info size={18} weight="bold" className="text-[#315B91] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <span className="font-semibold">Inventaris Fisik Armada &amp; Titik Pemberhentian Kota Surabaya:</span>{' '}
            Modul ini memetakan inventaris fisik armada dan titik pemberhentian secara langsung: <span className="font-semibold">180 unit armada aktif pada 17 koridor</span> (40 Suroboyo Bus dari 65 terdaftar + 140 WiraWiri) dan <span className="font-semibold">765 lokasi titik pemberhentian fisik</span> (hasil deduplikasi 35m dari 1.038 titik OSM), dengan konteks 10 stasiun KAI dan 37 halte Trans Jatim.
          </div>
        </div>
        <DataStatusBadge status="DERIVED" />
      </section>

      <section aria-label="KPI Inventaris Fisik Utama" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SptiKpiCard
          label="Inventaris Armada Aktif"
          value={`${formatInt(fleetSummary.totalActive)} unit`}
          subValue={`${fleetSummary.sbActive} Suroboyo Bus · ${fleetSummary.wwActive} WiraWiri (${fleetSummary.corridorsCount} Koridor)`}
          dataStatus="ACTUAL"
          accentColor="#172B46"
        />
        <SptiKpiCard
          label="Armada Suroboyo Bus"
          value={`${formatInt(fleetSummary.sbActive)} aktif`}
          subValue={`${formatInt(fleetSummary.sbRegistered)} terdaftar (${formatInt(fleetSummary.sbReserve)} cadangan/perawatan)`}
          dataStatus="ACTUAL"
          accentColor="#315B91"
        />
        <SptiKpiCard
          label="Armada WiraWiri Suroboyo"
          value={`${formatInt(fleetSummary.wwActive)} aktif`}
          subValue="99 Gran Max · 20 HiAce · 21 Microbus (13 Koridor)"
          dataStatus="ACTUAL"
          accentColor="#15978C"
        />
        <SptiKpiCard
          label="Titik Pemberhentian Fisik"
          value={`${formatInt(fleetSummary.totalPhysicalStops)} lokasi`}
          subValue={`Dari ${formatInt(fleetSummary.rawOsmPoints)} titik OSM (dedup 35m)`}
          dataStatus="DERIVED"
          accentColor="#D09B4E"
        />
      </section>

      <section aria-label="KPI Klasifikasi Titik Pemberhentian" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SptiKpiCard
          variant="compact"
          label="Halte Premium / Terminal"
          value={`${formatInt(fleetSummary.premiumStops)} lokasi`}
          subValue="Terminal & halte besar utama"
          dataStatus="DERIVED"
          accentColor="#172B46"
        />
        <SptiKpiCard
          variant="compact"
          label="Halte Standar Bershelter"
          value={`${formatInt(fleetSummary.standardStops)} lokasi`}
          subValue="Halte beratap dengan tempat duduk"
          dataStatus="DERIVED"
          accentColor="#315B91"
        />
        <SptiKpiCard
          variant="compact"
          label="Bus Stop Sederhana (Rambu)"
          value={`${formatInt(fleetSummary.simpleStops)} lokasi`}
          subValue="Rambu pemberhentian pinggir jalan"
          dataStatus="DERIVED"
          accentColor="#15978C"
        />
        <SptiKpiCard
          variant="compact"
          label="Konteks Stasiun KAI & Trans Jatim"
          value={`${formatInt(fleetSummary.kaiStations)} Stasiun KAI`}
          subValue={`Plus ${formatInt(fleetSummary.transJatimStops)} halte Trans Jatim (konteks)`}
          dataStatus="ACTUAL"
          accentColor="#475569"
        />
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 spti-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#172B46]">
                Distribusi Armada Aktif per Koridor (17 Koridor = 180 Unit)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                4 koridor Suroboyo Bus (40 unit) dan 13 koridor WiraWiri Suroboyo (140 unit).
              </p>
            </div>
            <DataStatusBadge status="ACTUAL" compact />
          </div>
          <div className="w-full h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeCorridorsList} margin={{ top: 10, right: 16, left: 4, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="corridor" tick={{ fontSize: 11, fill: '#172B46' }} interval={0} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={40} />
                <Tooltip
                  formatter={(val, _n, props) => [
                    `${formatInt(val)} unit aktif (${formatPct(props.payload.share_of_active_fleet_pct, 2)})`,
                    props.payload.route_name,
                  ]}
                />
                <Bar isAnimationActive={false} dataKey="active_units" name="Unit Aktif" radius={[4, 4, 0, 0]}>
                  {activeCorridorsList.map((entry) => (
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

        <div className="lg:col-span-5 spti-card p-5 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#172B46]">
                Komposisi Tipe Kendaraan Armada Aktif (180 Unit)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Large Bus (40), Gran Max (99), HiAce (20), dan Microbus (21).
              </p>
            </div>
            <DataStatusBadge status="DERIVED" compact />
          </div>
          <div className="w-full h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  isAnimationActive={false}
                  data={vehicleCompositionData}
                  dataKey="active_qty"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={62}
                  outerRadius={100}
                  paddingAngle={2}
                >
                  {vehicleCompositionData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val, name, props) => [
                    `${formatInt(val)} unit aktif (${formatPct(props.payload.share_pct, 1)})`,
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="spti-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Bus size={18} weight="bold" className="text-[#15978C]" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Audit Inventaris Titik Pemberhentian Surabaya (765 Lokasi Fisik dari 1.038 Titik OSM)
              </h3>
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Perbandingan titik OSM mentah (1.038 titik) terhadap lokasi fisik terdeduplikasi radius 35m EPSG:32749 (765 lokasi) dalam 31 kecamatan Kota Surabaya.
            </p>
          </div>
          <DataStatusBadge status="DERIVED" compact />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-8 w-full h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stopAuditChartData} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="asset_class" tick={{ fontSize: 11, fill: '#172B46' }} interval={0} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={48} />
                <Tooltip formatter={(val, name) => [`${formatInt(val)} titik`, name]} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar
                  isAnimationActive={false}
                  dataKey="raw_points_merged"
                  name="Titik OSM Mentah (1.038)"
                  fill="#CBD5E1"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                />
                <Bar
                  isAnimationActive={false}
                  dataKey="site_count"
                  name="Lokasi Fisik Terdeduplikasi (765)"
                  fill="#15978C"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-4 space-y-2.5 text-xs">
            <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#475569]">Rincian 765 Lokasi Fisik</div>
              <div className="font-bold text-[#172B46] font-mono-num mt-1">
                {formatInt(fleetSummary.premiumStops)} Premium · {formatInt(fleetSummary.standardStops)} Standar · {formatInt(fleetSummary.simpleStops)} Sederhana
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#475569]">Simpul Konteks Eksternal</div>
              <div className="font-bold text-[#172B46] font-mono-num mt-1">
                {formatInt(fleetSummary.kaiStations)} Stasiun KAI + {formatInt(fleetSummary.transJatimStops)} Halte Trans Jatim
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-between gap-2">
              <div>
                <div className="text-[#315B91] font-semibold">Peta Audit Titik Pemberhentian</div>
                <div className="text-[11px] text-[#475569]">Inspeksi sebaran per 31 kecamatan</div>
              </div>
              {onNavigatePage && (
                <button
                  type="button"
                  onClick={() => onNavigatePage('geospatial')}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#315B91] text-white text-[11px] font-semibold hover:bg-[#172B46] shrink-0"
                >
                  <MapPin size={12} weight="bold" />
                  <span>Buka Peta</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="spti-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Table size={18} weight="bold" className="text-[#315B91]" aria-hidden="true" />
              <h3 className="text-base font-bold text-[#172B46]">
                Register Inventaris Fisik Armada, Perangkat &amp; Titik Pemberhentian
              </h3>
              <DataStatusBadge status="DERIVED" compact />
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Daftar kategori inventaris fisik armada, perangkat pendukung, dan titik pemberhentian operasional.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-0.5">
              {['Semua', 'Armada Aktif', 'Perangkat Pendukung', 'Titik Pemberhentian'].map((grp) => (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setGroupFilter(grp)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors ${
                    groupFilter === grp
                      ? 'bg-[#172B46] text-white'
                      : 'text-[#475569] hover:text-[#172B46]'
                  }`}
                >
                  {grp}
                </button>
              ))}
            </div>

            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari kategori / item fisik..."
              aria-label="Cari kategori inventaris fisik"
              className="min-h-[36px] px-3 py-1 rounded-lg border border-[#E2E8F0] bg-white text-xs text-[#0F172A] w-44"
            />

            <button
              type="button"
              onClick={() =>
                downloadCsvRows(
                  filteredTableRows,
                  [
                    'category_id',
                    'asset_group',
                    'service_name',
                    'asset_class',
                    'asset_name',
                    'active_units',
                    'registered_units',
                    'spec_detail',
                    'acquisition_period',
                    'operational_status',
                    'source_basis',
                  ],
                  'spti_physical_fleet_stop_inventory.csv'
                )
              }
              className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#315B91] text-white text-xs font-semibold hover:bg-[#172B46] transition-colors"
            >
              <DownloadSimple size={14} weight="bold" aria-hidden="true" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0]">
              <tr>
                {[
                  { key: 'category_id', label: 'ID Kategori', align: 'left' },
                  { key: 'asset_group', label: 'Kelompok', align: 'left' },
                  { key: 'service_name', label: 'Layanan', align: 'left' },
                  { key: 'asset_name', label: 'Tipe / Item Fisik', align: 'left' },
                  { key: 'active_units', label: 'Unit Aktif / Lokasi', align: 'right' },
                  { key: 'registered_units', label: 'Terdaftar', align: 'right' },
                  { key: 'acquisition_period', label: 'Periode', align: 'left' },
                  { key: 'operational_status', label: 'Status Operasional', align: 'left' },
                ].map((col) => {
                  const isSorted = sortKey === col.key;
                  return (
                    <th key={col.key} className="p-0 font-semibold text-[#475569] whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className={`w-full min-h-[40px] px-2.5 py-2 inline-flex items-center gap-1 hover:text-[#172B46] hover:bg-[#F1F5F9] ${
                          col.align === 'right' ? 'justify-end' : 'justify-start'
                        }`}
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortDir === 'asc' ? (
                            <CaretUp size={12} weight="bold" className="text-[#315B91]" />
                          ) : (
                            <CaretDown size={12} weight="bold" className="text-[#315B91]" />
                          )
                        ) : (
                          <CaretUpDown size={12} className="text-[#94A3B8]" />
                        )}
                      </button>
                    </th>
                  );
                })}
                <th className="px-2.5 py-2 font-semibold text-[#475569] whitespace-nowrap">Spesifikasi Teknis</th>
                <th className="px-2.5 py-2 font-semibold text-[#475569] whitespace-nowrap">Basis Sumber</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] bg-white">
              {filteredTableRows.map((row) => (
                <tr key={row.category_id} className="hover:bg-[#F8FAFC]">
                  <td className="px-2.5 py-2.5 font-mono-num font-bold text-[#172B46] whitespace-nowrap">
                    {row.category_id}
                  </td>
                  <td className="px-2.5 py-2.5 whitespace-nowrap text-[#475569]">
                    {row.asset_group}
                  </td>
                  <td className="px-2.5 py-2.5 whitespace-nowrap text-[#475569]">
                    {row.service_name}
                  </td>
                  <td className="px-2.5 py-2.5 font-semibold text-[#172B46] whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Package size={13} className="text-[#315B91]" aria-hidden="true" />
                      <span>{row.asset_name}</span>
                    </div>
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono-num font-bold text-[#315B91]">
                    {formatInt(row.active_units)}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono-num text-[#475569]">
                    {formatInt(row.registered_units)}
                  </td>
                  <td className="px-2.5 py-2.5 whitespace-nowrap text-[#475569]">
                    {row.acquisition_period}
                  </td>
                  <td className="px-2.5 py-2.5 whitespace-nowrap text-[#15978C] font-medium">
                    {row.operational_status}
                  </td>
                  <td className="px-2.5 py-2.5 text-[#475569] min-w-[220px]">
                    {row.spec_detail}
                  </td>
                  <td className="px-2.5 py-2.5 text-[#475569] min-w-[200px]">
                    {row.source_basis}
                  </td>
                </tr>
              ))}
              {filteredTableRows.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-6 text-center text-xs text-[#475569]">
                    Tidak ada item inventaris fisik yang sesuai dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
