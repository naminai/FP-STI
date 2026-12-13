import React, { useMemo } from 'react';
import { Buildings, Bus, Compass, UsersThree } from '@phosphor-icons/react';
import { formatDec, formatInt } from '../utils/formatters.js';

export function KpiHeroStrip({ kpis, kecamatan, filteredCount, isFiltered }) {
  const topGap = useMemo(() => {
    if (!kecamatan || kecamatan.length === 0) return null;
    return [...kecamatan].sort((a, b) => b.service_gap_index - a.service_gap_index)[0];
  }, [kecamatan]);

  const total = kpis.total_kecamatan || 1;
  const pctHigh = (kpis.prioritas_tinggi_count / total) * 100;
  const pctMid = (kpis.prioritas_menengah_count / total) * 100;
  const pctLow = (kpis.relatif_terlayani_count / total) * 100;

  return (
    <section
      aria-label="Ringkasan indikator utama metropolitan"
      className="grid grid-cols-1 lg:grid-cols-12 gap-4"
    >
      {/* Featured Flagship Gap Panel */}
      <div className="lg:col-span-5 bg-white border border-[#E2E8F0] border-l-4 border-l-[#1D4ED8] rounded-lg p-5 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
              Fokus Kesenjangan Layanan
            </span>
            {isFiltered && (
              <span className="text-xs font-mono-num px-2 py-0.5 rounded bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                Filter: {formatInt(filteredCount)}/{formatInt(kpis.total_kecamatan)}
              </span>
            )}
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-3xl sm:text-4xl font-bold text-[#991B1B] font-mono-num tracking-tight">
              {formatInt(kpis.prioritas_tinggi_count)}
            </span>
            <span className="text-sm font-medium text-[#0F172A]">
              dari {formatInt(kpis.total_kecamatan)} kecamatan berstatus Prioritas Tinggi
            </span>
          </div>

          {topGap && (
            <p className="text-xs text-[#475569] mt-2 leading-relaxed">
              Kesenjangan tertinggi di{' '}
              <span className="font-semibold text-[#0F172A]">
                {topGap.district} ({topGap.regency_city})
              </span>{' '}
              dengan skor{' '}
              <span className="font-mono-num font-semibold text-[#991B1B]">
                +{formatDec(topGap.service_gap_index, 2)}
              </span>
              . Rata-rata regional:{' '}
              <span className="font-mono-num font-medium text-[#0F172A]">
                {formatDec(kpis.avg_service_gap_index, 2)}
              </span>
              .
            </p>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-[#E2E8F0]">
          <div
            className="h-2.5 w-full rounded-full overflow-hidden flex bg-[#F8FAFC] mb-2.5"
            role="img"
            aria-label={`Distribusi tier: ${kpis.prioritas_tinggi_count} Tinggi, ${kpis.prioritas_menengah_count} Menengah, ${kpis.relatif_terlayani_count} Relatif Terlayani`}
          >
            <div style={{ width: `${pctHigh}%` }} className="bg-[#991B1B]" />
            <div style={{ width: `${pctMid}%` }} className="bg-[#92400E]" />
            <div style={{ width: `${pctLow}%` }} className="bg-[#065F46]" />
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div>
              <span className="inline-block w-2 h-2 rounded-full bg-[#991B1B] mr-1.5" aria-hidden="true" />
              <span className="text-[#475569]">Tinggi: </span>
              <span className="font-mono-num font-semibold text-[#0F172A]">
                {formatInt(kpis.prioritas_tinggi_count)}
              </span>
            </div>
            <div>
              <span className="inline-block w-2 h-2 rounded-full bg-[#92400E] mr-1.5" aria-hidden="true" />
              <span className="text-[#475569]">Menengah: </span>
              <span className="font-mono-num font-semibold text-[#0F172A]">
                {formatInt(kpis.prioritas_menengah_count)}
              </span>
            </div>
            <div>
              <span className="inline-block w-2 h-2 rounded-full bg-[#065F46] mr-1.5" aria-hidden="true" />
              <span className="text-[#475569]">Terlayani: </span>
              <span className="font-mono-num font-semibold text-[#0F172A]">
                {formatInt(kpis.relatif_terlayani_count)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Supporting Asymmetric Split Panel: Demand vs Supply Baselines */}
      <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Potensi Kebutuhan (Demand)
              </span>
              <UsersThree size={18} weight="regular" className="text-[#1D4ED8]" aria-hidden="true" />
            </div>
            <div className="text-2xl font-bold text-[#0F172A] font-mono-num">
              {formatInt(kpis.total_population)}
              <span className="text-xs font-normal text-[#475569] ml-1.5 font-sans">jiwa</span>
            </div>
            <p className="text-xs text-[#475569] mt-1 font-mono-num">
              {formatDec(kpis.total_area_km2, 2)} km2 | {formatDec(kpis.overall_population_density, 2)} jiwa/km2
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E2E8F0] space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#475569] inline-flex items-center gap-1.5">
                <Buildings size={14} aria-hidden="true" />
                Fasilitas Pendidikan / Faskes / Pasar
              </span>
              <span className="font-mono-num font-medium text-[#0F172A]">
                {formatInt(kpis.total_schools)} / {formatInt(kpis.total_healthcare_facilities)} /{' '}
                {formatInt(kpis.total_markets)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#475569]">Rata-rata Indeks Kebutuhan</span>
              <span className="font-mono-num font-semibold text-[#0F172A]">
                {formatDec(kpis.avg_potential_demand_index, 2)}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#475569]">
                Pasokan Layanan (Supply)
              </span>
              <Bus size={18} weight="regular" className="text-[#1D4ED8]" aria-hidden="true" />
            </div>
            <div className="text-2xl font-bold text-[#0F172A] font-mono-num">
              {formatInt(kpis.total_transit_nodes)}
              <span className="text-xs font-normal text-[#475569] ml-1.5 font-sans">
                simpul utama
              </span>
            </div>
            <p className="text-xs text-[#475569] mt-1 font-mono-num">
              {formatInt(kpis.total_bus_stops)} titik bus + {formatInt(kpis.total_railway_stations)} stasiun KA
            </p>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E2E8F0] space-y-1.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#475569] inline-flex items-center gap-1.5">
                <Compass size={14} aria-hidden="true" />
                Halte Trans Jatim JTM1 (terpisah)
              </span>
              <span className="font-mono-num font-medium text-[#0F172A]">
                {formatInt(kpis.total_trans_jatim_stops)} halte
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#475569]">Rata-rata Indeks Layanan</span>
              <span className="font-mono-num font-semibold text-[#1D4ED8]">
                {formatDec(kpis.avg_transport_supply_index, 2)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
