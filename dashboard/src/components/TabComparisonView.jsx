import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { ArrowSquareOut, ChartLineUp, CheckCircle, Clock, MapTrifold, Notebook } from '@phosphor-icons/react';
import { formatDec, formatInt, getTierMeta } from '../utils/formatters.js';
import { EmptyFilterState } from './StateViews.jsx';

const DEFAULT_COLAB_URL =
  'https://colab.research.google.com/drive/1jAUSYABlaBsfFw_qgFEdiI3o4lEbzHrg?usp=sharing';

function ScatterTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  const tierMeta = getTierMeta(item.priority_tier);

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-sm text-xs max-w-[240px]">
      <div className="font-bold text-[#0F172A]">{item.district}</div>
      <div className="text-[#475569] mb-2">{item.regency_city}</div>
      <div className="space-y-1 font-mono-num">
        <div className="flex justify-between gap-3">
          <span className="text-[#475569] font-sans">Tier:</span>
          <span className="font-semibold" style={{ color: tierMeta.color }}>
            {item.priority_tier}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-[#475569] font-sans">Indeks Kebutuhan:</span>
          <span className="font-semibold text-[#0F172A]">
            {formatDec(item.potential_demand_index, 2)}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-[#475569] font-sans">Indeks Layanan:</span>
          <span className="font-semibold text-[#1D4ED8]">
            {formatDec(item.transport_supply_index, 2)}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-[#475569] font-sans">Service Gap:</span>
          <span className="font-semibold" style={{ color: tierMeta.color }}>
            {item.service_gap_index > 0 ? '+' : ''}
            {formatDec(item.service_gap_index, 2)}
          </span>
        </div>
        <div className="flex justify-between gap-3">
          <span className="text-[#475569] font-sans">Populasi:</span>
          <span className="text-[#0F172A]">{formatInt(item.population)}</span>
        </div>
      </div>
    </div>
  );
}

function GapBarTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  const tierMeta = getTierMeta(item.priority_tier);

  return (
    <div className="bg-white border border-[#E2E8F0] rounded-lg p-3 shadow-sm text-xs">
      <div className="font-bold text-[#0F172A]">
        #{item.priority_rank} {item.district}
      </div>
      <div className="text-[#475569] mb-2">{item.regency_city}</div>
      <div className="space-y-1 font-mono-num">
        <div className="flex justify-between gap-4">
          <span className="text-[#475569] font-sans">Service Gap Index:</span>
          <span className="font-semibold" style={{ color: tierMeta.color }}>
            {item.service_gap_index > 0 ? '+' : ''}
            {formatDec(item.service_gap_index, 2)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#475569] font-sans">Demand / Supply:</span>
          <span className="text-[#0F172A]">
            {formatDec(item.potential_demand_index, 1)} / {formatDec(item.transport_supply_index, 1)}
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-[#475569] font-sans">Simpul Utama:</span>
          <span className="text-[#0F172A]">{formatInt(item.total_transit_nodes)}</span>
        </div>
      </div>
    </div>
  );
}

export function TabComparisonView({
  regencySummary,
  kpis,
  metadata,
  crispDmModel,
  filteredKecamatan,
  onInspectOnMap,
  onResetFilters,
}) {
  const isModelReady = crispDmModel?.status === 'ready';
  const colabUrl =
    crispDmModel?.notebook_url || metadata?.integration_links?.google_colab || DEFAULT_COLAB_URL;
  const silhouetteScore =
    crispDmModel?.silhouette_score ?? crispDmModel?.metrics?.silhouette_score;
  const daviesBouldinIndex =
    crispDmModel?.davies_bouldin_index ?? crispDmModel?.metrics?.davies_bouldin_index;
  const calinskiHarabaszIndex =
    crispDmModel?.calinski_harabasz_index ?? crispDmModel?.metrics?.calinski_harabasz_index;
  const clusterProfiles = Array.isArray(crispDmModel?.cluster_profiles)
    ? crispDmModel.cluster_profiles
    : [];
  const expectedFiles = Array.isArray(crispDmModel?.expected_files)
    ? crispDmModel.expected_files
    : [
        'outputs/model_results.csv',
        'outputs/regional_priority.csv',
        'outputs/crisp_dm_summary.json',
      ];
  const scatterGroups = useMemo(() => {
    const groups = {
      'Prioritas Tinggi': [],
      'Prioritas Menengah': [],
      'Relatif Terlayani': [],
    };
    for (const k of filteredKecamatan) {
      if (groups[k.priority_tier]) {
        groups[k.priority_tier].push(k);
      }
    }
    return groups;
  }, [filteredKecamatan]);

  const top15Gap = useMemo(() => {
    return [...filteredKecamatan]
      .sort((a, b) => b.service_gap_index - a.service_gap_index)
      .slice(0, 15)
      .map((k) => ({
        ...k,
        label: `${k.district} (${k.regency_city.replace('Kabupaten ', 'Kab. ').replace('Kota ', '')})`,
      }));
  }, [filteredKecamatan]);

  return (
    <div className="space-y-6">
      {/* Regency Summary Section */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5">
        <div className="mb-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Ringkasan Perbandingan Antar Wilayah Administratif
          </h2>
          <p className="text-xs text-[#475569] mt-0.5">
            Agregasi resmi tingkat kota dan kabupaten untuk membandingkan kapasitas transit terhadap kepadatan penduduk.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[#475569] text-xs">
                <th className="py-2.5 pr-3 font-semibold">Kabupaten / Kota</th>
                <th className="py-2.5 px-3 font-semibold text-right">Kec.</th>
                <th className="py-2.5 px-3 font-semibold text-right">Populasi</th>
                <th className="py-2.5 px-3 font-semibold text-right">Kepadatan (/km2)</th>
                <th className="py-2.5 px-3 font-semibold text-right">Simpul Utama</th>
                <th className="py-2.5 px-3 font-semibold text-right">Trans Jatim</th>
                <th className="py-2.5 px-3 font-semibold text-right">Avg Demand</th>
                <th className="py-2.5 px-3 font-semibold text-right">Avg Supply</th>
                <th className="py-2.5 px-3 font-semibold text-right">Avg Gap</th>
                <th className="py-2.5 pl-3 font-semibold text-right">Prioritas Tinggi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {regencySummary.map((reg) => (
                <tr key={reg.regency_city} className="hover:bg-[#F8FAFC]">
                  <td className="py-3 pr-3 font-semibold text-[#0F172A] whitespace-nowrap">
                    {reg.regency_city}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num">
                    {formatInt(reg.kecamatan_count)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num">
                    {formatInt(reg.total_population)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num">
                    {formatDec(reg.population_density, 2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num">
                    {formatInt(reg.total_transit_nodes)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num">
                    {formatInt(reg.trans_jatim_stop_count)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num">
                    {formatDec(reg.avg_potential_demand_index, 2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num text-[#1D4ED8] font-medium">
                    {formatDec(reg.avg_transport_supply_index, 2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono-num">
                    {formatDec(reg.avg_service_gap_index, 2)}
                  </td>
                  <td className="py-3 pl-3 text-right font-mono-num font-semibold text-[#991B1B]">
                    {formatInt(reg.prioritas_tinggi_count)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Visual Demand vs Supply Bar Comparison per Regency */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5 pt-4 border-t border-[#E2E8F0]">
          {regencySummary.map((reg) => (
            <div
              key={reg.regency_city}
              className="p-3.5 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#0F172A]">{reg.regency_city}</span>
                <span className="text-[11px] font-mono-num text-[#991B1B] font-semibold">
                  {formatInt(reg.prioritas_tinggi_count)}/{formatInt(reg.kecamatan_count)} Tinggi
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div>
                  <div className="flex justify-between text-[11px] text-[#475569] mb-0.5">
                    <span>Rata-rata Demand</span>
                    <span className="font-mono-num font-medium text-[#0F172A]">
                      {formatDec(reg.avg_potential_demand_index, 2)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white border border-[#E2E8F0] overflow-hidden">
                    <div
                      className="h-full bg-[#92400E]"
                      style={{ width: `${Math.min(100, Math.max(0, reg.avg_potential_demand_index))}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-[#475569] mb-0.5">
                    <span>Rata-rata Supply</span>
                    <span className="font-mono-num font-medium text-[#1D4ED8]">
                      {formatDec(reg.avg_transport_supply_index, 2)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-white border border-[#E2E8F0] overflow-hidden">
                    <div
                      className="h-full bg-[#1D4ED8]"
                      style={{ width: `${Math.min(100, Math.max(0, reg.avg_transport_supply_index))}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {filteredKecamatan.length === 0 ? (
        <EmptyFilterState onReset={onResetFilters} />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Scatter Quadrant */}
          <section className="xl:col-span-6 bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Kuadran Kebutuhan vs Pasokan Layanan
                </h2>
                <p className="text-xs text-[#475569] mt-0.5">
                  Sumbu X: Potential Demand Index. Sumbu Y: Transport Supply Index. Garis putus-putus menandai rata-rata metropolitan. Klik titik untuk melihat kecamatan di peta.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 mb-3 text-xs">
              {['Prioritas Tinggi', 'Prioritas Menengah', 'Relatif Terlayani'].map((tier) => {
                const meta = getTierMeta(tier);
                return (
                  <span key={tier} className="inline-flex items-center gap-1.5 text-[#475569]">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.color }}
                      aria-hidden="true"
                    />
                    <span>{tier}</span>
                  </span>
                );
              })}
            </div>

            <div className="w-full h-[360px]">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 12, right: 16, bottom: 20, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    dataKey="potential_demand_index"
                    name="Potential Demand"
                    domain={[0, 'auto']}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    label={{
                      value: 'Potential Demand Index',
                      position: 'bottom',
                      offset: 4,
                      fontSize: 11,
                      fill: '#475569',
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="transport_supply_index"
                    name="Transport Supply"
                    domain={[0, 'auto']}
                    tick={{ fontSize: 11, fill: '#475569' }}
                    width={42}
                  />
                  <ZAxis type="number" dataKey="population" range={[45, 220]} />
                  <ReferenceLine
                    x={kpis.avg_potential_demand_index}
                    stroke="#9CA3AF"
                    strokeDasharray="4 4"
                  />
                  <ReferenceLine
                    y={kpis.avg_transport_supply_index}
                    stroke="#9CA3AF"
                    strokeDasharray="4 4"
                  />
                  <Tooltip content={<ScatterTooltip />} cursor={{ strokeDasharray: '3 3' }} />
                  <Scatter
                    name="Prioritas Tinggi"
                    data={scatterGroups['Prioritas Tinggi']}
                    fill="#991B1B"
                    fillOpacity={0.85}
                    onClick={(point) => {
                      if (point?.bps_region_code) onInspectOnMap(point.bps_region_code);
                    }}
                    className="cursor-pointer"
                  />
                  <Scatter
                    name="Prioritas Menengah"
                    data={scatterGroups['Prioritas Menengah']}
                    fill="#92400E"
                    fillOpacity={0.85}
                    onClick={(point) => {
                      if (point?.bps_region_code) onInspectOnMap(point.bps_region_code);
                    }}
                    className="cursor-pointer"
                  />
                  <Scatter
                    name="Relatif Terlayani"
                    data={scatterGroups['Relatif Terlayani']}
                    fill="#065F46"
                    fillOpacity={0.85}
                    onClick={(point) => {
                      if (point?.bps_region_code) onInspectOnMap(point.bps_region_code);
                    }}
                    className="cursor-pointer"
                  />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Top 15 Service Gap Horizontal Bar Chart */}
          <section className="xl:col-span-6 bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5">
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <h2 className="text-base font-semibold text-[#0F172A]">
                  15 Kecamatan dengan Kesenjangan Layanan Tertinggi
                </h2>
                <p className="text-xs text-[#475569] mt-0.5">
                  Skor positif menandakan potensi kebutuhan melampaui pasokan transit saat ini. Klik batang grafik untuk membuka lokasi pada peta.
                </p>
              </div>
              <MapTrifold size={18} className="text-[#1D4ED8] shrink-0 mt-0.5" aria-hidden="true" />
            </div>

            <div className="w-full h-[390px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={top15Gap}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#475569' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={148}
                    tick={{ fontSize: 11, fill: '#0F172A' }}
                    interval={0}
                  />
                  <ReferenceLine x={0} stroke="#475569" />
                  <Tooltip content={<GapBarTooltip />} />
                  <Bar
                    dataKey="service_gap_index"
                    radius={[0, 3, 3, 0]}
                    onClick={(entry) => {
                      if (entry?.bps_region_code) onInspectOnMap(entry.bps_region_code);
                    }}
                    className="cursor-pointer"
                  >
                    {top15Gap.map((entry) => (
                      <Cell
                        key={entry.bps_region_code}
                        fill={getTierMeta(entry.priority_tier).color}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}

      {/* CRISP-DM Modeling & Evaluation Section */}
      <section className="bg-white border border-[#E2E8F0] rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] flex items-center justify-center text-[#1D4ED8] shrink-0">
              <ChartLineUp size={19} weight="bold" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-[#0F172A]">
                  Segmentasi &amp; Evaluasi CRISP-DM (Google Colab)
                </h2>
                {isModelReady ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECFDF5] text-[#065F46] border border-[#A7F3D0] text-[11px] font-semibold">
                    <CheckCircle size={12} weight="fill" aria-hidden="true" />
                    Tersinkron
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFBEB] text-[#92400E] border border-[#FDE68A] text-[11px] font-semibold">
                    <Clock size={12} weight="fill" aria-hidden="true" />
                    Menunggu Output Colab
                  </span>
                )}
              </div>
              <p className="text-xs text-[#475569] mt-0.5">
                {isModelReady
                  ? 'Hasil klasterisasi dan evaluasi model dari Google Colab yang telah disinkronkan ke repositori GitHub.'
                  : 'Integrasi otomatis hasil pemodelan klasterisasi dari notebook Google Colab (Issue #18 - Anjely) melalui repositori GitHub.'}
              </p>
            </div>
          </div>

          <a
            href={colabUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-md border border-[#1D4ED8] bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8] hover:bg-[#DBEAFE] transition-colors shrink-0"
          >
            <Notebook size={15} aria-hidden="true" />
            <span>Buka Google Colab</span>
            <ArrowSquareOut size={14} aria-hidden="true" />
          </a>
        </div>

        {isModelReady ? (
          <div className="space-y-4">
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[11px] text-[#475569]">Algoritma Model</div>
                <div className="text-sm font-bold text-[#0F172A] mt-0.5">
                  {crispDmModel.model_name || 'Tidak tersedia'}
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[11px] text-[#475569]">Jumlah Klaster (k)</div>
                <div className="text-sm font-bold font-mono-num text-[#0F172A] mt-0.5">
                  {formatInt(crispDmModel.k_clusters)}
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[11px] text-[#475569]">Silhouette Score</div>
                <div className="text-sm font-bold font-mono-num text-[#1D4ED8] mt-0.5">
                  {formatDec(silhouetteScore, 4)}
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[11px] text-[#475569]">Davies-Bouldin Index</div>
                <div className="text-sm font-bold font-mono-num text-[#0F172A] mt-0.5">
                  {formatDec(daviesBouldinIndex, 4)}
                </div>
              </div>
              <div className="p-3 rounded-md bg-[#F8FAFC] border border-[#E2E8F0]">
                <div className="text-[11px] text-[#475569]">Calinski-Harabasz</div>
                <div className="text-sm font-bold font-mono-num text-[#0F172A] mt-0.5">
                  {formatDec(calinskiHarabaszIndex, 2)}
                </div>
              </div>
            </div>

            {clusterProfiles.length > 0 && (
              <div className="overflow-x-auto border border-[#E2E8F0] rounded-md">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#475569] text-xs">
                    <tr>
                      <th className="py-2.5 px-3 font-semibold">Klaster</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Kecamatan</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Avg Demand</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Avg Supply</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Avg Gap</th>
                      <th className="py-2.5 px-3 font-semibold">Rekomendasi Intervensi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {clusterProfiles.map((prof, idx) => {
                      const label = prof.cluster_label || `Klaster ${prof.cluster_id ?? idx}`;
                      const countVal = prof.kecamatan_count ?? prof.count ?? prof.size;
                      const demandVal = prof.avg_potential_demand_index ?? prof.avg_demand;
                      const supplyVal = prof.avg_transport_supply_index ?? prof.avg_supply;
                      const gapVal = prof.avg_service_gap_index ?? prof.avg_gap;
                      const note =
                        prof.recommended_intervention || prof.characteristics || prof.description;

                      return (
                        <tr key={prof.cluster_id ?? label} className="hover:bg-[#F8FAFC]">
                          <td className="py-2.5 px-3 font-semibold text-[#0F172A]">
                            {prof.cluster_id !== undefined && prof.cluster_id !== null && (
                              <span className="font-mono-num text-[#1D4ED8] mr-1.5">
                                #{prof.cluster_id}
                              </span>
                            )}
                            <span>{label}</span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num">
                            {formatInt(countVal)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num">
                            {formatDec(demandVal, 2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num text-[#1D4ED8]">
                            {formatDec(supplyVal, 2)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-num">
                            {formatDec(gapVal, 2)}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-[#475569]">
                            {note || 'Tidak tersedia'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-md bg-[#F8FAFC] border border-[#E2E8F0] space-y-2.5 text-xs text-[#475569]">
            <p className="leading-relaxed text-[#0F172A] font-medium">
              {crispDmModel?.message ||
                'Hasil klasterisasi dan metrik evaluasi CRISP-DM dari Google Colab (Issue #18 - Anjely) akan tersinkronisasi otomatis ke panel ini setelah berkas keluaran dikirim ke direktori outputs/ pada GitHub.'}
            </p>
            <p className="leading-relaxed">
              Tidak ada angka simulasi atau placeholder metrik evaluasi yang ditampilkan sebelum notebook Google Colab selesai dijalankan dan di-push ke repositori.
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="font-semibold text-[#0F172A]">Berkas yang dipantau:</span>
              {expectedFiles.map((filePath) => (
                <code
                  key={filePath}
                  className="px-2 py-0.5 rounded bg-white border border-[#E2E8F0] font-mono-num text-[11px] text-[#0F172A]"
                >
                  {filePath}
                </code>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
