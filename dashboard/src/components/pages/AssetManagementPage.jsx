import React, { useMemo, useState } from 'react';
import {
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
  CaretDown,
  CaretUp,
  CaretUpDown,
  DownloadSimple,
  Eye,
  Info,
  MapPin,
  Package,
  Table,
  Warning,
} from '@phosphor-icons/react';
import { DataStatusBadge, SptiKpiCard } from '../SptiKpiCard.jsx';
import {
  downloadCsvRows,
  formatIdrCompact,
  formatIdrFull,
  formatInt,
  formatPct,
} from '../../utils/sptiFormatters.js';

const GROUP_COLORS = {
  'Rolling Stock': '#315B91',
  'Support Equipment': '#D09B4E',
  Infrastructure: '#15978C',
};

function getScenarioField(item, prefix, scenario) {
  const key = `${prefix}_${scenario}_idr`;
  if (item && item[key] !== undefined && item[key] !== null) {
    return Number(item[key]);
  }
  return Number(item?.[`${prefix}_base_idr`] || 0);
}

function formatAxisIdr(v) {
  if (v === null || v === undefined) return '';
  const n = Number(v);
  if (Math.abs(n) >= 1e9) return `Rp${(n / 1e9).toFixed(0)}M`;
  if (Math.abs(n) >= 1e6) return `Rp${Math.round(n / 1e6)}jt`;
  return String(Math.round(n));
}

