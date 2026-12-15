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
import { SptiKpiCard } from '../SptiKpiCard.jsx';
import {
  TOTAL_ACTIVE_CAPACITY_PAX,
  VEHICLE_CAPACITY_PAX,
} from '../../utils/sptiCalc.js';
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
  Terminal: '#172B46',
  'Halte Standar Bershelter': '#315B91',
  'Bus Stop Sederhana': '#15978C',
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
    const corridorsCount = activeCorridorsObj?.corridors_count ?? 17;

    let sbCapacityPax = 0;
    let wwCapacityPax = 0;
    for (const it of fleetItems) {
      const qty = Number(it.active_quantity_2026 ?? it.quantity ?? 0);
      const cap = Number(
        it.capacity_pax ?? it.crush_capacity_est ?? VEHICLE_CAPACITY_PAX[it.vehicle_type] ?? 0
      );
      if (it.service_name === 'Suroboyo Bus') {
        sbCapacityPax += qty * cap;
      } else {
        wwCapacityPax += qty * cap;
      }
    }
    const totalCapacityPax = sbCapacityPax + wwCapacityPax || TOTAL_ACTIVE_CAPACITY_PAX;
    if (sbCapacityPax === 0) sbCapacityPax = sbActive * VEHICLE_CAPACITY_PAX['Large Bus'];
    if (wwCapacityPax === 0) wwCapacityPax = totalCapacityPax - sbCapacityPax;

    const totalPhysicalStops = stopSummary?.total_physical_sites ?? infraSummary?.deduplicated_physical_sites ?? 765;
    const terminalStops = stopSummary?.terminal ?? 18;
    const standardStops = stopSummary?.standard_shelter ?? 77;
    const simpleStops = stopSummary?.simple_stop ?? 670;

    return {
      totalActive,
      sbActive,
      wwActive,
      corridorsCount,
      totalCapacityPax,
      sbCapacityPax,
      wwCapacityPax,
      totalPhysicalStops,
      terminalStops,
      standardStops,
      simpleStops,
    };
  }, [activeCorridorsObj, fleetItems, stopSummary, infraSummary]);

  const vehicleCompositionData = useMemo(() => {
    const totalActiveAll =
      fleetItems.reduce((s, it) => s + Number(it.active_quantity_2026 ?? it.quantity ?? 0), 0) || 180;
    const totalCapAll =
      fleetItems.reduce((s, it) => {
        const q = Number(it.active_quantity_2026 ?? it.quantity ?? 0);
        const cap = Number(
          it.capacity_pax ?? it.crush_capacity_est ?? VEHICLE_CAPACITY_PAX[it.vehicle_type] ?? 0
        );
        return s + q * cap;
      }, 0) || TOTAL_ACTIVE_CAPACITY_PAX;
    return fleetItems
      .filter((it) => !filters?.service || filters.service === 'Semua' || it.service_name === filters.service)
      .map((it) => {
        const activeQty = Number(it.active_quantity_2026 ?? it.quantity ?? 0);
        const capacityPerUnit = Number(
          it.capacity_pax ?? it.crush_capacity_est ?? VEHICLE_CAPACITY_PAX[it.vehicle_type] ?? 0
        );
        const totalCapacityPax = activeQty * capacityPerUnit;
        return {
          name: it.vehicle_type,
          service_name: it.service_name,
          active_qty: activeQty,
          capacity_per_unit: capacityPerUnit,
          total_capacity_pax: totalCapacityPax,
          share_pct: (activeQty / totalActiveAll) * 100,
          capacity_share_pct: (totalCapacityPax / totalCapAll) * 100,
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
          color: STOP_COLORS[c.asset_class] || '#15978C',
        }))
        .sort((a, b) => b.site_count - a.site_count);
    }
    return [
      {
        asset_class: 'Bus Stop Sederhana',
        site_count: fleetSummary.simpleStops,
        color: '#15978C',
      },
      {
        asset_class: 'Halte Standar Bershelter',
        site_count: fleetSummary.standardStops,
        color: '#315B91',
      },
      {
        asset_class: 'Terminal',
        site_count: fleetSummary.terminalStops,
        color: '#172B46',
      },
    ];
  }, [infraSummary, fleetSummary]);

  const physicalRegisterRows = useMemo(() => {
    const rows = [];

    for (const it of fleetItems) {
      const activeQty = Number(it.active_quantity_2026 ?? it.quantity ?? 0);
      const capPerUnit = Number(
        it.capacity_pax ?? it.crush_capacity_est ?? VEHICLE_CAPACITY_PAX[it.vehicle_type] ?? 0
      );
      const totalCapPax = activeQty * capPerUnit;
      const coverageNotes =
        it.service_name === 'Suroboyo Bus'
          ? `${formatInt(activeQty)} unit aktif di koridor R1, R2, R4, R5 (${formatInt(totalCapPax)} pax serentak)`
          : `${formatInt(activeQty)} unit aktif pada koridor WiraWiri FD 02 s.d. FD 14 (${formatInt(totalCapPax)} pax serentak)`;
      rows.push({
        category_id: it.category_id,
        service_name: it.service_name,
        vehicle_type: it.vehicle_type,
        asset_group: 'Armada Aktif',
        asset_name: `${it.vehicle_type} (${it.asset_class})`,
        active_units: activeQty,
        max_capacity_per_unit: capPerUnit,
        total_capacity_pax: totalCapPax,
        coverage_notes: coverageNotes,
      });
    }

    const rawAssets = Array.isArray(spti?.asset_register?.items) ? spti.asset_register.items : [];
    for (const a of rawAssets) {
      if (a.asset_group === 'Rolling Stock') continue;
      if (Number(a.quantity || 0) === 0 && a.category_id === 'INF_UNIDENTIFIED') continue;
      rows.push({
        category_id: a.category_id,
        service_name: a.service_name,
        vehicle_type: null,
        asset_group: a.asset_group === 'Infrastructure' ? 'Titik Pemberhentian' : 'Perangkat Pendukung',
        asset_name: a.asset_name,
        active_units: Number(a.quantity || 0),
        max_capacity_per_unit: null,
        total_capacity_pax: null,
        coverage_notes:
          a.asset_group === 'Infrastructure'
            ? 'Lokasi fisik tervalidasi pada 31 kecamatan Kota Surabaya'
            : 'Perangkat GPS, CCTV, dan e-ticketing terpasang di armada',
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
        if (item.asset_group === 'Armada Aktif' && item.vehicle_type !== filters.vehicleType) {
          return false;
        }
      }
      if (q) {
        return (
          item.category_id.toLowerCase().includes(q) ||
          item.asset_name.toLowerCase().includes(q) ||
          item.asset_group.toLowerCase().includes(q) ||
          item.service_name.toLowerCase().includes(q) ||
          item.coverage_notes.toLowerCase().includes(q)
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
            Modul ini memetakan inventaris fisik armada dan titik pemberhentian Kota Surabaya secara terpadu: <span className="font-semibold">{formatInt(fleetSummary.totalActive)} unit armada aktif pada {formatInt(fleetSummary.corridorsCount)} koridor</span> dengan total kapasitas <span className="font-semibold">{formatInt(fleetSummary.totalCapacityPax)} penumpang serentak</span> (Large Bus 60 pax, Gran Max 11 pax, HiAce 15 pax, Microbus 24 pax) serta <span className="font-semibold">{formatInt(fleetSummary.totalPhysicalStops)} lokasi titik pemberhentian</span> ({formatInt(fleetSummary.terminalStops)} Terminal, {formatInt(fleetSummary.standardStops)} Halte Standar Bershelter, dan {formatInt(fleetSummary.simpleStops)} Bus Stop Sederhana).
          </div>
        </div>
      </section>

      <section aria-label="KPI Inventaris Fisik Utama" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <SptiKpiCard
          label="Inventaris Armada Aktif"
          value={`${formatInt(fleetSummary.totalActive)} unit`}
          subValue={`${fleetSummary.sbActive} Suroboyo Bus · ${fleetSummary.wwActive} WiraWiri (${fleetSummary.corridorsCount} Koridor)`}
          dataStatus={null}
          accentColor="#172B46"
        />
        <SptiKpiCard
          label="Total Kapasitas Penumpang Serentak"
          value={`${formatInt(fleetSummary.totalCapacityPax)} pax`}
          subValue={`Across ${formatInt(fleetSummary.totalActive)} unit aktif (rata-rata ${formatDec(fleetSummary.totalCapacityPax / Math.max(1, fleetSummary.totalActive), 1)} pax/unit)`}
          dataStatus={null}
          accentColor="#315B91"
        />
        <SptiKpiCard
          label="Armada Suroboyo Bus"
          value={`${formatInt(fleetSummary.sbActive)} unit`}
          subValue={`Large Bus 60 pax/unit · ${formatInt(fleetSummary.sbCapacityPax)} pax serentak`}
          dataStatus={null}
          accentColor="#315B91"
        />
        <SptiKpiCard
          label="Armada WiraWiri Suroboyo"
          value={`${formatInt(fleetSummary.wwActive)} unit`}
          subValue={`Gran Max 11 · HiAce 15 · Microbus 24 pax (${formatInt(fleetSummary.wwCapacityPax)} pax)`}
          dataStatus={null}
          accentColor="#15978C"
        />
        <SptiKpiCard
          label="Titik Pemberhentian Surabaya"
          value={`${formatInt(fleetSummary.totalPhysicalStops)} lokasi`}
          subValue={`${formatInt(fleetSummary.terminalStops)} Terminal · ${formatInt(fleetSummary.standardStops)} Halte Standar · ${formatInt(fleetSummary.simpleStops)} Bus Stop`}
          dataStatus={null}
          accentColor="#D09B4E"
        />
      </section>

      <section aria-label="KPI Klasifikasi Titik Pemberhentian" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <SptiKpiCard
          variant="compact"
          label="Terminal"
          value={`${formatInt(fleetSummary.terminalStops)} lokasi`}
          subValue="Simpul terminal dan halte hub utama Surabaya"
          dataStatus={null}
          accentColor="#172B46"
        />
        <SptiKpiCard
          variant="compact"
          label="Halte Standar Bershelter"
          value={`${formatInt(fleetSummary.standardStops)} lokasi`}
          subValue="Halte beratap dengan fasilitas tunggu penumpang"
          dataStatus={null}
          accentColor="#315B91"
        />
        <SptiKpiCard
          variant="compact"
          label="Bus Stop Sederhana"
          value={`${formatInt(fleetSummary.simpleStops)} lokasi`}
          subValue="Rambu dan titik pemberhentian tepi jalan"
          dataStatus={null}
          accentColor="#15978C"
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
                Komposisi Armada Aktif &amp; Kapasitas Serentak ({formatInt(fleetSummary.totalCapacityPax)} Pax)
              </h3>
              <p className="text-xs text-[#475569] mt-0.5">
                Large Bus 60 pax (40), Gran Max 11 pax (99), HiAce 15 pax (20), Microbus 24 pax (21).
              </p>
            </div>
          </div>
          <div className="w-full h-[230px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  isAnimationActive={false}
                  data={vehicleCompositionData}
                  dataKey="active_qty"
                  nameKey="name"
                  cx="50%"
                  cy="45%"
                  innerRadius={52}
                  outerRadius={84}
                  paddingAngle={2}
                >
                  {vehicleCompositionData.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(val, name, props) => [
                    `${formatInt(val)} unit (${formatPct(props.payload.share_pct, 1)}) · Kap. ${formatInt(props.payload.total_capacity_pax)} pax (${props.payload.capacity_per_unit} pax/unit)`,
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="overflow-x-auto border border-[#E2E8F0] rounded-lg">
            <table className="w-full text-[11px] text-left">
              <thead className="bg-[#F8FAFC] text-[#475569] border-b border-[#E2E8F0]">
                <tr>
                  <th className="px-2.5 py-1.5 font-semibold">Tipe Kendaraan</th>
                  <th className="px-2.5 py-1.5 font-semibold text-right">Unit</th>
                  <th className="px-2.5 py-1.5 font-semibold text-right">Kap. Maks / Unit</th>
                  <th className="px-2.5 py-1.5 font-semibold text-right">Kapasitas Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] tabular-nums bg-white">
                {vehicleCompositionData.map((v) => (
                  <tr key={v.name}>
                    <td className="px-2.5 py-1.5 font-semibold text-[#172B46] flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: v.color }} />
                      <span>{v.name}</span>
                    </td>
                    <td className="px-2.5 py-1.5 text-right text-[#475569]">{formatInt(v.active_qty)}</td>
                    <td className="px-2.5 py-1.5 text-right font-semibold text-[#315B91]">{formatInt(v.capacity_per_unit)} pax</td>
                    <td className="px-2.5 py-1.5 text-right font-bold text-[#172B46]">{formatInt(v.total_capacity_pax)} pax</td>
                  </tr>
                ))}
                <tr className="bg-[#F8FAFC] font-bold text-[#172B46]">
                  <td className="px-2.5 py-1.5">Total Serentak</td>
                  <td className="px-2.5 py-1.5 text-right">{formatInt(vehicleCompositionData.reduce((s, v) => s + v.active_qty, 0))}</td>
                  <td className="px-2.5 py-1.5 text-right text-[#64748B]">-</td>
                  <td className="px-2.5 py-1.5 text-right text-[#15978C]">{formatInt(vehicleCompositionData.reduce((s, v) => s + v.total_capacity_pax, 0))} pax</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="spti-card p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Bus size={18} weight="bold" className="text-[#15978C]" aria-hidden="true" />
              <h3 className="text-sm sm:text-base font-bold text-[#172B46]">
                Klasifikasi Titik Pemberhentian Surabaya (765 Lokasi)
              </h3>
            </div>
            <p className="text-xs text-[#475569] mt-0.5">
              Sebaran 765 titik pemberhentian dalam 31 kecamatan Kota Surabaya: 18 Terminal, 77 Halte Standar Bershelter, dan 670 Bus Stop Sederhana.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-8 w-full h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stopAuditChartData} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="asset_class" tick={{ fontSize: 11, fill: '#172B46' }} interval={0} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={48} />
                <Tooltip formatter={(val) => [`${formatInt(val)} lokasi`, 'Jumlah Titik']} />
                <Bar
                  isAnimationActive={false}
                  dataKey="site_count"
                  name="Jumlah Lokasi (765 Total)"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={64}
                >
                  {stopAuditChartData.map((entry) => (
                    <Cell key={entry.asset_class} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-4 space-y-2.5 text-xs">
            <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#475569]">Rincian 765 Lokasi Surabaya</div>
              <div className="font-bold text-[#172B46] font-mono-num mt-1">
                {formatInt(fleetSummary.terminalStops)} Terminal · {formatInt(fleetSummary.standardStops)} Halte Standar · {formatInt(fleetSummary.simpleStops)} Bus Stop
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
              <div className="text-[#475569]">Cakupan Wilayah</div>
              <div className="font-bold text-[#172B46] mt-1">
                31 Kecamatan Kota Surabaya (Suroboyo Bus &amp; WiraWiri)
              </div>
            </div>
            <div className="p-3 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-between gap-2">
              <div>
                <div className="text-[#315B91] font-semibold">Peta Titik Pemberhentian</div>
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
                    'service_name',
                    'asset_group',
                    'asset_name',
                    'active_units',
                    'max_capacity_per_unit',
                    'total_capacity_pax',
                    'coverage_notes',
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
                  { key: 'service_name', label: 'Layanan', align: 'left' },
                  { key: 'asset_group', label: 'Kategori', align: 'left' },
                  { key: 'asset_name', label: 'Tipe / Kelas', align: 'left' },
                  { key: 'active_units', label: 'Jumlah Unit', align: 'right' },
                  { key: 'max_capacity_per_unit', label: 'Kapasitas Maks / Unit', align: 'right' },
                  { key: 'total_capacity_pax', label: 'Kapasitas Serentak', align: 'right' },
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
                <th className="px-2.5 py-2 font-semibold text-[#475569] whitespace-nowrap">Cakupan / Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] bg-white">
              {filteredTableRows.map((row) => (
                <tr key={row.category_id} className="hover:bg-[#F8FAFC]">
                  <td className="px-2.5 py-2.5 font-mono-num font-bold text-[#172B46] whitespace-nowrap">
                    {row.category_id}
                  </td>
                  <td className="px-2.5 py-2.5 whitespace-nowrap text-[#475569]">
                    {row.service_name}
                  </td>
                  <td className="px-2.5 py-2.5 whitespace-nowrap text-[#475569]">
                    {row.asset_group}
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
                  <td className="px-2.5 py-2.5 text-right font-mono-num font-semibold text-[#172B46] whitespace-nowrap">
                    {row.max_capacity_per_unit ? `${formatInt(row.max_capacity_per_unit)} pax` : '-'}
                  </td>
                  <td className="px-2.5 py-2.5 text-right font-mono-num font-semibold text-[#15978C] whitespace-nowrap">
                    {row.total_capacity_pax ? `${formatInt(row.total_capacity_pax)} pax` : '-'}
                  </td>
                  <td className="px-2.5 py-2.5 text-[#475569] min-w-[240px]">
                    {row.coverage_notes}
                  </td>
                </tr>
              ))}
              {filteredTableRows.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-6 text-center text-xs text-[#475569]">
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