export default function AssetManagementPage({ spti, filters, setFilters, onNavigatePage }) {
  const isActualOnly = filters.dataMode === 'actual_only';
  const activeScenario = filters.scenario || 'base';
  const [groupFilter, setGroupFilter] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState('replacement_active');
  const [sortDir, setSortDir] = useState('desc');

  const enableEstimated = () => {
    if (setFilters) {
      setFilters((prev) => ({ ...prev, dataMode: 'actual_estimated' }));
    }
  };

  const assetItems = useMemo(() => {
    const raw = Array.isArray(spti?.asset_register?.items) ? spti.asset_register.items : [];
    return raw.map((item) => {
      const replacementActive = getScenarioField(item, 'replacement_value', activeScenario);
      const annualDepActive = getScenarioField(item, 'annual_depreciation', activeScenario);
      const annualMaintActive = getScenarioField(item, 'annual_maintenance_est', activeScenario);
      const unitPriceActive = getScenarioField(item, 'unit_price', activeScenario);
      return {
        ...item,
        unit_price_active: unitPriceActive,
        replacement_active: replacementActive,
        annual_dep_active: annualDepActive,
        monthly_dep_active: annualDepActive / 12,
        annual_maint_active: annualMaintActive,
        monthly_maint_active: annualMaintActive / 12,
      };
    });
  }, [spti, activeScenario]);

  const portfolioTotals = useMemo(() => {
    const fleetItems = assetItems.filter((i) => i.asset_group === 'Rolling Stock');
    const supportItems = assetItems.filter((i) => i.asset_group === 'Support Equipment');
    const infraItems = assetItems.filter((i) => i.asset_group === 'Infrastructure');

    const sumField = (arr, key) => arr.reduce((s, r) => s + Number(r[key] || 0), 0);

    const fleetQty = sumField(fleetItems, 'quantity');
    const fleetRepl = sumField(fleetItems, 'replacement_active');
    const fleetAnnDep = sumField(fleetItems, 'annual_dep_active');

    const supportRepl = sumField(supportItems, 'replacement_active');
    const supportAnnDep = sumField(supportItems, 'annual_dep_active');

    const infraSites = sumField(infraItems, 'quantity');
    const infraRepl = sumField(infraItems, 'replacement_active');
    const infraAnnDep = sumField(infraItems, 'annual_dep_active');

    const grandRepl = fleetRepl + supportRepl + infraRepl;
    const grandAnnDep = fleetAnnDep + supportAnnDep + infraAnnDep;
    const grandAnnMaint = sumField(assetItems, 'annual_maint_active');

    return {
      fleetQty,
      fleetRepl,
      fleetAnnDep,
      fleetMoDep: fleetAnnDep / 12,
      supportRepl,
      supportAnnDep,
      infraSites,
      infraRepl,
      infraAnnDep,
      grandRepl,
      grandAnnDep,
      grandMoDep: grandAnnDep / 12,
      grandAnnMaint,
      annualMaintAndReserve: grandAnnMaint + grandAnnDep,
    };
  }, [assetItems]);

  const fleetQtyVsValueData = useMemo(() => {
    const rolling = assetItems.filter((i) => i.asset_group === 'Rolling Stock');
    const totalRepl = rolling.reduce((s, r) => s + r.replacement_active, 0) || 1;
    const totalQty = rolling.reduce((s, r) => s + r.quantity, 0) || 1;
    return rolling.map((r) => ({
      name: r.asset_name,
      service_name: r.service_name,
      quantity: r.quantity,
      qty_share_pct: (r.quantity / totalQty) * 100,
      replacement_active: r.replacement_active,
      value_share_pct: (r.replacement_active / totalRepl) * 100,
    }));
  }, [assetItems]);

  const categoryCompositionData = useMemo(() => {
    const groups = ['Rolling Stock', 'Infrastructure', 'Support Equipment'];
    const total = portfolioTotals.grandRepl || 1;
    return groups.map((grp) => {
      const val = assetItems
        .filter((i) => i.asset_group === grp)
        .reduce((s, r) => s + r.replacement_active, 0);
      return {
        group: grp,
        value: val,
        share_pct: (val / total) * 100,
        color: GROUP_COLORS[grp] || '#315B91',
      };
    });
  }, [assetItems, portfolioTotals.grandRepl]);

  const depreciationByClassData = useMemo(() => {
    return assetItems
      .filter((i) => i.annual_dep_active > 0)
      .map((i) => ({
        label: i.asset_name,
        asset_group: i.asset_group,
        annual_dep: i.annual_dep_active,
        useful_life_years: i.useful_life_years,
        color: GROUP_COLORS[i.asset_group] || '#315B91',
      }))
      .sort((a, b) => b.annual_dep - a.annual_dep);
  }, [assetItems]);

  const infraSummary = spti?.asset_register?.infrastructure_summary || null;

  const infraAuditChartData = useMemo(() => {
    const byClass = Array.isArray(infraSummary?.by_class) ? infraSummary.by_class : [];
    const mapped = byClass.map((c) => {
      const val =
        activeScenario === 'low'
          ? c.replacement_low_idr
          : activeScenario === 'high'
          ? c.replacement_high_idr
          : c.replacement_base_idr;
      return {
        asset_class: c.asset_class,
        site_count: c.site_count,
        raw_points_merged: c.raw_points_merged,
        replacement_val: val,
      };
    });
    const hasUnidentified = mapped.some((m) => m.asset_class.includes('Tanpa Bangunan'));
    if (!hasUnidentified) {
      mapped.push({
        asset_class: 'Titik Tanpa Bangunan Teridentifikasi',
        site_count: 0,
        raw_points_merged: 0,
        replacement_val: 0,
      });
    }
    return mapped;
  }, [infraSummary, activeScenario]);

  const filteredTableRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = assetItems.filter((item) => {
      if (groupFilter !== 'Semua' && item.asset_group !== groupFilter) return false;
      if (filters.service && filters.service !== 'Semua') {
        if (
          item.service_name === 'Suroboyo Bus' ||
          item.service_name === 'WiraWiri Suroboyo'
        ) {
          if (item.service_name !== filters.service) return false;
        }
      }
      if (filters.vehicleType && filters.vehicleType !== 'Semua') {
        if (item.asset_group === 'Rolling Stock' && item.asset_name !== filters.vehicleType) {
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
  }, [assetItems, groupFilter, filters.service, filters.vehicleType, searchQuery, sortKey, sortDir]);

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
      {isActualOnly ? (
        <section className="spti-card p-6 border-[#FDE68A] bg-[#FFFBEB] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Warning size={22} weight="bold" className="text-[#D09B4E] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <h2 className="text-base font-bold text-[#172B46]">
                  Mode Actual Only Aktif: Valuasi Aset &amp; Depresiasi Disembunyikan
                </h2>
                <p className="text-xs text-[#475569] mt-1 leading-relaxed max-w-3xl">
                  Estimasi nilai penggantian aset (Estimated Replacement Value), perangkat pendukung, valuasi halte, dan simulasi depresiasi garis lurus merupakan model ekonomi (ESTIMATED), bukan nilai buku resmi neraca Pemkot Surabaya maupun daftar nomor seri kendaraan individual. Aktifkan mode Actual + Estimated untuk meninjau register aset tingkat kategori.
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
              <span className="font-semibold">Metodologi Valuasi Aset (Skenario {activeScenario.toUpperCase()}):</span>{' '}
              Register aset disusun pada <span className="font-semibold">level kategori</span> menggunakan <span className="font-semibold">Estimated Replacement Value</span> dan simulasi depresiasi garis lurus (Nilai Residu 10%), bukan nilai buku historis resmi Pemkot Surabaya dan tanpa klaim nomor rangka/polisi individual. Stasiun KA (10) dan halte Trans Jatim (37) dipisahkan sebagai konteks spasial (`Rp0`).
            </div>
          </div>
          <DataStatusBadge status="ESTIMATED" />
        </section>
      )}

      <section aria-label="KPI Valuasi Aset Utama" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SptiKpiCard
          label="Total Armada Rolling Stock"
          value={formatInt(portfolioTotals.fleetQty)}
          subValue="65 Suroboyo Bus + 126 WiraWiri (Kategori)"
          dataStatus="ESTIMATED"
          accentColor="#172B46"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          label={`Est. Fleet Replacement Value (${activeScenario.toUpperCase()})`}
          value={formatIdrCompact(portfolioTotals.fleetRepl)}
          subValue={formatIdrFull(portfolioTotals.fleetRepl)}
          dataStatus="ESTIMATED"
          accentColor="#315B91"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          label="Est. Support Equipment Value"
          value={formatIdrCompact(portfolioTotals.supportRepl)}
          subValue="GPS, CCTV, Ticketing (191 unit, terpisah)"
          dataStatus="ESTIMATED"
          accentColor="#D09B4E"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          label="Est. Infrastructure Value (Surabaya)"
          value={formatIdrCompact(portfolioTotals.infraRepl)}
          subValue={`${formatInt(portfolioTotals.infraSites)} lokasi halte fisik (dedup 35m)`}
          dataStatus="ESTIMATED"
          accentColor="#15978C"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
      </section>

      <section aria-label="KPI Depresiasi & Cadangan Aset" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SptiKpiCard
          variant="compact"
          label="Total Est. Asset Replacement Value"
          value={formatIdrCompact(portfolioTotals.grandRepl)}
          subValue="Armada + Perangkat Pendukung + Halte"
          dataStatus="ESTIMATED"
          accentColor="#172B46"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          variant="compact"
          label="Annual Depreciation (Total Portfolio)"
          value={`${formatIdrCompact(portfolioTotals.grandAnnDep)}/thn`}
          subValue={`Armada saja: ${formatIdrCompact(portfolioTotals.fleetAnnDep)}/thn`}
          dataStatus="ESTIMATED"
          accentColor="#315B91"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          variant="compact"
          label="Monthly Depreciation (Total)"
          value={`${formatIdrCompact(portfolioTotals.grandMoDep)}/bln`}
          subValue={`Armada: ${formatIdrCompact(portfolioTotals.fleetMoDep)}/bln`}
          dataStatus="ESTIMATED"
          accentColor="#D09B4E"
          masked={isActualOnly}
          onEnableEstimated={enableEstimated}
        />
        <SptiKpiCard
          variant="compact"
          label="Est. Annual Maint & Renewal Reserve"
          value={`${formatIdrCompact(portfolioTotals.annualMaintAndReserve)}/thn`}
          subValue={`Maint ${formatIdrCompact(portfolioTotals.grandAnnMaint)} + Dep ${formatIdrCompact(portfolioTotals.grandAnnDep)}`}
          dataStatus="ESTIMATED"
          accentColor="#C65353"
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
                    Perbandingan Jumlah Unit vs Nilai Penggantian Armada (Qty vs Value)
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Large Bus hanya 34% populasi unit (65/191) tetapi mendominasi nilai kapital armada rolling stock.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={fleetQtyVsValueData} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#172B46' }} />
                    <YAxis yAxisId="left" tick={{ fontSize: 11, fill: '#475569' }} width={42} />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: '#475569' }}
                      tickFormatter={formatAxisIdr}
                      width={56}
                    />
                    <Tooltip
                      formatter={(val, name) => [
                        name.includes('Nilai') ? formatIdrFull(val) : `${formatInt(val)} unit`,
                        name,
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px' }} />
                    <Bar
                      yAxisId="left"
                      dataKey="quantity"
                      name="Jumlah Unit Armada"
                      fill="#15978C"
                      radius={[4, 4, 0, 0]}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="replacement_active"
                      name={`Nilai Penggantian (${activeScenario.toUpperCase()})`}
                      stroke="#172B46"
                      strokeWidth={2.4}
                      dot={{ r: 5, fill: '#315B91' }}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 spti-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#172B46]">
                    Komposisi Portofolio Nilai Aset per Kelompok
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Pemisahan tegas antara Rolling Stock, Infrastruktur Halte, dan Perangkat Pendukung.
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryCompositionData}
                      dataKey="value"
                      nameKey="group"
                      cx="50%"
                      cy="45%"
                      innerRadius={62}
                      outerRadius={100}
                      paddingAngle={2}
                    >
                      {categoryCompositionData.map((entry) => (
                        <Cell key={entry.group} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val, name, props) => [
                        `${formatIdrCompact(val)} (${formatPct(props.payload.share_pct, 1)})`,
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
                    Beban Depresiasi Tahunan Garis Lurus per Kategori (Residu 10%)
                  </h3>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Formula: (Replacement Value * (1 - 10%)) / Useful Life (Tahun).
                  </p>
                </div>
                <DataStatusBadge status="ESTIMATED" compact />
              </div>
              <div className="w-full h-[320px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={depreciationByClassData}
                    layout="vertical"
                    margin={{ top: 8, right: 24, left: 16, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 11, fill: '#475569' }} tickFormatter={formatAxisIdr} />
                    <YAxis
                      type="category"
                      dataKey="label"
                      width={150}
                      tick={{ fontSize: 11, fill: '#172B46', fontWeight: 500 }}
                    />
                    <Tooltip
                      formatter={(val, _n, props) => [
                        `${formatIdrFull(val)}/thn (Umur ${props.payload.useful_life_years} thn)`,
                        props.payload.asset_group,
                      ]}
                    />
                    <Bar dataKey="annual_dep" name="Depresiasi Tahunan" radius={[0, 4, 4, 0]}>
                      {depreciationByClassData.map((entry) => (
                        <Cell key={entry.label} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="spti-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#172B46]">
                      Audit Infrastruktur Halte Surabaya (Deduplikasi 35m EPSG:32749)
                    </h3>
                  </div>
                  <p className="text-xs text-[#475569] mt-0.5">
                    Klasifikasi dari {formatInt(infraSummary?.raw_surabaya_bus_points || 1038)} titik OSM mentah menjadi {formatInt(infraSummary?.deduplicated_physical_sites || 765)} lokasi fisik dalam batas 31 kecamatan Surabaya.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <DataStatusBadge status="DERIVED" compact />
                  <DataStatusBadge status="ESTIMATED" compact />
                </div>
              </div>

              <div className="w-full h-[220px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={infraAuditChartData} margin={{ top: 8, right: 16, left: 6, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="asset_class" tick={{ fontSize: 10, fill: '#172B46' }} interval={0} />
                    <YAxis tick={{ fontSize: 11, fill: '#475569' }} width={44} />
                    <Tooltip
                      formatter={(val, _n, props) => [
                        `${formatInt(val)} lokasi fisik (${formatIdrCompact(props.payload.replacement_val)})`,
                        'Jumlah Lokasi',
                      ]}
                    />
                    <Bar dataKey="site_count" name="Jumlah Lokasi Fisik" fill="#15978C" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs pt-2 border-t border-[#E2E8F0]">
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[#475569]">Titik Tanpa Bangunan</div>
                  <div className="font-bold text-[#172B46] font-mono-num">
                    0 lokasi pasca-dedup (Rp0)
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0]">
                  <div className="text-[#475569]">Konteks Luar Dishub (Rp0)</div>
                  <div className="font-bold text-[#172B46] font-mono-num">
                    {formatInt(infraSummary?.context_railway_stations || 10)} Stasiun KA +{' '}
                    {formatInt(infraSummary?.context_trans_jatim_stops || 37)} Halte TJ
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-between">
                  <div>
                    <div className="text-[#315B91] font-semibold">Peta Audit Halte</div>
                    <div className="text-[11px] text-[#475569]">Inspeksi titik per kecamatan</div>
                  </div>
                  {onNavigatePage && (
                    <button
                      type="button"
                      onClick={() => onNavigatePage('geospatial')}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#315B91] text-white text-[11px] font-semibold hover:bg-[#172B46]"
                    >
                      <MapPin size={12} weight="bold" />
                      <span>Peta</span>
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
                    Register Aset Tingkat Kategori (Category-Level Asset Register)
                  </h3>
                  <DataStatusBadge status="ESTIMATED" compact />
                </div>
                <p className="text-xs text-[#475569] mt-0.5">
                  Register simulasi ekonomi tingkat kategori (tanpa nomor registrasi unit individual). Menampilkan rentang harga Low/Base/High serta nilai skenario {activeScenario.toUpperCase()}.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-[#E2E8F0] bg-[#F4F6F9] p-0.5">
                  {['Semua', 'Rolling Stock', 'Support Equipment', 'Infrastructure'].map((grp) => (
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
                  placeholder="Cari kategori / tipe aset..."
                  aria-label="Cari kategori aset"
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
                        'quantity',
                        'acquisition_period',
                        'ownership_status',
                        'operational_status',
                        'unit_price_low_idr',
                        'unit_price_base_idr',
                        'unit_price_high_idr',
                        'replacement_active',
                        'useful_life_years',
                        'residual_value_pct',
                        'annual_dep_active',
                        'monthly_dep_active',
                        'annual_maint_active',
                        'source_basis',
                        'data_status',
                      ],
                      `spti_asset_register_${activeScenario}.csv`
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
                      { key: 'category_id', label: 'Category ID', align: 'left' },
                      { key: 'service_name', label: 'Layanan', align: 'left' },
                      { key: 'asset_class', label: 'Kelas Aset', align: 'left' },
                      { key: 'asset_name', label: 'Tipe / Item', align: 'left' },
                      { key: 'quantity', label: 'Qty', align: 'right' },
                      { key: 'acquisition_period', label: 'Periode Akuisisi', align: 'left' },
                      { key: 'ownership_status', label: 'Kepemilikan', align: 'left' },
                      { key: 'operational_status', label: 'Status Ops', align: 'left' },
                      { key: 'unit_price_base_idr', label: 'Harga Satuan (Low / Base / High)', align: 'right' },
                      { key: 'replacement_active', label: `Replacement (${activeScenario.toUpperCase()})`, align: 'right' },
                      { key: 'useful_life_years', label: 'Umur / Residu', align: 'right' },
                      { key: 'annual_dep_active', label: 'Depresiasi Thn / Bln', align: 'right' },
                      { key: 'annual_maint_active', label: 'Est. Maint / Thn', align: 'right' },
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
                    <th className="px-2.5 py-2 font-semibold text-[#475569] whitespace-nowrap">Basis Sumber</th>
                    <th className="px-2.5 py-2 font-semibold text-[#475569] whitespace-nowrap">Status</th>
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
                        {row.asset_class}
                      </td>
                      <td className="px-2.5 py-2.5 font-semibold text-[#172B46] whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Package size={13} className="text-[#315B91]" aria-hidden="true" />
                          <span>{row.asset_name}</span>
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono-num font-semibold">
                        {formatInt(row.quantity)}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap text-[#475569]">
                        {row.acquisition_period}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap text-[#475569]">
                        {row.ownership_status}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap text-[#15978C] font-medium">
                        {row.operational_status}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono-num whitespace-nowrap">
                        <div className="font-semibold text-[#172B46]">
                          {formatIdrCompact(row.unit_price_base_idr)}
                        </div>
                        <div className="text-[10px] text-[#64748B]">
                          {formatIdrCompact(row.unit_price_low_idr)} / {formatIdrCompact(row.unit_price_high_idr)}
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono-num font-bold text-[#315B91] whitespace-nowrap">
                        {formatIdrFull(row.replacement_active)}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono-num whitespace-nowrap">
                        {row.useful_life_years > 0
                          ? `${row.useful_life_years} thn (${row.residual_value_pct}%)`
                          : 'N/A'}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono-num whitespace-nowrap">
                        <div className="font-semibold text-[#172B46]">
                          {formatIdrCompact(row.annual_dep_active)}/thn
                        </div>
                        <div className="text-[10px] text-[#64748B]">
                          {formatIdrCompact(row.monthly_dep_active)}/bln
                        </div>
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono-num text-[#C65353] whitespace-nowrap">
                        {formatIdrCompact(row.annual_maint_active)}
                      </td>
                      <td className="px-2.5 py-2.5 text-[#475569] min-w-[200px]">
                        {row.source_basis}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap">
                        <DataStatusBadge status={row.data_status || 'ESTIMATED'} compact />
                      </td>
                    </tr>
                  ))}
                  {filteredTableRows.length === 0 && (
                    <tr>
                      <td colSpan={15} className="px-4 py-6 text-center text-xs text-[#475569]">
                        Tidak ada kategori aset yang sesuai dengan filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
